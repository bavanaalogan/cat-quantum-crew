import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useDashboardKpis, useMyEquipment } from '../api/hooks'
import { Chatbot } from './Chatbot'

const managerLinks = [
  { to: '/manager/dashboard', label: 'Fleet Overview' },
  { to: '/manager/assets', label: 'Asset Summary' },
  { to: '/manager/custody', label: 'Asset Check-In / Check-Out' },
  { to: '/manager/usage', label: 'Usage & Utilization' },
  { to: '/manager/forecast', label: 'Forecast & Anomalies' },
  { to: '/manager/dss', label: 'Decision Support' },
  { to: '/manager/alerts', label: 'Alerts' },
]

const operatorLinks = [
  { to: '/operator/dashboard', label: 'My Equipment' },
  { to: '/operator/scan', label: 'Check-In / Check-Out' },
]

function NavBadge({ count }: { count: number }) {
  if (!count) return null
  return (
    <span className="ml-2 inline-flex min-w-[1.4rem] items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-[11px] font-semibold text-white">
      {count}
    </span>
  )
}

export function Layout() {
  const { user, logout } = useAuth()
  const isManager = user?.role === 'MANAGER'
  const links = isManager ? managerLinks : operatorLinks

  const kpis = useDashboardKpis(isManager)
  const myEquipment = useMyEquipment(!isManager)
  const overdueCount = isManager
    ? kpis.data?.overdue ?? 0
    : (myEquipment.data ?? []).filter((e) => e.status === 'OVERDUE').length

  return (
    <div className="flex min-h-screen bg-cat-grey-950">
      <aside className="flex w-64 flex-shrink-0 flex-col border-r border-cat-grey-800 bg-cat-black">
        <div className="flex items-center gap-2 border-b border-cat-grey-800 px-5 py-5">
          <span className="text-2xl font-black text-cat-yellow">▲</span>
          <div>
            <p className="text-sm font-bold leading-tight text-cat-grey-100">Rental Tracker</p>
            <p className="text-[11px] text-cat-grey-200/50">VisionLink-style console</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition ${
                  isActive
                    ? 'bg-cat-yellow text-cat-black'
                    : 'text-cat-grey-100 hover:bg-cat-grey-800'
                }`
              }
            >
              <span>{link.label}</span>
              {link.label === 'Alerts' && <NavBadge count={overdueCount} />}
              {link.label === 'My Equipment' && <NavBadge count={overdueCount} />}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-cat-grey-800 px-4 py-4">
          <p className="text-sm font-medium text-cat-grey-100">{user?.full_name}</p>
          <p className="text-xs text-cat-grey-200/50">{user?.role}</p>
          <button
            onClick={logout}
            className="mt-3 w-full rounded-md border border-cat-grey-700 px-3 py-1.5 text-xs font-medium text-cat-grey-100 hover:border-cat-yellow hover:text-cat-yellow"
          >
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <main className="flex-1 overflow-auto p-6">
          <Outlet />
        </main>
        <footer className="border-t border-cat-grey-800 px-6 py-3 text-center text-[11px] text-cat-grey-200/40">
          Independent hackathon project — not affiliated with or endorsed by Caterpillar Inc.
        </footer>
        <Chatbot />
      </div>
    </div>
  )
}
