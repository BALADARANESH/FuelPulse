import dayjs from 'dayjs'

/**
 * Calculates per-entry mileage and efficiency metrics for an individual refuelling
 *
 * @param {Object} entry - Fuel entry
 * @param {Object} prevEntry - Prior chronological fuel entry (optional)
 * @param {Object} vehicle - Vehicle object (optional)
 * @returns {Object} { distance, mileage, costPerKm }
 */
export const getEntryEfficiency = (entry, prevEntry = null, vehicle = null, prevRefuelEntry = null) => {
  if (!entry) {
    return {
      distance: 0,
      refuelSpanDistance: 0,
      mileage: 0,
      costPerKm: 0,
      hitReserve: false,
      beforeReserveKm: 0,
      afterReserveKm: 0,
      beforeReserveMileage: 0,
    }
  }
  const isElectric = entry.fuelType === 'Electric' || vehicle?.fuelType === 'Electric'
  const qty = Number(entry.quantity) || 0
  const amt = Number(entry.amountPaid) || 0
  const odo = Number(entry.odometer) || 0
  const isRefuel = entry.fillingType !== 'no_refuel' && entry.entryMode !== 'no_refuel' && qty > 0

  const beforeReserveKm = Number(entry.beforeReserveKm) || 0
  const afterReserveKm = Number(entry.afterReserveKm) || 0
  const hitReserve = Boolean(entry.hitReserve || beforeReserveKm > 0 || afterReserveKm > 0)

  // 1. Check explicit incremental distance saved on the entry (or Before + After Reserve sum)
  let dist = Number(entry.distance) || 0
  if (dist <= 0 && (beforeReserveKm > 0 || afterReserveKm > 0)) {
    dist = Number((beforeReserveKm + afterReserveKm).toFixed(2))
  }

  // 2. Fallback to speedometer diff or odometer difference with immediate previous entry
  if (dist <= 0) {
    if (prevEntry) {
      const prevOdo = Number(prevEntry.odometer) || 0
      if (odo > prevOdo) dist = odo - prevOdo
    } else {
      const spPrev = Number(entry.speedometerPrev) || 0
      const spCurr = Number(entry.speedometerCurr) || 0
      if (spPrev > 0 && spCurr > 0 && spCurr !== spPrev) {
        dist = Math.abs(spCurr - spPrev)
      } else if (vehicle?.initialOdometer) {
        const initOdo = Number(vehicle.initialOdometer) || 0
        if (odo > initOdo) dist = odo - initOdo
      }
    }
  }

  // 3. For Refuel mileage: span all kilometers since the PREVIOUS refuel (including intermediate no-refuel rides!)
  let refuelSpanDistance = dist
  if (isRefuel) {
    if (prevRefuelEntry && odo > (Number(prevRefuelEntry.odometer) || 0)) {
      refuelSpanDistance = Number((odo - Number(prevRefuelEntry.odometer)).toFixed(2))
    } else {
      const spPrev = Number(entry.speedometerPrev) || 0
      const spCurr = Number(entry.speedometerCurr || odo) || 0
      if (spPrev > 0 && spCurr > spPrev) {
        refuelSpanDistance = Number(Math.max(dist, spCurr - spPrev).toFixed(2))
      }
    }
  }

  let mileage = 0
  if (refuelSpanDistance > 0 && qty > 0) {
    mileage = isElectric ? (qty / refuelSpanDistance) * 100 : refuelSpanDistance / qty
  } else if (entry.mileage && Number(entry.mileage) > 0) {
    mileage = Number(entry.mileage)
  }

  const beforeReserveMileage =
    !isElectric && beforeReserveKm > 0 && qty > 0
      ? Number((beforeReserveKm / qty).toFixed(2))
      : 0

  const costPerKm = refuelSpanDistance > 0 && amt > 0 ? amt / refuelSpanDistance : 0

  return {
    distance: dist,
    refuelSpanDistance,
    mileage: Number(mileage.toFixed(2)),
    costPerKm: Number(costPerKm.toFixed(2)),
    hitReserve,
    beforeReserveKm,
    afterReserveKm,
    beforeReserveMileage,
  }
}

/**
 * Estimates remaining distance coverable on the latest fuel purchase after subtracting
 * rides logged without refuelling (e.g. ₹100 petrol -> 40 km range -> rode 20 km -> 20 km left).
 */
