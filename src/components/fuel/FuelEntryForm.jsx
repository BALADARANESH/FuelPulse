import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import {
  Fuel, Gauge, AlertTriangle, Check, RotateCcw,
  ArrowLeftRight, Droplets, ChevronDown, ChevronUp
} from 'lucide-react'
import {
  INDIAN_FUEL_BRANDS, FUEL_TYPES, PAYMENT_METHODS, formatDistance, formatCurrency
} from '../../lib/formatters'
import { estimateRemainingFuelRange } from '../../lib/mileageEngine'
import { uploadFile } from '../../lib/storage'
import { useAuth } from '../../context/AuthContext'
import { checkAndTriggerServiceAlert } from '../../lib/emailService'

const DEFAULT_PETROL_RATE = '108.00'

const FILLING_TYPES = [
  { id: 'full', label: 'Full Tank' },
  { id: 'half', label: 'Half Tank' },
  { id: 'partial', label: 'Partial Fill' },
  { id: 'custom', label: 'Custom' },
]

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

  // 1. Entry Mode: 'refuel' (Refuel + current speedometer) OR 'no_refuel' (Destination Speedometer / Ride without refuel)
  const [entryMode, setEntryMode] = useState(() =>
    initialData?.entryMode === 'no_refuel' ||
    initialData?.fillingType === 'no_refuel' ||
    (initialData && Number(initialData.quantity) === 0 && Number(initialData.amountPaid) === 0)
      ? 'no_refuel'
      : 'refuel'
  )

  // 2. Speedometer / Distance input mode: 'speedometer' (Default: Current Speedometer vs Previous) OR 'trip' (+ km Ridden)
  const [odoMode, setOdoMode] = useState(() =>
    initialData?.odometerMode === 'trip' ? 'trip' : 'speedometer'
  )
  const [tripDistanceInput, setTripDistanceInput] = useState('')

  // Speedometer inputs (Previous vs Current)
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
  const [reserveCalcMode, setReserveCalcMode] = useState('sum') // 'sum' | 'split'

  // Collapsible optional details drawer + rare manual prev override toggle
  const [showMoreOptions, setShowMoreOptions] = useState(Boolean(initialData))
  const [overridePrevOdo, setOverridePrevOdo] = useState(false)

  // Fuel & Meta fields
  const [calcMode, setCalcMode] = useState('amount')
  const [date, setDate] = useState(
    initialData?.date
      ? dayjs(initialData.date?.toDate ? initialData.date.toDate() : initialData.date).format('YYYY-MM-DDTHH:mm')
      : dayjs().format('YYYY-MM-DDTHH:mm')
  )
  const [fuelType, setFuelType] = useState(initialData?.fuelType || activeVehicle?.fuelType || 'Petrol')
  const [stationName, setStationName] = useState(initialData?.stationName || '')
  const [brand, setBrand] = useState(initialData?.brand || 'Indian Oil (IOCL)')
  const [pricePerUnit, setPricePerUnit] = useState(
    initialData?.pricePerUnit ? String(initialData.pricePerUnit) : DEFAULT_PETROL_RATE
  )
  const [amountPaid, setAmountPaid] = useState(initialData?.amountPaid ? String(initialData.amountPaid) : '')
  const [quantity, setQuantity] = useState(initialData?.quantity ? String(initialData.quantity) : '')
  const [odometer, setOdometer] = useState(initialData?.odometer ? String(initialData.odometer) : '')
  const [fillingType, setFillingType] = useState(initialData?.fillingType || 'full')
  const [paymentMethod, setPaymentMethod] = useState(initialData?.paymentMethod || 'UPI')
  const [notes, setNotes] = useState(initialData?.notes || '')
  const [receiptFile, setReceiptFile] = useState(null)
  const [receiptURL] = useState(initialData?.receiptURL || '')

  const [capacityWarningConfirmed, setCapacityWarningConfirmed] = useState(false)
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const [error, setError] = useState('')

  // Baseline previous known odometer from selected vehicle & latest entries
  const prevKnownOdometer = useMemo(() => {
    const vehicleEntries = (fuelEntries || []).filter(
      (e) => e.vehicleId === vehicleId && e.id !== initialData?.id
    )
    const maxEntryOdo = vehicleEntries.reduce(
      (max, e) => Math.max(max, Number(e.odometer) || 0),
      0
    )
    return Math.max(
      maxEntryOdo,
      Number(activeVehicle?.currentOdometer || 0),
      Number(activeVehicle?.initialOdometer || 0)
    )
  }, [activeVehicle, fuelEntries, vehicleId, initialData?.id])

  // Latest refuel's speedometer reading (auto-used for Refuel-to-Refuel mileage diff)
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

  // Auto baseline matching current mode: Refuel compares vs last Refuel (e.g. 7840); Ride/Destination compares vs last logged speedometer
  const autoBaselineOdo = useMemo(() => {
    if (entryMode === 'refuel') {
      return lastRefuelOdometer || prevKnownOdometer || 0
    }
    return prevKnownOdometer || lastRefuelOdometer || 0
  }, [entryMode, lastRefuelOdometer, prevKnownOdometer])

  // Sync defaults when switching vehicle or mode (unless user manually overrode previous)
  useEffect(() => {
    if (activeVehicle && !initialData && !overridePrevOdo) {
      setFuelType(activeVehicle.fuelType || 'Petrol')
      setSpeedoPrev(autoBaselineOdo > 0 ? String(autoBaselineOdo) : '')
      if (!speedoCurr) {
        setOdometer(prevKnownOdometer > 0 ? String(prevKnownOdometer) : '')
      }
    }
  }, [activeVehicle, initialData, autoBaselineOdo, prevKnownOdometer, overridePrevOdo])

  useEffect(() => {
    if (initialData?.distance) {
      setTripDistanceInput(String(initialData.distance))
    }
  }, [initialData])

  // Fuel Price / Amount / Quantity auto-sync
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
    } else if (!val) {
      setQuantity('')
    }
  }

  const handleQuantityChange = (val) => {
    setQuantity(val)
    const q = parseFloat(val)
    const p = parseFloat(pricePerUnit)
    if (q > 0 && p > 0) {
      setAmountPaid((q * p).toFixed(2))
    } else if (!val) {
      setAmountPaid('')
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
    if (found?.brand) setBrand(found.brand)
    if (found?.manualPrice) handlePriceChange(String(found.manualPrice))
  }

  // Distance & Speedometer sync handlers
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
      const diff = Math.max(0, Number((c - prevKnownOdometer).toFixed(1)))
      setTripDistanceInput(String(diff))
    }
  }

  const handleSpeedoPrevChange = (val) => {
    setSpeedoPrev(val)
    syncSpeedometerDiff(val, speedoCurr)
  }

  const handleSpeedoCurrChange = (val) => {
    setSpeedoCurr(val)
    syncSpeedometerDiff(effectiveBaselinePrev, val)
  }

  const handleSwapSpeedo = () => {
    const nextPrev = speedoCurr
    const nextCurr = speedoPrev
    setSpeedoPrev(nextPrev)
    setSpeedoCurr(nextCurr)
    syncSpeedometerDiff(nextPrev, nextCurr)
  }

  const handleTripDistanceChange = (val) => {
    setTripDistanceInput(val)
    const addedKm = parseDistanceExpression(val)
    const baseline = overridePrevOdo
      ? Number(speedoPrev || prevKnownOdometer || 0)
      : Number(prevKnownOdometer || 0)
    const newOdo = baseline + addedKm
    setOdometer(String(newOdo))
    setSpeedoCurr(String(newOdo))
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
    handleTripDistanceChange(nextExpr.includes('+') ? nextExpr : String(nextAdded))
  }

  const handleResetTripDistance = () => {
    setTripDistanceInput('')
    setOdometer(String(prevKnownOdometer))
    setSpeedoCurr('')
  }

  const handleOdoModeChange = (mode) => {
    setOdoMode(mode)
    if (mode === 'speedometer') {
      const base = speedoPrev || String(prevKnownOdometer || lastRefuelOdometer || '')
      setSpeedoPrev(base)
      syncSpeedometerDiff(base, speedoCurr)
    } else if (mode === 'trip') {
      const p = parseFloat(speedoPrev || prevKnownOdometer) || 0
      const c = parseFloat(speedoCurr || odometer) || 0
      if (c > p && p >= 0) {
        setTripDistanceInput(String(Number((c - p).toFixed(1))))
      }
    }
  }

  // Calculated Mileage / Refuel Cycle Diff & Incremental Step Distance
  const effectiveBaselinePrev = useMemo(() => {
    const manualPrev = parseFloat(speedoPrev) || 0
    return overridePrevOdo && manualPrev > 0 ? manualPrev : autoBaselineOdo
  }, [overridePrevOdo, speedoPrev, autoBaselineOdo])

  const calculatedTripKm = useMemo(() => {
    if (odoMode === 'speedometer') {
      const p = effectiveBaselinePrev
      const c = parseFloat(speedoCurr) || 0
      if (p > 0 && c > 0) return Number(Math.abs(c - p).toFixed(1))
      if (c > 0 && prevKnownOdometer > 0) return Math.max(0, Number((c - prevKnownOdometer).toFixed(1)))
      return 0
    }
    const parsed = parseDistanceExpression(tripDistanceInput)
    if (parsed > 0) return parsed
    const o = parseFloat(odometer) || 0
    return Math.max(0, Number((o - prevKnownOdometer).toFixed(1)))
  }, [odoMode, effectiveBaselinePrev, speedoCurr, tripDistanceInput, odometer, prevKnownOdometer])

  const incrementalStepKm = useMemo(() => {
    const curr = parseFloat(speedoCurr || odometer) || 0
    if (odoMode === 'speedometer' && curr > 0 && prevKnownOdometer > 0) {
      return Math.max(0, Number((curr - prevKnownOdometer).toFixed(1)))
    }
    return calculatedTripKm
  }, [odoMode, speedoCurr, odometer, prevKnownOdometer, calculatedTripKm])

  // Reserve handlers
  const handleToggleReserve = (enabled) => {
    setHitReserve(enabled)
    if (enabled) {
      const currentTotal = calculatedTripKm
      if (odoMode === 'speedometer' || currentTotal > 0) {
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
      setTripDistanceInput(combined > 0 ? String(combined) : '')
      const nextOdo = (parseFloat(speedoPrev) || prevKnownOdometer) + combined
      setOdometer(String(nextOdo))
      setSpeedoCurr(combined > 0 ? String(nextOdo) : '')
    }
  }

  const handleAfterReserveChange = (val) => {
    setAfterReserveKm(val)
    const a = Math.max(0, parseFloat(val) || 0)
    const currentTotal = calculatedTripKm
    if (reserveCalcMode === 'split' && currentTotal > 0 && beforeReserveKm === '' && a <= currentTotal && val !== '') {
      setBeforeReserveKm(String(Number((currentTotal - a).toFixed(1))))
    } else {
      setReserveCalcMode('sum')
      const b = Math.max(0, parseFloat(beforeReserveKm) || 0)
      const combined = Number((b + a).toFixed(1))
      setTripDistanceInput(combined > 0 ? String(combined) : '')
      const nextOdo = (parseFloat(speedoPrev) || prevKnownOdometer) + combined
      setOdometer(String(nextOdo))
      setSpeedoCurr(combined > 0 ? String(nextOdo) : '')
    }
  }

  // Compute base range estimate ONLY when fuelEntries/vehicle changes (never on keystroke!)
  const baseRangeEstimate = useMemo(() => {
    return estimateRemainingFuelRange(fuelEntries, activeVehicle, 0)
  }, [fuelEntries, activeVehicle])

  // Fast O(1) arithmetic adjust on keystrokes
  const rangeEstimate = useMemo(() => {
    if (!baseRangeEstimate) return null
    const extra = initialData ? 0 : calculatedTripKm
    const ridden = Number((baseRangeEstimate.riddenSinceFillKm + extra).toFixed(1))
    const remaining = Number(Math.max(0, baseRangeEstimate.estimatedRangeKm - ridden).toFixed(1))
    const percentLeft =
      baseRangeEstimate.estimatedRangeKm > 0
        ? Math.max(0, Math.min(100, Math.round((remaining / baseRangeEstimate.estimatedRangeKm) * 100)))
        : 0
    return { ...baseRangeEstimate, riddenSinceFillKm: ridden, remainingRangeKm: remaining, percentLeft }
  }, [baseRangeEstimate, calculatedTripKm, initialData])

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
      overallMileage:
        q > 0 && (calculatedTripKm > 0 || combined > 0)
          ? Number((Math.max(calculatedTripKm, combined) / q).toFixed(2))
          : 0,
    }
  }, [hitReserve, beforeReserveKm, afterReserveKm, quantity, calculatedTripKm])

  // Live Service Impact
  const serviceImpact = useMemo(() => {
    if (!activeVehicle) return null
    const currentOdo = parseFloat(odometer || speedoCurr) || prevKnownOdometer
    const lastServiceOdo = Number(activeVehicle.lastServiceOdometer || activeVehicle.initialOdometer || 0)
    const interval = Number(activeVehicle.serviceIntervalKm || 3000)
    const nextServiceOdo = lastServiceOdo + interval
    const remaining = nextServiceOdo - currentOdo
    return {
      nextServiceOdo,
      remaining,
      absRemaining: Math.abs(remaining),
      isOverdue: remaining < 0,
      isApproaching: remaining <= 500,
    }
  }, [activeVehicle, odometer, speedoCurr, prevKnownOdometer])

  const tankCapacity = activeVehicle?.tankCapacity || 0
  const isOverCapacity = entryMode === 'refuel' && tankCapacity > 0 && parseFloat(quantity) > tankCapacity

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!vehicleId) {
      setError('Please select a vehicle.')
      return
    }

    const beforeRes = hitReserve ? Math.max(0, parseFloat(beforeReserveKm) || 0) : 0
    const afterRes = hitReserve ? Math.max(0, parseFloat(afterReserveKm) || 0) : 0
    const reserveTotal = Number((beforeRes + afterRes).toFixed(1))
    const spPrev = effectiveBaselinePrev
    const spCurr = parseFloat(speedoCurr) || 0

    let tripKm = incrementalStepKm > 0 ? incrementalStepKm : reserveTotal
    let finalOdo = parseFloat(odometer) || 0

    if (odoMode === 'speedometer' && spCurr > 0) {
      finalOdo = spPrev > 0 ? Math.max(spCurr, spPrev) : spCurr
    } else if (finalOdo <= 0) {
      finalOdo = prevKnownOdometer + tripKm
    }

    if (isNaN(finalOdo) || finalOdo < 0) {
      setError('Please enter your current speedometer reading or distance ridden.')
      return
    }

    if (hitReserve && beforeRes === 0 && afterRes === 0) {
      setError('Please enter Before Reserve or After Reserve km, or uncheck Reserve Mode.')
      return
    }

    if (entryMode === 'no_refuel') {
      if (tripKm <= 0 && finalOdo <= prevKnownOdometer) {
        setError('Please enter the new destination speedometer (higher than current) or km ridden.')
        return
      }
      if (tripKm <= 0 && finalOdo > prevKnownOdometer) {
        tripKm = Number((finalOdo - prevKnownOdometer).toFixed(1))
      }
      try {
        await onSubmit({
          vehicleId,
          date: new Date(date).toISOString(),
          entryMode: 'no_refuel',
          fuelType,
          stationName: 'On Existing Tank Fuel',
          brand: 'Destination Speedometer Update',
          pricePerUnit: 0,
          quantity: 0,
          amountPaid: 0,
          odometer: finalOdo,
          distance: tripKm,
          odometerMode: odoMode,
          speedometerPrev: spPrev || prevKnownOdometer,
          speedometerCurr: spCurr || finalOdo,
          hitReserve: Boolean(hitReserve),
          beforeReserveKm: beforeRes,
          afterReserveKm: afterRes,
          fillingType: 'no_refuel',
          paymentMethod: 'N/A',
          notes:
            notes.trim() ||
            (hitReserve
              ? `Reached destination @ ${finalOdo} km (+${tripKm} km: Before ${beforeRes} + After ${afterRes} km)`
              : `Reached destination @ ${finalOdo} km (+${tripKm} km on existing fuel)`),
          receiptURL: '',
        })
        if (activeVehicle) {
          checkAndTriggerServiceAlert(activeVehicle, finalOdo, user)
        }
      } catch (err) {
        console.error(err)
        setError(err.message || 'Failed to update speedometer / destination ride.')
      }
      return
    }

    // Refuel mode validation
    const q = parseFloat(quantity)
    const a = parseFloat(amountPaid)
    const p = parseFloat(pricePerUnit)

    if (!q || q <= 0 || !a || a <= 0 || !p || p <= 0) {
      setError('Please enter valid petrol price, amount, or quantity.')
      return
    }

    if (finalOdo <= 0 && spCurr <= 0 && prevKnownOdometer <= 0) {
      setError('Please enter your current speedometer reading at refill.')
      return
    }

    if (isOverCapacity && !capacityWarningConfirmed) {
      setError(`Quantity (${q} L) exceeds tank capacity (${tankCapacity} L). Please confirm below.`)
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
        speedometerPrev: spPrev,
        speedometerCurr: spCurr || finalOdo,
        hitReserve: Boolean(hitReserve),
        beforeReserveKm: beforeRes,
        afterReserveKm: afterRes,
        fillingType,
        paymentMethod,
        notes,
        receiptURL: finalReceiptUrl,
      })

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
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Log Mode (Refuel at Pump vs Destination Speedometer Update without Refuel) */}
      <div className="p-1.5 rounded-2xl bg-[#F4F0E2] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setEntryMode('refuel')
            if (fillingType === 'no_refuel') setFillingType('full')
            setError('')
          }}
          className={`p-2.5 rounded-xl text-left transition-colors border ${
            entryMode === 'refuel'
              ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] border-coastal-blue shadow-[0_3px_0_#C9DCEB] dark:shadow-[0_3px_0_#12101B] text-[#1E293B] dark:text-coastal-cream'
              : 'border-transparent text-[#486B8A] dark:text-coastal-sky/75 hover:bg-white/50'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-xs">
            <Fuel className="w-4 h-4 text-coastal-blue" />
            <span>Refuel Tank</span>
          </div>
          <p className="text-[10px] opacity-80 mt-0.5">Add petrol (₹108/L) &amp; speedometer</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setEntryMode('no_refuel')
            setOdoMode('speedometer')
            if (prevKnownOdometer > 0) setSpeedoPrev(String(prevKnownOdometer))
            setError('')
          }}
          className={`p-2.5 rounded-xl text-left transition-colors border ${
            entryMode === 'no_refuel'
              ? 'bg-[#FFFDF8] dark:bg-[#2E2A3E] border-[#E07F5B] shadow-[0_3px_0_#E6C5B8] dark:shadow-[0_3px_0_#12101B] text-[#1E293B] dark:text-coastal-cream'
              : 'border-transparent text-[#486B8A] dark:text-coastal-sky/75 hover:bg-white/50'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-xs">
            <Gauge className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
            <span>Destination Speedometer</span>
          </div>
          <p className="text-[10px] opacity-80 mt-0.5">Update speedometer without refilling</p>
        </button>
      </div>

      {/* Step 2: Vehicle Selector + Live Tank Remaining Bar */}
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
              {v.name} ({v.regNumber?.toUpperCase()}) · Current Speedometer: {v.currentOdometer || v.initialOdometer || 0} km
            </option>
          ))}
        </select>
      </div>

      {rangeEstimate && (
        <div className="p-3 rounded-2xl bg-[#FAF7EE] dark:bg-[#1E1B2B] border border-[#DFD7C4] dark:border-[#3A3650] space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#1E293B] dark:text-coastal-cream">
              Last Fill: {formatCurrency(rangeEstimate.lastFillAmount)} ({rangeEstimate.lastFillQty} L @ {rangeEstimate.lastFillOdometer} km)
            </span>
            <span className="font-mono font-black text-coastal-blue dark:text-coastal-peach">
              ~{rangeEstimate.remainingRangeKm} km left ({rangeEstimate.percentLeft}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#DFD7C4] dark:bg-[#14111C] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${rangeEstimate.percentLeft}%`,
                background: rangeEstimate.percentLeft <= 20 ? '#EF4444' : 'linear-gradient(90deg, #619DC6, #F4BAA3)',
              }}
            />
          </div>
        </div>
      )}

      {/* Step 3: Fuel Price, Amount & Quantity (when Refueling) */}
      {entryMode === 'refuel' && (
        <div className="p-3.5 bg-storm-50/70 dark:bg-storm-900/60 rounded-2xl border border-storm-200 dark:border-storm-700/60 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="label">Total Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={amountPaid}
                onChange={(e) => {
                  setCalcMode('amount')
                  handleAmountChange(e.target.value)
                }}
                placeholder="e.g. 216"
                className="input-field font-bold text-storm-900 dark:text-white"
              />
            </div>

            <div>
              <label className="label">
                Litres ({fuelType === 'CNG' ? 'kg' : fuelType === 'Electric' ? 'kWh' : 'L'}) *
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
                placeholder="e.g. 2.00"
                className="input-field font-bold text-storm-900 dark:text-white"
              />
            </div>

            <div>
              <label className="label">Rate (₹ / L) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={pricePerUnit}
                onChange={(e) => handlePriceChange(e.target.value)}
                placeholder="108.00"
                className="input-field font-mono font-bold text-coastal-blue dark:text-coastal-sky"
              />
            </div>
          </div>

          {isOverCapacity && (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-center justify-between gap-2">
              <span>Quantity ({quantity} L) exceeds tank ({tankCapacity} L).</span>
              <label className="flex items-center gap-1.5 cursor-pointer font-bold">
                <input
                  type="checkbox"
                  checked={capacityWarningConfirmed}
                  onChange={(e) => setCapacityWarningConfirmed(e.target.checked)}
                />
                <span>Confirm</span>
              </label>
            </div>
          )}
        </div>
      )}

      {/* Step 4: Current Speedometer Update + Reserve Split */}
      <div className="p-3.5 bg-storm-100/70 dark:bg-storm-900/70 rounded-2xl border border-storm-200 dark:border-storm-700/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-electric-500" />
            <span className="text-xs font-bold text-storm-900 dark:text-white uppercase tracking-wider">
              {entryMode === 'no_refuel' ? 'Destination Speedometer Update' : 'Speedometer & Ride km'}
            </span>
          </div>

          {/* Simplified 2-Tab Speedometer vs +km Toggle */}
          <div className="flex items-center gap-1 bg-white dark:bg-storm-800 p-1 rounded-xl border border-storm-200 dark:border-storm-700 text-xs">
            <button
              type="button"
              onClick={() => handleOdoModeChange('speedometer')}
              className={`px-2.5 py-1 rounded-lg font-semibold ${
                odoMode === 'speedometer'
                  ? 'bg-electric-600 text-white shadow-sm'
                  : 'text-storm-600 dark:text-slate-400'
              }`}
            >
              Speedometer Reading
            </button>
            <button
              type="button"
              onClick={() => handleOdoModeChange('trip')}
              className={`px-2.5 py-1 rounded-lg font-semibold ${
                odoMode === 'trip'
                  ? 'bg-electric-600 text-white shadow-sm'
                  : 'text-storm-600 dark:text-slate-400'
              }`}
            >
              + Distance Ridden
            </button>
          </div>
        </div>

        {odoMode === 'speedometer' ? (
          <div className="space-y-2.5">
            {/* Auto-Detected Previous Reading Pill Bar */}
            <div className="px-3 py-2 rounded-xl bg-white/80 dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span>
                  <span className="text-[#486B8A] dark:text-coastal-sky font-medium">
                    {entryMode === 'refuel' && lastRefuelOdometer > 0 ? 'Auto Prev Refuel: ' : 'Auto Prev Speedo: '}
                  </span>
                  <strong className="font-mono text-[#1E293B] dark:text-coastal-cream">
                    {Number(effectiveBaselinePrev || 0).toLocaleString('en-IN')} km
                  </strong>
                </span>
                {entryMode === 'refuel' && prevKnownOdometer > effectiveBaselinePrev && (
                  <span className="text-[11px] text-[#8A3B22] dark:text-coastal-peach font-medium">
                    (Latest Ride Odo: {prevKnownOdometer.toLocaleString('en-IN')} km)
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOverridePrevOdo((v) => !v)}
                className="text-[11px] font-bold text-coastal-blue hover:underline"
              >
                {overridePrevOdo ? 'Use Auto Baseline' : 'Change Prev'}
              </button>
            </div>

            {overridePrevOdo && (
              <div className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-end">
                <div className="sm:col-span-5">
                  <label className="label">Manual Previous Speedometer (km)</label>
                  <input
                    type="number"
                    value={speedoPrev}
                    onChange={(e) => handleSpeedoPrevChange(e.target.value)}
                    placeholder={autoBaselineOdo ? String(autoBaselineOdo) : 'e.g. 7840'}
                    className="input-field font-mono font-bold"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-center pb-1">
                  <button
                    type="button"
                    onClick={handleSwapSpeedo}
                    title="Swap readings"
                    className="p-2 rounded-xl bg-white dark:bg-storm-800 border border-storm-200 dark:border-storm-700 text-coastal-blue"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="sm:col-span-5 text-[11px] text-[#486B8A] dark:text-coastal-sky pb-2">
                  Override only needed for older backdated entries.
                </div>
              </div>
            )}

            {/* Single Primary Input: Current Speedometer */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="label">
                  {entryMode === 'no_refuel'
                    ? 'Current Destination Speedometer (km) *'
                    : 'Current Speedometer Reading (km) *'}
                </label>
                {entryMode === 'refuel' && prevKnownOdometer > 0 && !speedoCurr && (
                  <button
                    type="button"
                    onClick={() => handleSpeedoCurrChange(String(prevKnownOdometer))}
                    className="text-[11px] font-bold text-coastal-blue hover:underline mb-1"
                  >
                    Same ({prevKnownOdometer.toLocaleString('en-IN')} km)
                  </button>
                )}
              </div>
              <input
                type="number"
                required={!hitReserve}
                value={speedoCurr}
                onChange={(e) => handleSpeedoCurrChange(e.target.value)}
                placeholder={
                  prevKnownOdometer > 0
                    ? `Prev was ${prevKnownOdometer} → type current (e.g. ${prevKnownOdometer + 50})`
                    : 'e.g. 7900'
                }
                className="input-field font-mono text-base font-bold text-electric-600 dark:text-electric-400"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-coastal-sky/20 dark:bg-coastal-blue/15 border border-coastal-sky dark:border-coastal-blue/35 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#225073] dark:text-coastal-sky font-semibold">
                {entryMode === 'refuel' && prevKnownOdometer > effectiveBaselinePrev ? (
                  <>
                    Fuel Span: <span className="font-mono">{speedoCurr || effectiveBaselinePrev} − {effectiveBaselinePrev}</span> = <strong>+{calculatedTripKm.toFixed(1)} km</strong> · New Ride: <strong>+{incrementalStepKm.toFixed(1)} km</strong>
                  </>
                ) : (
                  <>
                    Auto Difference: <span className="font-mono">|{speedoCurr || effectiveBaselinePrev || 0} − {effectiveBaselinePrev || 0}|</span>
                  </>
                )}
              </span>
              <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                +{calculatedTripKm.toFixed(1)} km · Speedo → {Number(odometer || speedoCurr || prevKnownOdometer).toLocaleString('en-IN')} km
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Distance Ridden (km) {!hitReserve && '*'}</label>
                <input
                  type="text"
                  required={!hitReserve}
                  value={tripDistanceInput}
                  onChange={(e) => handleTripDistanceChange(e.target.value)}
                  placeholder="e.g. 40"
                  className="input-field font-mono font-bold text-electric-600 dark:text-electric-400"
                />
              </div>
              <div>
                <label className="label">Updated Speedometer (Auto)</label>
                <input
                  type="number"
                  readOnly
                  value={odometer}
                  className="input-field font-mono font-bold bg-white/60 dark:bg-storm-950/60"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-[11px] text-storm-500 font-semibold">Quick:</span>
              {[10, 20, 40, 50, 100].map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => handleQuickAddKm(km)}
                  className="px-2 py-0.5 rounded-lg bg-white dark:bg-storm-800 border border-storm-200 dark:border-storm-700 font-mono text-[11px] font-semibold"
                >
                  +{km} km
                </button>
              ))}
              <button
                type="button"
                onClick={handleResetTripDistance}
                className="px-2 py-0.5 rounded-lg bg-storm-200 dark:bg-storm-800 text-[11px] font-semibold ml-auto flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        {/* Reserve Mode (Before Reserve & After Reserve) */}
        <div className="p-3 rounded-xl bg-[#FFFDF8] dark:bg-[#1B1826] border border-[#DFD7C4] dark:border-[#3A3650] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hitReserve}
                onChange={(e) => handleToggleReserve(e.target.checked)}
                className="rounded border-storm-300 text-[#E07F5B] w-4 h-4"
              />
              <Droplets className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
              <span className="text-xs font-bold text-[#1E293B] dark:text-coastal-cream">
                Reserve Split (Before Reserve &amp; After Reserve km)
              </span>
            </label>

            {hitReserve && calculatedTripKm > 0 && (
              <div className="flex items-center gap-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setReserveCalcMode('sum')}
                  className={`px-2 py-0.5 rounded-md border ${
                    reserveCalcMode === 'sum' ? 'bg-[#E07F5B] text-white border-[#E07F5B]' : 'text-[#486B8A]'
                  }`}
                >
                  Sum (B + A)
                </button>
                <button
                  type="button"
                  onClick={() => setReserveCalcMode('split')}
                  className={`px-2 py-0.5 rounded-md border ${
                    reserveCalcMode === 'split' ? 'bg-coastal-blue text-white border-coastal-blue' : 'text-[#486B8A]'
                  }`}
                >
                  Split {calculatedTripKm} km
                </button>
              </div>
            )}
          </div>

          {hitReserve && (
            <div className="space-y-2 pt-1.5 border-t border-[#E6DFCF] dark:border-[#3A3650]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Before Reserve (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={beforeReserveKm}
                    onChange={(e) => handleBeforeReserveChange(e.target.value)}
                    placeholder="e.g. 30"
                    className="input-field font-mono font-bold text-emerald-700 dark:text-emerald-300"
                  />
                </div>
                <div>
                  <label className="label">After Reserve (km)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={afterReserveKm}
                    onChange={(e) => handleAfterReserveChange(e.target.value)}
                    placeholder="e.g. 10"
                    className="input-field font-mono font-bold text-[#A84D30] dark:text-coastal-peach"
                  />
                </div>
              </div>
              {reservePreview && (
                <div className="text-[11px] font-semibold text-[#7A321A] dark:text-coastal-peach flex flex-wrap justify-between gap-2">
                  <span>Before: {reservePreview.before} km · After: {reservePreview.after} km</span>
                  {reservePreview.overallMileage > 0 && (
                    <span className="font-mono font-bold">
                      Mileage: {reservePreview.overallMileage} km/L
                      {reservePreview.mainTankMileage > 0 ? ` (Main: ${reservePreview.mainTankMileage} km/L)` : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Service Alert Status */}
        {serviceImpact && (
          <div className="text-[11px] font-semibold flex items-center gap-1.5">
            {serviceImpact.isOverdue ? (
              <span className="text-red-500 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Service Overdue by {serviceImpact.absRemaining} km
              </span>
            ) : serviceImpact.isApproaching ? (
              <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                Service Due Soon ({serviceImpact.remaining} km left)
              </span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Service OK ({serviceImpact.remaining} km left)
              </span>
            )}
          </div>
        )}
      </div>

      {/* Collapsible More Options (reduces clutter cleanly) */}
      <div className="rounded-2xl border border-[#DFD7C4] dark:border-[#3A3650] bg-[#FAF7EE] dark:bg-[#1E1B2B]">
        <button
          type="button"
          onClick={() => setShowMoreOptions((s) => !s)}
          className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-[#486B8A] dark:text-coastal-sky"
        >
          <span>More Options (Station, Filling Type, Date, Payment, Notes)</span>
          {showMoreOptions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showMoreOptions && (
          <div className="px-4 pb-4 pt-2 border-t border-[#E6DFCF] dark:border-[#3A3650] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Date &amp; Time</label>
                <input
                  type="datetime-local"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input-field text-xs"
                />
              </div>

              {entryMode === 'refuel' && (
                <div>
                  <label className="label">Fuel Type</label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    className="input-field text-xs"
                  >
                    {FUEL_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {entryMode === 'refuel' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label">Fuel Brand</label>
                    <select
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="input-field text-xs"
                    >
                      {INDIAN_FUEL_BRANDS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="label">Petrol Bunk / Station</label>
                    <input
                      type="text"
                      list="stations-list"
                      value={stationName}
                      onChange={handleStationSelect}
                      placeholder="e.g. Indian Oil COCO"
                      className="input-field text-xs"
                    />
                    <datalist id="stations-list">
                      {fuelStations.map((s) => (
                        <option key={s.id} value={s.name}>{s.brand}</option>
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="label">Filling Type</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {FILLING_TYPES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleFillingTypeChange(t.id)}
                        className={`p-2 rounded-xl border text-xs font-semibold ${
                          fillingType === t.id
                            ? 'bg-electric-500/15 border-electric-500 text-electric-600 dark:text-electric-300 font-bold'
                            : 'bg-white dark:bg-storm-900 border-storm-200 dark:border-storm-700'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="label">Payment Method</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="input-field text-xs"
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
                        if (e.target.files?.[0]) setReceiptFile(e.target.files[0])
                      }}
                      className="input-field text-xs"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="label">Notes (Optional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Office ride without refuel"
                className="input-field text-xs"
              />
            </div>
          </div>
        )}
      </div>

      {/* Actions */}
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
            ? 'Update Destination Speedometer'
            : 'Save Refuel Entry'}
        </button>
      </div>
    </form>
  )
}

export default FuelEntryForm
