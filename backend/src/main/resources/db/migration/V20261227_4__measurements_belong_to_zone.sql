-- Измерения и пороги принадлежат месту (зоне), а не датчику: датчик можно заменить, история и пороги останутся.

-- 1. Измерения: номер датчика остаётся обычным текстом, без связи с таблицей nodes
-- valid_measurement на время снимается: UPDATE проверил бы её и на старых записях без температуры и влажности,
-- которые оставлены ради тревог
ALTER TABLE measurements
    ADD COLUMN dev_eui varchar(255),
    DROP CONSTRAINT valid_measurement;

UPDATE measurements m SET dev_eui = n.dev_eui FROM nodes n WHERE n.id = m.node_id;

ALTER TABLE measurements
    DROP COLUMN node_id,
    ADD CONSTRAINT valid_measurement CHECK (temperature IS NOT NULL OR humidity IS NOT NULL) NOT VALID;

-- 2. Пороги: переходят от датчика к зоне, где он стоит
ALTER TABLE control_rules ADD COLUMN zone_id bigint;

UPDATE control_rules r SET zone_id = n.zone_id FROM nodes n WHERE n.id = r.node_id;

ALTER TABLE control_rules
    ALTER COLUMN zone_id SET NOT NULL,
    ADD CONSTRAINT fk_control_rules_zone_id FOREIGN KEY (zone_id) REFERENCES zones (id),
    DROP COLUMN node_id;
