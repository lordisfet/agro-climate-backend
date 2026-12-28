package com.farm.monitor.repositories;

import com.farm.monitor.entities.Building;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface BuildingRepository extends JpaRepository<Building, Long> {
    List<Building> findByFactoryId(Long factoryId);

    @Query("SELECT b FROM Building b JOIN FETCH b.factory f ORDER BY f.id, b.id")
    List<Building> findAllWithFactory();
}
