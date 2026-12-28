package com.farm.monitor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import com.farm.monitor.entities.Building;
import com.farm.monitor.entities.ControlRule;
import com.farm.monitor.entities.Factory;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.entities.Node;
import com.farm.monitor.entities.Zone;
import com.farm.monitor.enums.Level;
import com.farm.monitor.enums.Parameter;
import com.farm.monitor.notifications.AlertMessageGenerator;
import com.farm.monitor.notifications.TelegramBotService;
import com.farm.monitor.repositories.AlertRepository;
import com.farm.monitor.repositories.BuildingRepository;
import com.farm.monitor.repositories.ControlRuleRepository;
import com.farm.monitor.repositories.FactoryRepository;
import com.farm.monitor.repositories.MeasurementRepository;
import com.farm.monitor.repositories.NodeRepository;
import com.farm.monitor.repositories.ZoneRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MeasurementFlowTests {
    private static final String DEV_EUI = "00000000000000AA";

    @Autowired MockMvc mvc;
    @Autowired FactoryRepository factories;
    @Autowired BuildingRepository buildings;
    @Autowired ZoneRepository zones;
    @Autowired NodeRepository nodes;
    @Autowired ControlRuleRepository rules;
    @Autowired MeasurementRepository measurements;
    @Autowired AlertRepository alerts;

    @MockitoBean TelegramBotService telegram;
    @MockitoSpyBean AlertMessageGenerator messageGenerator;

    private Building building;
    private Zone startZone;
    private Zone endZone;
    private Node node;

    @BeforeEach
    void setUp() {
        alerts.deleteAll();
        measurements.deleteAll();
        rules.deleteAll();
        nodes.deleteAll();
        zones.deleteAll();
        buildings.deleteAll();
        factories.deleteAll();

        Factory factory = factories.save(new Factory("F"));
        building = buildings.save(new Building("B", factory));
        startZone = zones.save(new Zone("Start", building));
        endZone = zones.save(new Zone("End", building));
        node = new Node();
        node.setDevEUI(DEV_EUI);
        node.setZone(startZone);
        node = nodes.save(node);
    }

    @Test
    void savesMeasurementWhenRuleParameterIsMissing() throws Exception {
        rule(Parameter.HUMIDITY, 50., 65.);

        send("\"temperature\":20");

        assertThat(measurements.count()).isEqualTo(1);
        assertThat(alerts.count()).isZero();
    }

    @Test
    void ruleWithOnlyMaxRaisesAlertAboveMax() throws Exception {
        rule(Parameter.TEMPERATURE, null, 22.);

        send("\"temperature\":20");
        assertThat(alerts.count()).isZero();

        send("\"temperature\":35.5");
        assertThat(alerts.count()).isEqualTo(1);
        verify(telegram).sendAlert(contains("... - 22.0"));
    }

    @Test
    void ruleWithOnlyMinRaisesAlertBelowMin() throws Exception {
        rule(Parameter.TEMPERATURE, 18., null);

        send("\"temperature\":20");
        assertThat(alerts.count()).isZero();

        send("\"temperature\":10");
        assertThat(alerts.count()).isEqualTo(1);
        verify(telegram).sendAlert(contains("18.0 - ..."));
    }

    @Test
    void savesMeasurementAndAlertOnViolation() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);

        send("\"temperature\":35.5,\"humidity\":55");

        assertThat(measurements.count()).isEqualTo(1);
        assertThat(alerts.count()).isEqualTo(1);
        verify(telegram).sendAlert(contains("35.5"));
    }

    @Test
    void keepsMeasurementWhenAlertProcessingFails() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);
        doThrow(new IllegalStateException("template broken")).when(messageGenerator).messageGenerate(any(), any());

        send("\"temperature\":35.5");

        assertThat(measurements.count()).isEqualTo(1);
        assertThat(alerts.count()).isZero();
        verify(telegram, never()).sendAlert(anyString());
    }

    @Test
    void repeatedViolationIsStoredButSentOnce() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);

        send("\"temperature\":35");
        send("\"temperature\":36");
        send("\"humidity\":55");
        send("\"temperature\":37");

        assertThat(alerts.count()).isEqualTo(3);
        verify(telegram, times(1)).sendAlert(anyString());
    }

    @Test
    void violationAfterReturnToNormalIsSentAgain() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);

        send("\"temperature\":35");
        send("\"temperature\":20");
        send("\"temperature\":35");

        verify(telegram, times(2)).sendAlert(anyString());
    }

    @Test
    void reminderIsSentAfterAnHour() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);

        send("\"temperature\":35");
        lastNotified(Duration.ofMinutes(55));
        send("\"temperature\":35");
        verify(telegram, times(1)).sendAlert(anyString());

        lastNotified(Duration.ofMinutes(61));
        send("\"temperature\":35");
        send("\"temperature\":35");
        verify(telegram, times(2)).sendAlert(anyString());
    }

    @Test
    void violationOfAnotherParameterIsSentImmediately() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);
        rule(Parameter.HUMIDITY, 50., 65.);

        send("\"temperature\":35,\"humidity\":55");
        send("\"temperature\":35,\"humidity\":80");
        send("\"temperature\":35,\"humidity\":80");

        verify(telegram, times(2)).sendAlert(anyString());
    }

    @Test
    void batteryIsStoredOnlyAsLastValueOfNode() throws Exception {
        send("\"temperature\":20,\"battery\":90");
        send("\"temperature\":21,\"battery\":89");
        send("\"temperature\":22");

        mvc.perform(get("/api/v1/nodes").with(user("analyst")))
                .andExpect(jsonPath("$[0].batteryLevel").value(89.0));
        mvc.perform(get("/api/v1/measurements").with(user("analyst")))
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].battery").doesNotExist());
    }

    @Test
    void batteryOnlyPacketUpdatesNodeWithoutMeasurement() throws Exception {
        send("\"battery\":77");

        Node updated = nodes.findByDevEUI(DEV_EUI).orElseThrow();
        assertThat(updated.getBatteryLevel()).isEqualTo(77.0);
        assertThat(updated.getLastUpdate()).isNotNull();
        assertThat(measurements.count()).isZero();
    }

    @Test
    void lowBatteryRaisesAlert() throws Exception {
        rule(Parameter.BATTERY_LEVEL, 20., null);

        send("\"temperature\":20,\"battery\":10");

        assertThat(alerts.count()).isEqualTo(1);
        verify(telegram).sendAlert(contains("10.0"));
    }

    @Test
    void co2FromGatewayIsIgnored() throws Exception {
        send("\"temperature\":20,\"co2\":400");

        assertThat(measurements.count()).isEqualTo(1);
    }

    @Test
    void overviewShowsLatestValuesAndActiveViolations() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);
        send("\"temperature\":20,\"humidity\":55,\"battery\":80");
        send("\"temperature\":30");

        String zone = "$[0].zones[0]";
        mvc.perform(get("/api/v1/buildings").with(user("analyst")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("B"))
                .andExpect(jsonPath("$[0].zones.length()").value(2))
                .andExpect(jsonPath("$[0].zones[1].sensors").isEmpty())
                .andExpect(jsonPath(zone + ".temperature").value(30.0))
                .andExpect(jsonPath(zone + ".humidity").value(55.0))
                .andExpect(jsonPath(zone + ".sensors[0].batteryLevel").value(80.0))
                .andExpect(jsonPath(zone + ".rules[0].violated").value(true));

        send("\"temperature\":21");
        mvc.perform(get("/api/v1/buildings").with(user("analyst")))
                .andExpect(jsonPath(zone + ".rules[0].violated").value(false));
    }

    @Test
    void alertsAreListedNewestFirstForTheirBuildingOnly() throws Exception {
        rule(Parameter.TEMPERATURE, 18., 22.);
        send("\"temperature\":30");
        send("\"temperature\":31");

        String url = "/api/v1/buildings/" + building.getId() + "/alerts";
        mvc.perform(get(url).with(user("analyst")))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].temperature").value(31.0))
                .andExpect(jsonPath("$[0].zoneName").value("Start"))
                .andExpect(jsonPath("$[0].violations[0].parameter").value("TEMPERATURE"));
        mvc.perform(get(url).param("limit", "1").with(user("analyst"))).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/v1/buildings/999999/alerts").with(user("analyst"))).andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void replacedSensorContinuesHistoryAndRulesOfZone() throws Exception {
        String newEUI = "00000000000000BB";
        rule(Parameter.TEMPERATURE, 18., 22.);
        send("\"temperature\":20");

        // Регистр не важен, незнакомый датчик создаётся
        assign(startZone.getId(), newEUI.toLowerCase()).andExpect(status().isOk());
        assign(null, DEV_EUI).andExpect(status().isOk());

        // Снятый датчик больше не пишет в зону
        sendFrom(DEV_EUI, "\"temperature\":99").andExpect(status().isBadRequest());
        // Новый продолжает ту же историю, пороги зоны действуют
        sendFrom(newEUI, "\"temperature\":35").andExpect(status().isOk());

        assertThat(alerts.count()).isEqualTo(1);
        verify(telegram).sendAlert(contains("B, Start"));
        mvc.perform(get("/api/v1/measurements/building/" + building.getId()).with(user("analyst")))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].devEUI").value(DEV_EUI))
                .andExpect(jsonPath("$[1].devEUI").value(newEUI))
                .andExpect(jsonPath("$[1].zoneId").value(startZone.getId()));

        // Старый датчик можно удалить совсем, измерения остаются
        nodes.delete(nodes.findByDevEUI(DEV_EUI).orElseThrow());
        assertThat(measurements.count()).isEqualTo(2);
    }

    @Test
    void sensorMovesToAnotherZone() throws Exception {
        assign(endZone.getId(), DEV_EUI).andExpect(status().isOk());
        send("\"temperature\":20");

        assertThat(measurements.findAll().getFirst().getZone().getId()).isEqualTo(endZone.getId());
    }

    @Test
    void zoneCanHaveBackupSensor() throws Exception {
        String backup = "00000000000000CC";
        assign(startZone.getId(), backup).andExpect(status().isOk());
        send("\"temperature\":20");
        sendFrom(backup, "\"temperature\":21").andExpect(status().isOk());

        mvc.perform(get("/api/v1/buildings").with(user("analyst")))
                .andExpect(jsonPath("$[0].zones[0].sensors.length()").value(2))
                .andExpect(jsonPath("$[0].zones[0].temperature").value(21.0));
    }

    @Test
    void sensorAssignmentIsValidatedAndAdminOnly() throws Exception {
        assign(startZone.getId(), "not-an-eui").andExpect(status().isBadRequest());
        assign(999999L, DEV_EUI).andExpect(status().isBadRequest());
        mvc.perform(put("/api/v1/nodes/" + DEV_EUI + "/zone").with(user("a").roles("ANALIST"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"zoneId\":null}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void openSitesAreToldWhichBuildingChanged() throws Exception {
        MvcResult site = mvc.perform(get("/api/v1/events").with(user("analyst")))
                .andExpect(status().isOk())
                .andExpect(request().asyncStarted())
                .andReturn();

        send("\"temperature\":20");
        waitForText(site, "event:building-updated\ndata:{\"buildingId\":" + building.getId() + "}");

        send("\"battery\":50");
        for (int i = 0; i < 50 && site.getResponse().getContentAsString().split("event:").length < 3; i++) {
            Thread.sleep(100);
        }
        assertThat(site.getResponse().getContentAsString().split("event:")).hasSize(3);
    }

    private static void waitForText(MvcResult result, String text) throws Exception {
        for (int i = 0; i < 50 && !result.getResponse().getContentAsString().contains(text); i++) {
            Thread.sleep(100);
        }
        assertThat(result.getResponse().getContentAsString()).contains(text);
    }

    @Test
    void hourlyChartKeepsZonesSeparate() throws Exception {
        assertAggregatedPerZone(5, ChronoUnit.HOURS);
    }

    @Test
    void dailyChartKeepsZonesSeparate() throws Exception {
        assertAggregatedPerZone(60, ChronoUnit.DAYS);
    }

    @Test
    void unknownAddressReturns404() throws Exception {
        mvc.perform(get("/api/v1/no-such-address").with(user("analyst"))).andExpect(status().isNotFound());
    }

    private void assertAggregatedPerZone(int rangeDays, ChronoUnit bucket) throws Exception {
        Instant now = Instant.now();
        Instant start = now.minus(rangeDays, ChronoUnit.DAYS);
        Instant bucketStart = now.minus(2, ChronoUnit.DAYS).truncatedTo(bucket);
        measurement(startZone, bucketStart.plusSeconds(60), 10.);
        measurement(startZone, bucketStart.plusSeconds(120), 20.);
        measurement(endZone, bucketStart.plusSeconds(60), 30.);

        mvc.perform(get("/api/v1/measurements/building/" + building.getId())
                        .with(user("analyst"))
                        .param("startDate", start.toString())
                        .param("endDate", now.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].zoneId").value(startZone.getId()))
                .andExpect(jsonPath("$[0].temperature").value(15.0))
                .andExpect(jsonPath("$[0].gatewayTime").isNotEmpty())
                .andExpect(jsonPath("$[1].zoneId").value(endZone.getId()))
                .andExpect(jsonPath("$[1].temperature").value(30.0));
    }

    private ResultActions assign(Long zoneId, String devEUI) throws Exception {
        return mvc.perform(put("/api/v1/nodes/" + devEUI + "/zone").with(user("admin").roles("ADMIN"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"zoneId\":" + zoneId + "}"));
    }

    private void send(String fields) throws Exception {
        sendFrom(DEV_EUI, fields).andExpect(status().isOk());
    }

    private ResultActions sendFrom(String devEUI, String fields) throws Exception {
        return mvc.perform(post("/api/v1/measurements")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"devEUI\":\"" + devEUI + "\"," + fields + ",\"gatewayTime\":\"" + Instant.now() + "\"}"));
    }

    private void rule(Parameter parameter, Double min, Double max) {
        ControlRule rule = new ControlRule();
        rule.setZone(startZone);
        rule.setParameter(parameter);
        rule.setLevel(Level.CRITICAL);
        rule.setMinValue(min);
        rule.setMaxValue(max);
        rules.save(rule);
    }

    private void lastNotified(Duration ago) {
        ControlRule rule = rules.findAll().getFirst();
        rule.setLastNotifiedAt(Instant.now().minus(ago));
        rules.save(rule);
    }

    private void measurement(Zone zone, Instant time, double temperature) {
        Measurement m = new Measurement();
        m.setDevEUI(DEV_EUI);
        m.setZone(zone);
        m.setBuilding(building);
        m.setFactory(building.getFactory());
        m.setTimestamp(time);
        m.setTemperature(temperature);
        measurements.save(m);
    }
}
