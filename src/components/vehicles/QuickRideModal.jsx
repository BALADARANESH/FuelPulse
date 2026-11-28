import { useState, useMemo } from 'react'
import {
  Gauge, Plus, RotateCcw, AlertTriangle, Check, Sparkles, Send, Mail
} from 'lucide-react'
import Modal from '../ui/Modal'
import { formatDistance } from '../../lib/formatters'
import { useAuth } from '../../context/AuthContext'
import { useVehicle } from '../../context/VehicleContext'
import { addTrip, updateVehicle } from '../../lib/firestore'
import { checkAndTriggerServiceAlert } from '../../lib/emailService'
import toast from 'react-hot-toast'

/**
 * Parses numeric distance or addition expressions like "40+90+100+1000"
 */
const parseDistanceExpression = (expr) => {
  if (!expr) return 0
  if (typeof expr === 'number') return expr
  const parts = String(expr).split(/[+,\s]+/).filter(Boolean)
  const sum = parts.reduce((acc, p) => acc + (parseFloat(p) || 0), 0)
  return isNaN(sum) ? 0 : Math.max(0, sum)
}

const QuickRideModal = ({ isOpen, onClose, defaultVehicle = null }) => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [vehicleId, setVehicleId] = useState(
    defaultVehicle?.id || selectedVehicle?.id || (vehicles[0]?.id || '')
  )
  const [distanceExpr, setDistanceExpr] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)

  const activeVehicle = useMemo(() => {
    return vehicles.find((v) => v.id === vehicleId) || defaultVehicle || selectedVehicle
  }, [vehicles, vehicleId, defaultVehicle, selectedVehicle])

  const prevOdo = Number(
    activeVehicle?.currentOdometer || activeVehicle?.initialOdometer || 0
  )
  const addedDistance = parseDistanceExpression(distanceExpr)
  const newOdometer = prevOdo + addedDistance

  // Live service impact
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

  const handleQuickAdd = (km) => {
    const cur = parseDistanceExpression(distanceExpr)
    const next = cur + km
    const nextText = distanceExpr.trim() ? `${distanceExpr.trim()}+${km}` : String(km)
    setDistanceExpr(nextText)
  }

  const handleReset = () => {
    setDistanceExpr('')
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!user || !activeVehicle) return
    if (addedDistance <= 0) {
      toast.error('Please enter the kilometers you rode.')
      return
    }

    setSaving(true)
    try {
      // 1. Update vehicle's current odometer in database & state
      await updateVehicle(user.uid, activeVehicle.id, {
        currentOdometer: newOdometer,
      })

      // 2. Log automatic trip entry for tracking history
      await addTrip(user.uid, {
        vehicleId: activeVehicle.id,
        date: new Date().toISOString(),
        startLocation: 'Ride Start',
        destination: 'Ride End',
        startOdometer: prevOdo,
        endOdometer: newOdometer,
        distance: addedDistance,
        purpose: 'Personal',
        notes: notes.trim() || `Manual ride log (+${addedDistance} km)`,
      })

      // 3. Evaluate service interval & trigger email alert if due or overdue!
      checkAndTriggerServiceAlert(activeVehicle, newOdometer, user)

      toast.success(
        `Logged +${addedDistance} km! Total odometer is now ${newOdometer.toLocaleString('en-IN')} km.`
      )
      setDistanceExpr('')
      setNotes('')
      onClose()
    } catch (err) {
      console.error(err)
      toast.error('Failed to log ride kilometers.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Log Kilometers Ridden"
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSave} className="space-y-4">
        {/* Vehicle Picker */}
        <div>
          <label className="label">Vehicle</label>
          <select
            value={vehicleId}
            onChange={(e) => {
              setVehicleId(e.target.value)
              setDistanceExpr('')
            }}
            className="input-field"
            required
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()}) — Current: {v.currentOdometer || v.initialOdometer || 0} km
              </option>
            ))}
          </select>
        </div>

        {/* Distance Ridden Input with Expression Parsing */}
        <div>
          <label className="label">Distance Ridden (km) *</label>
          <div className="relative">
            <input
              type="text"
              required
              value={distanceExpr}
              onChange={(e) => setDistanceExpr(e.target.value)}
              placeholder="e.g. 40 or 40+90+100+1000"
              className="input-field font-mono text-base font-bold text-electric-600 dark:text-electric-400 pl-3 pr-12"
              autoFocus
            />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-storm-500 dark:text-slate-400">
              km
            </span>
          </div>
          <p className="text-[11px] text-storm-500 dark:text-slate-400 mt-1">
            Enter a single ride or multiple additions (e.g. <span className="font-mono text-storm-800 dark:text-slate-200">40</span>, <span className="font-mono text-storm-800 dark:text-slate-200">40+90+100+1000</span>).
          </p>
        </div>

        {/* Quick Add Chips */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
          <span className="text-[11px] text-storm-500 dark:text-slate-400 font-semibold">Quick Add:</span>
          {[20, 40, 50, 90, 100, 500, 1000].map((km) => (
            <button
              key={km}
              type="button"
              onClick={() => handleQuickAdd(km)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-storm-800 hover:bg-electric-500/15 border border-storm-200 dark:border-storm-700 text-storm-700 dark:text-slate-300 font-mono text-xs font-semibold transition-colors"
            >
              +{km} km
            </button>
          ))}
          <button
            type="button"
            onClick={handleReset}
            className="px-2 py-1 rounded-lg bg-storm-200 dark:bg-storm-800 text-storm-600 dark:text-slate-400 hover:text-red-500 text-xs font-semibold ml-auto transition-colors flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>

        {/* Calculation Summary Card */}
        <div className="p-3.5 rounded-xl bg-storm-100 dark:bg-storm-950 border border-storm-200 dark:border-storm-800 space-y-2">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2 rounded-lg bg-white/70 dark:bg-storm-900/60 border border-storm-200/60 dark:border-storm-800">
              <span className="text-[10px] text-storm-500 dark:text-slate-500 uppercase font-semibold block">Previous</span>
              <span className="font-mono font-bold text-storm-900 dark:text-white">{prevOdo.toLocaleString('en-IN')} km</span>
            </div>
            <div className="p-2 rounded-lg bg-white/70 dark:bg-storm-900/60 border border-storm-200/60 dark:border-storm-800">
              <span className="text-[10px] text-storm-500 dark:text-slate-500 uppercase font-semibold block">Ridden</span>
              <span className="font-mono font-bold text-electric-600 dark:text-electric-400">+{addedDistance.toLocaleString('en-IN')} km</span>
            </div>
            <div className="p-2 rounded-lg bg-white/70 dark:bg-storm-900/60 border border-storm-200/60 dark:border-storm-800">
              <span className="text-[10px] text-storm-500 dark:text-slate-500 uppercase font-semibold block">New Total</span>
              <span className="font-mono font-black text-storm-900 dark:text-white">{newOdometer.toLocaleString('en-IN')} km</span>
            </div>
          </div>

          {/* Service Impact */}
          {serviceImpact && (
            <div className={`p-2 rounded-lg border text-xs flex items-center justify-between ${
              serviceImpact.isOverdue
                ? 'bg-red-500/10 border-red-500/30 text-red-500 dark:text-red-400 font-bold'
                : serviceImpact.isApproaching
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400 font-semibold'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-semibold'
            }`}>
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>
                  {serviceImpact.isOverdue
                    ? `⚠️ Service will become Overdue by ${serviceImpact.absRemaining} km! Email alert will be sent.`
                    : serviceImpact.isApproaching
                    ? `Service due soon (${serviceImpact.remaining} km left before service due).`
                    : `Next service healthy at ${serviceImpact.nextServiceOdo.toLocaleString('en-IN')} km (${serviceImpact.remaining} km remaining).`}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Optional Notes */}
        <div>
          <label className="label">Notes / Route (Optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Highway ride, city commute"
            className="input-field text-xs"
          />
        </div>

        {/* Action Buttons */}
        <div className="pt-2 flex items-center justify-end gap-2 border-t border-storm-200 dark:border-storm-700/80">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost text-xs"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || addedDistance <= 0}
            className="btn-primary text-xs flex items-center gap-1.5"
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>{saving ? 'Updating Odometer...' : 'Update Odometer'}</span>
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default QuickRideModal
