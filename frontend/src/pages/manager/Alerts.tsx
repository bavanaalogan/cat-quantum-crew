import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAlerts, useResolveAlert } from '../../api/hooks'
import { SeverityBadge, StatusBadge } from '../../components/Badges'
import type { Alert } from '../../api/types'

const TYPES = [
  'GEOFENCE_BREACH', 'OFF_HOURS_MOVEMENT', 'FUEL_DRAIN_STATIONARY', 'SPEED_PROFILE_ANOMALY', 'OVERDUE',
  'RETURN_DUE_SOON', 'IDLE_ANOMALY', 'MECHANICAL_DEGRADATION', 'UNASSIGNED_OPERATOR', 'UNASSIGNED_SITE',
  'MAINTENANCE_DUE', 'DATA_INTEGRITY', 'COST_OVERRUN',
]
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']
const STATUSES = ['OPEN', 'ACK', 'RESOLVED']

export function AlertsPage() {
  const navigate = useNavigate()
  const [filters, setFilters] = useState<{ alert_type?: string; severity?: string; status?: string }>({ status: 'OPEN' })
  const alerts = useAlerts(filters)
  const resolve = useResolveAlert()
  const [selected, setSelected] = useState<Alert | null>(null)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Alerts</h1>
        <p className="text-sm text-cat-grey-200/60">Every alert is backed by real evidence — click one to see exactly what triggered it.</p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-3">
        <Sel label="Type" value={filters.alert_type ?? ''} onChange={(v) => setFilters((f) => ({ ...f, alert_type: v || undefined }))} options={['', ...TYPES]} />
        <Sel label="Severity" value={filters.severity ?? ''} onChange={(v) => setFilters((f) => ({ ...f, severity: v || undefined }))} options={['', ...SEVERITIES]} />
        <Sel label="Status" value={filters.status ?? ''} onChange={(v) => setFilters((f) => ({ ...f, status: v || undefined }))} options={['', ...STATUSES]} />
      </div>

      <div className="space-y-2">
        {alerts.isLoading && <p className="text-sm text-cat-grey-200/50">Loading…</p>}
        {!alerts.isLoading && (alerts.data ?? []).length === 0 && <p className="text-sm text-cat-grey-200/50">No alerts match these filters.</p>}
        {(alerts.data ?? []).map((a) => (
          <div key={a.id} className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="cursor-pointer" onClick={() => setSelected(a)}>
                <div className="mb-1 flex items-center gap-2">
                  <SeverityBadge severity={a.severity} />
                  <StatusBadge status={a.status} />
                  <span className="text-xs font-semibold text-cat-yellow">{a.equipment_id}</span>
                  <span className="text-xs text-cat-grey-200/50">{a.alert_type.replace(/_/g, ' ')}</span>
                </div>
                <p className="text-sm text-cat-grey-100">{a.description}</p>
                <p className="mt-1 text-[11px] text-cat-grey-200/40">{new Date(a.detected_at).toLocaleString()}</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => navigate(`/manager/equipment/${a.equipment_id}`)}
                  className="rounded-md border border-cat-grey-700 px-3 py-1 text-xs text-cat-grey-100 hover:border-cat-yellow hover:text-cat-yellow"
                >
                  View asset
                </button>
                {a.status !== 'RESOLVED' && (
                  <button
                    onClick={() => resolve.mutate({ id: a.id })}
                    className="rounded-md bg-cat-yellow px-3 py-1 text-xs font-semibold text-cat-black hover:bg-cat-yellow-dark"
                  >
                    Resolve
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setSelected(null)}>
          <div className="max-h-[80vh] w-full max-w-lg overflow-auto rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-2 text-sm font-semibold text-cat-grey-100">Evidence — {selected.alert_type.replace(/_/g, ' ')}</h3>
            <p className="mb-3 text-sm text-cat-grey-200/80">{selected.description}</p>
            <pre className="overflow-auto rounded-md bg-cat-grey-950 p-3 text-xs text-cat-grey-200/80">
              {JSON.stringify(selected.evidence, null, 2)}
            </pre>
            <button onClick={() => setSelected(null)} className="mt-4 rounded-md border border-cat-grey-700 px-3 py-1.5 text-xs text-cat-grey-100 hover:border-cat-yellow hover:text-cat-yellow">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function Sel({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
      {label}
      <select
        value={value} onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-1.5 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
      >
        {options.map((o) => <option key={o} value={o}>{o || 'All'}</option>)}
      </select>
    </label>
  )
}
