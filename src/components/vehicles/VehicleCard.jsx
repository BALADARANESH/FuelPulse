import { Car, Bike, Check, Edit2, Trash2, Gauge, Fuel, Calendar, Wrench, Plus } from 'lucide-react'
import { formatDistance, formatCurrency } from '../../lib/formatters'
import Badge from '../ui/Badge'

const VehicleCard = ({
  vehicle,
  isSelected = false,
  onSelect,
  onEdit,
  onDelete,
  onLogRide,
}) => {
  const isBike = vehicle.type === 'Motorcycle' || vehicle.type === 'Scooter'
  const currentOdo = Number(vehicle.currentOdometer || 0)
  const lastServiceOdo = Number(vehicle.lastServiceOdometer || vehicle.initialOdometer || 0)
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceOdo = lastServiceOdo + interval
  const remainingKm = nextServiceOdo - currentOdo

  let serviceStatus = 'green'
  let serviceLabel = `${remainingKm} km until service`
  if (remainingKm < 0) {
    serviceStatus = 'red'
    serviceLabel = `Service overdue by ${Math.abs(remainingKm)} km`
  } else if (remainingKm <= 500) {
    serviceStatus = 'yellow'
    serviceLabel = `Service due soon (${remainingKm} km left)`
  }

  return (
    <div
      className={`card card-hover relative flex flex-col justify-between transition-all ${
        isSelected
          ? 'border-electric-500 bg-storm-50/90 dark:bg-storm-800/95 ring-1 ring-electric-500/40 shadow-lg shadow-electric-500/10'
          : ''
      }`}
    >
      <div>
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-storm-100 dark:bg-storm-900 border border-storm-200 dark:border-storm-700 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-sm">
              {vehicle.imageURL ? (
                <img src={vehicle.imageURL} alt={vehicle.name} className="w-full h-full object-cover" />
              ) : isBike ? (
                <Bike className="w-6 h-6 text-electric-500" />
              ) : (
                <Car className="w-6 h-6 text-electric-500" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-storm-900 dark:text-white line-clamp-1">{vehicle.name}</h3>
              <p className="text-xs font-mono font-bold uppercase text-storm-600 dark:text-slate-400">
                {vehicle.regNumber?.toUpperCase()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Badge variant="blue">{vehicle.fuelType}</Badge>
            {isSelected && (
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                <Check className="w-3 h-3" /> Active
              </span>
            )}
          </div>
        </div>

        {/* Quick Specs */}
        <div className="grid grid-cols-2 gap-2 my-4 p-3 bg-storm-100/70 dark:bg-storm-900/60 rounded-xl border border-storm-200 dark:border-storm-700/60 text-xs">
          <div>
            <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Odometer</span>
            <span className="font-bold text-storm-900 dark:text-slate-200 font-mono">{formatDistance(currentOdo)}</span>
          </div>
          <div>
            <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Tank Capacity</span>
            <span className="font-bold text-storm-900 dark:text-slate-200">
              {vehicle.tankCapacity ? `${vehicle.tankCapacity} ${vehicle.fuelType === 'CNG' ? 'kg' : vehicle.fuelType === 'Electric' ? 'kWh' : 'L'}` : '—'}
            </span>
          </div>
          <div>
            <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Brand / Model</span>
            <span className="font-bold text-storm-900 dark:text-slate-200 truncate block">
              {vehicle.brand || vehicle.model ? `${vehicle.brand || ''} ${vehicle.model || ''}`.trim() : '—'}
            </span>
          </div>
          <div>
            <span className="text-storm-500 dark:text-slate-500 block text-[10px] uppercase font-semibold">Year</span>
            <span className="font-bold text-storm-900 dark:text-slate-200">{vehicle.year || '—'}</span>
          </div>
        </div>

        {/* Service Reminder Chip */}
        <div className="mb-4">
          <Badge variant={serviceStatus} className="w-full justify-center py-1">
            <Wrench className="w-3 h-3 mr-1" />
            <span>{serviceLabel}</span>
          </Badge>
        </div>
      </div>

      {/* Actions footer */}
      <div className="flex items-center justify-between pt-3 border-t border-storm-200 dark:border-storm-700/80 gap-2">
        {!isSelected ? (
          <button
            onClick={() => onSelect(vehicle)}
            className="btn-secondary text-xs py-1.5 flex-1"
          >
            Select Vehicle
          </button>
        ) : (
          <span className="text-xs text-electric-600 dark:text-electric-400 font-semibold flex-1">
            Currently Selected
          </span>
        )}

        {onLogRide && (
          <button
            type="button"
            onClick={() => onLogRide(vehicle)}
            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-electric-500/10 text-electric-600 dark:text-electric-400 hover:bg-electric-500/20 border border-electric-500/30 flex items-center gap-1 transition-colors"
            title="Log km ridden for this vehicle"
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>+ Log km</span>
          </button>
        )}

        <div className="flex items-center gap-1">
          <button
            onClick={() => onEdit(vehicle)}
            className="p-2 rounded-xl text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white hover:bg-storm-100 dark:hover:bg-storm-700 transition-colors"
            title="Edit vehicle"
          >
            <Edit2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => onDelete(vehicle)}
            className="p-2 rounded-xl text-red-500 dark:text-red-400 hover:text-red-600 dark:hover:text-red-300 hover:bg-red-500/10 transition-colors"
            title="Delete vehicle"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default VehicleCard
