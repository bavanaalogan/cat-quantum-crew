import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useEquipmentList, useSites } from '../../api/hooks'
import { StatusBadge } from '../../components/Badges'

const STATUSES = ['AVAILABLE', 'RENTED', 'IDLE', 'IN_TRANSIT', 'MAINTENANCE', 'OVERDUE']
const TYPES = [
  'Articulated Trucks', 'Asphalt Pavers', 'Backhoe Loaders', 'Compactors', 'Dozers', 'Draglines',
  'Drills', 'Electric Rope Shovels', 'Excavators', 'Hydraulic Mining Shovels', 'Motor Graders',
  'Off-Highway Trucks', 'Pipelayers', 'Road Reclaimers', 'Skid Steer & Compact Track Loaders',
  'Track Loaders', 'Underground Hard Rock', 'Wheel Loaders', 'Wheel Tractor-Scrapers',
]

export function AssetSummary() {
  const navigate = useNavigate()
  const sites = useSites()
  const [filters, setFilters] = useState<{ status?: string; type?: string; site_id?: string }>({})
  const [sortKey, setSortKey] = useState<'equipment_id' | 'status' | 'hours_since_service'>('equipment_id')
  const equipment = useEquipmentList(filters)

  const rows = [...(equipment.data ?? [])].sort((a, b) => {
    if (sortKey === 'hours_since_service') return b.hours_since_service - a.hours_since_service
    return String(a[sortKey]).localeCompare(String(b[sortKey]))
  })

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Asset Summary</h1>
        <p className="text-sm text-cat-grey-200/60">Full fleet, filterable and sortable. Click a row for detail.</p>
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border border-cat-grey-700 bg-cat-grey-900 p-3">
        <Select label="Status" value={filters.status ?? ''} onChange={(v) => setFilters((f) => ({ ...f, status: v || undefined }))} options={['', ...STATUSES]} />
        <Select label="Type" value={filters.type ?? ''} onChange={(v) => setFilters((f) => ({ ...f, type: v || undefined }))} options={['', ...TYPES]} />
        <Select
          label="Site"
          value={filters.site_id ?? ''}
          onChange={(v) => setFilters((f) => ({ ...f, site_id: v || undefined }))}
          options={['', ...(sites.data ?? []).map((s) => s.site_id)]}
          labels={{ '': 'All', ...Object.fromEntries((sites.data ?? []).map((s) => [s.site_id, s.name])) }}
        />
        <Select
          label="Sort by"
          value={sortKey}
          onChange={(v) => setSortKey(v as any)}
          options={['equipment_id', 'status', 'hours_since_service']}
          labels={{ equipment_id: 'Equipment ID', status: 'Status', hours_since_service: 'Hours since service' }}
        />
      </div>

      <div className="overflow-auto rounded-lg border border-cat-grey-700 bg-cat-grey-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-cat-grey-700 text-xs uppercase tracking-wide text-cat-grey-200/60">
              <th className="px-4 py-2">Equipment</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Site</th>
              <th className="px-4 py-2">Operator</th>
              <th className="px-4 py-2">Hrs since service</th>
              <th className="px-4 py-2">Expected return</th>
            </tr>
          </thead>
          <tbody>
            {equipment.isLoading && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-cat-grey-200/50">Loading…</td></tr>
            )}
            {!equipment.isLoading && rows.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-cat-grey-200/50">No equipment matches these filters.</td></tr>
            )}
            {rows.map((eq) => (
              <tr
                key={eq.equipment_id}
                className="cursor-pointer border-b border-cat-grey-800 hover:bg-cat-grey-800"
                onClick={() => navigate(`/manager/equipment/${eq.equipment_id}`)}
              >
                <td className="px-4 py-2 font-medium text-cat-grey-100">{eq.equipment_id}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{eq.equipment_type_name}</td>
                <td className="px-4 py-2"><StatusBadge status={eq.status} /></td>
                <td className="px-4 py-2 text-cat-grey-200/80">{eq.current_site_name ?? '—'}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{eq.current_operator_name ?? '—'}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{eq.hours_since_service.toFixed(0)}</td>
                <td className="px-4 py-2 text-cat-grey-200/80">{eq.expected_return_date ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Select({
  label, value, onChange, options, labels,
}: { label: string; value: string; onChange: (v: string) => void; options: string[]; labels?: Record<string, string> }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-cat-grey-200/60">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-cat-grey-700 bg-cat-grey-950 px-2 py-1.5 text-sm text-cat-grey-100 outline-none focus:border-cat-yellow"
      >
        {options.map((o) => (
          <option key={o} value={o}>{labels?.[o] ?? (o || 'All')}</option>
        ))}
      </select>
    </label>
  )
}
