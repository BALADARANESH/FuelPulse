import { useState } from 'react'
import { ChevronDown, Car, CheckCircle2 } from 'lucide-react'

const VehicleSelector = ({ vehicles, selected, onSelect }) => {
  const [open, setOpen] = useState(false)

  if (!vehicles || vehicles.length === 0) return null

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center gap-2 bg-white dark:bg-storm-800 border border-storm-200 dark:border-storm-600 hover:border-electric-400 rounded-xl px-3 py-2 transition-colors max-w-[200px] lg:max-w-xs shadow-sm"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <Car className="w-4 h-4 text-electric-500 dark:text-electric-400 flex-shrink-0" />
        <span className="text-storm-900 dark:text-white text-sm font-semibold truncate flex-1 text-left">
          {selected
            ? `${selected.name} (${(selected.regNumber || '').toUpperCase()})`
            : 'Select Vehicle'}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-storm-500 dark:text-slate-400 flex-shrink-0 transition-transform duration-200 ${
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
            className="absolute top-full mt-1.5 left-0 w-64 bg-white dark:bg-storm-800 border border-storm-200 dark:border-storm-700 rounded-xl shadow-xl z-20 py-1 overflow-hidden"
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
