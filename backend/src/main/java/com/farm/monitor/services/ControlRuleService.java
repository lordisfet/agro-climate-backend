package com.farm.monitor.services;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Service;

import com.farm.monitor.entities.ControlRule;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.enums.Parameter;
import com.farm.monitor.repositories.ControlRuleRepository;

import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
@Transactional
public class ControlRuleService {
    private final ControlRuleRepository controlRuleRepository;
    private final AlertService alertService;

    public void checkMeasurement(Measurement measurement) {
        List<ControlRule> violatedControlRules = new ArrayList<>();
        Long zoneId = measurement.getZone().getId();

        violatedControlRules.addAll(isViolatedRule(Parameter.BATTERY_LEVEL, measurement.getBatteryLevel(), zoneId));
        violatedControlRules.addAll(isViolatedRule(Parameter.TEMPERATURE, measurement.getTemperature(), zoneId));
        violatedControlRules.addAll(isViolatedRule(Parameter.HUMIDITY, measurement.getHumidity(), zoneId));

        alertService.createAlert(measurement, violatedControlRules);
    }

    private List<ControlRule> isViolatedRule(Parameter parameter, Double value, Long zoneId) {
        // Датчик не прислал этот параметр: проверять нечего
        if (value == null) {
            return List.of();
        }

        List<ControlRule> controlRules = controlRuleRepository.findByParameterAndZoneIdAndIsActive(parameter, zoneId, true); 
        List<ControlRule> violatedRules = new ArrayList<>();

        for (ControlRule controlRule : controlRules) {
            // У правила может быть задана только одна граница
            boolean aboveMax = controlRule.getMaxValue() != null && value > controlRule.getMaxValue();
            boolean belowMin = controlRule.getMinValue() != null && value < controlRule.getMinValue();

            if (aboveMax || belowMin) {
                violatedRules.add(controlRule);
            } else {
                // Вернулся в норму: о следующем нарушении сообщим сразу
                controlRule.setLastNotifiedAt(null);
            }
        }

        return violatedRules;
    }
}
