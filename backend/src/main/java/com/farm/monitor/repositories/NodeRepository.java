package com.farm.monitor.repositories;

import java.util.Optional;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.farm.monitor.entities.Node;

import org.springframework.data.jpa.repository.Query;

@Repository
public interface NodeRepository extends JpaRepository<Node, Long> {
    @EntityGraph(attributePaths = "zone.building.factory")
    Optional<Node> findByDevEUI(String devEUI);
    boolean existsByDevEUI(String devEUI);

    @Query("SELECT n FROM Node n JOIN FETCH n.zone z JOIN FETCH z.building b JOIN FETCH b.factory")
    java.util.List<Node> findAllWithHierarchy();
}
