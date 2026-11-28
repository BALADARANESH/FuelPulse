import { MapPin, Building, Star, Edit2, Trash2, Tag, TrendingDown } from 'lucide-react'
import { formatCurrency } from '../../lib/formatters'
import Badge from '../ui/Badge'
import EmptyState from '../ui/EmptyState'

const StationList = ({
  stations = [],
  fuelEntries = [],
  onEdit,
  onDelete,
  onToggleFavorite,
  onAddFirst,
}) => {
  // Compute average fuel price recorded at each station
  const stationStats = stations.map((st) => {
    const matchedEntries = fuelEntries.filter(
      (e) => (e.stationName || '').trim().toLowerCase() === st.name.trim().toLowerCase()
    )
    let avgPrice = 0
    if (matchedEntries.length > 0) {
      const sum = matchedEntries.reduce((acc, e) => acc + (Number(e.pricePerUnit) || 0), 0)
      avgPrice = sum / matchedEntries.length
    } else if (st.manualPrice) {
      avgPrice = Number(st.manualPrice)
    }
    return {
      ...st,
      entriesCount: matchedEntries.length,
      averagePrice: avgPrice > 0 ? avgPrice : null,
    }
  })

  if (stations.length === 0) {
    return (
      <EmptyState
        icon={MapPin}
        title="No fuel stations added"
        description="Save your favourite petrol bunks to quickly auto-fill prices and station names when refuelling."
        action={
          onAddFirst && (
            <button onClick={onAddFirst} className="btn-primary">
              <MapPin className="w-4 h-4" />
              <span>Add Fuel Station</span>
            </button>
          )
        }
      />
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {stationStats.map((station) => (
        <div key={station.id} className="card card-hover flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-electric-500/15 border border-electric-500/30 text-electric-400">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white line-clamp-1">{station.name}</h4>
                  <p className="text-xs text-slate-400">{station.brand}</p>
                </div>
              </div>

              <button
                onClick={() => onToggleFavorite(station)}
                className={`p-1.5 rounded-lg transition-colors ${
                  station.isFavorite
                    ? 'text-amber-400 bg-amber-400/10'
                    : 'text-slate-500 hover:text-slate-300'
                }`}
                title={station.isFavorite ? 'Remove favorite' : 'Set as favorite'}
              >
                <Star className={`w-4 h-4 ${station.isFavorite ? 'fill-current' : ''}`} />
              </button>
            </div>

            <div className="space-y-1.5 my-3 text-xs text-slate-300">
              {station.location && (
                <p className="text-slate-400 text-[11px] truncate">{station.location}</p>
              )}
              {(station.city || station.state) && (
                <p className="text-slate-400 text-[11px]">
                  {[station.city, station.state].filter(Boolean).join(', ')}
                </p>
              )}

              {/* Price & Refuel Stats */}
              <div className="mt-3 pt-3 border-t border-navy-700/60 grid grid-cols-2 gap-2">
                <div className="p-2 rounded-xl bg-navy-900/60 border border-navy-700/60">
                  <span className="text-[10px] uppercase font-semibold text-slate-500 block">Avg Price</span>
                  <span className="font-bold text-white text-xs">
                    {station.averagePrice ? `${formatCurrency(station.averagePrice)}/L` : '—'}
                  </span>
                </div>
                <div className="p-2 rounded-xl bg-navy-900/60 border border-navy-700/60">
                  <span className="text-[10px] uppercase font-semibold text-slate-500 block">Refuels Logged</span>
                  <span className="font-bold text-electric-400 text-xs">
                    {station.entriesCount} times
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-1 pt-3 border-t border-navy-700/60">
            <button
              onClick={() => onEdit(station)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-navy-700"
              title="Edit"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onDelete(station)}
              className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10"
              title="Delete"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

export default StationList
