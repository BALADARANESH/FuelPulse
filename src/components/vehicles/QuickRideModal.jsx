import { useState, useEffect, useMemo } from 'react'
import { Gauge, AlertTriangle } from 'lucide-react'
import Modal from '../ui/Modal'
import { useAuth } from '../../context/AuthContext'
import { useVehicle } from '../../context/VehicleContext'
import { addFuelEntry, addTrip, updateVehicle } from '../../lib/firestore'
import { checkAndTriggerServiceAlert } from '../../lib/emailService'
import toast from 'react-hot-toast'

const QuickRideModal = ({ isOpen, onClose, defaultVehicle = null }) => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [vehicleId, setVehicleId] = useState(
    defaultVehicle?.id || selectedVehicle?.id || (vehicles[0]?.id || '')
  )
  const [entryMode, setEntryMode] = useState('speedometer') // 'speedometer' | 'distance'
  const [currentSpeedo, setCurrentSpeedo] = useState('')
  const [distanceKm, setDistanceKm] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const fallbackId = defaultVehicle?.id || selectedVehicle?.id || vehicles[0]?.id || ''
    if (fallbackId && !vehicleId) setVehicleId(fallbackId)
  }, [defaultVehicle, selectedVehicle, vehicles, vehicleId])

  const activeVehicle = useMemo(() => {
    return vehicles.find((v) => v.id === vehicleId) || defaultVehicle || selectedVehicle
  }, [vehicles, vehicleId, defaultVehicle, selectedVehicle])

  const prevOdo = Number(
    activeVehicle?.currentOdometer || activeVehicle?.initialOdometer || 0
  )

  const addedDistance = useMemo(() => {
    if (entryMode === 'speedometer') {
      const curr = parseFloat(currentSpeedo) || 0
      return curr > prevOdo ? Number((curr - prevOdo).toFixed(1)) : 0
    }
    const d = parseFloat(distanceKm) || 0
    return d > 0 ? Number(d.toFixed(1)) : 0
  }, [entryMode, currentSpeedo, distanceKm, prevOdo])

  const newOdometer = useMemo(() => {
    if (entryMode === 'speedometer') {
      const curr = parseFloat(currentSpeedo) || 0
      return curr > 0 ? curr : prevOdo
    }
    return prevOdo + addedDistance
  }, [entryMode, currentSpeedo, prevOdo, addedDistance])

  const serviceImpact = useMemo(() => {
    if (!activeVehicle) return null
    const lastServiceOdo = Number(
      activeVehicle.lastServiceOdometer || activeVehicle.initialOdometer || 0
    )
    const interval = Number(activeVehicle.serviceIntervalKm || 3000)
    const nextServiceOdo = lastServiceOdo + interval
    const remaining = nextServiceOdo - newOdometer
    return {
      nextServiceOdo,
      remaining,
      absRemaining: Math.abs(remaining),
      isOverdue: remaining < 0,
      isApproaching: remaining <= 500,
    }
  }, [activeVehicle, newOdometer])

  const handleSave = async (e) => {
    e.preventDefault()
    if (!user || !activeVehicle) return

    if (entryMode === 'speedometer') {
      const curr = parseFloat(currentSpeedo)
      if (!curr || curr <= prevOdo) {
        toast.error(`Enter a destination speedometer reading higher than ${prevOdo} km.`)
        return
      }
    } else if (addedDistance <= 0) {
      toast.error('Please enter the kilometers you rode.')
      return
    }

    setSaving(true)
    try {
      // 1. Update vehicle speedometer in DB
      await updateVehicle(user.uid, activeVehicle.id, {
        currentOdometer: newOdometer,
      })

      // 2. Log into fuel_entries (no_refuel) so Remaining Range & Mileage update accurately!
      await addFuelEntry(
        user.uid,
        {
          vehicleId: activeVehicle.id,
          date: new Date().toISOString(),
          entryMode: 'no_refuel',
          fuelType: activeVehicle.fuelType || 'Petrol',
          stationName: 'On Existing Tank Fuel',
          brand: 'Destination Speedometer Update',
          pricePerUnit: 0,
          quantity: 0,
          amountPaid: 0,
          odometer: newOdometer,
          distance: addedDistance,
          odometerMode: entryMode,
          speedometerPrev: prevOdo,
          speedometerCurr: newOdometer,
          fillingType: 'no_refuel',
          paymentMethod: 'N/A',
          notes: notes.trim() || `Reached destination @ ${newOdometer} km (+${addedDistance} km without refuel)`,
          receiptURL: '',
        },
        { skipOdometerSync: true }
      )

      // 3. Record matching trip history entry
      await addTrip(
        user.uid,
        {
          vehicleId: activeVehicle.id,
          date: new Date().toISOString(),
          startLocation: 'Ride Start',
          destination: 'Destination',
          startOdometer: prevOdo,
          endOdometer: newOdometer,
          distance: addedDistance,
          purpose: 'Personal',
          notes: notes.trim() || `Speedometer updated ${prevOdo} -> ${newOdometer} km`,
        },
        { skipOdometerSync: true, skipUsageTracking: true }
      )

      // 4. Service alert check
      checkAndTriggerServiceAlert(activeVehicle, newOdometer, user)

      toast.success(
        `Speedometer updated to ${newOdometer.toLocaleString('en-IN')} km (+${addedDistance} km)!`
      )
      setCurrentSpeedo('')
      setDistanceKm('')
      setNotes('')
      onClose()
    } catch (err) {
      console.error(err)
      toast.error('Failed to update speedometer.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Update Destination Speedometer"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="label">Vehicle</label>
          <select
            value={vehicleId}
            onChange={(e) => {
              setVehicleId(e.target.value)
              setCurrentSpeedo('')
              setDistanceKm('')
            }}
            className="input-field"
            required
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()}) · Current: {v.currentOdometer || v.initialOdometer || 0} km
              </option>
            ))}
          </select>
        </div>

        {/* Mode Switch */}
        <div className="p-1 rounded-xl bg-[#F4F0E2] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] grid grid-cols-2 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setEntryMode('speedometer')}
            className={`py-2 rounded-lg font-bold ${
              entryMode === 'speedometer'
                ? 'bg-coastal-blue text-white'
                : 'text-[#486B8A] dark:text-coastal-sky'
            }`}
          >
            Destination Speedometer
          </button>
          <button
            type="button"
            onClick={() => setEntryMode('distance')}
            className={`py-2 rounded-lg font-bold ${
              entryMode === 'distance'
                ? 'bg-coastal-blue text-white'
                : 'text-[#486B8A] dark:text-coastal-sky'
            }`}
          >
            + Distance Ridden (km)
          </button>
        </div>

        {entryMode === 'speedometer' ? (
          <div>
            <label className="label">
              Reached Speedometer Reading (Previous: {prevOdo.toLocaleString('en-IN')} km) *
            </label>
            <input
              type="number"
              required
              autoFocus
              value={currentSpeedo}
              onChange={(e) => setCurrentSpeedo(e.target.value)}
              placeholder={`e.g. ${prevOdo + 30}`}
              className="input-field font-mono text-base font-bold text-electric-600 dark:text-electric-400"
            />
          </div>
        ) : (
          <div>
            <label className="label">Distance Ridden (km) *</label>
            <input
              type="number"
              step="0.1"
              required
              autoFocus
              value={distanceKm}
              onChange={(e) => setDistanceKm(e.target.value)}
              placeholder="e.g. 30"
              className="input-field font-mono text-base font-bold text-electric-600 dark:text-electric-400"
            />
          </div>
        )}

        {/* Live Calculation Summary */}
        <div className="p-3 rounded-xl bg-storm-100 dark:bg-storm-950 border border-storm-200 dark:border-storm-800 space-y-2 text-xs">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <span className="text-[10px] text-storm-500 uppercase font-semibold block">Previous</span>
              <span className="font-mono font-bold">{prevOdo.toLocaleString('en-IN')} km</span>
            </div>
            <div>
              <span className="text-[10px] text-storm-500 uppercase font-semibold block">Difference</span>
              <span className="font-mono font-bold text-emerald-600">+{addedDistance} km</span>
            </div>
            <div>
              <span className="text-[10px] text-storm-500 uppercase font-semibold block">New Speedo</span>
              <span className="font-mono font-black">{newOdometer.toLocaleString('en-IN')} km</span>
            </div>
          </div>

          {serviceImpact && (
            <div className="flex items-center gap-1.5 pt-1 border-t border-storm-200 dark:border-storm-800 text-[11px] font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <span>
                {serviceImpact.isOverdue
                  ? `Service overdue by ${serviceImpact.absRemaining} km`
                  : `${serviceImpact.remaining} km left before next service`}
              </span>
            </div>
          )}
        </div>

        <div>
          <label className="label">Destination Note (Optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Reached college / office"
            className="input-field text-xs"
          />
        </div>

        <div className="pt-2 flex items-center justify-end gap-2 border-t border-storm-200 dark:border-storm-700/80">
          <button type="button" onClick={onClose} className="btn-ghost text-xs" disabled={saving}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || addedDistance <= 0}
            className="btn-primary text-xs flex items-center gap-1.5"
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>{saving ? 'Updating...' : 'Save Speedometer'}</span>
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default QuickRideModal
