import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'
dayjs.extend(isBetween)

import {
  BarChart3, Calendar, Filter, Zap, DollarSign,
  Route, Fuel, TrendingUp, PieChart as PieIcon, Droplets
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import { subscribeFuelEntries, subscribeTrips } from '../lib/firestore'
import { calculateMileageMetrics } from '../lib/mileageEngine'
import { formatCurrency, formatDistance, formatMileage, formatNumber } from '../lib/formatters'
import DateRangePicker, { getPresetRange } from '../components/ui/DateRangePicker'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import {
  MonthlyExpenseChart,
  MonthlyDistanceChart,
  MonthlyMileageChart,
  MonthlyQuantityChart,
  VehicleExpensePieChart,
  StationUsagePieChart,
  CostPerKmChart,
  YearlyExpenseChart,
  ReserveDistanceSplitChart
} from '../components/analytics/ChartComponents'

const MileageAnalytics = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [fuelEntries, setFuelEntries] = useState([])
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [filterVehicleId, setFilterVehicleId] = useState('all')
  const [dateRange, setDateRange] = useState({ id: 'all', ...getPresetRange('all') })
  const [viewInterval, setViewInterval] = useState('monthly') // 'monthly' | 'quarterly' | 'yearly'

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsubFuel = subscribeFuelEntries(user.uid, null, (list) => {
      setFuelEntries(list)
      setLoading(false)
    })
    const unsubTrips = subscribeTrips(user.uid, null, (list) => setTrips(list))
    return () => {
      unsubFuel()
      unsubTrips()
    }
  }, [user])

  const targetVehicle = filterVehicleId === 'all'
    ? selectedVehicle
    : vehicles.find((v) => v.id === filterVehicleId)

  // Filtered Fuel Entries
  const filteredEntries = useMemo(() => {
    return fuelEntries.filter((e) => {
      if (filterVehicleId !== 'all' && e.vehicleId !== filterVehicleId) return false
      if (dateRange.start && dateRange.end) {
        const d = e.date?.toDate ? dayjs(e.date.toDate()) : dayjs(e.date)
        if (!d.isBetween(dateRange.start, dateRange.end, null, '[]')) return false
      }
      return true
    })
  }, [fuelEntries, filterVehicleId, dateRange])

  // Filtered Trips
  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      if (filterVehicleId !== 'all' && t.vehicleId !== filterVehicleId) return false
      if (dateRange.start && dateRange.end) {
        const d = t.date?.toDate ? dayjs(t.date.toDate()) : dayjs(t.date)
        if (!d.isBetween(dateRange.start, dateRange.end, null, '[]')) return false
      }
      return true
    })
  }, [trips, filterVehicleId, dateRange])

  // Calculate full-to-full metrics
  const metrics = useMemo(() => {
    return calculateMileageMetrics(filteredEntries, targetVehicle)
  }, [filteredEntries, targetVehicle])

  // Aggregated data for all 8 charts
  const chartDatasets = useMemo(() => {
    const monthlyMap = {}
    const yearlyMap = {}
    const vehicleSpendMap = {}
    const stationCountMap = {}

    // Group fuel entries
    filteredEntries.forEach((e) => {
      const d = e.date?.toDate ? dayjs(e.date.toDate()) : dayjs(e.date)
      const mKey = d.format('YYYY-MM')
      const qKey = `${d.format('YYYY')}-Q${Math.ceil((d.month() + 1) / 3)}`
      const yKey = d.format('YYYY')

      // View grouping key
      const groupKey = viewInterval === 'quarterly' ? qKey : viewInterval === 'yearly' ? yKey : mKey
      const label = viewInterval === 'quarterly'
        ? qKey
        : viewInterval === 'yearly'
        ? yKey
        : d.format('MMM YYYY')

      if (!monthlyMap[groupKey]) {
        monthlyMap[groupKey] = {
          key: groupKey,
          label,
          totalExpense: 0,
          totalFuel: 0,
          totalDistance: 0,
        }
      }
      monthlyMap[groupKey].totalExpense += Number(e.amountPaid) || 0
      monthlyMap[groupKey].totalFuel += Number(e.quantity) || 0
      monthlyMap[groupKey].totalDistance += Number(e.distance || e.computedDistance || 0)

      // Yearly map
      if (!yearlyMap[yKey]) {
        yearlyMap[yKey] = { year: yKey, totalExpense: 0 }
      }
      yearlyMap[yKey].totalExpense += Number(e.amountPaid) || 0

      // Vehicle expense distribution
      const v = vehicles.find((veh) => veh.id === e.vehicleId)
      const vName = v ? v.name : 'Other'
      vehicleSpendMap[vName] = (vehicleSpendMap[vName] || 0) + (Number(e.amountPaid) || 0)

      // Station usage
      const stName = e.stationName || e.brand || 'Other'
      stationCountMap[stName] = (stationCountMap[stName] || 0) + 1
    })

    // Group trips for distance
    filteredTrips.forEach((t) => {
      const d = t.date?.toDate ? dayjs(t.date.toDate()) : dayjs(t.date)
      const mKey = d.format('YYYY-MM')
      const qKey = `${d.format('YYYY')}-Q${Math.ceil((d.month() + 1) / 3)}`
      const yKey = d.format('YYYY')

      const groupKey = viewInterval === 'quarterly' ? qKey : viewInterval === 'yearly' ? yKey : mKey
      const label = viewInterval === 'quarterly' ? qKey : viewInterval === 'yearly' ? yKey : d.format('MMM YYYY')

      if (!monthlyMap[groupKey]) {
        monthlyMap[groupKey] = {
          key: groupKey,
          label,
          totalExpense: 0,
          totalFuel: 0,
          totalDistance: 0,
        }
      }
      monthlyMap[groupKey].totalDistance += Number(t.distance) || 0
    })

    const rawTimeSeries = Object.values(monthlyMap).sort((a, b) => a.key.localeCompare(b.key))
    const timeSeries =
      viewInterval === 'monthly' && rawTimeSeries.length <= 1 && metrics.chartTrends?.length > 1
        ? metrics.chartTrends
        : rawTimeSeries

    const costPerKmSeries = timeSeries.map((item) => ({
      ...item,
      costPerKm: item.costPerKm ?? (item.totalDistance > 0 ? Number((item.totalExpense / item.totalDistance).toFixed(2)) : 0),
    }))

    const vehiclePieData = Object.entries(vehicleSpendMap).map(([name, amount]) => ({
      name,
      amount: Math.round(amount),
    }))

    const stationPieData = Object.entries(stationCountMap).map(([name, count]) => ({
      name,
      count,
    }))

    const yearlySeries = Object.values(yearlyMap).sort((a, b) => a.year.localeCompare(b.year))

    return {
      timeSeries,
      costPerKmSeries,
      vehiclePieData,
      stationPieData,
      yearlySeries,
    }
  }, [filteredEntries, filteredTrips, vehicles, viewInterval, metrics.chartTrends])

  if (loading) {
    return <LoadingSpinner text="Computing Recharts mileage analytics..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Mileage & Performance Analytics</h1>
          <p className="text-xs text-slate-400 mt-1">
            Complete automotive performance graphs powered by the Full-to-Full refuelling algorithm.
          </p>
        </div>

        {/* View Interval Switcher (Monthly, Quarterly, Yearly) */}
        <div className="flex items-center gap-1 bg-storm-100 dark:bg-storm-900 border border-storm-200 dark:border-storm-700 p-1 rounded-xl">
          <button
            onClick={() => setViewInterval('monthly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewInterval === 'monthly' ? 'bg-electric-600 text-white shadow-sm' : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
            }`}
          >
            Monthly
          </button>
          <button
            onClick={() => setViewInterval('quarterly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewInterval === 'quarterly' ? 'bg-electric-600 text-white shadow-sm' : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
            }`}
          >
            Quarterly
          </button>
          <button
            onClick={() => setViewInterval('yearly')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              viewInterval === 'yearly' ? 'bg-electric-600 text-white shadow-sm' : 'text-storm-600 dark:text-slate-400 hover:text-storm-900 dark:hover:text-white'
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-3 bg-white dark:bg-storm-900 rounded-2xl border border-storm-200 dark:border-storm-700/80 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 shadow-sm transition-colors">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-storm-600 dark:text-slate-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-storm-600 dark:text-slate-400">
            Vehicle:
          </span>
          <select
            value={filterVehicleId}
            onChange={(e) => setFilterVehicleId(e.target.value)}
            className="input-field py-1 text-xs max-w-xs"
          >
            <option value="all">All Vehicles Consolidated</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <DateRangePicker
          selectedPreset={dateRange.id}
          onRangeChange={(range) => setDateRange(range)}
        />
      </div>

      {/* Mileage Engine Summary Card */}
      <div className="card">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
          <div>
            <span className="text-[11px] uppercase tracking-wider font-bold text-[#486B8A] dark:text-coastal-sky block mb-1">
              Overall Average Mileage
            </span>
            <span className="text-xl lg:text-2xl font-black text-[#A84D30] dark:text-coastal-peach">
              {formatMileage(metrics.overallAverage, targetVehicle?.fuelType)}
            </span>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-wider font-bold text-[#486B8A] dark:text-coastal-sky block mb-1">
              Latest Recorded Mileage
            </span>
            <span className="text-xl lg:text-2xl font-black text-coastal-blue dark:text-coastal-sky">
              {formatMileage(metrics.latestMileage, targetVehicle?.fuelType)}
            </span>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-wider font-bold text-[#486B8A] dark:text-coastal-sky block mb-1">
              Best Measured Mileage
            </span>
            <span className="text-xl lg:text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {formatMileage(metrics.bestMileage, targetVehicle?.fuelType)}
            </span>
          </div>
          <div>
            <span className="text-[11px] uppercase tracking-wider font-bold text-[#486B8A] dark:text-coastal-sky block mb-1">
              Average Cost Per KM
            </span>
            <span className="text-xl lg:text-2xl font-black text-[#1E293B] dark:text-coastal-cream">
              {metrics.costPerKm ? `${formatCurrency(metrics.costPerKm)}/km` : '—'}
            </span>
          </div>
        </div>

        {metrics.reserveStats && metrics.reserveStats.reserveEventsCount > 0 && (
          <div className="mt-4 pt-4 border-t border-[#E6DFCF] dark:border-[#3A3650] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#7A321A] dark:text-coastal-peach flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-[#E07F5B]" />
                <span>Reserve Tank Performance ({metrics.reserveStats.reserveEventsCount} Reserve Cycles)</span>
              </span>
              {metrics.reserveStats.beforeReserveMileage > 0 && (
                <span className="font-mono font-bold text-[#1E293B] dark:text-coastal-cream">
                  Before-Reserve Mileage: {formatMileage(metrics.reserveStats.beforeReserveMileage, targetVehicle?.fuelType)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50">
                <span className="block text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-300">Before Reserve Total</span>
                <span className="font-mono font-black text-sm text-emerald-900 dark:text-emerald-100">
                  {formatDistance(metrics.reserveStats.totalBeforeReserveKm)} ({metrics.reserveStats.mainTankSharePct}%)
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/50">
                <span className="block text-[10px] uppercase font-bold text-[#A84D30] dark:text-coastal-peach">After Reserve Total</span>
                <span className="font-mono font-black text-sm text-[#7A321A] dark:text-coastal-cream">
                  {formatDistance(metrics.reserveStats.totalAfterReserveKm)} ({metrics.reserveStats.reserveSharePct}%)
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF7EE] dark:bg-[#1E1B2B] border border-[#E6DFCF] dark:border-[#3A3650]">
                <span className="block text-[10px] uppercase font-bold text-[#486B8A] dark:text-coastal-sky">Avg Before Reserve</span>
                <span className="font-mono font-black text-sm text-[#1E293B] dark:text-coastal-cream">
                  {formatDistance(metrics.reserveStats.avgBeforeReserveKm)} / fill
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF7EE] dark:bg-[#1E1B2B] border border-[#E6DFCF] dark:border-[#3A3650]">
                <span className="block text-[10px] uppercase font-bold text-[#486B8A] dark:text-coastal-sky">Avg Reserve Run</span>
                <span className="font-mono font-black text-sm text-[#1E293B] dark:text-coastal-cream">
                  {formatDistance(metrics.reserveStats.avgAfterReserveKm)} / fill
                </span>
              </div>
            </div>
          </div>
        )}

        {metrics.reason && (
          <p className="text-xs text-[#8A3B22] dark:text-coastal-peach text-center mt-3 pt-3 border-t border-[#E6DFCF] dark:border-[#3A3650]">
            ℹ️ {metrics.reason}
          </p>
        )}
      </div>

      {/* ALL REQUIRED RECHARTS CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Monthly Fuel Expenditure (Bar) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <DollarSign className="w-4 h-4 text-coastal-blue" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">1. Fuel Expenditure ({viewInterval})</h3>
          </div>
          <MonthlyExpenseChart data={chartDatasets.timeSeries} />
        </div>

        {/* Chart 2: Monthly Distance Travelled (Line) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <Route className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">2. Distance Travelled ({viewInterval})</h3>
          </div>
          <MonthlyDistanceChart data={chartDatasets.timeSeries} />
        </div>

        {/* Chart 3: Monthly Mileage Performance (Line) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">3. Mileage Performance (Full-to-Full)</h3>
          </div>
          <MonthlyMileageChart
            data={metrics.chartTrends || metrics.monthlyTrends}
            fuelType={targetVehicle?.fuelType}
          />
        </div>

        {/* Chart 4: Fuel Quantity Purchased per Month (Bar) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <Fuel className="w-4 h-4 text-coastal-blue" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">4. Fuel Quantity Purchased ({viewInterval})</h3>
          </div>
          <MonthlyQuantityChart data={chartDatasets.timeSeries} />
        </div>

        {/* Chart 5: Fuel Expense Distribution by Vehicle (Pie) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <PieIcon className="w-4 h-4 text-coastal-blue" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">5. Expense Distribution by Vehicle</h3>
          </div>
          <VehicleExpensePieChart data={chartDatasets.vehiclePieData} />
        </div>

        {/* Chart 6: Fuel Station Usage (Pie) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <PieIcon className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">6. Fuel Station Usage Distribution</h3>
          </div>
          <StationUsagePieChart data={chartDatasets.stationPieData} />
        </div>

        {/* Chart 7: Cost Per Kilometre Comparison (Bar) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-[#E07F5B] dark:text-coastal-peach" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">7. Cost Per Kilometre Comparison</h3>
          </div>
          <CostPerKmChart data={chartDatasets.costPerKmSeries} />
        </div>

        {/* Chart 8: Yearly Fuel Expenditure Comparison (Bar) */}
        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <BarChart3 className="w-4 h-4 text-coastal-blue" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">8. Yearly Fuel Expenditure Comparison</h3>
          </div>
          <YearlyExpenseChart data={chartDatasets.yearlySeries} />
        </div>

        {/* Chart 9: Before Reserve vs After Reserve Breakdown */}
        <div className="card lg:col-span-2">
          <div className="flex items-center gap-2 mb-3">
            <Droplets className="w-4 h-4 text-[#E07F5B]" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">9. Before Reserve vs After Reserve Distance</h3>
          </div>
          <ReserveDistanceSplitChart data={metrics.chartTrends || metrics.monthlyTrends} />
        </div>
      </div>
    </div>
  )
}

export default MileageAnalytics
