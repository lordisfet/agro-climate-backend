package com.farm.monitor.services;

import java.util.Comparator;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.farm.monitor.dto.NodeDTO;
import com.farm.monitor.entities.Node;
import com.farm.monitor.entities.Zone;
import com.farm.monitor.enums.Status;
import com.farm.monitor.repositories.NodeRepository;
import com.farm.monitor.repositories.ZoneRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class NodeService {
    private final NodeRepository nodeRepository;
    private final ZoneRepository zoneRepository;

    public List<NodeDTO> getAllNodes() {
        List<Node> nodes = nodeRepository.findAll();
        return nodes.stream()
        .sorted(java.util.Comparator.comparingLong(node -> node.getZone() != null ? node.getZone().getId() : 0L))
        .map(NodeDTO::new).toList();
    }

    public Optional<NodeDTO> getNodeByDevEUI(String devEUI) {
        return nodeRepository.findByDevEUI(devEUI).map(NodeDTO::new);
    }

    /**
     * Ставит датчик в зону или снимает его (zoneId = null). Незнакомый датчик создаётся.
     * История и пороги зоны не меняются: они принадлежат зоне.
     */
    @Transactional
    public NodeDTO assignToZone(String devEUI, Long zoneId) {
        Zone zone = zoneId == null ? null : zoneRepository.findById(zoneId)
                .orElseThrow(() -> new IllegalArgumentException("Zone not found: " + zoneId));
        if (!devEUI.matches("[0-9A-Fa-f]{16}")) {
            throw new IllegalArgumentException("DevEUI must be 16 hexadecimal characters");
        }
        String normalizedEUI = devEUI.toUpperCase();

        Node node = nodeRepository.findByDevEUI(normalizedEUI).orElseGet(() -> {
            Node created = new Node();
            created.setDevEUI(normalizedEUI);
            created.setStatus(Status.TURN_ON);
            return created;
        });
        node.setZone(zone);
        return new NodeDTO(nodeRepository.save(node));
    }

    public boolean exists(String devEUI) {
        return nodeRepository.existsByDevEUI(devEUI);
    }
}
