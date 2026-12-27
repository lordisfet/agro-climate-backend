export type NodeStatus = 'TURN_ON' | 'TURN_OFF' | 'ERROR';

export interface FactoryDto {
  id: number;
  name: string;
}

export interface BuildingDto {
  id: number;
  name: string;
  factoryId: number;
  zones?: ZoneData[];
  measurements?: MeasurementDto[];
  overallStatus?: 'critical' | 'warning' | 'normal';
}

export interface ZoneDto {
  id: number;
  name: string;
  buildingId: number;
}

export interface ZoneData {
  id: number;
  name: string;
  temperature: number | null;
  humidity: number | null;
  formattedTime: string;
  statusCategory: 'critical' | 'warning' | 'normal';
}

export interface MeasurementDto {
  devEUI: string;
  zoneId?: number;
  temperature?: number | null;
  humidity?: number | null;
  co2?: number | null;
  battery?: number | null;
  gatewayTime: string;
}
export interface NodeDto { devEUI: string; status: string; zoneId: number; zoneName: string; lastUpdate: string; }
