export type AssetStatus = 'AVAILABLE' | 'RENTED' | 'MAINTENANCE';
export type ReturnCondition = 'GOOD' | 'MINOR_DAMAGE' | 'MAJOR_DAMAGE';
export type AnomalySeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type AnomalyType =
  | 'ZERO_PRODUCTIVE_HOURS'
  | 'HIGH_IDLE_RATIO'
  | 'OVERDUE'
  | 'FUEL_ANOMALY'
  | 'EXTENDED_NO_UPDATE';

export interface Asset {
  id: string;
  name: string;
  model: string;
  status: AssetStatus;
  site: string | null;
  operator: string | null;
  check_out_time: string | null;
  expected_return: string | null;
  engine_hours: number;
  fuel_level: number;
  last_updated: string;
  serial_number: string;
  photo_url?: string;
}

export interface RentalTransaction {
  id: string;
  equipment_id: string;
  equipment_name: string;
  site_id: string;
  operator_id: string;
  check_out_time: string;
  expected_return_date: string;
  starting_engine_hours: number;
  starting_fuel: number;
  starting_condition: string[];
  checkout_photo_url?: string;

  check_in_time?: string;
  final_engine_hours?: number;
  final_fuel?: number;
  idle_hours?: number;
  engine_hours_used?: number;
  fuel_consumed?: number;
  duration_str?: string;
  return_condition?: ReturnCondition;
  damage_description?: string;
  checkin_photo_url?: string;

  status: 'ACTIVE' | 'COMPLETED' | 'MAINTENANCE_REPORTED' | 'REALLOCATED';
}

/** Entry in the per-asset waiting queue */
export interface WaitingListEntry {
  id: string;
  equipment_id: string;
  equipment_name: string;
  operator_id: string;
  operator_name: string;
  requested_at: string;
  reason: string;
  priority: number; // lower = higher priority; auto-incremented
}

/** Anomaly detected on an active rental */
export interface AnomalyReport {
  id: string;
  equipment_id: string;
  equipment_name: string;
  transaction_id: string;
  operator_id: string;           // current assignee
  detected_at: string;
  anomaly_type: AnomalyType;
  severity: AnomalySeverity;
  description: string;
  metric_details: Record<string, string | number>; // e.g. { idle_hrs: 11, engine_hrs: 0 }
  resolved: boolean;
  resolution?: string;
}

/** Record created when an asset is reallocated from one operator to another */
export interface ReallocationRecord {
  id: string;
  equipment_id: string;
  equipment_name: string;
  from_operator_id: string;
  to_operator_id: string;
  reallocated_at: string;
  reason: string;
  anomaly_id?: string;
  triggered_by: string;          // operator who triggered the reallocation
}

export interface SiteOption {
  id: string;
  name: string;
  code: string;
}

export interface OperatorOption {
  id: string;
  name: string;
  badge: string;
}
