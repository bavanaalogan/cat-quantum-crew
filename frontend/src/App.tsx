import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { ManagerDashboard } from './pages/manager/Dashboard'
import { AssetSummary } from './pages/manager/AssetSummary'
import { EquipmentDetail } from './pages/manager/EquipmentDetail'
import { UsagePage } from './pages/manager/Usage'
import { ForecastAnomalies } from './pages/manager/ForecastAnomalies'
import { DssPage } from './pages/manager/Dss'
import { AlertsPage } from './pages/manager/Alerts'
import { OperatorDashboard } from './pages/operator/OperatorDashboard'
import { CheckInOut } from './pages/operator/CheckInOut'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
})

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

function RequireRole({ role, children }: { role: 'MANAGER' | 'OPERATOR'; children: React.ReactNode }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={user.role === 'MANAGER' ? '/manager/dashboard' : '/operator/dashboard'} replace />
  return <>{children}</>
}

function RootRedirect() {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={user.role === 'MANAGER' ? '/manager/dashboard' : '/operator/dashboard'} replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<RootRedirect />} />

      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route
          path="/manager/dashboard"
          element={<RequireRole role="MANAGER"><ManagerDashboard /></RequireRole>}
        />
        <Route
          path="/manager/assets"
          element={<RequireRole role="MANAGER"><AssetSummary /></RequireRole>}
        />
        <Route
          path="/manager/equipment/:equipmentId"
          element={<RequireRole role="MANAGER"><EquipmentDetail /></RequireRole>}
        />
        <Route
          path="/manager/usage"
          element={<RequireRole role="MANAGER"><UsagePage /></RequireRole>}
        />
        <Route
          path="/manager/forecast"
          element={<RequireRole role="MANAGER"><ForecastAnomalies /></RequireRole>}
        />
        <Route
          path="/manager/dss"
          element={<RequireRole role="MANAGER"><DssPage /></RequireRole>}
        />
        <Route
          path="/manager/alerts"
          element={<RequireRole role="MANAGER"><AlertsPage /></RequireRole>}
        />

        <Route
          path="/operator/dashboard"
          element={<RequireRole role="OPERATOR"><OperatorDashboard /></RequireRole>}
        />
        <Route
          path="/operator/scan"
          element={<RequireRole role="OPERATOR"><CheckInOut /></RequireRole>}
        />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  )
}

export default App
