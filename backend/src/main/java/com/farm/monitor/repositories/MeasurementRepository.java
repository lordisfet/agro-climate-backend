package com.farm.monitor.repositories;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.farm.monitor.dto.projections.MeasurementAggregation;
import com.farm.monitor.entities.Measurement;
import java.time.Instant;

@Repository
public interface MeasurementRepository extends JpaRepository<Measurement, Long> {
    boolean existsByNode_DevEUI(String devEUI);

    List<Measurement> findByBuildingId(Long buildingId);
    
    List<Measurement> findByBuildingIdAndTimestampBetweenOrderByTimestampAsc(Long buildingId, Instant startDate, Instant endDate);

    @Query("SELECT " +
            "m.zone.id AS zoneId, " +
            "truncate(m.timestamp, hour) AS timestamp, " +
            "AVG(m.temperature) AS temperature, " +
            "AVG(m.humidity) AS humidity " +
            "FROM Measurement m " +
            "WHERE m.building.id = :buildingId AND m.timestamp BETWEEN :startDate AND :endDate " +
            "GROUP BY m.zone.id, truncate(m.timestamp, hour) " +
            "ORDER BY truncate(m.timestamp, hour), m.zone.id")
    List<MeasurementAggregation> findAggregatedByHour(
            @Param("buildingId") Long buildingId, 
            @Param("startDate") Instant startDate, 
            @Param("endDate") Instant endDate);

    @Query("SELECT " +
            "m.zone.id AS zoneId, " +
            "truncate(m.timestamp, day) AS timestamp, " +
            "AVG(m.temperature) AS temperature, " +
            "AVG(m.humidity) AS humidity " +
            "FROM Measurement m " +
            "WHERE m.building.id = :buildingId AND m.timestamp BETWEEN :startDate AND :endDate " +
            "GROUP BY m.zone.id, truncate(m.timestamp, day) " +
            "ORDER BY truncate(m.timestamp, day), m.zone.id")
    List<MeasurementAggregation> findAggregatedByDay(
            @Param("buildingId") Long buildingId, 
            @Param("startDate") Instant startDate, 
            @Param("endDate") Instant endDate);
}
