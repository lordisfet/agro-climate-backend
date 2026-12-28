package com.farm.monitor.dto;

import com.farm.monitor.entities.Building;

public record BuildingDTO(
    Long id,
    String name,
    Long factoryId
) {
    public BuildingDTO(Building building) {
        this(
            building.getId(),
            building.getName(),
            building.getFactory() != null ? building.getFactory().getId() : null
        );
    }
}
