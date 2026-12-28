package com.farm.monitor.controllers;

import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.farm.monitor.dto.MeasurementDTO;
import com.farm.monitor.services.MeasurementService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/measurements")
@RequiredArgsConstructor
public class MeasurementController {
    private final MeasurementService measurementService;
    private static final Logger logger = LoggerFactory.getLogger(MeasurementController.class);

    @GetMapping
    public ResponseEntity<List<MeasurementDTO>> getMeasurements() {
        List<MeasurementDTO> measurements = measurementService.getAllMeasurements();
        return ResponseEntity.ok(measurements);
    }

    @GetMapping("/building/{buildingId}")
    public ResponseEntity<List<MeasurementDTO>> getMeasurementsByBuildingId(
        @PathVariable("buildingId") 
        Long buildingId,

        @RequestParam(value = "startDate", required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) 
        Instant startDate,

        @RequestParam(value = "endDate", required = false)
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) 
        Instant endDate
    ) {

        List<MeasurementDTO> measurements;
        if (startDate != null || endDate != null) {
            Instant actualStart = (startDate != null) ? startDate : Instant.EPOCH;
            Instant actualEnd = (endDate != null) ? endDate : Instant.now();

            if (actualStart.isAfter(actualEnd)) {
                return ResponseEntity.badRequest().build();
            }

            measurements = measurementService.getMeasurementsByBuildingIdAndDateRange(buildingId, actualStart, actualEnd);
        }
        else {
            measurements = measurementService.getMeasurementsByBuildingId(buildingId);
        }

        return ResponseEntity.ok(measurements);
    }

    @PostMapping
    public ResponseEntity<Void> receiveMeasurement(@Valid @RequestBody MeasurementDTO measurementDTO) {
        logger.info("Received measurement: {}", measurementDTO);
        try {
            measurementService.createMeasurement(measurementDTO);
            return ResponseEntity.ok().build();
        } catch (IllegalArgumentException e) {
            logger.error("Error processing measurement: {}", e.getMessage());
            return ResponseEntity.badRequest().build();
        }
    }
}
