export type Role = 'MANAGER' | 'OPERATOR'

export interface LoginResponse {
  access_token: string
  token_type: string
  role: Role
  full_name: string
  operator_id: string | null
}

export interface Site {
  site_id: string
  name: string
  region: string
  latitude: number
  longitude: number
  geofence_radius_m: number
  operating_hours_start: string
  operating_hours_end: string
  active: boolean
}

export interface Operator {
  operator_id: string
  name: string
  certification: string | null
  phone: string | null
  active: boolean
}

export interface Equipment {
  equipment_id: string
  equipment_type_id: number
  equipment_type_name: string
  cat_model: string
  serial_no: string
  qr_code: string
  fuel_tank_capacity_l: number
  operating_weight_kg: number
  status: 'AVAILABLE' | 'RENTED' | 'IDLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OVERDUE'
  current_site_id: string | null
  current_site_name: string | null
  current_operator_id: string | null
  current_operator_name: string | null
  cumulative_engine_hours: number
  hours_since_service: number
  acquired_on: string
  open_rental_id: number | null
  expected_return_date: string | null
}

export interface Rental {
  rental_id: number
  equipment_id: string
  equipment_type_name: string | null
  site_id: string | null
  site_name: string | null
  operator_id: string | null
  operator_name: string | null
  rental_start_date: string
  expected_return_date: string
  actual_return_date: string | null
  rental_days: number | null
  hourly_rental_rate: number
  planned_cost: number
  actual_cost: number | null
  status: 'ACTIVE' | 'RETURNED' | 'OVERDUE'
}

export interface CheckinEvent {
  id: number
  equipment_id: string
  rental_id: number | null
  event_type: 'CHECKOUT' | 'CHECKIN' | 'HANDOVER'
  method: 'QR' | 'RFID' | 'MANUAL'
  code_scanned: string
  operator_id: string | null
  site_id: string | null
  timestamp: string
}

export interface UsageLogDaily {
  id: number
  equipment_id: string
  date: string
  site_id: string | null
  operator_id: string | null
  engine_hours: number
  idle_hours: number
  fuel_used_l: number
  distance_km: number
  latitude: number | null
  longitude: number | null
  fault_codes: string | null
}

export interface Telemetry {
  id: number
  equipment_id: string
  timestamp: string
  latitude: number
  longitude: number
  speed_kmh: number
  fuel_level_pct: number
  engine_on: boolean
}

export interface Alert {
  id: number
  equipment_id: string
  equipment_type_name: string | null
  rental_id: number | null
  site_id: string | null
  site_name: string | null
  alert_type: string
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  status: 'OPEN' | 'ACK' | 'RESOLVED'
  detected_at: string
  resolved_at: string | null
  resolution_note: string | null
  description: string
  evidence: Record<string, unknown>
}

export interface Forecast {
  id: number
  site_id: string
  site_name: string | null
  equipment_type_id: number
  equipment_type_name: string | null
  forecast_date: string
  horizon_days: number
  predicted_units: number
  confidence: number
  basis_days: number
  model_version: string
  created_at: string
}

export interface DssRecommendation {
  id: number
  type: 'RETURN_EARLY' | 'REALLOCATE'
  equipment_id: string
  equipment_type_name: string | null
  target_site_id: string | null
  target_site_name: string | null
  rank: number
  dollar_value: number
  reasoning: Record<string, any>
  status: 'OPEN' | 'ACTIONED' | 'DISMISSED'
  created_at: string
}

export interface DashboardKpis {
  total_units: number
  rented: number
  available: number
  idle_or_maintenance: number
  overdue: number
  fleet_utilization_ratio: number
  open_alerts: number
}

export interface UsageSummary {
  since: string
  until: string
  total_engine_hours: number
  total_idle_hours: number
  utilization_ratio: number
  usage_per_site: {
    site_id: string | null
    site_name: string
    engine_hours: number
    idle_hours: number
    utilization_ratio: number
    equipment_count: number
  }[]
}
