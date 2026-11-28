import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import {
  Fuel, DollarSign, Gauge, Calendar, MapPin, Upload,
  AlertTriangle, Check, Layers, Plus, RotateCcw, AlertCircle
} from 'lucide-react'
import {
  INDIAN_FUEL_BRANDS, FUEL_TYPES, PAYMENT_METHODS, formatNumber, formatDistance
} from '../../lib/formatters'
import { uploadFile } from '../../lib/storage'
import { useAuth } from '../../context/AuthContext'
import { checkAndTriggerServiceAlert } from '../../lib/emailService'
import toast from 'react-hot-toast'

const FILLING_TYPES = [
  { id: 'full', label: 'Full Tank' },
  { id: 'half', label: 'Half Tank' },
  { id: 'partial', label: 'Partial Fill' },
  { id: 'custom', label: 'Custom' },
]

/**
 * Parses numeric distance or addition expressions like "40+90+100" or "40, 90"
 */
const parseDistanceExpression = (expr) => {
  if (!expr) return 0
  if (typeof expr === 'number') return expr
  const parts = String(expr).split(/[+,\s]+/).filter(Boolean)
  const sum = parts.reduce((acc, p) => acc + (parseFloat(p) || 0), 0)
  return isNaN(sum) ? 0 : Math.max(0, sum)
}

