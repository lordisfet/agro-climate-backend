package com.farm.monitor.dto;

import java.time.Instant;

import com.farm.monitor.dto.projections.MeasurementAggregation;
import com.farm.monitor.entities.Measurement;
import com.fasterxml.jackson.annotation.JsonProperty;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
public class MeasurementDTO {
    private static final long batteryMin = 0L;
    private static final long batteryMax = 100L;
    private static final long temperatureMin = -100L;
    private static final long temperatureMax = 100L;
    private static final long humidityMin = 0L;
    private static final long humidityMax = 100L;

    @NotBlank
    @JsonProperty("devEUI")
    private String devEUI;

    // Только на вход: последний заряд хранится у датчика и отдаётся в /api/v1/nodes
    @JsonProperty(value = "battery", access = JsonProperty.Access.WRITE_ONLY)
    @Min(value = batteryMin)
    @Max(value = batteryMax)
    private Double batteryLevel;

    @JsonProperty("temperature")
    @Min(value = temperatureMin)
    @Max(value = temperatureMax)
    private Double temperature;

    @JsonProperty("humidity")
    @Min(value = humidityMin)
    @Max(value = humidityMax)
    private Double humidity;

    @NotNull
    @JsonProperty("gatewayTime")
    private Instant gatewayTime;

    @JsonProperty("zoneId")
    private Long zoneId;

    @AssertTrue(message = "At least one of the measurement fields (battery, temperature, humidity) must be provided")
    private boolean isPayloadValid() {
        return batteryLevel != null || temperature != null || humidity != null; 
    }   
    
    public MeasurementDTO(Measurement measurement) {
        this.devEUI = measurement.getNode() != null ? measurement.getNode().getDevEUI() : null;
        this.zoneId = measurement.getZone() != null ? measurement.getZone().getId() : null;
        this.temperature = measurement.getTemperature();
        this.humidity = measurement.getHumidity();
        this.gatewayTime = measurement.getTimestamp();
    }

    public MeasurementDTO(String devEUI, MeasurementAggregation agg) {
        this.devEUI = devEUI;
        this.zoneId = agg.getZoneId();
        this.gatewayTime = agg.getTimestamp();
        
        this.temperature = agg.getTemperature() != null ? Math.round(agg.getTemperature() * 100.0) / 100.0 : null;
        this.humidity = agg.getHumidity() != null ? Math.round(agg.getHumidity() * 100.0) / 100.0 : null;
    }
}
