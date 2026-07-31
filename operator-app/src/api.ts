import axios from 'axios';
import {
  Asset,
  AnomalyReport,
  AnomalySeverity,
  AnomalyType,
  OperatorOption,
  ReallocationRecord,
  RentalTransaction,
  SiteOption,
  WaitingListEntry,
} from './types';

// ── Backend DTO shapes (subset of fields we actually use) ────────────────────

interface EquipmentDto {
  equipment_id: string;
  equipment_type_name: string;
  cat_model: string;
  serial_no: string;
  status: 'AVAILABLE' | 'RENTED' | 'IDLE' | 'IN_TRANSIT' | 'MAINTENANCE' | 'OVERDUE';
  current_site_id: string | null;
  current_operator_id: string | null;
  cumulative_engine_hours: number;
  open_rental_id: number | null;
  rental_start_date: string | null;
  expected_return_date: string | null;
  latest_fuel_level_pct: number | null;
  last_updated: string | null;
}

interface RentalDto {
  rental_id: number;
  equipment_id: string;
  equipment_type_name: string | null;
  site_id: string | null;
  operator_id: string | null;
  rental_start_date: string;
  expected_return_date: string;
  actual_return_date: string | null;
  hourly_rental_rate: number;
  status: 'ACTIVE' | 'RETURNED' | 'OVERDUE';
}

interface AlertDto {
  id: number;
  equipment_id: string;
  equipment_type_name: string | null;
  rental_id: number | null;
  alert_type: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'ACK' | 'RESOLVED';
  detected_at: string;
  description: string;
  evidence: Record<string, unknown>;
}

interface WaitingListEntryDto {
  id: number;
  equipment_id: string;
  operator_id: string;
  operator_name: string | null;
  reason: string;
  requested_at: string;
  priority: number;
  status: string;
}

interface ReallocationRecordDto {
  id: number;
  equipment_id: string;
  from_operator_id: string | null;
  to_operator_id: string;
  reallocated_at: string;
  reason: string;
  alert_id: number | null;
  triggered_by_operator_id: string | null;
}

interface SiteDto {
  site_id: string;
  name: string;
}

interface OperatorDto {
  operator_id: string;
  name: string;
}

export interface LoginResult {
  operator: OperatorOption;
  role: string;
}

// ── Client ────────────────────────────────────────────────────────────────

const TOKEN_KEY = 'field_ops_token';

// Empty/unset -> relative paths, resolved against whatever origin served this
// page (see vite.config.ts's dev proxy, which forwards /api to the backend
// server-side — this keeps every request same-origin from the browser's
// point of view, avoiding both CORS and HTTPS-page/HTTP-API mixed content).
export const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
});