const FuelEntryForm = ({
  vehicles = [],
  selectedVehicle = null,
  initialData = null,
  fuelStations = [],
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const { user } = useAuth()
  const [vehicleId, setVehicleId] = useState(
    initialData?.vehicleId || selectedVehicle?.id || (vehicles[0]?.id || '')
  )

  const activeVehicle = vehicles.find((v) => v.id === vehicleId) || selectedVehicle

  // Calculation mode: 'amount' (Method A) vs 'quantity' (Method B)
  const [calcMode, setCalcMode] = useState('amount')

  // Odometer entry mode: 'trip' (+ Distance Ridden) vs 'reading' (Total Odometer)
  const [odoMode, setOdoMode] = useState('trip')
  const [tripDistanceInput, setTripDistanceInput] = useState('')

  const [date, setDate] = useState(
    initialData?.date
      ? dayjs(initialData.date?.toDate ? initialData.date.toDate() : initialData.date).format('YYYY-MM-DDTHH:mm')
      : dayjs().format('YYYY-MM-DDTHH:mm')
  )
  const [fuelType, setFuelType] = useState(initialData?.fuelType || activeVehicle?.fuelType || 'Petrol')
  const [stationName, setStationName] = useState(initialData?.stationName || '')
  const [brand, setBrand] = useState(initialData?.brand || 'Indian Oil (IOCL)')
  const [pricePerUnit, setPricePerUnit] = useState(initialData?.pricePerUnit ? String(initialData.pricePerUnit) : '102.50')
  const [amountPaid, setAmountPaid] = useState(initialData?.amountPaid ? String(initialData.amountPaid) : '')
  const [quantity, setQuantity] = useState(initialData?.quantity ? String(initialData.quantity) : '')
  const [odometer, setOdometer] = useState(initialData?.odometer ? String(initialData.odometer) : '')
  const [fillingType, setFillingType] = useState(initialData?.fillingType || 'full')
  const [paymentMethod, setPaymentMethod] = useState(initialData?.paymentMethod || 'UPI')
  const [notes, setNotes] = useState(initialData?.notes || '')
  const [receiptFile, setReceiptFile] = useState(null)
  const [receiptURL, setReceiptURL] = useState(initialData?.receiptURL || '')

  const [capacityWarningConfirmed, setCapacityWarningConfirmed] = useState(false)
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const [error, setError] = useState('')

  // Baseline previous known odometer
  const prevKnownOdometer = useMemo(() => {
    return Number(activeVehicle?.currentOdometer || activeVehicle?.initialOdometer || 0)
  }, [activeVehicle])

  // When active vehicle changes, update defaults
  useEffect(() => {
    if (activeVehicle && !initialData) {
      setFuelType(activeVehicle.fuelType || 'Petrol')
      if (activeVehicle.currentOdometer) {
        setOdometer(String(activeVehicle.currentOdometer))
      }
    }
  }, [activeVehicle, initialData])

  // If initialData has distance, fill tripDistanceInput
  useEffect(() => {
    if (initialData?.distance) {
      setTripDistanceInput(String(initialData.distance))
    }
  }, [initialData])

  // Method A vs Method B automatic calculations
  const handlePriceChange = (val) => {
    setPricePerUnit(val)
    const p = parseFloat(val)
    if (p > 0) {
      if (calcMode === 'amount') {
        const a = parseFloat(amountPaid)
        if (a > 0) setQuantity((a / p).toFixed(2))
      } else {
        const q = parseFloat(quantity)
        if (q > 0) setAmountPaid((q * p).toFixed(2))
      }
    }
  }

  const handleAmountChange = (val) => {
    setAmountPaid(val)
    const a = parseFloat(val)
    const p = parseFloat(pricePerUnit)
    if (a > 0 && p > 0) {
      setQuantity((a / p).toFixed(2))
    }
  }

  const handleQuantityChange = (val) => {
    setQuantity(val)
    const q = parseFloat(val)
    const p = parseFloat(pricePerUnit)
    if (q > 0 && p > 0) {
      setAmountPaid((q * p).toFixed(2))
    }
  }

  const handleFillingTypeChange = (type) => {
    setFillingType(type)
    if (type === 'half' && activeVehicle?.tankCapacity) {
      const halfL = (activeVehicle.tankCapacity / 2).toFixed(2)
      setCalcMode('quantity')
      handleQuantityChange(halfL)
    } else if (type === 'full' && activeVehicle?.tankCapacity && !quantity) {
      setCalcMode('quantity')
      handleQuantityChange(String(activeVehicle.tankCapacity))
    }
  }

  const handleStationSelect = (e) => {
    const val = e.target.value
    setStationName(val)
    const found = fuelStations.find((s) => s.name === val)
    if (found?.brand) {
      setBrand(found.brand)
    }
  }

  // Handle Distance Ridden / Trip km input
  const handleTripDistanceChange = (val) => {
    setTripDistanceInput(val)
    const addedKm = parseDistanceExpression(val)
    const newOdo = prevKnownOdometer + addedKm
    setOdometer(String(newOdo))
  }

  const handleQuickAddKm = (km) => {
    const currentAdded = parseDistanceExpression(tripDistanceInput)
    const nextAdded = currentAdded + km
    const nextExpr = tripDistanceInput.trim() ? `${tripDistanceInput.trim()}+${km}` : String(km)
    setTripDistanceInput(nextExpr)
    setOdometer(String(prevKnownOdometer + nextAdded))
  }

  const handleResetTripDistance = () => {
    setTripDistanceInput('')
    setOdometer(String(prevKnownOdometer))
  }

  // Handle Absolute Odometer change
  const handleOdometerChange = (val) => {
    setOdometer(val)
    const o = parseFloat(val) || 0
    if (o >= prevKnownOdometer) {
      setTripDistanceInput(String(o - prevKnownOdometer))
    }
  }

  const handleOdoModeChange = (mode) => {
    setOdoMode(mode)
    if (mode === 'trip') {
      const o = parseFloat(odometer) || 0
      if (o >= prevKnownOdometer) {
        setTripDistanceInput(String(o - prevKnownOdometer))
      }
    }
  }

  const calculatedTripKm = useMemo(() => {
    const o = parseFloat(odometer) || 0
    return Math.max(0, o - prevKnownOdometer)
  }, [odometer, prevKnownOdometer])

  // Live Service Impact
  const serviceImpact = useMemo(() => {
    if (!activeVehicle) return null
    const currentOdo = parseFloat(odometer) || prevKnownOdometer
    const lastServiceOdo = Number(
      activeVehicle.lastServiceOdometer || activeVehicle.initialOdometer || 0
    )
    const interval = Number(activeVehicle.serviceIntervalKm || 3000)
    const nextServiceOdo = lastServiceOdo + interval
    const remaining = nextServiceOdo - currentOdo
    const isOverdue = remaining < 0
    const isApproaching = remaining <= 500

    return {
      nextServiceOdo,
      remaining,
      absRemaining: Math.abs(remaining),
      isOverdue,
      isApproaching,
    }
  }, [activeVehicle, odometer, prevKnownOdometer])

  const tankCapacity = activeVehicle?.tankCapacity || 0
  const isOverCapacity = tankCapacity > 0 && parseFloat(quantity) > tankCapacity

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!vehicleId) {
      setError('Please select a vehicle.')
      return
    }

    const q = parseFloat(quantity)
    const a = parseFloat(amountPaid)
    const p = parseFloat(pricePerUnit)
    const o = parseFloat(odometer)
    const tripKm = calculatedTripKm

    if (!q || q <= 0 || !a || a <= 0 || !p || p <= 0) {
      setError('Please enter valid fuel quantity, amount, and price.')
      return
    }

    if (isNaN(o) || o < 0) {
      setError('Please provide a valid odometer reading or distance ridden.')
      return
    }

    // Capacity validation
    if (isOverCapacity && !capacityWarningConfirmed) {
      setError(`Entered fuel quantity (${q} L) exceeds configured tank capacity (${tankCapacity} L). Please confirm the exception below.`)
      return
    }

    try {
      let finalReceiptUrl = receiptURL
      if (receiptFile && user) {
        setUploadingReceipt(true)
        const uploaded = await uploadFile(user.uid, 'receipts', receiptFile)
        if (uploaded) finalReceiptUrl = uploaded
        setUploadingReceipt(false)
      }

      await onSubmit({
        vehicleId,
        date: new Date(date).toISOString(),
        fuelType,
        stationName,
        brand,
        pricePerUnit: p,
        quantity: q,
        amountPaid: a,
        odometer: o,
        distance: tripKm,
        fillingType,
        paymentMethod,
        notes,
        receiptURL: finalReceiptUrl,
      })

      // Check if this new odometer reading triggers a service due soon or overdue email alert!
      if (activeVehicle) {
        checkAndTriggerServiceAlert(activeVehicle, o, user)
      }
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to record fuel entry.')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-500 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Vehicle Selection & Date */}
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
          <label className="label">Date & Time *</label>
          <input
            type="datetime-local"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      {/* Fuel Station & Brand */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="label">Fuel Brand</label>
          <select
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="input-field"
          >
            {INDIAN_FUEL_BRANDS.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Fuel Station / Petrol Bunk</label>
          {fuelStations.length > 0 ? (
            <input
              type="text"
              list="stations-list"
              value={stationName}
              onChange={handleStationSelect}
              placeholder="e.g. Indian Oil COCO, Ring Rd"
              className="input-field"
            />
          ) : (
            <input
              type="text"
              value={stationName}
              onChange={(e) => setStationName(e.target.value)}
              placeholder="e.g. Indian Oil COCO, Ring Rd"
              className="input-field"
            />
          )}
          <datalist id="stations-list">
            {fuelStations.map((s) => (
              <option key={s.id} value={s.name}>{s.brand} - {s.location || s.city}</option>
            ))}
          </datalist>
        </div>

        <div>
          <label className="label">Fuel Type</label>
          <select
            value={fuelType}
            onChange={(e) => setFuelType(e.target.value)}
            className="input-field"
          >
            {FUEL_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Filling Type */}
      <div>
        <label className="label">Filling Type (Important for Mileage)</label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {FILLING_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => handleFillingTypeChange(t.id)}
              className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                fillingType === t.id
                  ? 'bg-electric-500/15 border-electric-500 text-electric-600 dark:text-electric-300 font-bold shadow-sm'
                  : 'bg-storm-50 dark:bg-storm-900 border-storm-200 dark:border-storm-700/80 text-storm-700 dark:text-slate-300 hover:bg-storm-100 dark:hover:bg-storm-800'
              }`}
            >
              {fillingType === t.id && <Check className="w-3.5 h-3.5 text-electric-500" />}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-storm-500 dark:text-slate-400 mt-1">
          Full Tank fills are used to calculate high-accuracy full-to-full mileage.
        </p>
      </div>

      {/* Entry Mode Toggle (Method A vs Method B) */}
      <div className="p-3 bg-storm-50/70 dark:bg-storm-900/60 rounded-xl border border-storm-200 dark:border-storm-700/60">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-storm-700 dark:text-slate-300">Entry Mode</span>
          <div className="flex items-center gap-1 bg-white dark:bg-storm-800 p-1 rounded-lg border border-storm-200 dark:border-storm-700 text-xs">
            <button
              type="button"
              onClick={() => setCalcMode('amount')}
              className={`px-2.5 py-0.5 rounded-md transition-colors ${
                calcMode === 'amount'
                  ? 'bg-electric-600 text-white font-medium shadow-sm'
                  : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
              }`}
            >
              Method A (Enter ₹)
            </button>
            <button
              type="button"
              onClick={() => setCalcMode('quantity')}
              className={`px-2.5 py-0.5 rounded-md transition-colors ${
                calcMode === 'quantity'
                  ? 'bg-electric-600 text-white font-medium shadow-sm'
                  : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
              }`}
            >
              Method B (Enter Qty)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="label">
              Fuel Price (₹ / {fuelType === 'CNG' ? 'kg' : fuelType === 'Electric' ? 'kWh' : 'L'}) *
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={pricePerUnit}
              onChange={(e) => handlePriceChange(e.target.value)}
              placeholder="102.50"
              className="input-field"
            />
          </div>

          <div>
            <label className="label">
              Total Amount (₹) * {calcMode === 'amount' && '(Primary)'}
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={amountPaid}
              onChange={(e) => {
                setCalcMode('amount')
                handleAmountChange(e.target.value)
              }}
              placeholder="e.g. 1500"
              className="input-field font-bold text-storm-900 dark:text-white"
            />
          </div>

          <div>
            <label className="label">
              Quantity ({fuelType === 'CNG' ? 'kg' : fuelType === 'Electric' ? 'kWh' : 'L'}) * {calcMode === 'quantity' && '(Primary)'}
            </label>
            <input
              type="number"
              step="0.01"
              required
              value={quantity}
              onChange={(e) => {
                setCalcMode('quantity')
                handleQuantityChange(e.target.value)
              }}
              placeholder="e.g. 14.63"
              className="input-field font-bold text-storm-900 dark:text-white"
            />
          </div>
        </div>

        {/* Capacity Warning */}
        {isOverCapacity && (
          <div className="mt-3 p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-300 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>
                Quantity ({quantity} L) exceeds tank capacity ({tankCapacity} L).
              </span>
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer font-bold">
              <input
                type="checkbox"
                checked={capacityWarningConfirmed}
                onChange={(e) => setCapacityWarningConfirmed(e.target.checked)}
                className="rounded border-storm-300 dark:border-navy-700 text-electric-600 focus:ring-0"
              />
              <span>Confirm Exception</span>
            </label>
          </div>
        )}
      </div>

      {/* DUAL ODOMETER & DISTANCE RIDDEN ENTRY */}
      <div className="p-3.5 bg-storm-100/70 dark:bg-storm-900/70 rounded-2xl border border-storm-200 dark:border-storm-700/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-electric-500" />
            <span className="text-xs font-bold text-storm-900 dark:text-white uppercase tracking-wider">
              Kilometers / Ride Entry
            </span>
          </div>

          {/* Toggle between Distance Ridden and Total Odometer */}
          <div className="flex items-center gap-1 bg-white dark:bg-storm-800 p-1 rounded-xl border border-storm-200 dark:border-storm-700 text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleOdoModeChange('trip')}
              className={`px-2.5 py-1 rounded-lg transition-colors font-semibold ${
                odoMode === 'trip'
                  ? 'bg-electric-600 text-white shadow-sm'
                  : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
              }`}
            >
              + Distance Ridden (km)
            </button>
            <button
              type="button"
              onClick={() => handleOdoModeChange('reading')}
              className={`px-2.5 py-1 rounded-lg transition-colors font-semibold ${
                odoMode === 'reading'
                  ? 'bg-electric-600 text-white shadow-sm'
                  : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
              }`}
            >
              Total Odometer (km)
            </button>
          </div>
        </div>

        {odoMode === 'trip' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">
                  Distance Ridden Since Last Log *
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required
                    value={tripDistanceInput}
                    onChange={(e) => handleTripDistanceChange(e.target.value)}
                    placeholder="e.g. 40 or 40+90+100"
                    className="input-field font-mono font-bold text-electric-600 dark:text-electric-400 text-sm"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-storm-500 dark:text-slate-400 font-bold">
                    km
                  </span>
                </div>
                <p className="text-[11px] text-storm-500 dark:text-slate-400 mt-1">
                  Type ride km directly (e.g. <span className="font-mono text-storm-800 dark:text-slate-200">40</span> or additions like <span className="font-mono text-storm-800 dark:text-slate-200">40+90+100+1000</span>)
                </p>
              </div>

              <div>
                <label className="label">Resulting Odometer (Auto-Calculated)</label>
                <input
                  type="number"
                  readOnly
                  value={odometer}
                  className="input-field font-mono font-bold bg-white/60 dark:bg-storm-950/60 cursor-default text-storm-900 dark:text-white"
                />
                <p className="text-[11px] text-storm-500 dark:text-slate-400 mt-1">
                  Previous ({prevKnownOdometer} km) + Ridden ({calculatedTripKm} km)
                </p>
              </div>
            </div>

            {/* Quick addition chips */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <span className="text-[11px] text-storm-500 dark:text-slate-400 font-semibold">Quick Add:</span>
              {[20, 40, 50, 90, 100, 500, 1000].map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => handleQuickAddKm(km)}
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-storm-800 hover:bg-electric-500/15 border border-storm-200 dark:border-storm-700 text-storm-700 dark:text-slate-300 font-mono text-[11px] font-semibold transition-colors"
                >
                  +{km} km
                </button>
              ))}
              <button
                type="button"
                onClick={handleResetTripDistance}
                className="px-2 py-0.5 rounded-lg bg-storm-200 dark:bg-storm-800 text-storm-600 dark:text-slate-400 hover:text-red-500 text-[11px] font-semibold ml-auto transition-colors flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Current Odometer Reading *</label>
              <input
                type="number"
                required
                value={odometer}
                onChange={(e) => handleOdometerChange(e.target.value)}
                placeholder={prevKnownOdometer ? `Previous: ${prevKnownOdometer}` : 'e.g. 12450'}
                className="input-field font-mono font-bold text-storm-900 dark:text-white"
              />
            </div>

            <div>
              <label className="label">Calculated Distance Ridden</label>
              <div className="input-field font-mono bg-white/60 dark:bg-storm-950/60 flex items-center justify-between text-xs text-storm-700 dark:text-slate-300">
                <span>Ridden since previous:</span>
                <span className="font-bold text-electric-600 dark:text-electric-400 font-mono text-sm">
                  +{calculatedTripKm.toFixed(1)} km
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Live Calculation & Service Impact Preview */}
        <div className="p-2.5 rounded-xl bg-white/80 dark:bg-storm-950/80 border border-storm-200/80 dark:border-storm-800 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-storm-500 dark:text-slate-400">Baseline:</span>
            <span className="font-mono font-bold text-storm-800 dark:text-slate-200">
              {Number(prevKnownOdometer).toLocaleString('en-IN')} km
            </span>
            <span className="text-storm-400 dark:text-slate-600">+</span>
            <span className="text-storm-500 dark:text-slate-400">Ridden:</span>
            <span className="font-mono font-bold text-electric-600 dark:text-electric-400">
              +{Number(calculatedTripKm || 0).toLocaleString('en-IN')} km
            </span>
            <span className="text-storm-400 dark:text-slate-600">=</span>
            <span className="text-storm-500 dark:text-slate-400">New Total:</span>
            <span className="font-mono font-black text-storm-900 dark:text-white">
              {Number(odometer || prevKnownOdometer).toLocaleString('en-IN')} km
            </span>
          </div>

          {/* Service Impact Badge */}
          {serviceImpact && (
            <div className="flex items-center gap-1.5 font-semibold text-[11px]">
              {serviceImpact.isOverdue ? (
                <span className="text-red-500 dark:text-red-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Service Overdue by {serviceImpact.absRemaining} km! (Alert email ready)
                </span>
              ) : serviceImpact.isApproaching ? (
                <span className="text-amber-500 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Service Due Soon ({serviceImpact.remaining} km left)
                </span>
              ) : (
                <span className="text-emerald-500 dark:text-emerald-400 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Service OK ({serviceImpact.remaining} km left)
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Payment & Receipt */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Payment Method</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="input-field"
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Receipt Photo (Optional)</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                setReceiptFile(e.target.files[0])
              }
            }}
            className="input-field file:mr-3 file:py-1 file:px-2 file:rounded-lg file:border-0 file:text-xs file:bg-storm-200 dark:file:bg-storm-700 file:text-storm-900 dark:file:text-white text-xs"
          />
        </div>
      </div>

      <div>
        <label className="label">Notes (Optional)</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Highway trip refuel, extra tyre pressure check done"
          className="input-field text-xs"
        />
      </div>

      {/* Submit / Cancel Buttons */}
      <div className="pt-2 flex items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn-ghost"
            disabled={isLoading || uploadingReceipt}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className="btn-primary"
          disabled={isLoading || uploadingReceipt}
        >
          {uploadingReceipt ? 'Uploading Receipt...' : isLoading ? 'Saving...' : 'Save Refuel Entry'}
        </button>
      </div>
    </form>
  )
}

export default FuelEntryForm
