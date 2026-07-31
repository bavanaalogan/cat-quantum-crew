import { Link } from 'react-router-dom'
import { useMyEquipment } from '../../api/hooks'
import { StatusBadge } from '../../components/Badges'
import { useAuth } from '../../context/AuthContext'

function daysUntil(dateStr: string) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr)
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

export function OperatorDashboard() {
  const { user } = useAuth()
  const equipment = useMyEquipment()
  const rows = equipment.data ?? []

  const dueToday = rows.filter((e) => e.expected_return_date && daysUntil(e.expected_return_date) === 0)
  const overdue = rows.filter((e) => e.status === 'OVERDUE')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-cat-grey-100">Welcome, {user?.full_name}</h1>
        <p className="text-sm text-cat-grey-200/60">Vehicles currently assigned to you.</p>
      </div>

      {overdue.length > 0 && (
        <div className="rounded-lg border border-status-critical/50 bg-status-critical/10 px-4 py-3">
          <p className="text-sm font-semibold text-status-critical">
            {overdue.length} vehicle{overdue.length > 1 ? 's' : ''} overdue for return — check in as soon as possible.
          </p>
          <ul className="mt-1 text-xs text-cat-grey-100/90">
            {overdue.map((e) => <li key={e.equipment_id}>{e.equipment_id} — was due {e.expected_return_date}</li>)}
          </ul>
        </div>
      )}

      {dueToday.length > 0 && (
        <div className="rounded-lg border border-status-warning/50 bg-status-warning/10 px-4 py-3">
          <p className="text-sm font-semibold text-status-warning">
            {dueToday.length} vehicle{dueToday.length > 1 ? 's' : ''} due back today.
          </p>
        </div>
      )}

      <div className="overflow-auto rounded-lg border border-cat-grey-700 bg-cat-grey-900">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-cat-grey-700 text-xs uppercase tracking-wide text-cat-grey-200/60">
              <th className="px-4 py-2">Equipment</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Site</th>
              <th className="px-4 py-2">Expected return</th>
              <th className="px-4 py-2">Reminder</th>
            </tr>
          </thead>
          <tbody>
            {equipment.isLoading && <tr><td colSpan={6} className="px-4 py-6 text-center text-cat-grey-200/50">Loading…</td></tr>}
            {!equipment.isLoading && rows.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-cat-grey-200/50">No equipment currently assigned to you. Check one out below.</td></tr>
            )}
            {rows.map((e) => {
              const d = e.expected_return_date ? daysUntil(e.expected_return_date) : null
              return (
                <tr key={e.equipment_id} className="border-b border-cat-grey-800">
                  <td className="px-4 py-2 font-medium text-cat-grey-100">{e.equipment_id}</td>
                  <td className="px-4 py-2 text-cat-grey-200/80">{e.equipment_type_name}</td>
                  <td className="px-4 py-2"><StatusBadge status={e.status} /></td>
                  <td className="px-4 py-2 text-cat-grey-200/80">{e.current_site_name ?? '—'}</td>
                  <td className="px-4 py-2 text-cat-grey-200/80">{e.expected_return_date ?? '—'}</td>
                  <td className="px-4 py-2">
                    {d === null ? '—' : d < 0 ? (
                      <span className="font-semibold text-status-critical">Overdue {Math.abs(d)}d</span>
                    ) : d === 0 ? (
                      <span className="font-semibold text-status-warning">Due today</span>
                    ) : d <= 1 ? (
                      <span className="text-status-warning">Due in {d}d</span>
                    ) : (
                      <span className="text-cat-grey-200/50">{d}d left</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <Link
        to="/operator/scan"
        className="inline-flex items-center rounded-md bg-cat-yellow px-4 py-2 text-sm font-bold text-cat-black hover:bg-cat-yellow-dark"
      >
        Go to Check-In / Check-Out →
      </Link>
    </div>
  )
}