client.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function apiErrorMessage(e: unknown, fallback: string): string {
  if (axios.isAxiosError(e) && e.response?.data?.detail) return String(e.response.data.detail);
  // Preserves our own thrown Error messages (e.g. the operator-role check
  // in login()) instead of always collapsing to the generic fallback.
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

// ── Auth ──────────────────────────────────────────────────────────────────

export async function login(operatorId: string, password: string): Promise<LoginResult> {
  try {
    const { data } = await client.post('/api/auth/login', {
      username: operatorId.toLowerCase(),
      password,
    });
    if (data.role !== 'OPERATOR') {
      throw new Error('This tool is for field operators — manager accounts should use the main dashboard.');
    }
    localStorage.setItem(TOKEN_KEY, data.access_token);
    return {
      role: data.role,
      operator: {
        id: data.operator_id,
        name: `${data.operator_id} - ${data.full_name}`,
        badge: data.operator_id,
      },
    };
  } catch (e) {
    clearToken();
    throw new Error(apiErrorMessage(e, 'Invalid operator ID or password.'));
  }
}

// ── Adapters: backend DTO -> reference-app domain types ──────────────────

function toAssetStatus(status: EquipmentDto['status']): Asset['status'] {
  if (status === 'AVAILABLE') return 'AVAILABLE';
  if (status === 'MAINTENANCE') return 'MAINTENANCE';
  return 'RENTED'; // RENTED, OVERDUE, IDLE, IN_TRANSIT all read as "checked out" here
}

function toAsset(e: EquipmentDto): Asset {
  return {
    id: e.equipment_id,
    name: e.equipment_type_name,
    model: e.cat_model,
    status: toAssetStatus(e.status),
    site: e.current_site_id,
    operator: e.current_operator_id,
    check_out_time: e.rental_start_date ? `${e.rental_start_date}T08:00:00.000Z` : null,
    expected_return: e.expected_return_date,
    engine_hours: e.cumulative_engine_hours,
    // Real-time fuel % isn't tracked per-equipment outside telemetry; fall
    // back to a neutral placeholder when no reading exists yet.
    fuel_level: e.latest_fuel_level_pct ?? 75,
    last_updated: e.last_updated ?? new Date(0).toISOString(),
    serial_number: e.serial_no,
  };
}

function toTransactionStatus(status: RentalDto['status'], sentToMaintenance: boolean): RentalTransaction['status'] {
  if (status === 'ACTIVE' || status === 'OVERDUE') return 'ACTIVE';
  return sentToMaintenance ? 'MAINTENANCE_REPORTED' : 'COMPLETED';
}

function toTransaction(r: RentalDto, opts?: { sentToMaintenance?: boolean }): RentalTransaction {
  return {
    id: `TXN-${r.rental_id}`,
    equipment_id: r.equipment_id,
    equipment_name: r.equipment_type_name ?? r.equipment_id,
    site_id: r.site_id ?? '',
    operator_id: r.operator_id ?? '',
    check_out_time: `${r.rental_start_date}T08:00:00.000Z`,
    expected_return_date: r.expected_return_date,
    // Our schema doesn't track a per-rental "starting" meter reading
    // separately from the equipment's running total — approximated here.
    starting_engine_hours: 0,
    starting_fuel: 75,
    starting_condition: ['Engine OK', 'Hydraulic System OK'],
    check_in_time: r.actual_return_date ? `${r.actual_return_date}T17:00:00.000Z` : undefined,
    status: toTransactionStatus(r.status, !!opts?.sentToMaintenance),
  };
}

function toAnomalyReport(a: AlertDto, currentOperatorId: string): AnomalyReport {
  return {
    id: `ALT-${a.id}`,
    equipment_id: a.equipment_id,
    equipment_name: a.equipment_type_name ?? a.equipment_id,
    transaction_id: a.rental_id ? `TXN-${a.rental_id}` : '',
    operator_id: currentOperatorId,
    detected_at: a.detected_at,
    anomaly_type: (a.alert_type as AnomalyType) ?? 'EXTENDED_NO_UPDATE',
    severity: (a.severity === 'CRITICAL' ? 'HIGH' : a.severity) as AnomalySeverity,
    description: a.description,
    metric_details: Object.fromEntries(
      Object.entries(a.evidence || {}).filter(([, v]) => typeof v === 'string' || typeof v === 'number'),
    ) as Record<string, string | number>,
    resolved: a.status === 'RESOLVED',
    resolution: undefined,
  };
}

function toWaitingListEntry(w: WaitingListEntryDto, equipmentName: string): WaitingListEntry {
  return {
    id: `WL-${w.id}`,
    equipment_id: w.equipment_id,
    equipment_name: equipmentName,
    operator_id: w.operator_id,
    operator_name: w.operator_name ? `${w.operator_id} - ${w.operator_name}` : w.operator_id,
    requested_at: w.requested_at,
    reason: w.reason,
    priority: w.priority,
  };
}

function toReallocationRecord(r: ReallocationRecordDto, equipmentName: string): ReallocationRecord {
  return {
    id: `REA-${r.id}`,
    equipment_id: r.equipment_id,
    equipment_name: equipmentName,
    from_operator_id: r.from_operator_id ?? '',
    to_operator_id: r.to_operator_id,
    reallocated_at: r.reallocated_at,
    reason: r.reason,
    anomaly_id: r.alert_id ? `ALT-${r.alert_id}` : undefined,
    triggered_by: r.triggered_by_operator_id ?? '',
  };
}

// ── Reads ─────────────────────────────────────────────────────────────────

export async function fetchRoster(): Promise<Asset[]> {
  const { data } = await client.get<EquipmentDto[]>('/api/equipment/roster');
  return data.map(toAsset);
}

export async function fetchSites(): Promise<SiteOption[]> {
  const { data } = await client.get<SiteDto[]>('/api/sites');
  return data.map((s) => ({ id: s.site_id, name: `${s.site_id} - ${s.name}`, code: s.site_id }));
}

export async function fetchOperatorDirectory(): Promise<OperatorOption[]> {
  const { data } = await client.get<OperatorDto[]>('/api/operators/directory');
  return data.map((o) => ({ id: o.operator_id, name: `${o.operator_id} - ${o.name}`, badge: o.operator_id }));
}

export async function fetchTransactions(): Promise<RentalTransaction[]> {
  const { data } = await client.get<RentalDto[]>('/api/rentals');
  return data.map((r) => toTransaction(r));
}

export async function fetchAlerts(assetsById: Map<string, Asset>): Promise<AnomalyReport[]> {
  const { data } = await client.get<AlertDto[]>('/api/alerts');
  return data.map((a) => toAnomalyReport(a, assetsById.get(a.equipment_id)?.operator ?? ''));
}

export async function fetchWaitlist(equipmentId: string, equipmentName: string): Promise<WaitingListEntry[]> {
  const { data } = await client.get<WaitingListEntryDto[]>('/api/waitlist', { params: { equipment_id: equipmentId } });
  return data.map((w) => toWaitingListEntry(w, equipmentName));
}

export async function fetchAllWaitlists(assets: Asset[]): Promise<WaitingListEntry[]> {
  const rented = assets.filter((a) => a.status === 'RENTED');
  const lists = await Promise.all(rented.map((a) => fetchWaitlist(a.id, a.name)));
  return lists.flat();
}

export async function fetchReallocations(equipmentNameById: Map<string, string>): Promise<ReallocationRecord[]> {
  const { data } = await client.get<ReallocationRecordDto[]>('/api/reallocations');
  return data.map((r) => toReallocationRecord(r, equipmentNameById.get(r.equipment_id) ?? r.equipment_id));
}

// ── Mutations ─────────────────────────────────────────────────────────────

export async function checkout(params: {
  equipmentId: string;
  siteId: string;
  expectedReturnDate: string;
}): Promise<void> {
  try {
    await client.post('/api/rentals/checkout', {
      equipment_id: params.equipmentId,
      expected_return_date: params.expectedReturnDate,
      site_id: params.siteId,
      method: 'QR',
    });
  } catch (e) {
    throw new Error(apiErrorMessage(e, 'Check-out failed.'));
  }
}

export async function checkin(params: { equipmentId: string; sendToMaintenance: boolean }): Promise<void> {
  try {
    await client.post('/api/rentals/checkin', {
      equipment_id: params.equipmentId,
      method: 'QR',
      send_to_maintenance: params.sendToMaintenance,
    });
  } catch (e) {
    throw new Error(apiErrorMessage(e, 'Check-in failed.'));
  }
}

export async function joinWaitlist(params: { equipmentId: string; reason: string }): Promise<void> {
  try {
    await client.post('/api/waitlist', { equipment_id: params.equipmentId, reason: params.reason });
  } catch (e) {
    throw new Error(apiErrorMessage(e, 'Could not join the waiting list.'));
  }
}

export async function runFullScan(): Promise<void> {
  await client.post('/api/ml/recompute');
}

export async function liveCheck(params: {
  equipmentId: string;
  engineHours: number;
  idleHours: number;
  fuelUsedL?: number;
}): Promise<number> {
  const { data } = await client.post<{ new_alert_ids: number[] }>('/api/usage/live-check', {
    equipment_id: params.equipmentId,
    engine_hours: params.engineHours,
    idle_hours: params.idleHours,
    fuel_used_l: params.fuelUsedL,
  });
  return data.new_alert_ids.length;
}

export async function reallocate(params: { alertId: number; note?: string }): Promise<void> {
  try {
    await client.post(`/api/alerts/${params.alertId}/reallocate`, { note: params.note });
  } catch (e) {
    throw new Error(apiErrorMessage(e, 'Reallocation failed.'));
  }
}
