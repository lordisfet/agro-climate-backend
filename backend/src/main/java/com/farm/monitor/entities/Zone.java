package com.farm.monitor.entities;

import com.farm.monitor.enums.SensorPosition;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "zones")
@Getter
@Setter
@NoArgsConstructor
public class Zone {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    // Место в корпусе; null, если зона не привязана к началу, середине или концу
    @Enumerated(EnumType.STRING)
    @Column(name = "sensor_position", nullable = true)
    private SensorPosition position;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "building_id", nullable = false, foreignKey = @ForeignKey(name = "fk_zone_building"))
    private Building building;

    public Zone(String name, Building building) {
        this.name = name;
        this.building = building;
    }

    public Zone(String name, SensorPosition position, Building building) {
        this(name, building);
        this.position = position;
    }
}
