import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Car, Fuel, Route, BarChart3, Receipt,
  Wrench, MapPin, FileText, Settings, User, LogOut, X
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useVehicle } from '../../context/VehicleContext'
import logoIcon from '../../assets/logo-icon.svg'

const NAV_ITEMS = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/vehicles', icon: Car, label: 'My Vehicles' },
  { path: '/add-fuel', icon: Fuel, label: 'Add Fuel Entry' },
  { path: '/trips', icon: Route, label: 'Trip History' },
  { path: '/analytics', icon: BarChart3, label: 'Mileage Analytics' },
  { path: '/expenses', icon: Receipt, label: 'Fuel Expenses' },
  { path: '/service', icon: Wrench, label: 'Service & Maintenance' },
  { path: '/stations', icon: MapPin, label: 'Fuel Stations' },
  { path: '/reports', icon: FileText, label: 'Reports & Statements' },
  { path: '/settings', icon: Settings, label: 'Settings' },
  { path: '/profile', icon: User, label: 'Profile' },
]

const Sidebar = ({ mobile, onClose }) => {
  const { user, logout } = useAuth()
  const { selectedVehicle } = useVehicle()
  const navigate = useNavigate()

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/auth')
    } catch (err) {
      console.error('Logout error:', err)
    }
  }

  return (
    <div className="w-64 h-full bg-[#FAF8F1] dark:bg-storm-900 border-r border-coastal-sky/70 dark:border-storm-700/80 flex flex-col">
      {/* Logo */}
      <div className="flex items-center justify-between p-4 border-b border-coastal-sky/50 dark:border-storm-700/80">
        <div className="flex items-center gap-3">
          <img src={logoIcon} alt="FuelPulse" className="w-10 h-10 object-contain" />
          <div>
            <div className="text-[#162636] dark:text-coastal-cream font-black text-base tracking-tight">FuelPulse</div>
            <div className="text-coastal-blue dark:text-coastal-peach text-[11px] font-semibold">Smart Fuel. Smarter Journeys.</div>
          </div>
        </div>
        {mobile && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-storm-600 dark:text-coastal-sky hover:bg-coastal-sky/20 dark:hover:bg-storm-800 transition-colors"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Active Vehicle */}
      {selectedVehicle && (
        <div className="mx-3 mt-3 p-3 bg-white dark:bg-storm-800 rounded-xl border border-coastal-sky dark:border-coastal-blue/40 shadow-sm">
          <div className="text-[10px] text-coastal-blue dark:text-coastal-peach uppercase font-bold tracking-wider mb-0.5">Active Vehicle</div>
          <div className="text-[#162636] dark:text-coastal-cream font-bold text-sm truncate">{selectedVehicle.name}</div>
          <div className="text-storm-600 dark:text-coastal-sky text-xs font-mono font-bold uppercase">{selectedVehicle.regNumber?.toUpperCase()}</div>
        </div>
      )}

      {/* Nav Items */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {NAV_ITEMS.map(({ path, icon: Icon, label }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            onClick={mobile ? onClose : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl mb-0.5 text-sm font-medium transition-colors duration-150 ${
                isActive
                  ? 'bg-coastal-blue/15 text-[#225073] dark:text-coastal-cream border border-coastal-blue/40 font-bold shadow-sm'
                  : 'text-storm-600 dark:text-coastal-sky/80 hover:text-[#162636] dark:hover:text-coastal-cream hover:bg-coastal-sky/20 dark:hover:bg-storm-800'
              }`
            }
          >
            <Icon className="w-5 h-5 flex-shrink-0 text-coastal-blue dark:text-coastal-sky" />
            <span className="flex-1">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User info + logout */}
      <div className="p-3 border-t border-coastal-sky/50 dark:border-storm-700/80">
        <div className="flex items-center gap-3 p-2 rounded-xl mb-1">
          <div className="w-8 h-8 rounded-full bg-coastal-blue flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
            {(user?.displayName || user?.email || 'U')[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[#162636] dark:text-coastal-cream text-sm font-bold truncate">
              {user?.displayName || 'User'}
            </div>
            <div className="text-storm-600 dark:text-coastal-sky/70 text-xs truncate">{user?.email}</div>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-fuel-500 hover:bg-fuel-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )
}

export default Sidebar
