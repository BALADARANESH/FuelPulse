import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/layout/Layout'
import LoadingSpinner from './components/ui/LoadingSpinner'
import InstallPrompt from './components/pwa/InstallPrompt'
import OTAUpdatePrompt from './components/pwa/OTAUpdatePrompt'

// Eagerly loaded entry pages
import AuthPage from './pages/AuthPage'
import Dashboard from './pages/Dashboard'

// Lazy-loaded feature pages for fast initial startup and zero lag
const Vehicles = lazy(() => import('./pages/Vehicles'))
const AddFuel = lazy(() => import('./pages/AddFuel'))
const TripHistory = lazy(() => import('./pages/TripHistory'))
const MileageAnalytics = lazy(() => import('./pages/MileageAnalytics'))
const FuelExpenses = lazy(() => import('./pages/FuelExpenses'))
const ServiceMaintenance = lazy(() => import('./pages/ServiceMaintenance'))
const FuelStations = lazy(() => import('./pages/FuelStations'))
const Reports = lazy(() => import('./pages/Reports'))
const Settings = lazy(() => import('./pages/Settings'))
const Profile = lazy(() => import('./pages/Profile'))
const AdminDatabase = lazy(() => import('./pages/AdminDatabase'))

const PageFallback = () => (
  <div className="py-16 flex items-center justify-center">
    <LoadingSpinner text="Loading view..." />
  </div>
)

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-coastal-cream dark:bg-storm-950 flex items-center justify-center">
        <LoadingSpinner size="lg" text="Connecting to FuelPulse..." />
      </div>
    )
  }

  if (!user || user.isVerified === false) {
    return <Navigate to="/auth" replace />
  }

  return (
    <Layout>
      <Suspense fallback={<PageFallback />}>{children}</Suspense>
    </Layout>
  )
}

const App = () => {
  // Warm up bottom-tab route chunks in background so tab switching is instant
  useEffect(() => {
    const timer = setTimeout(() => {
      import('./pages/Vehicles')
      import('./pages/AddFuel')
      import('./pages/MileageAnalytics')
      import('./pages/Reports')
    }, 1200)
    return () => clearTimeout(timer)
  }, [])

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
        <Route
          path="/database"
          element={
            <ProtectedRoute>
              <AdminDatabase />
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
