import { useState } from 'react'
import { Edit2, Trash2, Route, ArrowUpDown, Search, MapPin } from 'lucide-react'
import { formatDistance, formatDate } from '../../lib/formatters'
import Badge from '../ui/Badge'
import EmptyState from '../ui/EmptyState'

const TripTable = ({
  trips = [],
  vehicles = [],
  onEdit,
  onDelete,
  onAddFirst,
}) => {
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField, setSortField] = useState('date')
  const [sortAsc, setSortAsc] = useState(false)

  const getVehicleName = (vehicleId) => {
    const v = vehicles.find((item) => item.id === vehicleId)
    return v ? v.name : 'Unknown Vehicle'
  }

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc)
    } else {
      setSortField(field)
      setSortAsc(false)
    }
  }

  const filtered = trips.filter((t) => {
    const s = searchTerm.toLowerCase()
    return (
      (t.startLocation || '').toLowerCase().includes(s) ||
      (t.destination || '').toLowerCase().includes(s) ||
      (t.purpose || '').toLowerCase().includes(s) ||
      (t.notes || '').toLowerCase().includes(s)
    )
  })

  const sorted = [...filtered].sort((a, b) => {
    let valA = a[sortField]
    let valB = b[sortField]

    if (sortField === 'date') {
      valA = a.date?.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime()
      valB = b.date?.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime()
    } else if (typeof valA === 'string') {
      valA = valA.toLowerCase()
      valB = (valB || '').toLowerCase()
    }

    if (valA < valB) return sortAsc ? -1 : 1
    if (valA > valB) return sortAsc ? 1 : -1
    return 0
  })

  if (trips.length === 0) {
    return (
      <EmptyState
        icon={Route}
        title="No trips recorded"
        description="Log your first commute or road trip to track distances and routes."
        action={
          onAddFirst && (
            <button onClick={onAddFirst} className="btn-primary">
              <Route className="w-4 h-4" />
              <span>Record Trip</span>
            </button>
          )
        }
      />
    )
  }

  return (
    <div className="space-y-3">
      {/* Search Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search locations, purpose, notes..."
            className="input-field pl-9 py-1.5 text-xs"
          />
        </div>
        <div className="text-xs text-storm-600 dark:text-slate-400">
          Showing <span className="text-storm-900 dark:text-white font-bold">{sorted.length}</span> trips
        </div>
      </div>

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
              <th className="py-3 px-3">Origin → Destination</th>
              <th className="py-3 px-3 cursor-pointer hover:text-storm-900 dark:hover:text-white" onClick={() => handleSort('distance')}>
                <div className="flex items-center gap-1">
                  <span>Distance</span>
                  <ArrowUpDown className="w-3 h-3" />
                </div>
              </th>
              <th className="py-3 px-3">Start Odo</th>
              <th className="py-3 px-3">End Odo</th>
              <th className="py-3 px-3">Purpose</th>
              <th className="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-storm-200/60 dark:divide-storm-700/50 text-storm-700 dark:text-slate-300">
            {sorted.map((trip) => (
              <tr key={trip.id} className="hover:bg-storm-50/70 dark:hover:bg-storm-800/40 transition-colors">
                <td className="py-3 px-3.5 whitespace-nowrap font-medium text-storm-900 dark:text-white">
                  {formatDate(trip.date, 'DD MMM YYYY')}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-medium text-storm-700 dark:text-slate-300">
                  {getVehicleName(trip.vehicleId)}
                </td>
                <td className="py-3 px-3">
                  <div className="font-semibold text-storm-900 dark:text-white truncate max-w-[200px]">
                    {trip.startLocation} → {trip.destination}
                  </div>
                  {trip.notes && (
                    <div className="text-[11px] text-storm-500 dark:text-slate-500 truncate max-w-[200px]">{trip.notes}</div>
                  )}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-bold text-electric-600 dark:text-electric-400">
                  {formatDistance(trip.distance)}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-mono text-storm-500 dark:text-slate-400">
                  {formatDistance(trip.startOdometer)}
                </td>
                <td className="py-3 px-3 whitespace-nowrap font-mono text-storm-700 dark:text-slate-300">
                  {formatDistance(trip.endOdometer)}
                </td>
                <td className="py-3 px-3 whitespace-nowrap">
                  <Badge variant={trip.purpose === 'Business' ? 'purple' : trip.purpose === 'Office' ? 'blue' : 'slate'}>
                    {trip.purpose || 'Personal'}
                  </Badge>
                </td>
                <td className="py-3 px-3 whitespace-nowrap text-right">
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onEdit(trip)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-700"
                      title="Edit"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDelete(trip)}
                      className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default TripTable
