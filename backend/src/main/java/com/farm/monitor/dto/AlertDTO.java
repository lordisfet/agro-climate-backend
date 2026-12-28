package com.farm.monitor.dto;

import java.time.Instant;
import java.util.List;

import com.farm.monitor.entities.Alert;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.enums.Level;
import com.farm.monitor.enums.Parameter;

public record AlertDTO(
    Long id,
    Instant createdAt,
    String devEUI,
    Long zoneId,
    String zoneName,
    Double temperature,
    Double humidity,
    List<Violation> violations
) {
    public record Violation(Parameter parameter, Level level) {}

    public AlertDTO(Alert alert, Measurement measurement) {
        this(
            alert.getId(),
            alert.getCreatedAt(),
            measurement.getDevEUI(),
            measurement.getZone().getId(),
            measurement.getZone().getName(),
            measurement.getTemperature(),
            measurement.getHumidity(),
            alert.getViolatedRules().stream()
                .map(rule -> new Violation(rule.getParameter(), rule.getLevel()))
                .toList()
        );
    }
}
