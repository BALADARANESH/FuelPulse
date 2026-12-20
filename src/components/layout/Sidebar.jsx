import { NavLink, Link, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Car, Fuel, Route, BarChart3, Receipt,
  Wrench, MapPin, FileText, Settings, LogOut, X, Database
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useVehicle } from '../../context/VehicleContext'
import { isAdminUser } from '../../lib/firestore'
import logoIcon from '../../assets/logo-icon.svg'

const NAV_SECTIONS = [
  {
    heading: 'Daily Ride',
    items: [
      { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
      { path: '/add-fuel', icon: Fuel, label: 'Fuel & Speedometer' },
      { path: '/vehicles', icon: Car, label: 'My Vehicles' },
      { path: '/trips', icon: Route, label: 'Trip History' },
    ],
  },
  {
    heading: 'Mileage & Service',
    items: [
      { path: '/analytics', icon: BarChart3, label: 'Mileage Analytics' },
      { path: '/service', icon: Wrench, label: 'Service & Alerts' },
      { path: '/reports', icon: FileText, label: 'Reports (PDF)' },
    ],
  },
  {
    heading: 'Garage & Settings',
    items: [
      { path: '/expenses', icon: Receipt, label: 'Fuel Expenses' },
      { path: '/stations', icon: MapPin, label: 'Fuel Stations' },
      { path: '/settings', icon: Settings, label: 'Settings' },
    ],
  },
]

const Sidebar = ({ mobile, onClose }) => {
  const { user, logout } = useAuth()
  const { selectedVehicle } = useVehicle()
  const navigate = useNavigate()
  const adminMode = isAdminUser(user)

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
          <div className="flex items-center justify-between text-xs mt-0.5">
            <span className="text-[#486B8A] dark:text-coastal-sky font-mono font-bold uppercase">{selectedVehicle.regNumber?.toUpperCase()}</span>
            <span className="text-[#486B8A] dark:text-coastal-sky/80 font-mono text-[11px]">
              {Number(selectedVehicle.currentOdometer || 0).toLocaleString('en-IN')} km
            </span>
          </div>
        </div>
      )}

      {/* Sorted Nav Sections */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3">
        {adminMode ? (
          <NavLink
            to="/database"
            onClick={mobile ? onClose : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] text-[#1E293B] dark:text-coastal-cream border border-[#A6C8E2] dark:border-coastal-blue/50 font-bold shadow-[0_3px_0_#C9DCEB]'
                  : 'text-[#486B8A] dark:text-coastal-sky/80 hover:text-[#1E293B] dark:hover:text-coastal-cream'
              }`
            }
          >
            <Database className="w-5 h-5 flex-shrink-0 text-coastal-blue dark:text-coastal-sky" />
            <span className="flex-1">Admin Database</span>
          </NavLink>
        ) : (
          NAV_SECTIONS.map((section) => (
            <div key={section.heading}>
              <div className="px-3 mb-1 text-[10px] font-bold uppercase tracking-wider text-[#486B8A]/75 dark:text-coastal-sky/60">
                {section.heading}
              </div>
              {section.items.map(({ path, icon: Icon, label }) => (
                <NavLink
                  key={path}
                  to={path}
                  end={path === '/'}
                  onClick={mobile ? onClose : undefined}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl mb-0.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] text-[#1E293B] dark:text-coastal-cream border border-[#A6C8E2] dark:border-coastal-blue/50 font-bold shadow-[0_3px_0_#C9DCEB] dark:shadow-[0_3px_0_#12101B]'
                        : 'text-[#486B8A] dark:text-coastal-sky/80 hover:text-[#1E293B] dark:hover:text-coastal-cream hover:bg-[#F4BAA3]/20 dark:hover:bg-[#2E2A3E]/70'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 flex-shrink-0 text-coastal-blue dark:text-coastal-sky" />
                  <span className="flex-1 truncate">{label}</span>
                </NavLink>
              ))}
            </div>
          ))
        )}
      </nav>

      {/* Account Card + Sign Out */}
      <div className="p-3 border-t border-[#E5DEC9] dark:border-[#3A3650]">
        <Link
          to={adminMode ? '/database' : '/profile'}
          onClick={mobile ? onClose : undefined}
          title={adminMode ? 'Admin Database' : 'Open Profile'}
          className="flex items-center gap-3 p-2 rounded-xl mb-1 hover:bg-[#F4BAA3]/20 dark:hover:bg-[#2E2A3E]/70 transition-colors"
        >
          <div className="w-8 h-8 rounded-full bg-coastal-blue shadow-[0_2px_0_#3B6F94] flex items-center justify-center text-white text-sm font-bold flex-shrink-0">
            {(user?.displayName || user?.email || 'U')[0].toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[#1E293B] dark:text-coastal-cream text-sm font-bold truncate">
              {user?.displayName || 'User'}
            </div>
            <div className="text-[#486B8A] dark:text-coastal-sky/70 text-xs truncate">{user?.email}</div>
          </div>
        </Link>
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
