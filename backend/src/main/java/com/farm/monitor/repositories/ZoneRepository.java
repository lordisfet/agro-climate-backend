package com.farm.monitor.repositories;

import com.farm.monitor.entities.Zone;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

import org.springframework.data.jpa.repository.Query;

@Repository
public interface ZoneRepository extends JpaRepository<Zone, Long> {
    List<Zone> findByBuildingId(Long buildingId);
    
    @Query("SELECT z FROM Zone z JOIN FETCH z.building b JOIN FETCH b.factory WHERE z.id = :id")
    Zone findByIdWithHierarchy(@org.springframework.data.repository.query.Param("id") Long id);
}
