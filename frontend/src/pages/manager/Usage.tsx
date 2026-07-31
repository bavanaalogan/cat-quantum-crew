import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useDailyUsage, useUsageSummary } from '../../api/hooks'
import { KpiCard } from '../../components/KpiCard'
import { DrillDownPanel } from '../../components/DrillDownPanel'

export function UsagePage() {
  const today = new Date().toISOString().slice(0, 10)
  const thirtyAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  const [since, setSince] = useState(thirtyAgo)
  const [until, setUntil] = useState(today)
  const summary = useUsageSummary(since, until)
  const [drillSite, setDrillSite] = useState<string | null>(null)
  const drillRows = useDailyUsage({ site_id: drillSite ?? undefined, since, until })

  const s = summary.data

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Usage & Utilization Summaries</h1>
        <p className="text-sm text-cat-grey-200/60">Total rented hours, usage per site, and idle/downtime — click a site bar for the underlying daily logs.</p>
      </div>

      <div className="flex items-end gap-3 rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-3">
        <DateInput label="Since" value={since} onChange={setSince} />
        <DateInput label="Until" value={until} onChange={setUntil} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard label="Total Engine Hours" value={s ? Math.round(s.total_engine_hours).toLocaleString() : '—'} accent="yellow" />
        <KpiCard label="Total Idle / Downtime Hours" value={s ? Math.round(s.total_idle_hours).toLocaleString() : '—'} accent="red" />
        <KpiCard label="Utilization Ratio" value={s ? `${Math.round(s.utilization_ratio * 100)}%` : '—'} />
      </div>

      <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
        <h3 className="text-sm font-semibold text-cat-grey-100">Usage per Site</h3>
        <p className="mb-2 text-xs text-cat-grey-200/50">Engine vs idle hours in range. Click a bar to drill into daily logs.</p>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart data={s?.usage_per_site ?? []} margin={{ left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" vertical={false} />
            <XAxis dataKey="site_name" stroke="#c3c2b7" fontSize={10} tickFormatter={(v: string) => v.split(' ')[0]} />
            <YAxis stroke="#c3c2b7" fontSize={11} />
            <Tooltip contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }} />
            <Bar dataKey="engine_hours" stackId="a" fill="#3987e5" name="Engine hrs" cursor="pointer" onClick={(d: any) => setDrillSite(d.site_id)} />
            <Bar dataKey="idle_hours" stackId="a" fill="#fab219" name="Idle hrs" radius={[4, 4, 0, 0]} cursor="pointer" onClick={(d: any) => setDrillSite(d.site_id)} />
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-2 flex gap-4 text-xs text-cat-grey-200/70">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#3987e5]" /> Engine hrs</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#fab219]" /> Idle hrs</span>
        </div>
      </div>

      <div className="overflow-auto rounded-lg border border-cat-grey-700 bg-cat-grey-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-cat-grey-700 text-xs uppercase tracking-wide text-cat-grey-200/60">
              <th className="px-4 py-2">Site</th>
              <th className="px-4 py-2">Equipment count</th>
              <th className="px-4 py-2">Engine hrs</th>
              <th className="px-4 py-2">Idle hrs</th>
              <th className="px-4 py-2">Utilization</th>
            </tr>
          </thead>
          <tbody>
            {(s?.usage_per_site ?? []).map((row) => (
              <tr key={row.site_id ?? 'unassigned'} className="cursor-pointer border-b border-cat-grey-800 hover:bg-cat-grey-800" onClick={() => setDrillSite(row.site_id)}>
                <td className="px-4 py-2 font-medium text-cat-grey-100">{row.site_name}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{row.equipment_count}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{row.engine_hours}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{row.idle_hours}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{Math.round(row.utilization_ratio * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <DrillDownPanel
        open={!!drillSite}
        onClose={() => setDrillSite(null)}
        title={`Daily usage logs — ${drillSite ?? ''}`}
        subtitle={`${since} to ${until}`}
        isLoading={drillRows.isLoading}
        rows={drillRows.data ?? []}
        getRowKey={(r) => r.id}
        columns={[
          { key: 'date', label: 'Date' },
          { key: 'equipment_id', label: 'Equipment' },
          { key: 'operator_id', label: 'Operator' },
          { key: 'engine_hours', label: 'Engine hrs' },
          { key: 'idle_hours', label: 'Idle hrs' },
          { key: 'fuel_used_l', label: 'Fuel (L)' },
        ]}
      />
    </div>
  )
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
      {label}
      <input
        type="date" value={value} onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-1.5 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
      />
    </label>
  )
}