export const estimateRemainingFuelRange = (
  entries = [],
  vehicle = null,
  extraDistanceKm = 0,
  overrideMileage = null
) => {
  if (!entries || entries.length === 0) return null
  const vehicleEntries = vehicle?.id
    ? entries.filter((e) => e.vehicleId === vehicle.id)
    : entries
  if (vehicleEntries.length === 0) return null

  const sorted = [...vehicleEntries].sort((a, b) => {
    const odoDiff = (Number(a.odometer) || 0) - (Number(b.odometer) || 0)
    if (odoDiff !== 0) return odoDiff
    const dateA = a.date?.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime()
    const dateB = b.date?.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime()
    return dateA - dateB
  })

  // Find latest actual refuel (quantity > 0)
  const lastRefuelIndex = [...sorted].reverse().findIndex(
    (e) => e.fillingType !== 'no_refuel' && e.entryMode !== 'no_refuel' && (Number(e.quantity) || 0) > 0
  )
  if (lastRefuelIndex === -1) return null

  const actualIdx = sorted.length - 1 - lastRefuelIndex
  const lastRefuel = sorted[actualIdx]
  const lastQty = Number(lastRefuel.quantity) || 0
  const lastAmt = Number(lastRefuel.amountPaid) || 0
  const lastOdo = Number(lastRefuel.odometer) || 0

  const metrics = calculateMileageMetrics(sorted, vehicle)
  const isElectric = vehicle?.fuelType === 'Electric'
  const measuredMileage = Number(overrideMileage) || metrics.overallAverage || Number(vehicle?.expectedMileage) || (isElectric ? 8 : 40)

  // Sum km ridden after that refuel (both by odometer diff and logged no-refuel distances)
  const subsequentEntries = sorted.slice(actualIdx + 1)
  const sumSubsequentDist = subsequentEntries.reduce((acc, e) => acc + (Number(e.distance) || 0), 0)
  const latestOdo = Math.max(
    Number(vehicle?.currentOdometer) || 0,
    Number(sorted[sorted.length - 1]?.odometer) || 0
  )
  const odoDeltaSinceFill = latestOdo > lastOdo ? latestOdo - lastOdo : 0
  const riddenSinceFillKm = Number((Math.max(odoDeltaSinceFill, sumSubsequentDist) + (Number(extraDistanceKm) || 0)).toFixed(1))

  const estimatedRangeKm = Number(
    (isElectric ? (lastQty / measuredMileage) * 100 : lastQty * measuredMileage).toFixed(1)
  )
  const remainingRangeKm = Number(Math.max(0, estimatedRangeKm - riddenSinceFillKm).toFixed(1))
  const percentLeft = estimatedRangeKm > 0
    ? Math.max(0, Math.min(100, Math.round((remainingRangeKm / estimatedRangeKm) * 100)))
    : 0

  return {
    lastFillAmount: lastAmt,
    lastFillQty: lastQty,
    lastFillOdometer: lastOdo,
    mileageUsed: Number(measuredMileage.toFixed(2)),
    estimatedRangeKm,
    riddenSinceFillKm,
    remainingRangeKm,
    percentLeft,
  }
}

/**
 * Calculates vehicle mileage and efficiency metrics using the industry-standard
 * Full-to-Full tank method, with fallback for single/partial refuels.
 *
 * @param {Array} entries - List of fuel entries
 * @param {Object} vehicle - Vehicle object (fuelType, initialOdometer, etc.)
 * @returns {Object} Mileage stats, segments, and monthly trends
 */
