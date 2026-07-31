import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './client'
import type {
  Alert, CheckinEvent, DashboardKpis, DssRecommendation, Equipment, Forecast,
  Operator, Rental, Site, Telemetry, UsageLogDaily, UsageSummary,
} from './types'

// ---- reference data ----

export const useSites = () =>
  useQuery({ queryKey: ['sites'], queryFn: async () => (await api.get<Site[]>('/api/sites')).data })

export const useOperators = () =>
  useQuery({ queryKey: ['operators'], queryFn: async () => (await api.get<Operator[]>('/api/operators')).data })

// ---- equipment ----

export interface EquipmentFilters {
  type?: string
  site_id?: string
  status?: string
  operator_id?: string
}

export const useEquipmentList = (filters: EquipmentFilters = {}) =>
  useQuery({
    queryKey: ['equipment', filters],
    queryFn: async () => (await api.get<Equipment[]>('/api/equipment', { params: filters })).data,
  })

export const useMyEquipment = (enabled = true) =>
  useQuery({
    queryKey: ['equipment', 'me'],
    queryFn: async () => (await api.get<Equipment[]>('/api/equipment/me/assigned')).data,
    enabled,
  })

export const useAvailableEquipment = () =>
  useQuery({
    queryKey: ['equipment', 'available'],
    queryFn: async () => (await api.get<Equipment[]>('/api/equipment/available')).data,
  })

export const useEquipmentDetail = (equipmentId: string | undefined) =>
  useQuery({
    queryKey: ['equipment', equipmentId],
    queryFn: async () => (await api.get<Equipment>(`/api/equipment/${equipmentId}`)).data,
    enabled: !!equipmentId,
  })

// ---- rentals ----

export interface RentalFilters {
  equipment_id?: string
  site_id?: string
  operator_id?: string
  status?: string
}

export const useRentals = (filters: RentalFilters = {}) =>
  useQuery({
    queryKey: ['rentals', filters],
    queryFn: async () => (await api.get<Rental[]>('/api/rentals', { params: filters })).data,
  })

export const useCheckinEvents = (equipmentId?: string) =>
  useQuery({
    queryKey: ['checkin-events', equipmentId],
    queryFn: async () =>
      (await api.get<CheckinEvent[]>('/api/rentals/events/log', { params: { equipment_id: equipmentId, limit: 100 } })).data,
  })

export const useCheckout = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: {
      equipment_id: string; expected_return_date: string; operator_id?: string | null; site_id?: string | null
      method?: 'QR' | 'RFID' | 'MANUAL'; code_scanned?: string
    }) => (await api.post<Rental>('/api/rentals/checkout', payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipment'] })
      qc.invalidateQueries({ queryKey: ['rentals'] })
      qc.invalidateQueries({ queryKey: ['checkin-events'] })
    },
  })
}

export const useCheckin = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { equipment_id: string; method?: 'QR' | 'RFID' | 'MANUAL'; code_scanned?: string }) =>
      (await api.post<Rental>('/api/rentals/checkin', payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipment'] })
      qc.invalidateQueries({ queryKey: ['rentals'] })
      qc.invalidateQueries({ queryKey: ['checkin-events'] })
    },
  })
}

export const useHandover = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (payload: { equipment_id: string; to_operator_id: string; method?: 'QR' | 'RFID' | 'MANUAL' }) =>
      (await api.post('/api/rentals/handover', payload)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['equipment'] })
      qc.invalidateQueries({ queryKey: ['checkin-events'] })
    },
  })
}

// ---- telemetry & usage ----

export const useTelemetry = (equipmentId: string | undefined, since?: string) =>
  useQuery({
    queryKey: ['telemetry', equipmentId, since],
    queryFn: async () =>
      (await api.get<Telemetry[]>('/api/telemetry', { params: { equipment_id: equipmentId, since, limit: 500 } })).data,
    enabled: !!equipmentId,
  })

