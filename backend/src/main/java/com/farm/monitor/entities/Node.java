package com.farm.monitor.entities;

import java.time.Instant;

import com.farm.monitor.enums.Status;

import jakarta.persistence.ManyToOne;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.CheckConstraint;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "nodes")
@Getter
@Setter
@NoArgsConstructor
public class Node {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "id", nullable = false, unique = true)
    private Long id;

    @Column(name = "dev_eui", nullable = false, unique = true, check = 
    @CheckConstraint(name = "dev_eui_check", constraint = "dev_eui ~ '^[0-9A-Fa-f]{16}$'"))
    private String devEUI;

    @Column(name = "status", nullable = true)
    @Enumerated(EnumType.STRING)
    private Status status;

    // Где датчик стоит сейчас; null, если снят. В одной зоне может быть несколько датчиков для подстраховки
    @ManyToOne(fetch = jakarta.persistence.FetchType.LAZY)
    @jakarta.persistence.JoinColumn(name = "zone_id", nullable = true, foreignKey = @jakarta.persistence.ForeignKey(name = "fk_nodes_zone_id"))
    private Zone zone;

    @Column(name = "last_update", nullable = true)
    private Instant lastUpdate;

    // Последний известный заряд; история не хранится
    @Column(name = "battery_level", nullable = true, check = 
    @CheckConstraint(name = "node_battery_level_check", constraint = "battery_level >= 0 AND battery_level <= 100"))
    private Double batteryLevel;
}
