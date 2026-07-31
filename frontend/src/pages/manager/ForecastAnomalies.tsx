import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useForecastHistory, useForecasts, useAlerts, useSites } from '../../api/hooks'
import { DrillDownPanel } from '../../components/DrillDownPanel'
import { SeverityBadge } from '../../components/Badges'

const ANOMALY_TYPES = ['IDLE_ANOMALY', 'MECHANICAL_DEGRADATION', 'MAINTENANCE_DUE', 'UNASSIGNED_OPERATOR', 'UNASSIGNED_SITE', 'COST_OVERRUN', 'DATA_INTEGRITY']

export function ForecastAnomalies() {
  const sites = useSites()
  const [siteId, setSiteId] = useState<string>('')
  const forecasts = useForecasts(siteId || undefined)
  const [drillType, setDrillType] = useState<{ siteId: string; typeId: number; typeName: string } | null>(null)
  const history = useForecastHistory(drillType?.siteId, drillType?.typeId)
  const anomalies = useAlerts({ status: 'OPEN' })

  const chartData = (forecasts.data ?? [])
    .filter((f) => f.predicted_units > 0)
    .sort((a, b) => b.predicted_units - a.predicted_units)
    .slice(0, 12)

  const filteredAnomalies = (anomalies.data ?? []).filter((a) => ANOMALY_TYPES.includes(a.alert_type))

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Demand Forecasting & Anomaly Detection</h1>
        <p className="text-sm text-cat-grey-200/60">
          Baseline model: moving average of the last 3 months with a trend factor vs. the prior quarter, segmented per
          site + equipment type (never one fleet-wide model). Click a forecast bar to see the history it's based on.
          A trained regressor/Prophet model can replace this later without changing the API shape —
          see <code className="rounded bg-cat-grey-800 px-1">forecast_service.predict_demand</code>.
        </p>
      </div>

      <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
        <div className="mb-3 flex items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
            Site
            <select
              value={siteId} onChange={(e) => setSiteId(e.target.value)}
              className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-1.5 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
            >
              <option value="">All sites (top 12 by demand)</option>
              {(sites.data ?? []).map((s) => <option key={s.site_id} value={s.site_id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        <h3 className="text-sm font-semibold text-cat-grey-100">Predicted Demand — next 30 days</h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData} margin={{ left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#3f3f3c" vertical={false} />
            <XAxis
              dataKey="equipment_type_name" stroke="#c3c2b7" fontSize={9} interval={0} angle={-25} textAnchor="end" height={70}
              tickFormatter={(v: string) => (v.length > 14 ? v.slice(0, 12) + '…' : v)}
            />
            <YAxis stroke="#c3c2b7" fontSize={11} />
            <Tooltip
              contentStyle={{ background: '#212120', border: '1px solid #3f3f3c', borderRadius: 8, color: '#fff' }}
              formatter={(v: number, _n, entry: any) => [`${v} units (conf. ${Math.round(entry.payload.confidence * 100)}%)`, entry.payload.site_name]}
            />
            <Bar
              dataKey="predicted_units" fill="#3987e5" radius={[4, 4, 0, 0]} cursor="pointer"
              onClick={(d: any) => setDrillType({ siteId: d.site_id, typeId: d.equipment_type_id, typeName: d.equipment_type_name })}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-4">
        <h3 className="mb-3 text-sm font-semibold text-cat-grey-100">Anomaly List</h3>
        <div className="space-y-2">
          {filteredAnomalies.length === 0 && <p className="text-sm text-cat-grey-200/50">No open statistical/rule anomalies right now.</p>}
          {filteredAnomalies.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-4 rounded-md border border-cat-grey-800 bg-cat-grey-950 px-3 py-2">
              <div>
                <div className="mb-1 flex items-center gap-2">
                  <span className="text-xs font-semibold text-cat-yellow">{a.equipment_id}</span>
                  <span className="text-xs text-cat-grey-200/50">{a.alert_type.replace(/_/g, ' ')}</span>
                </div>
                <p className="text-sm text-cat-grey-100">{a.description}</p>
              </div>
              <SeverityBadge severity={a.severity} />
            </div>
          ))}
        </div>
      </div>

      <DrillDownPanel
        open={!!drillType}
        onClose={() => setDrillType(null)}
        title={`Historical basis — ${drillType?.typeName ?? ''}`}
        subtitle="Monthly rental starts this forecast was computed from"
        isLoading={history.isLoading}
        rows={history.data?.series ?? []}
        getRowKey={(r: any) => r.month}
        columns={[{ key: 'month', label: 'Month' }, { key: 'rentals_started', label: 'Rentals started' }]}
      />
    </div>
  )
}
