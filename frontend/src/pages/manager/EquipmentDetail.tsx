import { useParams, Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  useAlerts, useCheckinEvents, useDailyUsage, useEquipmentDetail, useRentals,
} from '../../api/hooks'
import { StatusBadge, SeverityBadge } from '../../components/Badges'

export function EquipmentDetail() {
  const { equipmentId } = useParams<{ equipmentId: string }>()
  const equipment = useEquipmentDetail(equipmentId)
  const usage = useDailyUsage({ equipment_id: equipmentId })
  const rentals = useRentals({ equipment_id: equipmentId })
  const alerts = useAlerts({ equipment_id: equipmentId })
  const events = useCheckinEvents(equipmentId)

  const eq = equipment.data
  const usageSeries = (usage.data ?? []).map((u) => ({ ...u, dateLabel: u.date.slice(5) }))

  return (
    <div className="space-y-6">
      <Link to="/manager/assets" className="text-xs text-cat-grey-200/60 hover:text-cat-yellow">← Back to Asset Summary</Link>

      {eq && (
        <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-cat-grey-100">{eq.equipment_id} — {eq.cat_model}</h1>
              <p className="text-sm text-cat-grey-200/60">{eq.equipment_type_name} · Serial {eq.serial_no} · QR {eq.qr_code}</p>
            </div>
            <StatusBadge status={eq.status} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
            <Spec label="Fuel tank" value={`${eq.fuel_tank_capacity_l} L`} />
            <Spec label="Operating weight" value={`${eq.operating_weight_kg.toLocaleString()} kg`} />
            <Spec label="Cumulative engine hrs" value={eq.cumulative_engine_hours.toFixed(0)} />
            <Spec label="Hrs since service" value={eq.hours_since_service.toFixed(0)} />
            <Spec label="Current site" value={eq.current_site_name ?? '—'} />
            <Spec label="Current operator" value={eq.current_operator_name ?? '—'} />
            <Spec label="Acquired" value={eq.acquired_on} />
            <Spec label="Expected return" value={eq.expected_return_date ?? '—'} />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ChartCard title="Engine vs Idle Hours" subtitle="Daily, full rental history">
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={usageSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" />
              <XAxis dataKey="dateLabel" stroke="#c3c2b7" fontSize={10} />
              <YAxis stroke="#c3c2b7" fontSize={11} />
              <Tooltip contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }} />
              <Line type="monotone" dataKey="engine_hours" stroke="#3987e5" strokeWidth={2} dot={false} name="Engine hrs" />
              <Line type="monotone" dataKey="idle_hours" stroke="#fab219" strokeWidth={2} dot={false} name="Idle hrs" />
            </LineChart>
          </ResponsiveContainer>
          <Legend items={[{ label: 'Engine hrs', color: '#3987e5' }, { label: 'Idle hrs', color: '#fab219' }]} />
        </ChartCard>

        <ChartCard title="Fuel Usage" subtitle="Litres consumed per day">
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={usageSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" />
              <XAxis dataKey="dateLabel" stroke="#c3c2b7" fontSize={10} />
              <YAxis stroke="#c3c2b7" fontSize={11} />
              <Tooltip contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }} />
              <Area type="monotone" dataKey="fuel_used_l" stroke="#199e70" fill="#199e70" fillOpacity={0.25} name="Fuel (L)" />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Distance Travelled" subtitle="Km per day">
        <ResponsiveContainer width="100%" height={180}>
          <AreaChart data={usageSeries}>
            <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" />
            <XAxis dataKey="dateLabel" stroke="#c3c2b7" fontSize={10} />
            <YAxis stroke="#c3c2b7" fontSize={11} />
            <Tooltip contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }} />
            <Area type="monotone" dataKey="distance_km" stroke="#9085e9" fill="#9085e9" fillOpacity={0.25} name="Distance (km)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Rental History">
          <SimpleTable
            rows={rentals.data ?? []}
            empty="No rentals recorded."
            columns={[
              { key: 'rental_id', label: '#' },
              { key: 'site_name', label: 'Site' },
              { key: 'operator_name', label: 'Operator' },
              { key: 'rental_start_date', label: 'Start' },
              { key: 'expected_return_date', label: 'Expected' },
              { key: 'status', label: 'Status', render: (r: any) => <StatusBadge status={r.status} /> },
            ]}
          />
        </SectionCard>

        <SectionCard title="Anomalies & Alerts">
          <SimpleTable
            rows={alerts.data ?? []}
            empty="No alerts for this unit."
            columns={[
              { key: 'alert_type', label: 'Type' },
              { key: 'severity', label: 'Severity', render: (r: any) => <SeverityBadge severity={r.severity} /> },
              { key: 'status', label: 'Status' },
              { key: 'description', label: 'Description', render: (r: any) => <span className="line-clamp-2 text-xs">{r.description}</span> },
            ]}
          />
        </SectionCard>
      </div>

      <SectionCard title="Check-In / Check-Out Timeline">
        <SimpleTable
          rows={events.data ?? []}
          empty="No scan events recorded."
          columns={[
            { key: 'timestamp', label: 'When', render: (r: any) => new Date(r.timestamp).toLocaleString() },
            { key: 'event_type', label: 'Event' },
            { key: 'method', label: 'Method' },
            { key: 'operator_id', label: 'Operator' },
            { key: 'site_id', label: 'Site' },
          ]}
        />
      </SectionCard>
    </div>
  )
}

function Spec({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-cat-grey-200/50">{label}</p>
      <p className="text-sm font-medium text-cat-grey-100">{value}</p>
    </div>
  )
}

function ChartCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
      <h3 className="text-sm font-semibold text-cat-grey-100">{title}</h3>
      {subtitle && <p className="mb-2 text-xs text-cat-grey-200/50">{subtitle}</p>}
      {children}
    </div>
  )
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
      <h3 className="mb-2 text-sm font-semibold text-cat-grey-100">{title}</h3>
      {children}
    </div>
  )
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-3">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5 text-xs text-cat-grey-200/70">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  )
}

function SimpleTable({ rows, columns, empty }: { rows: any[]; columns: { key: string; label: string; render?: (r: any) => React.ReactNode }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-cat-grey-200/50">{empty}</p>
  return (
    <div className="overflow-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-cat-grey-700 text-cat-grey-200/50">
            {columns.map((c) => <th key={c.key} className="py-1.5 pr-3 font-medium">{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-cat-grey-800">
              {columns.map((c) => <td key={c.key} className="py-1.5 pr-3 text-cat-grey-100">{c.render ? c.render(r) : String(r[c.key] ?? '—')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
