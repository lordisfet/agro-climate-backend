-- Место зоны в корпусе: по нему 3D-модель ставит датчик, а сайт сортирует зоны
ALTER TABLE zones
    ADD COLUMN sensor_position varchar(255)
        CONSTRAINT zones_sensor_position_check CHECK (sensor_position IN ('START', 'MIDDLE', 'END'));

UPDATE zones SET sensor_position = CASE name WHEN 'Початок' THEN 'START' WHEN 'Середина' THEN 'MIDDLE' WHEN 'Кінець' THEN 'END' END;
