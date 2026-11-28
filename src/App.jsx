import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/layout/Layout'
import LoadingSpinner from './components/ui/LoadingSpinner'
import InstallPrompt from './components/pwa/InstallPrompt'
import OTAUpdatePrompt from './components/pwa/OTAUpdatePrompt'

// Pages
import AuthPage from './pages/AuthPage'
import Dashboard from './pages/Dashboard'
import Vehicles from './pages/Vehicles'
import AddFuel from './pages/AddFuel'
import TripHistory from './pages/TripHistory'
import MileageAnalytics from './pages/MileageAnalytics'
import FuelExpenses from './pages/FuelExpenses'
import ServiceMaintenance from './pages/ServiceMaintenance'
import FuelStations from './pages/FuelStations'
import Reports from './pages/Reports'
import Settings from './pages/Settings'
import Profile from './pages/Profile'

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-950 flex items-center justify-center">
        <LoadingSpinner size="lg" text="Authenticating with FuelPulse..." />
      </div>
    )
  }

  if (!user || user.isVerified === false) {
    return <Navigate to="/auth" replace />
  }

  return <Layout>{children}</Layout>
}

const App = () => {
  return (
    <>
      <Routes>
        <Route path="/auth" element={<AuthPage />} />

        {/* Protected Dashboard & Feature Routes */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/vehicles"
          element={
            <ProtectedRoute>
              <Vehicles />
            </ProtectedRoute>
          }
        />
        <Route
          path="/add-fuel"
          element={
            <ProtectedRoute>
              <AddFuel />
            </ProtectedRoute>
          }
        />
        <Route
          path="/trips"
          element={
            <ProtectedRoute>
              <TripHistory />
            </ProtectedRoute>
          }
        />
        <Route
          path="/analytics"
          element={
            <ProtectedRoute>
              <MileageAnalytics />
            </ProtectedRoute>
          }
        />
        <Route
          path="/expenses"
          element={
            <ProtectedRoute>
              <FuelExpenses />
            </ProtectedRoute>
          }
        />
        <Route
          path="/service"
          element={
            <ProtectedRoute>
              <ServiceMaintenance />
            </ProtectedRoute>
          }
        />
        <Route
          path="/stations"
          element={
            <ProtectedRoute>
              <FuelStations />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute>
              <Reports />
            </ProtectedRoute>
          }
        />
        <Route
          path="/settings"
          element={
            <ProtectedRoute>
              <Settings />
            </ProtectedRoute>
          }
        />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* PWA Home Screen Installation Prompt Banner */}
      <InstallPrompt />

      {/* Over-The-Air (OTA) Live Update Banner */}
      <OTAUpdatePrompt />
    </>
  )
}

export default App
