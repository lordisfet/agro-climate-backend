package com.farm.monitor.dto;

import java.time.Instant;
import java.util.List;

import com.farm.monitor.enums.Level;
import com.farm.monitor.enums.Parameter;
import com.farm.monitor.enums.SensorPosition;

/** Текущее состояние корпуса: всё, что нужно карточке и 3D-модели, одним запросом. */
public record BuildingOverviewDTO(Long id, String name, Long factoryId, String factoryName, List<ZoneState> zones) {

    /** measuredAt: время последнего измерения в этом месте, каким бы датчиком оно ни было сделано. */
    public record ZoneState(
        Long id,
        String name,
        SensorPosition position,
        Double temperature,
        Double humidity,
        Instant measuredAt,
        List<RuleState> rules,
        List<SensorState> sensors
    ) {}

    /** Датчик, который стоит в зоне сейчас. */
    public record SensorState(String devEUI, Double batteryLevel, Instant lastUpdate) {}

    /** violated: порог нарушен сейчас, по тому же признаку, по которому уходит сообщение в Telegram. */
    public record RuleState(Parameter parameter, Level level, Double min, Double max, boolean violated) {}
}
