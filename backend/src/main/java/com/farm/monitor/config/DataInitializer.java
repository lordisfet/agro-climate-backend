package com.farm.monitor.config;

import com.farm.monitor.entities.ControlRule;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.entities.Node;
import com.farm.monitor.entities.User;
import com.farm.monitor.entities.Factory;
import com.farm.monitor.entities.Building;
import com.farm.monitor.entities.Zone;
import com.farm.monitor.enums.Level;
import com.farm.monitor.enums.Parameter;
import com.farm.monitor.enums.Role;
import com.farm.monitor.enums.SensorPosition;
import com.farm.monitor.enums.Status;
import com.farm.monitor.repositories.ControlRuleRepository;
import com.farm.monitor.repositories.MeasurementRepository;
import com.farm.monitor.repositories.NodeRepository;
import com.farm.monitor.repositories.UserRepository;
import com.farm.monitor.repositories.FactoryRepository;
import com.farm.monitor.repositories.BuildingRepository;
import com.farm.monitor.repositories.ZoneRepository;

import lombok.RequiredArgsConstructor;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

@Component
@RequiredArgsConstructor
@Profile("dev")
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final ControlRuleRepository controlRuleRepository;
    private final NodeRepository nodeRepository;
    private final MeasurementRepository measurementRepository;
    
    private final FactoryRepository factoryRepository;
    private final BuildingRepository buildingRepository;
    private final ZoneRepository zoneRepository;

    private final PasswordEncoder passwordEncoder;
    /** false: только пользователи, корпуса, зоны и пороги; датчики и измерения добавит симулятор шлюза. */
    @Value("${demo.measurements}")
    private boolean generateMeasurements;
    private final static Logger logger = LoggerFactory.getLogger(DataInitializer.class);

    @Override
    public void run(String... args) throws Exception {
        if (userRepository.findByUsername("lordisfet").isEmpty()) {
            User admin = new User();
            admin.setPasswordHash(passwordEncoder.encode("1212")); 
            admin.setRole(Role.ADMIN);
            admin.setName("Max");
            admin.setSecondName("Savchenko");
            admin.setUsername("lordisfet");
            admin.setTelegramChatId("Lord_Isfet");
            admin.setPhone("+380991234567");
            admin.setActive(true);
            admin.setCreatedAt(Instant.now());
            userRepository.save(admin);
            logger.info("Admin user created: username='lordisfet'");
        }

        if (userRepository.findByUsername("analyst").isEmpty()) {
            User analyst = new User();
            analyst.setPasswordHash(passwordEncoder.encode("1212")); 
            analyst.setRole(Role.ANALIST);
            analyst.setName("Analyst");
            analyst.setSecondName("Smith");
            analyst.setUsername("analyst");
            analyst.setTelegramChatId("Analyst_Smith");
            analyst.setPhone("+380997654321");
            analyst.setActive(true);
            analyst.setCreatedAt(Instant.now());
            userRepository.save(analyst);
            logger.info("Analyst user created: username='analyst'");
        }

        List<Factory> factories = factoryRepository.findAll();
        List<Zone> zones = new ArrayList<>();
        if (factories.isEmpty()) {
            logger.info("Generating 4 factories with 2 buildings each (3 tables approach)...");
            for (int f = 1; f <= 4; f++) {
                Factory factory = factoryRepository.save(new Factory("Птахофабрика " + f));
                factories.add(factory);
                for (int b = 1; b <= 2; b++) {
                    Building building = buildingRepository.save(new Building("Корпус " + b, factory));
                    zones.add(zoneRepository.save(new Zone("Початок", SensorPosition.START, building)));
                    zones.add(zoneRepository.save(new Zone("Середина", SensorPosition.MIDDLE, building)));
                    zones.add(zoneRepository.save(new Zone("Кінець", SensorPosition.END, building)));
                }
            }
        } else {
            zones = zoneRepository.findAll();
        }

        createRules(zones);
        if (!generateMeasurements) {
            logger.info("demo.measurements=false: sensors and measurements are not generated");
            return;
        }

        List<Node> nodes = nodeRepository.findAll();
        if (nodes.isEmpty()) {
            logger.info("Generating nodes for all zones...");
            int euiCounter = 1;
            for (Zone z : zones) {
                Node node = new Node();
                node.setDevEUI(String.format("%016X", euiCounter++));
                node.setZone(z);
                node.setStatus(Status.TURN_ON);
                node.setLastUpdate(Instant.now());
                nodeRepository.save(node);
            }
            nodes = nodeRepository.findAllWithHierarchy();
        } else {
            nodes = nodeRepository.findAllWithHierarchy();
        }

        Instant now = Instant.now();
        Instant startTime = now.minus(547, ChronoUnit.DAYS);
        Random rand = new Random();

        for (Node node : nodes) {
            boolean exists = measurementRepository.existsByZoneId(node.getZone().getId());
            if (exists) {
                logger.info("Node {} already has data. Skipping.", node.getDevEUI());
                continue;
            }

            logger.info("Generating 1.5 years of data (30 min step) for node: {}", node.getDevEUI());

            Zone fullZone = zoneRepository.findByIdWithHierarchy(node.getZone().getId());

            List<Measurement> batch = new ArrayList<>();
            int batchSize = 5000;

            for (Instant time = startTime; time.isBefore(now); time = time.plus(30, ChronoUnit.MINUTES)) {
                Measurement m = new Measurement();
                m.setDevEUI(node.getDevEUI());
                m.setZone(fullZone);
                m.setBuilding(fullZone.getBuilding());
                m.setFactory(fullZone.getBuilding().getFactory());
                m.setTimestamp(time);

                long millis = time.toEpochMilli();
                double seasonalOffset = Math.sin(millis / 31536000000.0 * 2 * Math.PI) * 15;
                double dailyOffset = Math.sin(millis / 86400000.0 * 2 * Math.PI) * 4;

                m.setTemperature(12.0 + seasonalOffset + dailyOffset + (rand.nextDouble() - 0.5));
                m.setHumidity(60.0 + (rand.nextDouble() * 20 - 10));

                batch.add(m);

                if (batch.size() >= batchSize) {
                    measurementRepository.saveAll(batch);
                    batch.clear();
                }
            }

            if (!batch.isEmpty()) {
                measurementRepository.saveAll(batch);
                batch.clear();
            }
        }
    }

    private void createRules(List<Zone> zones) {
        if (controlRuleRepository.findAll().isEmpty() && !zones.isEmpty()) {
            Zone firstZone = zones.get(0);
            
            ControlRule temperatureRule = new ControlRule();
            temperatureRule.setZone(firstZone);
            temperatureRule.setParameter(Parameter.TEMPERATURE);
            temperatureRule.setLevel(Level.CRITICAL);
            temperatureRule.setMinValue(18.);
            temperatureRule.setMaxValue(22.);
            temperatureRule.setActive(true);

            ControlRule humidityRule = new ControlRule();
            humidityRule.setZone(firstZone);
            humidityRule.setParameter(Parameter.HUMIDITY);
            humidityRule.setLevel(Level.CRITICAL);
            humidityRule.setMinValue(50.);
            humidityRule.setMaxValue(65.);
            humidityRule.setActive(true);

            controlRuleRepository.save(temperatureRule);
            controlRuleRepository.save(humidityRule);
        }
    }
}
