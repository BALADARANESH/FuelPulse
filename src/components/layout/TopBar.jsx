import { Menu, Sun, Moon } from 'lucide-react'
import { useTheme } from '../../context/ThemeContext'
import { useVehicle } from '../../context/VehicleContext'
import VehicleSelector from '../vehicles/VehicleSelector'
import logoIcon from '../../assets/logo-icon.svg'

const TopBar = ({ onMenuClick }) => {
  const { isDark, toggleTheme } = useTheme()
  const { vehicles, selectedVehicle, switchVehicle } = useVehicle()

  return (
    <header className="bg-[#FAF8F1] dark:bg-storm-900 border-b border-coastal-sky/70 dark:border-storm-700/80 px-4 py-3 flex items-center gap-3 sticky top-0 z-20">
      {/* Mobile menu button */}
      <button
        onClick={onMenuClick}
        className="lg:hidden p-2 rounded-lg text-storm-600 dark:text-coastal-sky hover:text-[#162636] dark:hover:text-coastal-cream hover:bg-coastal-sky/20 dark:hover:bg-storm-800 transition-colors"
        aria-label="Open menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Mobile logo */}
      <div className="lg:hidden flex items-center gap-2">
        <img src={logoIcon} alt="FuelPulse" className="w-8 h-8 object-contain" />
        <span className="text-[#162636] dark:text-coastal-cream font-black text-sm tracking-tight">FuelPulse</span>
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
          className="p-2.5 rounded-xl border border-coastal-sky dark:border-storm-700 bg-white dark:bg-storm-800 text-storm-600 dark:text-coastal-peach hover:border-coastal-blue active:scale-95 transition-colors shadow-sm"
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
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
