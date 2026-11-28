import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Car, Fuel, BarChart3, FileText } from 'lucide-react'

const MOBILE_NAV = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/vehicles', icon: Car, label: 'Vehicles' },
  { path: '/add-fuel', icon: Fuel, label: 'Add Fuel' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/reports', icon: FileText, label: 'Reports' },
]

const MobileNav = () => (
  <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-storm-900/95 backdrop-blur-md border-t border-storm-200 dark:border-storm-700/80 safe-bottom transition-colors duration-200 shadow-lg">
    <div className="flex items-stretch">
      {MOBILE_NAV.map(({ path, icon: Icon, label }) => (
        <NavLink
          key={path}
          to={path}
          className={({ isActive }) =>
            `flex-1 flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-semibold transition-colors ${
              isActive
                ? 'text-electric-500 dark:text-electric-400'
                : 'text-storm-500 dark:text-slate-500 hover:text-storm-900 dark:hover:text-white'
            }`
          }
        >
          <Icon className="w-5 h-5" />
          <span>{label}</span>
        </NavLink>
      ))}
    </div>
  </nav>
)

export default MobileNav
