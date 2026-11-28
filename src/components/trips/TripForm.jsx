import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import { Route, MapPin, Calendar, Gauge, AlertCircle, Check, RotateCcw } from 'lucide-react'
import { TRIP_PURPOSES } from '../../lib/formatters'
import { useAuth } from '../../context/AuthContext'
import { checkAndTriggerServiceAlert } from '../../lib/emailService'

const TripForm = ({
  vehicles = [],
  selectedVehicle = null,
  initialData = null,
  existingTrips = [],
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const { user } = useAuth()
  const [vehicleId, setVehicleId] = useState(
    initialData?.vehicleId || selectedVehicle?.id || (vehicles[0]?.id || '')
  )

  const activeVehicle = vehicles.find((v) => v.id === vehicleId) || selectedVehicle

  const [date, setDate] = useState(
    initialData?.date
      ? dayjs(initialData.date?.toDate ? initialData.date.toDate() : initialData.date).format('YYYY-MM-DD')
      : dayjs().format('YYYY-MM-DD')
  )
  const [startLocation, setStartLocation] = useState(initialData?.startLocation || '')
  const [destination, setDestination] = useState(initialData?.destination || '')
  const [startOdometer, setStartOdometer] = useState(initialData?.startOdometer ? String(initialData.startOdometer) : '')
  const [endOdometer, setEndOdometer] = useState(initialData?.endOdometer ? String(initialData.endOdometer) : '')
  const [distanceInput, setDistanceInput] = useState(initialData?.distance ? String(initialData.distance) : '')
  const [purpose, setPurpose] = useState(initialData?.purpose || 'Personal')
  const [notes, setNotes] = useState(initialData?.notes || '')
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')

  // Auto-fill starting odometer from vehicle's current odometer
  useEffect(() => {
    if (!initialData && activeVehicle?.currentOdometer && !startOdometer) {
      setStartOdometer(String(activeVehicle.currentOdometer))
    }
  }, [activeVehicle, initialData])

  const startOdo = parseFloat(startOdometer) || 0
  const endOdo = parseFloat(endOdometer) || 0
  const distance = Math.max(0, endOdo - startOdo)

  // Handle user typing distance directly
  const handleDistanceInputChange = (val) => {
    setDistanceInput(val)
    const d = parseFloat(val) || 0
    if (d >= 0) {
      setEndOdometer(String(startOdo + d))
    }
  }

  // Handle user typing ending odometer
  const handleEndOdoChange = (val) => {
    setEndOdometer(val)
    const e = parseFloat(val) || 0
    if (e >= startOdo) {
      setDistanceInput(String(e - startOdo))
    }
  }

  const handleQuickAddTripKm = (km) => {
    const curDist = parseFloat(distanceInput) || 0
    const nextDist = curDist + km
    setDistanceInput(String(nextDist))
    setEndOdometer(String(startOdo + nextDist))
  }

  // Inconsistency & duplicate checks
  useEffect(() => {
    if (endOdo > 0 && startOdo > 0) {
      if (endOdo < startOdo) {
        setError('Ending odometer must be greater than or equal to starting odometer.')
      } else {
        setError('')
      }

      // Check potential overlap with other trips
      const overlap = existingTrips.find(
        (t) =>
          t.vehicleId === vehicleId &&
          t.id !== initialData?.id &&
          ((startOdo >= t.startOdometer && startOdo < t.endOdometer) ||
            (endOdo > t.startOdometer && endOdo <= t.endOdometer))
      )
      if (overlap) {
        setWarning(`Note: This odometer range overlaps with a recorded trip on ${dayjs(overlap.date).format('DD MMM')}.`)
      } else {
        setWarning('')
      }
    }
  }, [startOdo, endOdo, existingTrips, vehicleId, initialData])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!vehicleId) {
      setError('Please select a vehicle.')
      return
    }

    if (!startLocation.trim() || !destination.trim()) {
      setError('Please provide starting location and destination.')
      return
    }

    if (endOdo < startOdo) {
      setError('Ending odometer must be greater than or equal to starting odometer.')
      return
    }

    try {
      await onSubmit({
        vehicleId,
        date: new Date(date).toISOString(),
        startLocation,
        destination,
        startOdometer: startOdo,
        endOdometer: endOdo,
        distance,
        purpose,
        notes,
      })

      // Check if this new odometer reading triggers a service due soon or overdue email alert!
      if (activeVehicle) {
        checkAndTriggerServiceAlert(activeVehicle, endOdo, user)
      }
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to save trip.')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {warning && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{warning}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Vehicle *</label>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className="input-field"
            required
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Trip Date *</label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      {/* Locations */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Starting Location *</label>
          <input
            type="text"
            required
            value={startLocation}
            onChange={(e) => setStartLocation(e.target.value)}
            placeholder="e.g. Indiranagar, Bengaluru"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Destination *</label>
          <input
            type="text"
            required
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="e.g. Electronic City"
            className="input-field"
          />
        </div>
      </div>

      {/* Odometers & Calculated Distance */}
      <div className="p-3.5 bg-storm-50/70 dark:bg-storm-900/60 rounded-xl border border-storm-200 dark:border-storm-700/60 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="label">Starting Odometer (km) *</label>
            <input
              type="number"
              required
              value={startOdometer}
              onChange={(e) => {
                setStartOdometer(e.target.value)
                const s = parseFloat(e.target.value) || 0
                const d = parseFloat(distanceInput) || 0
                if (d > 0) setEndOdometer(String(s + d))
              }}
              placeholder="e.g. 1029"
              className="input-field font-mono font-bold text-storm-900 dark:text-white"
            />
          </div>

          <div>
            <label className="label">Distance Travelled (km)</label>
            <input
              type="number"
              step="0.1"
              value={distanceInput}
              onChange={(e) => handleDistanceInputChange(e.target.value)}
              placeholder="e.g. 40"
              className="input-field font-mono font-bold text-electric-600 dark:text-electric-400"
            />
          </div>

          <div>
            <label className="label">Ending Odometer (km) *</label>
            <input
              type="number"
              required
              value={endOdometer}
              onChange={(e) => handleEndOdoChange(e.target.value)}
              placeholder="e.g. 1069"
              className="input-field font-mono font-bold text-storm-900 dark:text-white"
            />
          </div>
        </div>

        {/* Quick add chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="text-[11px] text-storm-500 dark:text-slate-400 font-semibold">Quick Trip:</span>
          {[10, 25, 40, 50, 90, 100].map((km) => (
            <button
              key={km}
              type="button"
              onClick={() => handleQuickAddTripKm(km)}
              className="px-2 py-0.5 rounded-lg bg-white dark:bg-storm-800 hover:bg-electric-500/15 border border-storm-200 dark:border-storm-700 text-storm-700 dark:text-slate-300 font-mono text-[11px] font-semibold transition-colors"
            >
              +{km} km
            </button>
          ))}
          <div className="ml-auto text-xs font-bold text-electric-600 dark:text-electric-400">
            Total Distance: {distance.toFixed(1)} km
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Trip Purpose</label>
          <select
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            className="input-field"
          >
            {TRIP_PURPOSES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Notes (Optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Client visit, heavy ring road traffic"
            className="input-field text-xs"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-storm-200 dark:border-storm-700/80">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="btn-ghost"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isLoading || Boolean(error)}
          className="btn-primary"
        >
          {isLoading ? 'Saving...' : initialData ? 'Update Trip' : 'Save Trip'}
        </button>
      </div>
    </form>
  )
}

export default TripForm
