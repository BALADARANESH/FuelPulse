import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Car, Fuel, BarChart3, FileText } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { isAdminUser } from '../../lib/firestore'

const MOBILE_NAV = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/vehicles', icon: Car, label: 'Vehicles' },
  { path: '/add-fuel', icon: Fuel, label: 'Add Fuel' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/reports', icon: FileText, label: 'Reports' },
]

const MobileNav = () => {
  const { user } = useAuth()
  if (isAdminUser(user)) return null

  return (
    <nav className="lg:hidden fixed bottom-2 left-2.5 right-2.5 z-30 rounded-2xl bg-[#FFFDF8] dark:bg-[#242034] border border-[#DFD7C4] dark:border-[#3E3956] safe-bottom shadow-[0_6px_0_#D8CEBA,0_14px_24px_-6px_rgba(59,111,148,0.28)] dark:shadow-[0_6px_0_#110F1A,0_14px_24px_-6px_rgba(0,0,0,0.65)]">
      <div className="flex items-stretch px-1 py-1 gap-0.5">
        {MOBILE_NAV.map(({ path, icon: Icon, label }) => (
          <NavLink
            key={path}
            to={path}
            end={path === '/'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center py-2 rounded-xl gap-0.5 text-[11px] font-bold transition-all duration-150 ${
                isActive
                  ? '-translate-y-0.5 bg-coastal-sky/25 dark:bg-[#2E2A3E] text-[#225073] dark:text-coastal-peach border border-[#A6C8E2]/70 dark:border-coastal-peach/35 shadow-[0_3px_0_#C9DCEB] dark:shadow-[0_3px_0_#12101B]'
                  : 'text-[#486B8A] dark:text-coastal-sky/70 hover:text-[#1E293B] dark:hover:text-coastal-cream active:scale-95'
              }`
            }
          >
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
            <span className="truncate max-w-full">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export default MobileNav
