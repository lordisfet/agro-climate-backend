package com.farm.monitor.services;

import com.farm.monitor.dto.FactoryDTO;
import com.farm.monitor.dto.BuildingDTO;
import com.farm.monitor.dto.ZoneDTO;
import com.farm.monitor.repositories.FactoryRepository;
import com.farm.monitor.repositories.BuildingRepository;
import com.farm.monitor.repositories.ZoneRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class LocationService {
    private final FactoryRepository factoryRepository;
    private final BuildingRepository buildingRepository;
    private final ZoneRepository zoneRepository;

    public List<FactoryDTO> getAllFactories() {
        return factoryRepository.findAll().stream()
                .map(FactoryDTO::new)
                .collect(Collectors.toList());
    }

    public List<BuildingDTO> getBuildingsByFactoryId(Long factoryId) {
        return buildingRepository.findByFactoryId(factoryId).stream()
                .map(BuildingDTO::new)
                .collect(Collectors.toList());
    }

    public List<ZoneDTO> getZonesByBuildingId(Long buildingId) {
        return zoneRepository.findByBuildingId(buildingId).stream()
                .map(ZoneDTO::new)
                .collect(Collectors.toList());
    }
}
