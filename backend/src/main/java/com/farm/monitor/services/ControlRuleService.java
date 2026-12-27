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
        String devEUI = measurement.getNode().getDevEUI();

        violatedControlRules.addAll(isViolatedRule(Parameter.BATTERY_LEVEL, measurement.getBatteryLevel(), devEUI));
        violatedControlRules.addAll(isViolatedRule(Parameter.TEMPERATURE, measurement.getTemperature(), devEUI));
        violatedControlRules.addAll(isViolatedRule(Parameter.HUMIDITY, measurement.getHumidity(), devEUI));
        violatedControlRules.addAll(isViolatedRule(Parameter.CO2_LEVEL, measurement.getCo2Level(), devEUI));

        alertService.createAlert(measurement, violatedControlRules);
    }

    private List<ControlRule> isViolatedRule(Parameter parameter, Double value ,String devEUI) {
        // Датчик не прислал этот параметр: проверять нечего
        if (value == null) {
            return List.of();
        }

        List<ControlRule> controlRules = controlRuleRepository.findByParameterAndNode_DevEUIAndIsActive(parameter, devEUI, true); 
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
