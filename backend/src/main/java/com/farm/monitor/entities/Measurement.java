package com.farm.monitor.entities;

import java.time.Instant;

import com.farm.monitor.dto.MeasurementDTO;
import com.farm.monitor.enums.Parameter;

import jakarta.persistence.Index;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.CheckConstraint;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "measurements", 
    indexes = {
        @Index(name = "idx_measurements_factory_id", columnList = "factory_id, timestamp DESC"),
        @Index(name = "idx_measurements_building_id", columnList = "building_id, timestamp DESC"),
        @Index(name = "idx_measurements_zone_id", columnList = "zone_id, timestamp DESC")
    }, 
    check = @CheckConstraint(name = "valid_measurement", constraint = 
        "temperature IS NOT NULL OR humidity IS NOT NULL"))
@Getter
@Setter
@NoArgsConstructor
public class Measurement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false, unique = true)
    private Long id; 

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "zone_id", nullable = false, foreignKey = @ForeignKey(name = "fk_measurements_zone_id"))
    private Zone zone;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "building_id", nullable = false, foreignKey = @ForeignKey(name = "fk_measurements_building_id"))
    private Building building;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "factory_id", nullable = false, foreignKey = @ForeignKey(name = "fk_measurements_factory_id"))
    private Factory factory;

    // Кто измерил: только запись для справки, без связи с датчиком. Измерение принадлежит зоне
    @Column(name = "dev_eui", nullable = true)
    private String devEUI;

    // Заряд датчика на момент проверки порогов; в измерениях не хранится
    @Transient
    private Double batteryLevel;

    @Column(name = "temperature", nullable = true, check = 
    @CheckConstraint(name = "temperature_check", constraint = "temperature >= -273.15"))
    private Double temperature;
    
    @Column(name = "humidity", nullable = true, check = 
    @CheckConstraint(name = "humidity_check", constraint = "humidity >= 0 AND humidity <= 100"))
    private Double humidity;

    @Column(name = "timestamp", nullable = false)
    private Instant timestamp;

    public Measurement(MeasurementDTO dto, Node node, Zone zone) {
        this.devEUI = node.getDevEUI();
        this.batteryLevel = node.getBatteryLevel();
        this.zone = zone;
        this.building = zone != null ? zone.getBuilding() : null;
        this.factory = this.building != null ? this.building.getFactory() : null;
        this.temperature = dto.getTemperature();
        this.humidity = dto.getHumidity();
        this.timestamp = dto.getGatewayTime();
    }

    public Measurement(Measurement other) {
        this.id = null;
        this.devEUI = other.devEUI;
        this.zone = other.zone;
        this.building = other.building;
        this.factory = other.factory;
        this.temperature = other.temperature;
        this.humidity = other.humidity;
        this.timestamp = other.timestamp;
    }

    public Double getValueForParameter(Parameter parameter) {
        switch (parameter) {
            case BATTERY_LEVEL:
                return batteryLevel;
            case TEMPERATURE:
                return temperature;
            case HUMIDITY:
                return humidity;
            default:
                return null;
        }
    }
}
