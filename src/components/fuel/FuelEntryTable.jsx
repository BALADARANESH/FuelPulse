import { useState, useMemo } from 'react'
import {
  Edit2, Trash2, ExternalLink, Fuel, Calendar,
  Receipt, ArrowUpDown, Search, Zap
} from 'lucide-react'
import {
  formatCurrency, formatDistance, formatDate, formatQuantity, formatMileage
} from '../../lib/formatters'
import { getEntryEfficiency } from '../../lib/mileageEngine'
import Badge from '../ui/Badge'
import EmptyState from '../ui/EmptyState'

const FuelEntryTable = ({
  entries = [],
  vehicles = [],
  onEdit,
  onDelete,
  onAddFirst,
}) => {
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField, setSortField] = useState('date')
  const [sortAsc, setSortAsc] = useState(false)

  // Map vehicleId to vehicle object
  const vehicleMap = useMemo(() => {
    const map = {}
    vehicles.forEach((v) => {
      map[v.id] = v
    })
    return map
  }, [vehicles])

  // Build sorted list chronologically ascending first to establish previous entries
  const enrichedEntries = useMemo(() => {
    const sortedChrono = [...entries].sort((a, b) => {
      const odoDiff = (Number(a.odometer) || 0) - (Number(b.odometer) || 0)
      if (odoDiff !== 0) return odoDiff
      const dateA = a.date?.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime()
      const dateB = b.date?.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime()
      return dateA - dateB
    })

    // Compute previous entry & previous actual refuel per vehicle
    const lastEntryByVehicle = {}
    const lastRefuelByVehicle = {}
    return sortedChrono.map((e) => {
      const v = vehicleMap[e.vehicleId]
      const qty = Number(e.quantity) || 0
      const isRefuel = e.fillingType !== 'no_refuel' && e.entryMode !== 'no_refuel' && qty > 0
      const prev = lastEntryByVehicle[e.vehicleId] || null
      const prevRefuel = isRefuel ? (lastRefuelByVehicle[e.vehicleId] || null) : null
      const eff = getEntryEfficiency(e, prev, v, prevRefuel)
      lastEntryByVehicle[e.vehicleId] = e
      if (isRefuel) lastRefuelByVehicle[e.vehicleId] = e
      return {
        ...e,
        computedDistance: eff.distance,
        refuelSpanDistance: eff.refuelSpanDistance,
        mileage: eff.mileage,
        costPerKm: eff.costPerKm,
        hitReserve: eff.hitReserve,
        beforeReserveKm: eff.beforeReserveKm,
        afterReserveKm: eff.afterReserveKm,
      }
    })
  }, [entries, vehicleMap])

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  const filtered = enrichedEntries.filter((e) => {
    const s = searchTerm.toLowerCase()
    const v = vehicleMap[e.vehicleId]
    return (
      (e.stationName || '').toLowerCase().includes(s) ||
      (e.brand || '').toLowerCase().includes(s) ||
      (e.fuelType || '').toLowerCase().includes(s) ||
      (e.notes || '').toLowerCase().includes(s) ||
      (v?.name || '').toLowerCase().includes(s) ||
      (v?.regNumber || '').toLowerCase().includes(s)
    )
  })

  const sorted = [...filtered].sort((a, b) => {
    let valA = a[sortField]
    let valB = b[sortField]

    if (sortField === 'date') {
      valA = a.date?.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime()
      valB = b.date?.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime()
    } else if (sortField === 'mileage') {
      valA = Number(a.mileage) || 0
      valB = Number(b.mileage) || 0
    } else if (typeof valA === 'string') {
      valA = valA.toLowerCase()
      valB = (valB || '').toLowerCase()
    }

    if (valA < valB) return sortAsc ? -1 : 1
    if (valA > valB) return sortAsc ? 1 : -1
    return 0
  })

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={Fuel}
        title="No fuel entries recorded"
        description="Add your first fuel purchase to start calculating mileage and expense trends."
        action={
          onAddFirst && (
            <button onClick={onAddFirst} className="btn-primary">
              <Fuel className="w-4 h-4" />
              <span>Add Fuel Entry</span>
            </button>
          )
        }
      />
    )
  }

  return (
    <div className="space-y-3">
      {/* Search & Filter Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search station, vehicle, notes..."
            className="input-field pl-9 py-1.5 text-xs"
          />
        </div>
        <div className="text-xs text-storm-600 dark:text-slate-400">
          Showing <span className="text-storm-900 dark:text-white font-bold">{sorted.length}</span> entries
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-storm-200 dark:border-storm-700/80 bg-white dark:bg-storm-900/60 shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-storm-50 dark:bg-storm-800/80 text-storm-600 dark:text-slate-400 border-b border-storm-200 dark:border-storm-700/80 uppercase font-semibold">
            <tr>
              <th className="py-3 px-3.5 cursor-pointer hover:text-storm-900 dark:hover:text-white" onClick={() => handleSort('date')}>
                <div className="flex items-center gap-1">
                  <span>Date</span>
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="py-3 px-3">Vehicle</th>
              <th className="py-3 px-3">Station & Brand</th>
              <th className="py-3 px-3 cursor-pointer hover:text-storm-900 dark:hover:text-white" onClick={() => handleSort('quantity')}>
                <div className="flex items-center gap-1">
                  <span>Quantity</span>
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="py-3 px-3 cursor-pointer hover:text-storm-900 dark:hover:text-white" onClick={() => handleSort('amountPaid')}>
                <div className="flex items-center gap-1">
                  <span>Amount (₹)</span>
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="py-3 px-3 cursor-pointer hover:text-storm-900 dark:hover:text-white" onClick={() => handleSort('odometer')}>
                <div className="flex items-center gap-1">
                  <span>Odometer</span>
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="py-3 px-3 cursor-pointer hover:text-storm-900 dark:hover:text-white" onClick={() => handleSort('mileage')}>
                <div className="flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  <span>Mileage</span>
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="py-3 px-3">Filling</th>
              <th className="py-3 px-3">Receipt</th>
              <th className="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-storm-200/60 dark:divide-storm-700/50 text-storm-700 dark:text-slate-300">
            {sorted.map((entry) => {
              const v = vehicleMap[entry.vehicleId]
              const isNoRefuel =
                entry.entryMode === 'no_refuel' ||
                entry.fillingType === 'no_refuel' ||
                (Number(entry.quantity) === 0 && Number(entry.amountPaid) === 0)
              return (
                <tr key={entry.id} className="hover:bg-storm-50/70 dark:hover:bg-storm-800/40 transition-colors">
                  <td className="py-3 px-3.5 whitespace-nowrap font-medium text-storm-900 dark:text-white">
                    {formatDate(entry.date, 'DD MMM YYYY')}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="font-semibold text-storm-900 dark:text-white truncate max-w-[140px]">
                      {v?.name || 'Vehicle'}
                    </div>
                    {v?.regNumber && (
                      <div className="text-[11px] font-mono font-bold uppercase text-storm-500 dark:text-slate-400">
                        {v.regNumber.toUpperCase()}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-storm-900 dark:text-white truncate max-w-[150px]">
                      {isNoRefuel ? 'On Existing Tank Fuel' : entry.stationName || 'Fuel Station'}
                    </div>
                    <div className="text-[11px] text-storm-500 dark:text-slate-400">
                      {isNoRefuel ? 'No Refuel Ride' : entry.brand || entry.fuelType}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-bold text-storm-800 dark:text-slate-200">
                    {isNoRefuel ? <span className="text-storm-500 dark:text-slate-400">No Refuel</span> : formatQuantity(entry.quantity, entry.fuelType)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-bold text-emerald-600 dark:text-emerald-400">
                    {isNoRefuel ? <span className="text-storm-500 dark:text-slate-400">₹0</span> : formatCurrency(entry.amountPaid)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap font-mono text-storm-700 dark:text-slate-300">
                    <div>{formatDistance(entry.odometer)}</div>
                    {Number(entry.speedometerPrev) > 0 && Number(entry.speedometerCurr) > 0 && (
                      <div className="text-[10px] text-coastal-blue dark:text-coastal-sky">
                        {entry.speedometerPrev} → {entry.speedometerCurr}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {isNoRefuel ? (
                      <div>
                        <span className="font-bold text-coastal-blue dark:text-coastal-sky font-mono text-xs">
                          +{formatDistance(entry.computedDistance || entry.distance || 0)}
                        </span>
                        {entry.hitReserve && (
                          <span className="block text-[10px] text-[#A84D30] dark:text-coastal-peach font-mono">
                            Before {entry.beforeReserveKm} · After {entry.afterReserveKm}
                          </span>
                        )}
                      </div>
                    ) : entry.mileage > 0 ? (
                      <div>
                        <span className="font-bold text-amber-500 dark:text-amber-400 font-mono text-xs">
                          {formatMileage(entry.mileage, entry.fuelType)}
                        </span>
                        {(entry.refuelSpanDistance > 0 || entry.computedDistance > 0) && (
                          <span className="block text-[10px] text-storm-500 dark:text-slate-400 font-mono">
                            +{formatDistance(entry.refuelSpanDistance || entry.computedDistance)}
                          </span>
                        )}
                        {entry.hitReserve && (
                          <span className="block text-[10px] text-[#A84D30] dark:text-coastal-peach font-mono">
                            Res: {entry.beforeReserveKm}+{entry.afterReserveKm} km
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-storm-400 dark:text-slate-600 font-mono">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={isNoRefuel ? 'yellow' : entry.fillingType === 'full' ? 'green' : 'blue'}>
                        {isNoRefuel ? 'No Refuel' : entry.fillingType === 'full' ? 'Full Tank' : entry.fillingType}
                      </Badge>
                      {entry.hitReserve && (
                        <Badge variant="yellow">Reserve</Badge>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {entry.receiptURL ? (
                      <a
                        href={entry.receiptURL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-electric-400 hover:text-electric-300 inline-flex items-center gap-1"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>View</span>
                      </a>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-right">
                    <div className="flex items-center justify-end gap-1">
                      {onEdit && (
                        <button
                          onClick={() => onEdit(entry)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-700"
                          title="Edit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDelete && (
                        <button
                          onClick={() => onDelete(entry)}
                          className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default FuelEntryTable
