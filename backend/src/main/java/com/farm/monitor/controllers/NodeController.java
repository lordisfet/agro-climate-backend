package com.farm.monitor.controllers;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.farm.monitor.dto.AssignZoneDTO;
import com.farm.monitor.dto.NodeDTO;
import com.farm.monitor.services.NodeService;

import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/nodes")
@RequiredArgsConstructor
public class NodeController {
    private final NodeService nodeService;

    @GetMapping
    public ResponseEntity<List<NodeDTO>> getNodes() {
        List<NodeDTO> nodes = nodeService.getAllNodes();
        return ResponseEntity.ok(nodes);
    }

    /** Датчик теперь стоит в этой зоне (или снят, если zoneId = null). Только ADMIN, см. SecurityConfig. */
    @PutMapping("/{devEUI}/zone")
    public NodeDTO assignToZone(@PathVariable String devEUI, @RequestBody AssignZoneDTO request) {
        return nodeService.assignToZone(devEUI, request.zoneId());
    }
}
