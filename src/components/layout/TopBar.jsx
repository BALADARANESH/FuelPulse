import { Menu, Sun, Moon } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { useVehicle } from '../../context/VehicleContext'
import VehicleSelector from '../vehicles/VehicleSelector'
import logoIcon from '../../assets/logo-icon.svg'

const TopBar = ({ onMenuClick }) => {
  const { isDark, toggleTheme } = useTheme()
  const { vehicles, selectedVehicle, switchVehicle } = useVehicle()

  return (
    <header className="bg-white/95 dark:bg-storm-900/95 backdrop-blur-md border-b border-storm-200 dark:border-storm-700/80 px-4 py-3 flex items-center gap-3 sticky top-0 z-20 transition-colors duration-200">
      {/* Mobile menu button */}
      <button
        onClick={onMenuClick}
        className="lg:hidden p-2 rounded-lg text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white hover:bg-storm-100 dark:hover:bg-storm-800 transition-colors"
        aria-label="Open menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile logo */}
      <div className="lg:hidden flex items-center gap-2">
        <img src={logoIcon} alt="FuelPulse" className="w-8 h-8 object-contain" />
        <span className="text-storm-900 dark:text-white font-black text-sm tracking-tight">FuelPulse</span>
      </div>

      {/* Vehicle Selector */}
      <div className="flex-1 flex justify-center lg:justify-start">
        {vehicles.length > 0 && (
          <VehicleSelector
            vehicles={vehicles}
            selected={selectedVehicle}
            onSelect={switchVehicle}
          />
        )}
      </div>

      {/* Right actions: Theme Switcher */}
      <div className="flex items-center gap-2">
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-xl border border-storm-200 dark:border-storm-700 bg-storm-100/60 dark:bg-storm-800 text-storm-700 dark:text-electric-400 hover:scale-105 active:scale-95 transition-all shadow-sm"
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400 animate-spin-slow" />
          ) : (
            <Moon className="w-4 h-4 text-storm-700" />
          )}
        </button>
      </div>
    </header>
  )
}

export default TopBar
