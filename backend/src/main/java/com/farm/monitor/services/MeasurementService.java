package com.farm.monitor.services;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import com.farm.monitor.dto.MeasurementDTO;
import com.farm.monitor.dto.projections.MeasurementAggregation;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.repositories.MeasurementRepository;
import com.farm.monitor.repositories.NodeRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class MeasurementService {
    private static final Logger logger = LoggerFactory.getLogger(MeasurementService.class);

    private final MeasurementRepository measurementRepository;
    private final NodeRepository nodeRepository;
    private final ControlRuleService controlRuleService;
    private final TransactionTemplate transactionTemplate;

    public List<MeasurementDTO> getAllMeasurements() {
        List<Measurement> measurements = measurementRepository.findAll();
        return measurements.stream().map(MeasurementDTO::new).toList();
    }

    public List<MeasurementDTO> getMeasurementsByBuildingId(Long buildingId) {
        List<Measurement> measurements = measurementRepository.findByBuildingId(buildingId);
        return measurements.stream().map(MeasurementDTO::new).toList();
    }

    public List<MeasurementDTO> getMeasurementsByBuildingIdAndDateRange(Long buildingId, Instant startDate, Instant endDate) {
        List<MeasurementAggregation> aggData;
        
        long daysBetween = Duration.between(startDate, endDate).toDays();

        if (daysBetween > 32) {
            aggData = measurementRepository.findAggregatedByDay(buildingId, startDate, endDate);
            return aggData.stream()
                    .map(agg -> new MeasurementDTO(null, agg)) 
                    .toList();

        } else if (daysBetween > 2) {
            aggData = measurementRepository.findAggregatedByHour(buildingId, startDate, endDate);
            return aggData.stream()
                    .map(agg -> new MeasurementDTO(null, agg))
                    .toList();

        } else {
            List<Measurement> rawData = measurementRepository.findByBuildingIdAndTimestampBetweenOrderByTimestampAsc(buildingId, startDate, endDate);
            return rawData.stream()
                    .map(MeasurementDTO::new)
                    .toList();
        }
    }

    /**
     * Измерение сохраняется в своей транзакции, правила проверяются после её завершения:
     * сбой в алертах не должен стирать показания датчика.
     * Если пришёл только заряд батареи, обновляется датчик, а измерение не создаётся.
     */
    public void createMeasurement(MeasurementDTO measurementDTO) {
        Measurement measurement = transactionTemplate.execute(status -> saveMeasurement(measurementDTO));
        if (measurement == null) {
            return;
        }

        try {
            controlRuleService.checkMeasurement(measurement);
        } catch (RuntimeException e) {
            logger.error("Measurement {} saved, but alert processing failed", measurement.getId(), e);
        }
    }

    private Measurement saveMeasurement(MeasurementDTO measurementDTO) {
        var node = nodeRepository.findByDevEUI(measurementDTO.getDevEUI().toUpperCase()).orElseThrow(() -> new IllegalArgumentException("Node not found for DevEUI: " + measurementDTO.getDevEUI()));

        if (node.getZone() == null) {
            throw new IllegalStateException("Node " + node.getDevEUI() + " has no assigned zone. Cannot save measurement.");
        }

        node.setLastUpdate(measurementDTO.getGatewayTime());
        if (measurementDTO.getBatteryLevel() != null) {
            node.setBatteryLevel(measurementDTO.getBatteryLevel());
        }
        if (measurementDTO.getTemperature() == null && measurementDTO.getHumidity() == null) {
            return null;
        }

        var measurement = new Measurement(measurementDTO, node, node.getZone());
        return measurementRepository.save(measurement);
    } 
}
