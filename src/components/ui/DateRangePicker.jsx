import { useState } from 'react'
import dayjs from 'dayjs'
import { Calendar } from 'lucide-react'

export const DATE_PRESETS = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: 'this_week', label: 'This Week' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'last_3_months', label: 'Last 3 Months' },
  { id: 'last_6_months', label: 'Last 6 Months' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom Range' },
]

export const getPresetRange = (presetId) => {
  const now = dayjs()
  switch (presetId) {
    case 'today':
      return { start: now.startOf('day'), end: now.endOf('day'), label: 'Today' }
    case 'this_week':
      return { start: now.startOf('week'), end: now.endOf('week'), label: 'This Week' }
    case 'this_month':
      return { start: now.startOf('month'), end: now.endOf('month'), label: 'This Month' }
    case 'last_month': {
      const lastM = now.subtract(1, 'month')
      return { start: lastM.startOf('month'), end: lastM.endOf('month'), label: 'Last Month' }
    }
    case 'last_3_months':
      return { start: now.subtract(3, 'month').startOf('day'), end: now.endOf('day'), label: 'Last 3 Months' }
    case 'last_6_months':
      return { start: now.subtract(6, 'month').startOf('day'), end: now.endOf('day'), label: 'Last 6 Months' }
    case 'this_year':
      return { start: now.startOf('year'), end: now.endOf('year'), label: 'This Year' }
    case 'all':
    default:
      return { start: null, end: null, label: 'All Time' }
  }
}

const DateRangePicker = ({ selectedPreset = 'all', onRangeChange, customStart, customEnd }) => {
  const [showCustom, setShowCustom] = useState(selectedPreset === 'custom')
  const [startDate, setStartDate] = useState(customStart || '')
  const [endDate, setEndDate] = useState(customEnd || '')

  const handlePresetSelect = (id) => {
    if (id === 'custom') {
      setShowCustom(true)
      onRangeChange({ id: 'custom', start: startDate ? dayjs(startDate) : null, end: endDate ? dayjs(endDate) : null })
    } else {
      setShowCustom(false)
      const range = getPresetRange(id)
      onRangeChange({ id, ...range })
    }
  }

  const handleCustomApply = () => {
    if (startDate && endDate) {
      onRangeChange({
        id: 'custom',
        start: dayjs(startDate).startOf('day'),
        end: dayjs(endDate).endOf('day'),
        label: `${dayjs(startDate).format('DD/MM/YY')} - ${dayjs(endDate).format('DD/MM/YY')}`,
      })
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 bg-navy-900 border border-navy-700 rounded-xl p-1 overflow-x-auto max-w-full">
        <Calendar className="w-4 h-4 text-slate-400 ml-2 mr-1 flex-shrink-0" />
        {DATE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => handlePresetSelect(p.id)}
            className={`px-3 py-1 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
              selectedPreset === p.id
                ? 'bg-electric-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-navy-800'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {showCustom && (
        <div className="flex items-center gap-2 bg-navy-900 border border-navy-700 p-1.5 rounded-xl">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="bg-navy-800 border border-navy-700 text-xs text-white px-2 py-1 rounded-lg focus:outline-none focus:border-electric-500"
          />
          <span className="text-slate-500 text-xs">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="bg-navy-800 border border-navy-700 text-xs text-white px-2 py-1 rounded-lg focus:outline-none focus:border-electric-500"
          />
          <button
            type="button"
            onClick={handleCustomApply}
            className="px-2.5 py-1 bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold rounded-lg"
          >
            Apply
          </button>
        </div>
      )}
    </div>
  )
}

export default DateRangePicker
