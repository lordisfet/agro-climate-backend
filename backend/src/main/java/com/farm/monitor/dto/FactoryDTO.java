package com.farm.monitor.dto;

import com.farm.monitor.entities.Factory;

public record FactoryDTO(
    Long id,
    String name
) {
    public FactoryDTO(Factory factory) {
        this(
            factory.getId(),
            factory.getName()
        );
    }
}
