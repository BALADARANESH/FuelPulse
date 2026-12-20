import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import {
  Fuel, DollarSign, Gauge, Calendar, MapPin, Upload,
  AlertTriangle, Check, Layers, Plus, RotateCcw, AlertCircle,
  ArrowLeftRight, Droplets
} from 'lucide-react'
import {
  INDIAN_FUEL_BRANDS, FUEL_TYPES, PAYMENT_METHODS, formatNumber, formatDistance, formatCurrency
} from '../../lib/formatters'
import { estimateRemainingFuelRange } from '../../lib/mileageEngine'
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
  fuelEntries = [],
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const { user } = useAuth()
  const [vehicleId, setVehicleId] = useState(
    initialData?.vehicleId || selectedVehicle?.id || (vehicles[0]?.id || '')
  )

  const activeVehicle = vehicles.find((v) => v.id === vehicleId) || selectedVehicle

  // Entry type: 'refuel' (bought fuel + km) vs 'no_refuel' (traveled on existing tank fuel, no 0 required)
  const [entryMode, setEntryMode] = useState(() =>
    initialData?.entryMode === 'no_refuel' ||
    initialData?.fillingType === 'no_refuel' ||
    (initialData && Number(initialData.quantity) === 0 && Number(initialData.amountPaid) === 0)
      ? 'no_refuel'
      : 'refuel'
  )

  // Calculation mode: 'amount' (Method A) vs 'quantity' (Method B)
  const [calcMode, setCalcMode] = useState('amount')

  // Odometer entry mode: 'trip' (+ Distance Ridden) | 'speedometer_diff' (Current − Prev Refill) | 'reading' (Total Odometer)
  const [odoMode, setOdoMode] = useState(
    initialData?.odometerMode ||
      (initialData?.speedometerPrev && initialData?.speedometerCurr ? 'speedometer_diff' : 'trip')
  )
  const [tripDistanceInput, setTripDistanceInput] = useState('')

  // Speedometer Diff Calculator fields
  const [speedoPrev, setSpeedoPrev] = useState(
    initialData?.speedometerPrev ? String(initialData.speedometerPrev) : ''
  )
  const [speedoCurr, setSpeedoCurr] = useState(
    initialData?.speedometerCurr
      ? String(initialData.speedometerCurr)
      : initialData?.odometer
      ? String(initialData.odometer)
      : ''
  )

  // Reserve Tank Fuel Split (Before Reserve vs After Reserve km)
  const [hitReserve, setHitReserve] = useState(
    Boolean(
      initialData?.hitReserve ||
        Number(initialData?.beforeReserveKm) > 0 ||
        Number(initialData?.afterReserveKm) > 0
    )
  )
  const [beforeReserveKm, setBeforeReserveKm] = useState(
    initialData?.beforeReserveKm ? String(initialData.beforeReserveKm) : ''
  )
  const [afterReserveKm, setAfterReserveKm] = useState(
    initialData?.afterReserveKm ? String(initialData.afterReserveKm) : ''
  )
  const [reserveCalcMode, setReserveCalcMode] = useState('sum') // 'sum' (Before + After = Total) | 'split' (Split fixed total into Before + After)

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

  // Latest refuel's speedometer reading for this vehicle (used by Speedometer Diff option)
  const lastRefuelOdometer = useMemo(() => {
    if (!fuelEntries?.length || !vehicleId) return prevKnownOdometer
    const vehicleRefuels = fuelEntries
      .filter(
        (e) =>
          e.vehicleId === vehicleId &&
          e.id !== initialData?.id &&
          e.fillingType !== 'no_refuel' &&
          e.entryMode !== 'no_refuel' &&
          (Number(e.quantity) || 0) > 0
      )
      .sort((a, b) => {
        const odoDiff = (Number(b.odometer) || 0) - (Number(a.odometer) || 0)
        if (odoDiff !== 0) return odoDiff
        const dA = a.date?.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime()
        const dB = b.date?.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime()
        return dB - dA
      })
    return Number(vehicleRefuels[0]?.odometer || prevKnownOdometer || 0)
  }, [fuelEntries, vehicleId, initialData?.id, prevKnownOdometer])

  // When active vehicle changes, update defaults
  useEffect(() => {
    if (activeVehicle && !initialData) {
      setFuelType(activeVehicle.fuelType || 'Petrol')
      if (activeVehicle.currentOdometer) {
        setOdometer(String(activeVehicle.currentOdometer))
      }
      if (!speedoPrev) {
        const baseline = lastRefuelOdometer || activeVehicle.currentOdometer || activeVehicle.initialOdometer || 0
        if (baseline > 0) setSpeedoPrev(String(baseline))
      }
    }
  }, [activeVehicle, initialData, lastRefuelOdometer])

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
    if (hitReserve && beforeReserveKm !== '') {
      const b = parseFloat(beforeReserveKm) || 0
      if (addedKm >= b) {
        setReserveCalcMode('split')
        setAfterReserveKm(String(Number((addedKm - b).toFixed(1))))
      }
    }
  }

  const handleQuickAddKm = (km) => {
    const currentAdded = parseDistanceExpression(tripDistanceInput)
    const nextAdded = currentAdded + km
    const nextExpr = tripDistanceInput.trim() ? `${tripDistanceInput.trim()}+${km}` : String(km)
    setTripDistanceInput(nextExpr)
    setOdometer(String(prevKnownOdometer + nextAdded))
    if (hitReserve && beforeReserveKm !== '') {
      const b = parseFloat(beforeReserveKm) || 0
      if (nextAdded >= b) {
        setReserveCalcMode('split')
        setAfterReserveKm(String(Number((nextAdded - b).toFixed(1))))
      }
    }
  }

  const handleResetTripDistance = () => {
    setTripDistanceInput('')
    setOdometer(String(prevKnownOdometer))
  }

  // Handle Speedometer Diff (Current Speedometer - Previous Refill Speedometer)
  const syncSpeedometerDiff = (nextPrevRaw, nextCurrRaw) => {
    const p = parseFloat(nextPrevRaw)
    const c = parseFloat(nextCurrRaw)
    if (!isNaN(p) && !isNaN(c) && p > 0 && c > 0) {
      const diff = Number(Math.abs(c - p).toFixed(1))
      const resultingOdo = Math.max(c, p)
      setTripDistanceInput(String(diff))
      setOdometer(String(resultingOdo))
      if (hitReserve && beforeReserveKm !== '') {
        const b = parseFloat(beforeReserveKm) || 0
        if (diff >= b) {
          setReserveCalcMode('split')
          setAfterReserveKm(String(Number((diff - b).toFixed(1))))
        }
      }
    } else if (!isNaN(c) && c > 0) {
      setOdometer(String(c))
      const diff = Math.max(0, c - prevKnownOdometer)
      setTripDistanceInput(String(diff))
    }
  }

  const handleSpeedoPrevChange = (val) => {
    setSpeedoPrev(val)
    syncSpeedometerDiff(val, speedoCurr)
  }

  const handleSpeedoCurrChange = (val) => {
    setSpeedoCurr(val)
    syncSpeedometerDiff(speedoPrev, val)
  }

  const handleSwapSpeedo = () => {
    const nextPrev = speedoCurr
    const nextCurr = speedoPrev
    setSpeedoPrev(nextPrev)
    setSpeedoCurr(nextCurr)
    syncSpeedometerDiff(nextPrev, nextCurr)
  }

  // Handle Reserve Before / After km updates cleanly in both 'sum' and 'split' modes
  const handleToggleReserve = (enabled) => {
    setHitReserve(enabled)
    if (enabled) {
      const currentTotal = calculatedTripKm
      if (odoMode === 'speedometer_diff' || odoMode === 'reading' || currentTotal > 0) {
        setReserveCalcMode('split')
        if (beforeReserveKm !== '' && currentTotal >= (parseFloat(beforeReserveKm) || 0)) {
          const b = parseFloat(beforeReserveKm) || 0
          setAfterReserveKm(String(Number((currentTotal - b).toFixed(1))))
        }
      } else {
        setReserveCalcMode('sum')
      }
    }
  }

  const handleBeforeReserveChange = (val) => {
    setBeforeReserveKm(val)
    const b = Math.max(0, parseFloat(val) || 0)
    const currentTotal = calculatedTripKm
    if (reserveCalcMode === 'split' && currentTotal > 0 && b <= currentTotal && val !== '') {
      setAfterReserveKm(String(Number((currentTotal - b).toFixed(1))))
    } else {
      setReserveCalcMode('sum')
      const a = Math.max(0, parseFloat(afterReserveKm) || 0)
      const combined = Number((b + a).toFixed(1))
      if (odoMode === 'trip' || combined > currentTotal) {
        setTripDistanceInput(combined > 0 ? String(combined) : '')
        setOdometer(String(prevKnownOdometer + combined))
      }
    }
  }

  const handleAfterReserveChange = (val) => {
    setAfterReserveKm(val)
    const a = Math.max(0, parseFloat(val) || 0)
    const currentTotal = calculatedTripKm
    if (reserveCalcMode === 'split' && currentTotal > 0 && beforeReserveKm === '' && a <= currentTotal && val !== '') {
      setBeforeReserveKm(String(Number((currentTotal - a).toFixed(1))))
    } else if (reserveCalcMode === 'sum' || odoMode === 'trip') {
      setReserveCalcMode('sum')
      const b = Math.max(0, parseFloat(beforeReserveKm) || 0)
      const combined = Number((b + a).toFixed(1))
      setTripDistanceInput(combined > 0 ? String(combined) : '')
      setOdometer(String(prevKnownOdometer + combined))
    }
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
    } else if (mode === 'speedometer_diff') {
      const baseline = speedoPrev || String(lastRefuelOdometer || prevKnownOdometer || '')
      setSpeedoPrev(baseline)
      if (!speedoCurr && odometer && Number(odometer) !== Number(baseline)) {
        setSpeedoCurr(odometer)
        syncSpeedometerDiff(baseline, odometer)
      } else {
        syncSpeedometerDiff(baseline, speedoCurr)
      }
    }
  }

  const calculatedTripKm = useMemo(() => {
    if (odoMode === 'speedometer_diff') {
      const p = parseFloat(speedoPrev) || 0
      const c = parseFloat(speedoCurr) || 0
      if (p > 0 && c > 0) return Number(Math.abs(c - p).toFixed(1))
    }
    if (odoMode === 'trip') {
      const parsed = parseDistanceExpression(tripDistanceInput)
      if (parsed > 0) return parsed
    }
    const o = parseFloat(odometer) || 0
    return Math.max(0, Number((o - prevKnownOdometer).toFixed(1)))
  }, [odoMode, speedoPrev, speedoCurr, tripDistanceInput, odometer, prevKnownOdometer])

  const reservePreview = useMemo(() => {
    if (!hitReserve) return null
    const b = Math.max(0, parseFloat(beforeReserveKm) || 0)
    const a = Math.max(0, parseFloat(afterReserveKm) || 0)
    const combined = Number((b + a).toFixed(1))
    const q = parseFloat(quantity) || 0
    return {
      before: b,
      after: a,
      combined,
      mainTankMileage: q > 0 && b > 0 ? Number((b / q).toFixed(2)) : 0,
      overallMileage: q > 0 && (calculatedTripKm > 0 || combined > 0)
        ? Number((Math.max(calculatedTripKm, combined) / q).toFixed(2))
        : 0,
    }
  }, [hitReserve, beforeReserveKm, afterReserveKm, quantity, calculatedTripKm])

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
  const isOverCapacity = entryMode === 'refuel' && tankCapacity > 0 && parseFloat(quantity) > tankCapacity

  const rangeEstimate = useMemo(() => {
    return estimateRemainingFuelRange(
      fuelEntries,
      activeVehicle,
      initialData ? 0 : calculatedTripKm
    )
  }, [fuelEntries, activeVehicle, initialData, calculatedTripKm])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!vehicleId) {
      setError('Please select a vehicle.')
      return
    }

    const o = parseFloat(odometer)
    const beforeRes = hitReserve ? Math.max(0, parseFloat(beforeReserveKm) || 0) : 0
    const afterRes = hitReserve ? Math.max(0, parseFloat(afterReserveKm) || 0) : 0
    const reserveTotal = Number((beforeRes + afterRes).toFixed(1))
    const tripKm = calculatedTripKm > 0 ? calculatedTripKm : reserveTotal
    const finalOdo = !isNaN(o) && o > 0 ? o : prevKnownOdometer + tripKm

    const spPrev = parseFloat(speedoPrev) || 0
    const spCurr = parseFloat(speedoCurr) || 0

    if (isNaN(finalOdo) || finalOdo < 0) {
      setError('Please provide a valid odometer reading, speedometer difference, or distance ridden.')
      return
    }

    if (hitReserve && beforeRes === 0 && afterRes === 0) {
      setError('Please enter Before Reserve or After Reserve kilometers (or turn off Reserve toggle).')
      return
    }

    if (entryMode === 'no_refuel') {
      if (tripKm <= 0 && finalOdo <= prevKnownOdometer) {
        setError('Please enter how many kilometers you rode (e.g. 20 km).')
        return
      }
      try {
        await onSubmit({
          vehicleId,
          date: new Date(date).toISOString(),
          entryMode: 'no_refuel',
          fuelType,
          stationName: 'On Existing Tank Fuel',
          brand: 'No Refuel Ride',
          pricePerUnit: 0,
          quantity: 0,
          amountPaid: 0,
          odometer: finalOdo,
          distance: tripKm,
          odometerMode: odoMode,
          speedometerPrev: odoMode === 'speedometer_diff' ? spPrev : 0,
          speedometerCurr: odoMode === 'speedometer_diff' ? spCurr : 0,
          hitReserve: Boolean(hitReserve),
          beforeReserveKm: beforeRes,
          afterReserveKm: afterRes,
          fillingType: 'no_refuel',
          paymentMethod: 'N/A',
          notes:
            notes.trim() ||
            (hitReserve
              ? `Rode +${tripKm} km without refuelling (${beforeRes} km before reserve + ${afterRes} km after reserve)`
              : `Rode +${tripKm} km without refuelling`),
          receiptURL: '',
        })
        if (activeVehicle) {
          checkAndTriggerServiceAlert(activeVehicle, finalOdo, user)
        }
      } catch (err) {
        console.error(err)
        setError(err.message || 'Failed to record ride distance.')
      }
      return
    }

    const q = parseFloat(quantity)
    const a = parseFloat(amountPaid)
    const p = parseFloat(pricePerUnit)

    if (!q || q <= 0 || !a || a <= 0 || !p || p <= 0) {
      setError('Please enter valid fuel quantity, amount, and price — or switch to "Ride Without Refuel".')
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
        entryMode: 'refuel',
        fuelType,
        stationName,
        brand,
        pricePerUnit: p,
        quantity: q,
        amountPaid: a,
        odometer: finalOdo,
        distance: tripKm,
        odometerMode: odoMode,
        speedometerPrev: odoMode === 'speedometer_diff' ? spPrev : 0,
        speedometerCurr: odoMode === 'speedometer_diff' ? spCurr : 0,
        hitReserve: Boolean(hitReserve),
        beforeReserveKm: beforeRes,
        afterReserveKm: afterRes,
        fillingType,
        paymentMethod,
        notes,
        receiptURL: finalReceiptUrl,
      })

      // Check if this new odometer reading triggers a service due soon or overdue email alert!
      if (activeVehicle) {
        checkAndTriggerServiceAlert(activeVehicle, finalOdo, user)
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

      {/* Log Type Switcher: Refuel vs Traveled Without Refuelling */}
      <div className="p-2 rounded-2xl bg-[#F4F0E2] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] shadow-inner grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => {
            setEntryMode('refuel')
            if (fillingType === 'no_refuel') setFillingType('full')
            setError('')
          }}
          className={`p-3 rounded-xl text-left transition-all border ${
            entryMode === 'refuel'
              ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] border-coastal-blue shadow-[0_4px_0_#C9DCEB] dark:shadow-[0_4px_0_#12101B] text-[#1E293B] dark:text-coastal-cream'
              : 'border-transparent text-[#486B8A] dark:text-coastal-sky/75 hover:bg-white/50 dark:hover:bg-[#272436]'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-xs">
            <Fuel className="w-4 h-4 text-coastal-blue" />
            <span>Refuel + Ride</span>
          </div>
          <p className="text-[10px] opacity-80 mt-0.5">Bought petrol/fuel &amp; log km</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setEntryMode('no_refuel')
            setOdoMode('trip')
            setError('')
          }}
          className={`p-3 rounded-xl text-left transition-all border ${
            entryMode === 'no_refuel'
              ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] border-[#E07F5B] shadow-[0_4px_0_#E6C5B8] dark:shadow-[0_4px_0_#12101B] text-[#1E293B] dark:text-coastal-cream'
              : 'border-transparent text-[#486B8A] dark:text-coastal-sky/75 hover:bg-white/50 dark:hover:bg-[#272436]'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-xs">
            <Gauge className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
            <span>Ride Without Refuel</span>
          </div>
          <p className="text-[10px] opacity-80 mt-0.5">Log km covered on existing fuel</p>
        </button>
      </div>

      {/* Live Remaining Fuel Range Indicator (especially helpful for Ride Without Refuel) */}
      {rangeEstimate && (
        <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#FFFDF8] via-[#FAF2EB] to-[#E9F2F9] dark:from-[#272436] dark:via-[#242034] dark:to-[#1E2634] border border-[#DFD7C4] dark:border-[#3E3956] shadow-[0_4px_0_#DDD4C1] dark:shadow-[0_4px_0_#110F18] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#1E293B] dark:text-coastal-cream flex items-center gap-1.5">
              <Fuel className="w-3.5 h-3.5 text-[#E07F5B]" />
              <span>
                Last Fill: {formatCurrency(rangeEstimate.lastFillAmount)} ({rangeEstimate.lastFillQty} L ≈ {rangeEstimate.estimatedRangeKm} km range)
              </span>
            </span>
            <span className="font-mono font-black text-coastal-blue dark:text-coastal-peach">
              ~{rangeEstimate.remainingRangeKm} km remaining ({rangeEstimate.percentLeft}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#DFD7C4]/70 dark:bg-[#161320] overflow-hidden shadow-inner">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${rangeEstimate.percentLeft}%`,
                background:
                  rangeEstimate.percentLeft <= 20
                    ? 'linear-gradient(90deg, #E07F5B, #EF4444)'
                    : 'linear-gradient(90deg, #619DC6, #F4BAA3)',
              }}
            />
          </div>
          <p className="text-[11px] text-[#486B8A] dark:text-coastal-sky">
            Covered since fill: <strong>{rangeEstimate.riddenSinceFillKm} km</strong> (at ~{rangeEstimate.mileageUsed} km/L). No need to enter 0 for fuel!
          </p>
        </div>
      )}

      {/* Fuel Station, Brand & Filling Inputs (hidden when Ride Without Refuel) */}
      {entryMode === 'refuel' && (
        <>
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
                  required={entryMode === 'refuel'}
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
                  required={entryMode === 'refuel'}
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
                  required={entryMode === 'refuel'}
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
        </>
      )}

      {/* DUAL ODOMETER & DISTANCE RIDDEN ENTRY */}
      <div className="p-3.5 bg-storm-100/70 dark:bg-storm-900/70 rounded-2xl border border-storm-200 dark:border-storm-700/80 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-electric-500" />
            <span className="text-xs font-bold text-storm-900 dark:text-white uppercase tracking-wider">
              Kilometers / Ride Entry
            </span>
          </div>

          {/* Toggle between Distance Ridden, Speedometer Diff (Current − Prev Refill), and Total Odometer */}
          <div className="flex flex-wrap items-center gap-1 bg-white dark:bg-storm-800 p-1 rounded-xl border border-storm-200 dark:border-storm-700 text-xs self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleOdoModeChange('trip')}
              className={`px-2.5 py-1 rounded-lg transition-colors font-semibold ${
                odoMode === 'trip'
                  ? 'bg-electric-600 text-white shadow-sm'
                  : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
              }`}
            >
              + Distance Ridden
            </button>
            <button
              type="button"
              onClick={() => handleOdoModeChange('speedometer_diff')}
              className={`px-2.5 py-1 rounded-lg transition-colors font-semibold ${
                odoMode === 'speedometer_diff'
                  ? 'bg-electric-600 text-white shadow-sm'
                  : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
              }`}
            >
              Speedometer Diff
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
              Total Odometer
            </button>
          </div>
        </div>

        {odoMode === 'trip' ? (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">
                  Distance Ridden Since Last Log {!hitReserve && '*'}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    required={!hitReserve}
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
        ) : odoMode === 'speedometer_diff' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-end">
              <div className="sm:col-span-5">
                <div className="flex items-center justify-between">
                  <label className="label">Previous Refill Speedometer (km) *</label>
                  {lastRefuelOdometer > 0 && Number(speedoPrev) !== lastRefuelOdometer && (
                    <button
                      type="button"
                      onClick={() => handleSpeedoPrevChange(String(lastRefuelOdometer))}
                      className="text-[10px] font-bold text-coastal-blue hover:underline mb-1"
                    >
                      Use Last Refill ({lastRefuelOdometer})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  required
                  value={speedoPrev}
                  onChange={(e) => handleSpeedoPrevChange(e.target.value)}
                  placeholder="e.g. 6805"
                  className="input-field font-mono font-bold text-storm-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-1 flex justify-center pb-1">
                <button
                  type="button"
                  onClick={handleSwapSpeedo}
                  title="Swap readings"
                  className="p-2 rounded-xl bg-white dark:bg-storm-800 border border-storm-200 dark:border-storm-700 text-coastal-blue hover:bg-coastal-sky/20 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="sm:col-span-5">
                <label className="label">Current Speedometer (km) *</label>
                <input
                  type="number"
                  required
                  value={speedoCurr}
                  onChange={(e) => handleSpeedoCurrChange(e.target.value)}
                  placeholder="e.g. 6995"
                  className="input-field font-mono font-bold text-electric-600 dark:text-electric-400"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-coastal-sky/20 dark:bg-coastal-blue/15 border border-coastal-sky dark:border-coastal-blue/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#225073] dark:text-coastal-sky font-semibold">
                Auto Difference: <span className="font-mono">|{speedoCurr || 0} − {speedoPrev || 0}|</span>
              </span>
              <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 text-sm">
                +{calculatedTripKm.toFixed(1)} km ridden
              </span>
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

        {/* RESERVE FUEL TRACKER: Before Reserve & After Reserve */}
        <div className="p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hitReserve}
                onChange={(e) => handleToggleReserve(e.target.checked)}
                className="rounded border-storm-300 dark:border-navy-700 text-[#E07F5B] focus:ring-0 w-4 h-4"
              />
              <Droplets className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
              <span className="text-xs font-bold text-[#1E293B] dark:text-coastal-cream">
                Reserve Mode (Track Before Reserve &amp; After Reserve km)
              </span>
            </label>

            {hitReserve && calculatedTripKm > 0 && (
              <div className="flex items-center gap-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setReserveCalcMode('sum')}
                  className={`px-2 py-0.5 rounded-md border ${
                    reserveCalcMode === 'sum'
                      ? 'bg-[#E07F5B] text-white border-[#E07F5B]'
                      : 'text-[#486B8A] border-[#DFD7C4] dark:border-[#3A3650]'
                  }`}
                >
                  Sum (Before + After)
                </button>
                <button
                  type="button"
                  onClick={() => setReserveCalcMode('split')}
                  className={`px-2 py-0.5 rounded-md border ${
                    reserveCalcMode === 'split'
                      ? 'bg-coastal-blue text-white border-coastal-blue'
                      : 'text-[#486B8A] border-[#DFD7C4] dark:border-[#3A3650]'
                  }`}
                >
                  Split Total ({calculatedTripKm} km)
                </button>
              </div>
            )}
          </div>

          {hitReserve && (
            <div className="space-y-2.5 pt-1 border-t border-[#E6DFCF] dark:border-[#3A3650]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Before Reserve (Main Tank km)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={beforeReserveKm}
                      onChange={(e) => handleBeforeReserveChange(e.target.value)}
                      placeholder="e.g. 30"
                      className="input-field font-mono font-bold text-emerald-700 dark:text-emerald-300"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-storm-500">
                      km
                    </span>
                  </div>
                </div>

                <div>
                  <label className="label">After Reserve (Reserve Run km)</label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={afterReserveKm}
                      onChange={(e) => handleAfterReserveChange(e.target.value)}
                      placeholder="e.g. 10"
                      className="input-field font-mono font-bold text-[#A84D30] dark:text-coastal-peach"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-storm-500">
                      km
                    </span>
                  </div>
                </div>
              </div>

              {reservePreview && (
                <div className="p-2.5 rounded-xl bg-coastal-peach/20 dark:bg-coastal-peach/10 border border-coastal-peach/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#7A321A] dark:text-coastal-peach font-semibold">
                    Split: <strong>{reservePreview.before} km</strong> before reserve + <strong>{reservePreview.after} km</strong> after reserve = <strong>{Math.max(calculatedTripKm, reservePreview.combined)} km total</strong>
                  </span>
                  {reservePreview.overallMileage > 0 && (
                    <span className="font-mono font-black text-[#1E293B] dark:text-coastal-cream">
                      Mileage: {reservePreview.overallMileage} km/L
                      {reservePreview.mainTankMileage > 0 && ` (Main tank: ${reservePreview.mainTankMileage} km/L)`}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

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

      {/* Payment & Receipt (only when refueling) */}
      {entryMode === 'refuel' && (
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
      )}

      <div>
        <label className="label">Notes (Optional)</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            entryMode === 'no_refuel'
              ? 'e.g. Office commute on existing petrol (20 km covered)'
              : 'e.g. Highway trip refuel, extra tyre pressure check done'
          }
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
          {uploadingReceipt
            ? 'Uploading Receipt...'
            : isLoading
            ? 'Saving...'
            : entryMode === 'no_refuel'
            ? 'Save Ride Distance'
            : 'Save Refuel Entry'}
        </button>
      </div>
    </form>
  )
}

export default FuelEntryForm
