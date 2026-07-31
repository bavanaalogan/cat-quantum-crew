import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import { KpiCard } from '../../components/KpiCard'
import { DrillDownPanel } from '../../components/DrillDownPanel'
import { StatusBadge } from '../../components/Badges'
import { STATUS_HEX } from '../../components/Badges'
import {
  useCompositionByType, useDashboardKpis, useEquipmentList, useFleetMap,
  useStatusDistribution, useUtilizationBySite,
} from '../../api/hooks'

type Drill =
  | { kind: 'status'; value: string; label: string }
  | { kind: 'type'; value: string; label: string }
  | { kind: 'site'; value: string; label: string }
  | null

export function ManagerDashboard() {
  const navigate = useNavigate()
  const kpis = useDashboardKpis()
  const statusDist = useStatusDistribution()
  const composition = useCompositionByType()
  const utilization = useUtilizationBySite()
  const map = useFleetMap()

  const [drill, setDrill] = useState<Drill>(null)
  const drillEquipment = useEquipmentList(
    drill?.kind === 'status' && drill.value ? { status: drill.value }
      : drill?.kind === 'type' ? { type: drill.value }
      : drill?.kind === 'site' ? { site_id: drill.value }
      : {},
  )

  const k = kpis.data

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Fleet Overview</h1>
        <p className="text-sm text-cat-grey-200/60">Live status across the rented fleet. Click any card or chart element to see the backing rows.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        <KpiCard label="Total Units" value={k?.total_units ?? '—'} onClick={() => setDrill({ kind: 'status', value: '', label: 'All equipment' })} />
        <KpiCard label="Rented" value={k?.rented ?? '—'} accent="yellow" onClick={() => setDrill({ kind: 'status', value: 'RENTED', label: 'Rented equipment' })} />
        <KpiCard label="Available" value={k?.available ?? '—'} accent="green" onClick={() => setDrill({ kind: 'status', value: 'AVAILABLE', label: 'Available equipment' })} />
        <KpiCard label="Overdue" value={k?.overdue ?? '—'} accent="red" onClick={() => setDrill({ kind: 'status', value: 'OVERDUE', label: 'Overdue equipment' })} />
        <KpiCard
          label="Utilization (30d)"
          value={k ? `${Math.round(k.fleet_utilization_ratio * 100)}%` : '—'}
          sublabel="engine vs idle, while rented"
        />
        <KpiCard label="Open Alerts" value={k?.open_alerts ?? '—'} accent="red" onClick={() => navigate('/manager/alerts')} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ChartCard title="Status Distribution" subtitle="Click a slice to see those units">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie
                data={statusDist.data ?? []}
                dataKey="count"
                nameKey="status"
                innerRadius={55}
                outerRadius={90}
                paddingAngle={2}
                onClick={(d) => setDrill({ kind: 'status', value: d.status, label: `${d.status} equipment` })}
                cursor="pointer"
              >
                {(statusDist.data ?? []).map((d) => (
                  <Cell key={d.status} fill={STATUS_HEX[d.status] ?? '#3987e5'} stroke="#1a1a19" strokeWidth={2} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }}
                formatter={(value: number, _name, entry: any) => [value, entry.payload.status]}
              />
            </PieChart>
          </ResponsiveContainer>
          <Legend items={(statusDist.data ?? []).map((d) => ({ label: d.status, color: STATUS_HEX[d.status] ?? '#3987e5' }))} />
        </ChartCard>

        <ChartCard title="Fleet Composition by Type" subtitle="Click a bar to see those units">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={composition.data ?? []} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" horizontal={false} />
              <XAxis type="number" stroke="#c3c2b7" fontSize={11} />
              <YAxis
                type="category" dataKey="equipment_type" stroke="#c3c2b7" fontSize={10} width={140}
                tickFormatter={(v: string) => (v.length > 20 ? v.slice(0, 18) + '…' : v)}
              />
              <Tooltip contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }} />
              <Bar
                dataKey="count" fill="#3987e5" radius={[0, 4, 4, 0]} cursor="pointer"
                onClick={(d: any) => setDrill({ kind: 'type', value: d.equipment_type, label: `${d.equipment_type} units` })}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Utilization by Site (30d)" subtitle="Click a bar to see usage rows">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={utilization.data ?? []} margin={{ left: -16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" vertical={false} />
              <XAxis dataKey="site_name" stroke="#c3c2b7" fontSize={10} tickFormatter={(v: string) => v.split(' ')[0]} />
              <YAxis stroke="#c3c2b7" fontSize={11} tickFormatter={(v) => `${Math.round(v * 100)}%`} domain={[0, 1]} />
              <Tooltip
                contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }}
                formatter={(v: number) => `${Math.round(v * 100)}%`}
              />
              <Bar
                dataKey="utilization_ratio" fill="#ffcd11" radius={[4, 4, 0, 0]} cursor="pointer"
                onClick={(d: any) => setDrill({ kind: 'site', value: d.site_id, label: `Usage at ${d.site_name}` })}
              />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Fleet Map" subtitle="Current site of every checked-out unit, color-coded by status">
        {/* Leaflet's own panes/controls carry z-index up to 1000, which
            otherwise escapes above fixed overlays (the drill-down panel,
            the alert-evidence modal) sitting outside this DOM subtree.
            `isolate` gives this subtree its own stacking context so none of
            that can climb above z-50 siblings elsewhere on the page. */}
        <div className="relative isolate z-0 h-[420px] overflow-hidden rounded-md">
          <MapContainer center={[21.5, 79]} zoom={5} style={{ height: '100%', width: '100%', background: '#212120' }}>
            <TileLayer
              attribution='&copy; OpenStreetMap contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {groupBySite(map.data ?? []).map((g) => (
              <CircleMarker
                key={g.site_id}
                center={[g.latitude, g.longitude]}
                radius={8 + Math.min(g.units.length, 10)}
                pathOptions={{ color: '#ffcd11', fillColor: '#ffcd11', fillOpacity: 0.5, weight: 2 }}
                eventHandlers={{ click: () => setDrill({ kind: 'site', value: g.site_id, label: `Equipment at ${g.site_name}` }) }}
              >
                <Popup>
                  <strong>{g.site_name}</strong>
                  <br />
                  {g.units.length} unit(s) currently on site
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>
        </div>
      </ChartCard>

      <DrillDownPanel
        open={!!drill}
        onClose={() => setDrill(null)}
        title={drill?.label ?? ''}
        isLoading={drillEquipment.isLoading}
        rows={drillEquipment.data ?? []}
        onRowClick={(row) => navigate(`/manager/equipment/${row.equipment_id}`)}
        getRowKey={(row) => row.equipment_id}
        columns={[
          { key: 'equipment_id', label: 'ID' },
          { key: 'equipment_type_name', label: 'Type' },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          { key: 'current_site_name', label: 'Site' },
          { key: 'current_operator_name', label: 'Operator' },
        ]}
      />
    </div>
  )
}

function groupBySite(rows: { equipment_id: string; site_id: string; site_name: string; latitude: number; longitude: number }[]) {
  const map = new Map<string, { site_id: string; site_name: string; latitude: number; longitude: number; units: string[] }>()
  for (const r of rows) {
    if (!map.has(r.site_id)) map.set(r.site_id, { site_id: r.site_id, site_name: r.site_name, latitude: r.latitude, longitude: r.longitude, units: [] })
    map.get(r.site_id)!.units.push(r.equipment_id)
  }
  return [...map.values()]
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

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-3">
      {items.map((it) => (
        <span key={it.label} className="flex items-center gap-1.5 text-xs text-cat-grey-200/70">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: it.color }} />
          {it.label.replace(/_/g, ' ')}
        </span>
      ))}
    </div>
  )
}
