export type Parameter = 'TEMPERATURE' | 'HUMIDITY' | 'BATTERY_LEVEL';
export type Level = 'INFO' | 'WARNING' | 'CRITICAL';
export type ZonePosition = 'START' | 'MIDDLE' | 'END';

export interface CurrentUser {
  username: string;
  role: 'ADMIN' | 'ANALIST' | null;
}

export interface Rule {
  parameter: Parameter;
  level: Level;
  min: number | null;
  max: number | null;
  violated: boolean;
}

export interface Sensor {
  devEUI: string;
  batteryLevel: number | null;
  lastUpdate: string | null;
}

export interface Zone {
  id: number;
  name: string;
  position: ZonePosition | null;
  temperature: number | null;
  humidity: number | null;
  measuredAt: string | null;
  rules: Rule[];
  sensors: Sensor[];
}

export interface Building {
  id: number;
  name: string;
  factoryId: number;
  factoryName: string;
  zones: Zone[];
}

export interface Violation {
  parameter: Parameter;
  level: Level;
}

export interface Alert {
  id: number;
  createdAt: string;
  devEUI: string | null;
  zoneId: number;
  zoneName: string;
  temperature: number | null;
  humidity: number | null;
  violations: Violation[];
}

export interface Measurement {
  devEUI: string | null;
  zoneId: number;
  temperature: number | null;
  humidity: number | null;
  gatewayTime: string;
}
