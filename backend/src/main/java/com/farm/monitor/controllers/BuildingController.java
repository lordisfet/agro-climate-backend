package com.farm.monitor.controllers;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.farm.monitor.dto.AlertDTO;
import com.farm.monitor.dto.BuildingOverviewDTO;
import com.farm.monitor.services.BuildingService;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/buildings")
@RequiredArgsConstructor
public class BuildingController {
    private final BuildingService buildingService;

    @GetMapping
    public List<BuildingOverviewDTO> getOverview() {
        return buildingService.getOverview();
    }

    @GetMapping("/{buildingId}/alerts")
    public List<AlertDTO> getLatestAlerts(
            @PathVariable Long buildingId,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return buildingService.getLatestAlerts(buildingId, limit);
    }
}
