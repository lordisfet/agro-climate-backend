package com.farm.monitor.controllers;

import com.farm.monitor.dto.FactoryDTO;
import com.farm.monitor.dto.BuildingDTO;
import com.farm.monitor.dto.ZoneDTO;
import com.farm.monitor.services.LocationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/locations")
@RequiredArgsConstructor
public class LocationController {
    private final LocationService locationService;

    @GetMapping("/factories")
    public ResponseEntity<List<FactoryDTO>> getAllFactories() {
        return ResponseEntity.ok(locationService.getAllFactories());
    }

    @GetMapping("/factories/{factoryId}/buildings")
    public ResponseEntity<List<BuildingDTO>> getBuildingsByFactoryId(@PathVariable Long factoryId) {
        return ResponseEntity.ok(locationService.getBuildingsByFactoryId(factoryId));
    }

    @GetMapping("/buildings/{buildingId}/zones")
    public ResponseEntity<List<ZoneDTO>> getZonesByBuildingId(@PathVariable Long buildingId) {
        return ResponseEntity.ok(locationService.getZonesByBuildingId(buildingId));
    }
}
