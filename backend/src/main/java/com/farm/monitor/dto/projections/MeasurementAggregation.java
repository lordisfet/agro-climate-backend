package com.farm.monitor.dto.projections;

import java.time.Instant;

public interface MeasurementAggregation {
    Long getZoneId();
    Instant getTimestamp();
    Double getTemperature();
    Double getHumidity();
}
