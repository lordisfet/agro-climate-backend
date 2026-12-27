package com.farm.monitor.dto;

import com.farm.monitor.entities.Zone;

public record ZoneDTO(
    Long id,
    String name,
    Long buildingId
) {
    public ZoneDTO(Zone zone) {
        this(
            zone.getId(),
            zone.getName(),
            zone.getBuilding() != null ? zone.getBuilding().getId() : null
        );
    }
}
