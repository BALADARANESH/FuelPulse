import { Menu, Sun, Moon, ShieldCheck } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'
import { useVehicle } from '../../context/VehicleContext'
import { isAdminUser } from '../../lib/firestore'
import VehicleSelector from '../vehicles/VehicleSelector'
import logoIcon from '../../assets/logo-icon.svg'

const TopBar = ({ onMenuClick }) => {
  const { isDark, toggleTheme } = useTheme()
  const { user } = useAuth()
  const { vehicles, selectedVehicle, switchVehicle } = useVehicle()
  const adminMode = isAdminUser(user)

  return (
    <header className="bg-[#FAF7EE] dark:bg-[#221F30] border-b border-[#DFD7C4] dark:border-[#3A3650] px-4 py-3 flex items-center gap-3 sticky top-0 z-20">
      {/* Mobile menu button */}
      <button
        onClick={onMenuClick}
        className="lg:hidden p-2 rounded-lg text-[#486B8A] dark:text-coastal-sky hover:text-[#1E293B] dark:hover:text-coastal-cream hover:bg-coastal-peach/20 dark:hover:bg-[#2E2A3E] transition-colors"
        aria-label="Open menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile logo */}
      <div className="lg:hidden flex items-center gap-2 flex-shrink-0">
        <img src={logoIcon} alt="FuelPulse" className="w-7 h-7 sm:w-8 sm:h-8 object-contain" />
        <span className="text-[#1E293B] dark:text-coastal-cream font-black text-sm tracking-tight hidden min-[360px]:inline">FuelPulse</span>
      </div>

      {/* Vehicle Selector or Admin Portal badge */}
      <div className="flex-1 min-w-0 flex justify-end sm:justify-center lg:justify-start">
        {adminMode ? (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-coastal-sky/25 dark:bg-coastal-blue/20 border border-coastal-sky dark:border-coastal-blue/40 text-xs font-bold text-[#1E293B] dark:text-coastal-cream">
            <ShieldCheck className="w-4 h-4 text-coastal-blue dark:text-coastal-sky" />
            <span className="truncate">Admin Database &amp; Telemetry Portal</span>
          </div>
        ) : (
          vehicles.length > 0 && (
            <VehicleSelector
              vehicles={vehicles}
              selected={selectedVehicle}
              onSelect={switchVehicle}
            />
          )
        )}
      </div>

      {/* Right actions: Theme Switcher */}
      <div className="flex items-center gap-2">
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-xl border border-[#DFD7C4] dark:border-[#3A3650] bg-[#FFFDF8] dark:bg-[#272436] shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B] text-[#486B8A] dark:text-coastal-peach hover:border-coastal-blue active:translate-y-[1px] transition-all"
          title={isDark ? 'Switch to Pastel Light Mode' : 'Switch to Twilight Dark Mode'}
          aria-label="Toggle theme"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-coastal-peach" />
          ) : (
            <Moon className="w-4 h-4 text-coastal-blue" />
          )}
        </button>
      </div>
    </header>
  )
}

export default TopBar