export const calculateMileageMetrics = (entries = [], vehicle = null) => {
  const isElectric = vehicle?.fuelType === 'Electric'

  if (!entries || entries.length === 0) {
    return {
      hasEnoughData: false,
      overallAverage: 0,
      latestMileage: 0,
      bestMileage: 0,
      worstMileage: 0,
      totalFuelConsumed: 0,
      totalExpense: 0,
      totalDistance: 0,
      costPerKm: 0,
      segments: [],
      monthlyTrends: [],
      reserveStats: {
        reserveEventsCount: 0,
        totalBeforeReserveKm: 0,
        totalAfterReserveKm: 0,
        avgBeforeReserveKm: 0,
        avgAfterReserveKm: 0,
        mainTankSharePct: 100,
        reserveSharePct: 0,
        beforeReserveMileage: 0,
      },
      reason: 'No fuel entries recorded yet.',
    }
  }

  // Sort entries chronologically ascending
  const sorted = [...entries].sort((a, b) => {
    const odoDiff = (Number(a.odometer) || 0) - (Number(b.odometer) || 0)
    if (odoDiff !== 0) return odoDiff
    const dateA = a.date?.toDate ? a.date.toDate().getTime() : new Date(a.date).getTime()
    const dateB = b.date?.toDate ? b.date.toDate().getTime() : new Date(b.date).getTime()
    return dateA - dateB
  })

  let totalExpense = 0
  let totalFuel = 0
  let totalComputedDistance = 0
  let totalBeforeReserveKm = 0
  let totalAfterReserveKm = 0
  let reserveEventsCount = 0
  let reserveCycleFuel = 0

  // Calculate per-entry efficiency (linking refuel-to-refuel across intermediate no-refuel rides)
  let prevRefuelEntry = null
  sorted.forEach((e, idx) => {
    const qty = Number(e.quantity) || 0
    const isRefuel = e.fillingType !== 'no_refuel' && e.entryMode !== 'no_refuel' && qty > 0
    totalExpense += Number(e.amountPaid) || 0
    totalFuel += qty

    const prev = idx > 0 ? sorted[idx - 1] : null
    const eff = getEntryEfficiency(e, prev, vehicle, isRefuel ? prevRefuelEntry : null)
    e.computedDistance = eff.distance
    e.refuelSpanDistance = eff.refuelSpanDistance
    e.calculatedMileage = eff.mileage
    e.calculatedCostPerKm = eff.costPerKm
    totalComputedDistance += eff.distance

    if (isRefuel) {
      prevRefuelEntry = e
    }

    if (eff.hitReserve) {
      reserveEventsCount += 1
      totalBeforeReserveKm += eff.beforeReserveKm
      totalAfterReserveKm += eff.afterReserveKm
      if (qty > 0) reserveCycleFuel += qty
    }
  })

  const minOdo = Number(sorted[0]?.odometer) || 0
  const maxOdo = Number(sorted[sorted.length - 1]?.odometer) || 0
  const initOdo = Number(vehicle?.initialOdometer) || 0
  const baselineMinOdo = initOdo > 0 && initOdo < minOdo ? initOdo : minOdo
  const totalOdoDistance = Math.max(0, maxOdo - baselineMinOdo)
  const effectiveTotalDistance = Math.max(totalOdoDistance, totalComputedDistance)

  // Full-to-Full segments
  const segments = []
  let activeStartOdo = null
  let activeStartDate = null
  let accumulatedFuel = 0
  let accumulatedCost = 0

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i]
    const odo = Number(entry.odometer) || 0
    const qty = Number(entry.quantity) || 0
    const amt = Number(entry.amountPaid) || 0
    const fillingType = (entry.fillingType || '').toLowerCase()
    const isFull = fillingType === 'full' || fillingType === 'full tank'

    if (activeStartOdo === null) {
      if (isFull) {
        activeStartOdo = odo
        activeStartDate = entry.date
        accumulatedFuel = 0
        accumulatedCost = 0
      }
    } else {
      // We are in an active segment
      accumulatedFuel += qty
      accumulatedCost += amt

      if (isFull) {
        const distance = odo - activeStartOdo
        if (distance > 0 && accumulatedFuel > 0) {
          let mileage = 0
          if (isElectric) {
            mileage = (accumulatedFuel / distance) * 100
          } else {
            mileage = distance / accumulatedFuel
          }

          const costPerKm = distance > 0 ? accumulatedCost / distance : 0

          segments.push({
            id: `${activeStartOdo}-${odo}`,
            startDate: activeStartDate,
            endDate: entry.date,
            startOdometer: activeStartOdo,
            endOdometer: odo,
            distance,
            fuelConsumed: accumulatedFuel,
            cost: accumulatedCost,
            mileage: Number(mileage.toFixed(2)),
            costPerKm: Number(costPerKm.toFixed(2)),
            entry,
          })
        }

        // Reset for next segment starting from this full fill
        activeStartOdo = odo
        activeStartDate = entry.date
        accumulatedFuel = 0
        accumulatedCost = 0
      }
    }
  }

  const hasFullSegments = segments.length > 0

  let latestMileage = 0
  let bestMileage = 0
  let worstMileage = 0
  let overallAverage = 0

  if (hasFullSegments) {
    // Verified full-to-full calculation
    latestMileage = segments[segments.length - 1].mileage

    const segmentMileages = segments.map((s) => s.mileage).filter((m) => m > 0)
    if (segmentMileages.length > 0) {
      if (isElectric) {
        bestMileage = Math.min(...segmentMileages)
        worstMileage = Math.max(...segmentMileages)
      } else {
        bestMileage = Math.max(...segmentMileages)
        worstMileage = Math.min(...segmentMileages)
      }
    }

    const totalSegDistance = segments.reduce((sum, s) => sum + s.distance, 0)
    const totalSegFuel = segments.reduce((sum, s) => sum + s.fuelConsumed, 0)

    if (totalSegDistance > 0 && totalSegFuel > 0) {
      if (isElectric) {
        overallAverage = Number(((totalSegFuel / totalSegDistance) * 100).toFixed(2))
      } else {
        overallAverage = Number((totalSegDistance / totalSegFuel).toFixed(2))
      }
    }
  } else {
    // Fallback: Calculate mileage from total distance and total fuel
    const validEntryMileages = sorted
      .map((e) => e.calculatedMileage)
      .filter((m) => m > 0)

    if (effectiveTotalDistance > 0 && totalFuel > 0) {
      if (isElectric) {
        overallAverage = Number(((totalFuel / effectiveTotalDistance) * 100).toFixed(2))
      } else {
        overallAverage = Number((effectiveTotalDistance / totalFuel).toFixed(2))
      }
    } else if (validEntryMileages.length > 0) {
      const sum = validEntryMileages.reduce((a, b) => a + b, 0)
      overallAverage = Number((sum / validEntryMileages.length).toFixed(2))
    }

    if (validEntryMileages.length > 0) {
      latestMileage = validEntryMileages[validEntryMileages.length - 1]
      bestMileage = isElectric ? Math.min(...validEntryMileages) : Math.max(...validEntryMileages)
      worstMileage = isElectric ? Math.max(...validEntryMileages) : Math.min(...validEntryMileages)
    } else if (overallAverage > 0) {
      latestMileage = overallAverage
      bestMileage = overallAverage
      worstMileage = overallAverage
    }
  }

  const costPerKm = effectiveTotalDistance > 0 ? totalExpense / effectiveTotalDistance : 0

  // Group by month for trend charts
  const monthlyMap = {}

  if (hasFullSegments) {
    segments.forEach((seg) => {
      const rawDate = seg.endDate?.toDate ? seg.endDate.toDate() : new Date(seg.endDate)
      const monthKey = dayjs(rawDate).format('YYYY-MM')
      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = {
          month: monthKey,
          label: dayjs(rawDate).format('MMM YYYY'),
          totalDistance: 0,
          totalFuel: 0,
          totalCost: 0,
          beforeReserveKm: 0,
          afterReserveKm: 0,
          normalDistanceKm: 0,
          count: 0,
        }
      }
      const segBefore = Number(seg.entry?.beforeReserveKm) || 0
      const segAfter = Number(seg.entry?.afterReserveKm) || 0
      monthlyMap[monthKey].totalDistance += seg.distance
      monthlyMap[monthKey].totalFuel += seg.fuelConsumed
      monthlyMap[monthKey].totalCost += seg.cost
      monthlyMap[monthKey].beforeReserveKm += segBefore
      monthlyMap[monthKey].afterReserveKm += segAfter
      monthlyMap[monthKey].normalDistanceKm += segBefore > 0 || segAfter > 0 ? segBefore : seg.distance
      monthlyMap[monthKey].count += 1
    })
  } else {
    // Populate monthly trends from sorted entries
    sorted.forEach((e) => {
      const rawDate = e.date?.toDate ? e.date.toDate() : new Date(e.date)
      const monthKey = dayjs(rawDate).format('YYYY-MM')
      if (!monthlyMap[monthKey]) {
        monthlyMap[monthKey] = {
          month: monthKey,
          label: dayjs(rawDate).format('MMM YYYY'),
          totalDistance: 0,
          totalFuel: 0,
          totalCost: 0,
          beforeReserveKm: 0,
          afterReserveKm: 0,
          normalDistanceKm: 0,
          count: 0,
        }
      }
      const eDist = Number(e.computedDistance) || 0
      const eBefore = Number(e.beforeReserveKm) || 0
      const eAfter = Number(e.afterReserveKm) || 0
      monthlyMap[monthKey].totalDistance += eDist
      monthlyMap[monthKey].totalFuel += Number(e.quantity) || 0
      monthlyMap[monthKey].totalCost += Number(e.amountPaid) || 0
      monthlyMap[monthKey].beforeReserveKm += eBefore
      monthlyMap[monthKey].afterReserveKm += eAfter
      monthlyMap[monthKey].normalDistanceKm += eBefore > 0 || eAfter > 0 ? eBefore : eDist
      monthlyMap[monthKey].count += 1
    })
  }

  const monthlyTrends = Object.values(monthlyMap)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => {
      let avgMileage = 0
      if (m.totalDistance > 0 && m.totalFuel > 0) {
        avgMileage = isElectric
          ? (m.totalFuel / m.totalDistance) * 100
          : m.totalDistance / m.totalFuel
      } else if (overallAverage > 0) {
        avgMileage = overallAverage
      }
      return {
        ...m,
        totalExpense: Math.round(m.totalCost),
        mileage: Number(avgMileage.toFixed(2)),
        costPerKm: m.totalDistance > 0 ? Number((m.totalCost / m.totalDistance).toFixed(2)) : 0,
      }
    })

  // Detailed per-refuel trend points (used when all fills fall inside a single month so graphs show real curves & bars instead of 1 dot)
  const entryTrends = sorted.map((e, i) => {
    const rawDate = e.date?.toDate ? e.date.toDate() : new Date(e.date)
    const dist = Number(e.computedDistance) || 0
    const qty = Number(e.quantity) || 0
    const amt = Number(e.amountPaid) || 0
    const beforeKm = Number(e.beforeReserveKm) || 0
    const afterKm = Number(e.afterReserveKm) || 0
    return {
      key: `${e.id || i}`,
      label: `${dayjs(rawDate).format('DD MMM')} · ${e.odometer}km`,
      totalDistance: dist,
      totalFuel: qty,
      totalCost: amt,
      totalExpense: amt,
      beforeReserveKm: beforeKm,
      afterReserveKm: afterKm,
      normalDistanceKm: beforeKm > 0 || afterKm > 0 ? beforeKm : dist,
      mileage: Number(e.calculatedMileage || (dist > 0 && qty > 0 ? (isElectric ? (qty / dist) * 100 : dist / qty) : overallAverage || 0)).toFixed ? Number(Number(e.calculatedMileage || (dist > 0 && qty > 0 ? (isElectric ? (qty / dist) * 100 : dist / qty) : overallAverage || 0)).toFixed(2)) : 0,
      costPerKm: dist > 0 && amt > 0 ? Number((amt / dist).toFixed(2)) : 0,
    }
  })

  const reserveCombined = totalBeforeReserveKm + totalAfterReserveKm
  const reserveStats = {
    reserveEventsCount,
    totalBeforeReserveKm: Number(totalBeforeReserveKm.toFixed(1)),
    totalAfterReserveKm: Number(totalAfterReserveKm.toFixed(1)),
    avgBeforeReserveKm: reserveEventsCount > 0 ? Number((totalBeforeReserveKm / reserveEventsCount).toFixed(1)) : 0,
    avgAfterReserveKm: reserveEventsCount > 0 ? Number((totalAfterReserveKm / reserveEventsCount).toFixed(1)) : 0,
    mainTankSharePct: reserveCombined > 0 ? Math.round((totalBeforeReserveKm / reserveCombined) * 100) : 100,
    reserveSharePct: reserveCombined > 0 ? Math.round((totalAfterReserveKm / reserveCombined) * 100) : 0,
    beforeReserveMileage: !isElectric && reserveCycleFuel > 0 && totalBeforeReserveKm > 0
      ? Number((totalBeforeReserveKm / reserveCycleFuel).toFixed(2))
      : 0,
  }

  const chartTrends = monthlyTrends.length <= 1 && entryTrends.length > 1 ? entryTrends : monthlyTrends

  const hasEnoughData = hasFullSegments || overallAverage > 0

  return {
    hasEnoughData,
    isVerifiedFullToFull: hasFullSegments,
    overallAverage,
    latestMileage,
    bestMileage,
    worstMileage,
    totalFuelConsumed: Number(totalFuel.toFixed(2)),
    totalExpense: Math.round(totalExpense),
    totalDistance: effectiveTotalDistance,
    costPerKm: Number(costPerKm.toFixed(2)),
    segments,
    monthlyTrends,
    entryTrends,
    chartTrends,
    reserveStats,
    reason: hasFullSegments
      ? null
      : overallAverage > 0
      ? 'Calculated from logged distance & fuel. Log 2 consecutive full tanks for verified full-to-full precision.'
      : 'Full-to-full calculation requires at least 2 consecutive full tank refuels to measure accurate mileage.',
  }
}
