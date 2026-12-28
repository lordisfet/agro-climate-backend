package com.farm.monitor.repositories;

import java.util.List;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.farm.monitor.entities.Alert;

@Repository
public interface AlertRepository extends JpaRepository<Alert, Long>{
    @Query("SELECT a FROM Alert a JOIN FETCH a.measurement m JOIN FETCH m.zone " +
            "WHERE m.building.id = :buildingId ORDER BY a.createdAt DESC, a.id DESC")
    List<Alert> findLatestByBuilding(@Param("buildingId") Long buildingId, Limit limit);
}
