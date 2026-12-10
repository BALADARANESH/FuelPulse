import { useState } from 'react'
import { ChevronDown, Car, CheckCircle2 } from 'lucide-react'

const VehicleSelector = ({ vehicles, selected, onSelect }) => {
  const [open, setOpen] = useState(false)

  if (!vehicles || vehicles.length === 0) return null

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-1.5 sm:gap-2 bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] hover:border-coastal-blue rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 transition-all max-w-[145px] min-[400px]:max-w-[190px] sm:max-w-xs shadow-[0_3px_0_#DDD4C1] dark:shadow-[0_3px_0_#12101B]"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <Car className="w-4 h-4 text-coastal-blue dark:text-coastal-sky flex-shrink-0" />
        <span className="text-[#1E293B] dark:text-coastal-cream text-xs sm:text-sm font-bold truncate flex-1 text-left">
          {selected
            ? `${selected.name} (${(selected.regNumber || '').toUpperCase()})`
            : 'Select Vehicle'}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[#486B8A] dark:text-coastal-sky flex-shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />

          {/* Dropdown */}
          <div
            className="absolute top-full mt-2 right-0 sm:right-auto sm:left-0 w-64 max-w-[calc(100vw-2rem)] bg-[#FFFDF8] dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650] rounded-2xl shadow-xl z-20 py-1 overflow-hidden"
            role="listbox"
          >
            {vehicles.map(v => (
              <button
                key={v.id}
                role="option"
                aria-selected={selected?.id === v.id}
                onClick={() => { onSelect(v); setOpen(false) }}
                className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-storm-100 dark:hover:bg-storm-700 transition-colors text-left"
              >
                <div className="w-8 h-8 rounded-lg bg-storm-100 dark:bg-storm-700 flex items-center justify-center flex-shrink-0">
                  <Car className="w-4 h-4 text-storm-600 dark:text-slate-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-storm-900 dark:text-white text-sm font-bold truncate">{v.name}</div>
                  <div className="text-storm-500 dark:text-slate-400 text-xs">
                    <span className="font-mono font-bold uppercase text-storm-800 dark:text-slate-200">
                      {v.regNumber?.toUpperCase()}
                    </span>{' '}
                    · {v.fuelType}
                  </div>
                </div>
                {selected?.id === v.id && (
                  <CheckCircle2 className="w-4 h-4 text-electric-500 dark:text-electric-400 flex-shrink-0" />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default VehicleSelector
