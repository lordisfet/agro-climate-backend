package com.farm.monitor.services;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.farm.monitor.dto.AlertDTO;
import com.farm.monitor.dto.BuildingOverviewDTO;
import com.farm.monitor.dto.BuildingOverviewDTO.RuleState;
import com.farm.monitor.dto.BuildingOverviewDTO.SensorState;
import com.farm.monitor.dto.BuildingOverviewDTO.ZoneState;
import com.farm.monitor.entities.ControlRule;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.entities.Node;
import com.farm.monitor.entities.Zone;
import com.farm.monitor.repositories.AlertRepository;
import com.farm.monitor.repositories.BuildingRepository;
import com.farm.monitor.repositories.ControlRuleRepository;
import com.farm.monitor.repositories.MeasurementRepository;
import com.farm.monitor.repositories.NodeRepository;
import com.farm.monitor.repositories.ZoneRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BuildingService {
    private static final int MAX_ALERTS = 200;

    private final BuildingRepository buildingRepository;
    private final ZoneRepository zoneRepository;
    private final NodeRepository nodeRepository;
    private final ControlRuleRepository controlRuleRepository;
    private final MeasurementRepository measurementRepository;
    private final AlertRepository alertRepository;

    public List<BuildingOverviewDTO> getOverview() {
        Map<Long, List<ControlRule>> rulesByZone = controlRuleRepository.findByIsActiveTrue().stream()
                .collect(Collectors.groupingBy(rule -> rule.getZone().getId()));
        Map<Long, List<Node>> sensorsByZone = nodeRepository.findAllWithHierarchy().stream()
                .sorted(Comparator.comparing(Node::getId))
                .collect(Collectors.groupingBy(node -> node.getZone().getId()));
        Map<Long, List<ZoneState>> zonesByBuilding = zoneRepository.findAll().stream()
                .sorted(Comparator.comparing(Zone::getPosition, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Zone::getId))
                .collect(Collectors.groupingBy(
                        zone -> zone.getBuilding().getId(),
                        Collectors.mapping(
                                zone -> zoneState(zone, sensorsByZone.getOrDefault(zone.getId(), List.of()),
                                        rulesByZone.getOrDefault(zone.getId(), List.of())),
                                Collectors.toList())));

        return buildingRepository.findAllWithFactory().stream()
                .map(building -> new BuildingOverviewDTO(
                        building.getId(),
                        building.getName(),
                        building.getFactory().getId(),
                        building.getFactory().getName(),
                        zonesByBuilding.getOrDefault(building.getId(), List.of())))
                .toList();
    }

    public List<AlertDTO> getLatestAlerts(Long buildingId, int limit) {
        return alertRepository.findLatestByBuilding(buildingId, Limit.of(Math.clamp(limit, 1, MAX_ALERTS))).stream()
                .map(alert -> new AlertDTO(alert, alert.getMeasurement()))
                .toList();
    }

    private ZoneState zoneState(Zone zone, List<Node> sensors, List<ControlRule> rules) {
        // Датчик может прислать только один параметр, поэтому последние значения ищем отдельно
        var temperature = measurementRepository.findFirstByZoneIdAndTemperatureNotNullOrderByTimestampDesc(zone.getId());
        var humidity = measurementRepository.findFirstByZoneIdAndHumidityNotNullOrderByTimestampDesc(zone.getId());

        return new ZoneState(
                zone.getId(),
                zone.getName(),
                zone.getPosition(),
                temperature.map(Measurement::getTemperature).orElse(null),
                humidity.map(Measurement::getHumidity).orElse(null),
                Stream.concat(temperature.stream(), humidity.stream())
                        .map(Measurement::getTimestamp)
                        .max(Comparator.naturalOrder())
                        .orElse(null),
                rules.stream()
                        .map(rule -> new RuleState(rule.getParameter(), rule.getLevel(), rule.getMinValue(),
                                rule.getMaxValue(), rule.getLastNotifiedAt() != null))
                        .toList(),
                sensors.stream()
                        .map(sensor -> new SensorState(sensor.getDevEUI(), sensor.getBatteryLevel(), sensor.getLastUpdate()))
                        .toList());
    }
}