export const useDailyUsage = (params: { equipment_id?: string; site_id?: string; since?: string; until?: string }) =>
  useQuery({
    queryKey: ['usage-daily', params],
    queryFn: async () => (await api.get<UsageLogDaily[]>('/api/usage/daily', { params })).data,
    enabled: !!(params.equipment_id || params.site_id),
  })

export const useUsageSummary = (since?: string, until?: string) =>
  useQuery({
    queryKey: ['usage-summary', since, until],
    queryFn: async () => (await api.get<UsageSummary>('/api/usage/summary', { params: { since, until } })).data,
  })

// ---- alerts ----

export interface AlertFilters {
  equipment_id?: string
  alert_type?: string
  severity?: string
  status?: string
  site_id?: string
}

export const useAlerts = (filters: AlertFilters = {}) =>
  useQuery({
    queryKey: ['alerts', filters],
    queryFn: async () => (await api.get<Alert[]>('/api/alerts', { params: filters })).data,
  })

export const useResolveAlert = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, note }: { id: number; note?: string }) =>
      (await api.post<Alert>(`/api/alerts/${id}/resolve`, { note })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  })
}

export const useAckAlert = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => (await api.post<Alert>(`/api/alerts/${id}/ack`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  })
}

// ---- forecasts & dss ----

export const useForecasts = (siteId?: string, equipmentTypeId?: number) =>
  useQuery({
    queryKey: ['forecasts', siteId, equipmentTypeId],
    queryFn: async () =>
      (await api.get<Forecast[]>('/api/forecasts', { params: { site_id: siteId, equipment_type_id: equipmentTypeId } })).data,
  })

export const useForecastHistory = (siteId?: string, equipmentTypeId?: number) =>
  useQuery({
    queryKey: ['forecast-history', siteId, equipmentTypeId],
    queryFn: async () =>
      (await api.get('/api/forecasts/history', { params: { site_id: siteId, equipment_type_id: equipmentTypeId } })).data,
    enabled: !!siteId && !!equipmentTypeId,
  })

export const useDssRecommendations = (type?: string, status?: string) =>
  useQuery({
    queryKey: ['dss', type, status],
    queryFn: async () => (await api.get<DssRecommendation[]>('/api/dss/recommendations', { params: { type, status } })).data,
  })

// ---- dashboard ----

export const useDashboardKpis = (enabled = true) =>
  useQuery({
    queryKey: ['dashboard-kpis'],
    queryFn: async () => (await api.get<DashboardKpis>('/api/dashboard/kpis')).data,
    enabled,
  })

export const useStatusDistribution = () =>
  useQuery({
    queryKey: ['dashboard-status'],
    queryFn: async () => (await api.get<{ status: string; count: number }[]>('/api/dashboard/status-distribution')).data,
  })

export const useCompositionByType = () =>
  useQuery({
    queryKey: ['dashboard-composition'],
    queryFn: async () => (await api.get<{ equipment_type: string; count: number }[]>('/api/dashboard/composition-by-type')).data,
  })

export const useUtilizationBySite = (days = 30) =>
  useQuery({
    queryKey: ['dashboard-utilization', days],
    queryFn: async () =>
      (await api.get<{ site_id: string; site_name: string; utilization_ratio: number; engine_hours: number; idle_hours: number }[]>(
        '/api/dashboard/utilization-by-site', { params: { days } },
      )).data,
  })

export const useFleetMap = () =>
  useQuery({
    queryKey: ['dashboard-map'],
    queryFn: async () =>
      (await api.get<{ equipment_id: string; status: string; site_id: string; site_name: string; latitude: number; longitude: number }[]>(
        '/api/dashboard/map',
      )).data,
  })

// ---- ml recompute ----

export const useRecomputeMl = () => {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => (await api.post('/api/ml/recompute')).data,
    onSuccess: () => qc.invalidateQueries(),
  })
}
