export type NodeStatus = 'TURN_ON' | 'TURN_OFF' | 'ERROR';

export interface NodeDto {
  devEUI: string;
  status: NodeStatus | string;
  locationName: string;
  lastUpdate: string;
  
  // Enriched dynamically from latest backend measurement
  temperature?: number | null;
  humidity?: number | null;
  co2?: number | null;
  battery?: number | null;
  gatewayTime?: string | null;
  formattedTime?: string;
  statusCategory?: 'critical' | 'warning' | 'normal';
}

export interface MeasurementDto {
  devEUI: string;
  temperature?: number | null;
  humidity?: number | null;
  co2?: number | null;
  battery?: number | null;
  gatewayTime: string;
}

export interface FactoryOption {
  id: number;
  name: string;
}
