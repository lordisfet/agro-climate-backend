package com.farm.monitor.dto;

import java.time.Instant;

import com.farm.monitor.entities.Node;
import com.farm.monitor.enums.Status;

public record NodeDTO(
    String devEUI,
    Status status,
    Long zoneId,
    String zoneName,
    Instant lastUpdate,
    Double batteryLevel
) 
{
    public NodeDTO(Node node) {
        this(
            node.getDevEUI(), 
            node.getStatus(), 
            node.getZone() != null ? node.getZone().getId() : null,
            node.getZone() != null ? node.getZone().getName() : "Без зони", 
            node.getLastUpdate(),
            node.getBatteryLevel()
        );
    }
}