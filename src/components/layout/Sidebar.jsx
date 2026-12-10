import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Car, Fuel, Route, BarChart3, Receipt,
  Wrench, MapPin, FileText, Settings, User, LogOut, X, Database
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useVehicle } from '../../context/VehicleContext'
import { isAdminUser } from '../../lib/firestore'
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
  const adminMode = isAdminUser(user)
  const visibleNavItems = adminMode
    ? [{ path: '/database', icon: Database, label: 'Admin Database' }]
    : NAV_ITEMS

  const handleLogout = async () => {
    try {
      await logout()
      navigate('/auth')
    } catch (err) {
      console.error('Logout error:', err)
    }
  }

  return (
    <div className="w-64 h-full bg-[#FAF7EE] dark:bg-[#221F30] border-r border-[#DFD7C4] dark:border-[#3A3650] flex flex-col">
      {/* Logo */}
      <div className="flex items-center justify-between p-4 border-b border-[#E5DEC9] dark:border-[#3A3650]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] flex items-center justify-center p-1">
            <img src={logoIcon} alt="FuelPulse" className="w-8 h-8 object-contain" />
          </div>
          <div>
            <div className="text-[#1E293B] dark:text-coastal-cream font-black text-base tracking-tight">FuelPulse</div>
            <div className="text-[#486B8A] dark:text-coastal-peach text-[11px] font-semibold">Smart Fuel. Smarter Journeys.</div>
          </div>
        </div>
        {mobile && (
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#486B8A] dark:text-coastal-sky hover:bg-coastal-peach/20 dark:hover:bg-[#2E2A3E] transition-colors"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Active Vehicle (riders only) */}
      {!adminMode && selectedVehicle && (
        <div className="mx-3 mt-3 p-3 bg-[#FFFDF8] dark:bg-[#272436] rounded-xl border border-[#DFD7C4] dark:border-[#3A3650] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B]">
          <div className="text-[10px] text-[#E07F5B] dark:text-coastal-peach uppercase font-bold tracking-wider mb-0.5">Active Vehicle</div>
          <div className="text-[#1E293B] dark:text-coastal-cream font-bold text-sm truncate">{selectedVehicle.name}</div>
          <div className="text-[#486B8A] dark:text-coastal-sky text-xs font-mono font-bold uppercase">{selectedVehicle.regNumber?.toUpperCase()}</div>
        </div>
      )}

      {/* Nav Items */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {visibleNavItems.map(({ path, icon: Icon, label }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            onClick={mobile ? onClose : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl mb-1 text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] text-[#1E293B] dark:text-coastal-cream border border-[#A6C8E2] dark:border-coastal-blue/50 font-bold shadow-[0_3px_0_#C9DCEB] dark:shadow-[0_3px_0_#12101B]'
                  : 'text-[#486B8A] dark:text-coastal-sky/80 hover:text-[#1E293B] dark:hover:text-coastal-cream hover:bg-[#F4BAA3]/20 dark:hover:bg-[#2E2A3E]/70'
              }`
            }
          >
            <Icon className="w-5 h-5 flex-shrink-0 text-coastal-blue dark:text-coastal-sky" />
            <span className="flex-1">{label}</span>
          </NavLink>
        ))}
      </nav>

      {/* User info + logout */}
      <div className="p-3 border-t border-[#E5DEC9] dark:border-[#3A3650]">
        <div className="flex items-center gap-3 p-2 rounded-xl mb-1">
          <div className="w-8 h-8 rounded-full bg-coastal-blue shadow-[0_2px_0_#3B6F94] flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
            {(user?.displayName || user?.email || 'U')[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[#1E293B] dark:text-coastal-cream text-sm font-bold truncate">
              {user?.displayName || 'User'}
            </div>
            <div className="text-[#486B8A] dark:text-coastal-sky/70 text-xs truncate">{user?.email}</div>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-fuel-600 dark:text-fuel-400 hover:bg-fuel-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  )
}

export default Sidebar
