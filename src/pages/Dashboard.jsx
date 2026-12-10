import { useState, useEffect, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'
dayjs.extend(isBetween)

import {
  DollarSign, Fuel, Gauge, TrendingUp, Route,
  Calendar, MapPin, Wrench, Plus, ArrowRight, Zap, Shield, Cloud, History
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  subscribeFuelEntries, subscribeTrips, subscribeServiceRecords, subscribeFuelStations
} from '../lib/firestore'
import { restoreBulletPdfData } from '../lib/dataRecovery'
import toast from 'react-hot-toast'
import { calculateMileageMetrics, estimateRemainingFuelRange } from '../lib/mileageEngine'
import { formatCurrency, formatDistance, formatQuantity, formatMileage } from '../lib/formatters'
import StatCard from '../components/ui/StatCard'
import ThreeDHeroBanner from '../components/ui/ThreeDHeroBanner'
import DateRangePicker, { getPresetRange } from '../components/ui/DateRangePicker'
import ServiceReminder from '../components/service/ServiceReminder'
import QuickRideModal from '../components/vehicles/QuickRideModal'
import FuelEntryTable from '../components/fuel/FuelEntryTable'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import EmptyState from '../components/ui/EmptyState'
import { MonthlyExpenseChart, MonthlyMileageChart } from '../components/analytics/ChartComponents'

const Dashboard = () => {
  const { user, isFirebaseConfigured } = useAuth()
  const { vehicles, selectedVehicle, switchVehicle } = useVehicle()
  const navigate = useNavigate()

  const [fuelEntries, setFuelEntries] = useState([])
  const [trips, setTrips] = useState([])
  const [serviceRecords, setServiceRecords] = useState([])
  const [stations, setStations] = useState([])
  const [loading, setLoading] = useState(true)

  // Filter states
  const [dateRange, setDateRange] = useState({ id: 'all', ...getPresetRange('all') })
  const [filterVehicleId, setFilterVehicleId] = useState('selected') // 'selected' | 'all' | vehicleId
  const [isQuickRideOpen, setIsQuickRideOpen] = useState(false)

  // Listen to Firestore
  useEffect(() => {
    if (!user) return
    setLoading(true)

    const unsubFuel = subscribeFuelEntries(user.uid, null, (list) => {
      setFuelEntries(list)
      setLoading(false)
    })
    const unsubTrips = subscribeTrips(user.uid, null, (list) => setTrips(list))
    const unsubService = subscribeServiceRecords(user.uid, null, (list) => setServiceRecords(list))
    const unsubStations = subscribeFuelStations(user.uid, (list) => setStations(list))

    return () => {
      unsubFuel()
      unsubTrips()
      unsubService()
      unsubStations()
    }
  }, [user])

  // Active vehicle filter
  const targetVehicleId = useMemo(() => {
    if (filterVehicleId === 'all') return null
    if (filterVehicleId === 'selected') return selectedVehicle?.id || null
    return filterVehicleId
  }, [filterVehicleId, selectedVehicle])

  const targetVehicle = vehicles.find((v) => v.id === targetVehicleId) || selectedVehicle

  // Filter fuel entries by vehicle and date range
  const filteredFuelEntries = useMemo(() => {
    return fuelEntries.filter((e) => {
      if (targetVehicleId && e.vehicleId !== targetVehicleId) return false
      if (dateRange.start && dateRange.end) {
        const d = e.date?.toDate ? dayjs(e.date.toDate()) : dayjs(e.date)
        if (!d.isBetween(dateRange.start, dateRange.end, null, '[]')) return false
      }
      return true
    })
  }, [fuelEntries, targetVehicleId, dateRange])

  // Filter trips by vehicle and date range
  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      if (targetVehicleId && t.vehicleId !== targetVehicleId) return false
      if (dateRange.start && dateRange.end) {
        const d = t.date?.toDate ? dayjs(t.date.toDate()) : dayjs(t.date)
        if (!d.isBetween(dateRange.start, dateRange.end, null, '[]')) return false
      }
      return true
    })
  }, [trips, targetVehicleId, dateRange])

  // Calculate metrics using MileageEngine
  const mileageMetrics = useMemo(() => {
    return calculateMileageMetrics(filteredFuelEntries, targetVehicle)
  }, [filteredFuelEntries, targetVehicle])

  const fuelRangeEstimate = useMemo(() => {
    return estimateRemainingFuelRange(filteredFuelEntries, targetVehicle)
  }, [filteredFuelEntries, targetVehicle])

  // Additional stats: Current month vs previous month expenses
  const { currentMonthExpense, prevMonthExpense, mostUsedStation } = useMemo(() => {
    const now = dayjs()
    const currentMonthStr = now.format('YYYY-MM')
    const prevMonthStr = now.subtract(1, 'month').format('YYYY-MM')

    let curExp = 0
    let prevExp = 0
    const stationCount = {}

    fuelEntries.forEach((e) => {
      if (targetVehicleId && e.vehicleId !== targetVehicleId) return
      const d = e.date?.toDate ? dayjs(e.date.toDate()) : dayjs(e.date)
      const mStr = d.format('YYYY-MM')
      const amt = Number(e.amountPaid) || 0

      if (mStr === currentMonthStr) curExp += amt
      if (mStr === prevMonthStr) prevExp += amt

      if (e.stationName) {
        stationCount[e.stationName] = (stationCount[e.stationName] || 0) + 1
      }
    })

    let topStation = '—'
    let maxVisits = 0
    Object.entries(stationCount).forEach(([st, cnt]) => {
      if (cnt > maxVisits) {
        maxVisits = cnt
        topStation = `${st} (${cnt}x)`
      }
    })

    return {
      currentMonthExpense: curExp,
      prevMonthExpense: prevExp,
      mostUsedStation: topStation,
    }
  }, [fuelEntries, targetVehicleId])

  // Trip distance total
  const totalTripDistance = useMemo(() => {
    return filteredTrips.reduce((acc, t) => acc + (Number(t.distance) || 0), 0)
  }, [filteredTrips])

  const effectiveDistance = Math.max(mileageMetrics.totalDistance, totalTripDistance)

  if (loading) {
    return <LoadingSpinner text="Loading FuelPulse Dashboard..." />
  }

  return (
    <div className="space-y-6">
      {/* Cloud Sync / Local Storage Notice */}
      {!isFirebaseConfigured ? (
        <div className="p-3 bg-coastal-peach/20 border border-coastal-peach/50 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6E2D17] dark:text-coastal-peach">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#A84D30] dark:text-coastal-peach flex-shrink-0" />
            <span>
              <strong>Local Browser Mode:</strong> Data is currently stored only on this browser. Enable <strong>Cloud Sync</strong> to access your vehicles &amp; fuel history from any phone or PC using your email &amp; password.
            </span>
          </div>
          <Link to="/settings" className="underline font-bold text-[#162636] dark:text-coastal-cream hover:opacity-80 flex-shrink-0">
            Enable Cloud Sync →
          </Link>
        </div>
      ) : user?.isLocal ? (
        <div className="p-3 bg-coastal-peach/20 border border-coastal-peach/50 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6E2D17] dark:text-coastal-peach">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#A84D30] dark:text-coastal-peach flex-shrink-0" />
            <span>
              <strong>Cloud Connected (Local Session Active):</strong> Sign out and sign in with your Email &amp; Password to sync your data to Firebase Cloud.
            </span>
          </div>
          <Link to="/settings" className="underline font-bold text-[#162636] dark:text-coastal-cream hover:opacity-80 flex-shrink-0">
            Sync Settings →
          </Link>
        </div>
      ) : null}

      {/* Empty Garage Quick Restore Banner */}
      {vehicles.length === 0 && (
        <div className="p-3.5 bg-coastal-blue/15 border border-coastal-blue/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#162636] dark:text-coastal-cream">
            <History className="w-4 h-4 text-coastal-blue dark:text-coastal-sky flex-shrink-0" />
            <span>
              Missing your previous <strong>Bullet (TN37CJ8205)</strong> data? Restore your 6 refuel entries (1069 km – 1284 km) in 1 click.
            </span>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await restoreBulletPdfData(user.uid)
              toast.success(`Restored Bullet (TN37CJ8205) & ${res.entriesAdded} refuel entries!`)
            }}
            className="btn-primary text-xs py-1.5 px-3 flex-shrink-0 self-start sm:self-auto"
          >
            <History className="w-3.5 h-3.5" />
            <span>Restore Bullet Data</span>
          </button>
        </div>
      )}

      {/* Top Banner / Welcome & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Automotive Dashboard</h1>
          <p className="text-xs text-slate-400 mt-1">
            Real-time fuel consumption, trip logs, and vehicle efficiency intelligence.
          </p>
        </div>

        {/* Quick Action Buttons (2x2 on phones, single row on desktop) */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            onClick={() => setIsQuickRideOpen(true)}
            className="btn-secondary flex items-center justify-center gap-1.5 text-xs sm:text-sm"
            title="Log distance ridden or update vehicle odometer"
          >
            <Gauge className="w-4 h-4 text-electric-500" />
            <span>+ Log Ride (km)</span>
          </button>
          <Link to="/add-fuel" className="btn-primary text-xs sm:text-sm">
            <Fuel className="w-4 h-4" />
            <span>Add Fuel</span>
          </Link>
          <Link to="/trips" className="btn-secondary text-xs sm:text-sm">
            <Route className="w-4 h-4" />
            <span>Log Trip</span>
          </Link>
          <Link to="/reports" className="btn-secondary text-xs sm:text-sm">
            <Shield className="w-4 h-4" />
            <span>PDF Statement</span>
          </Link>
        </div>
      </div>

      {/* Filter Row: Vehicle Picker & Date Presets */}
      <div className="card p-3 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Vehicle Filter Selector */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-storm-600 dark:text-coastal-sky flex-shrink-0">
            Vehicle:
          </span>
          <select
            value={filterVehicleId}
            onChange={(e) => setFilterVehicleId(e.target.value)}
            className="input-field py-1.5 text-xs max-w-xs"
          >
            <option value="selected">Selected ({selectedVehicle?.name || 'Active'})</option>
            <option value="all">All Vehicles Consolidated</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>{v.name} ({v.regNumber?.toUpperCase()})</option>
            ))}
          </select>
        </div>

        {/* Date Filter Component */}
        <DateRangePicker
          selectedPreset={dateRange.id}
          onRangeChange={(range) => setDateRange(range)}
        />
      </div>

      {/* 3D Interactive Fuel & Telemetry Hero Card */}
      <ThreeDHeroBanner
        vehicle={targetVehicle}
        metrics={mileageMetrics}
        effectiveDistance={effectiveDistance}
        fuelRangeEstimate={fuelRangeEstimate}
      />

      {/* Service Due Reminder Banner if Active Vehicle */}
      {targetVehicle && (
        <ServiceReminder
          vehicle={targetVehicle}
          lastRecord={serviceRecords.find((r) => r.vehicleId === targetVehicle.id)}
          reminderThresholdKm={500}
        />
      )}

      {/* Primary KPI Grid (2-column bento on phones, 3-4 cols on tablet/desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* 1. Total Fuel Expenses */}
        <StatCard
          icon={DollarSign}
          label="Total Fuel Spend"
          value={formatCurrency(mileageMetrics.totalExpense)}
          subtitle={`${filteredFuelEntries.length} refuel transactions`}
          color="electric"
        />

        {/* 2. Total Fuel Quantity */}
        <StatCard
          icon={Fuel}
          label="Total Fuel Purchased"
          value={formatQuantity(mileageMetrics.totalFuelConsumed, targetVehicle?.fuelType)}
          subtitle={targetVehicle ? `Tank: ${targetVehicle.tankCapacity || '—'} L` : 'Across vehicles'}
          color="purple"
        />

        {/* 3. Total Distance */}
        <StatCard
          icon={Route}
          label="Distance Travelled"
          value={formatDistance(effectiveDistance)}
          subtitle={`${filteredTrips.length} trips recorded`}
          color="emerald"
        />

        {/* 4. Average Mileage */}
        <StatCard
          icon={Zap}
          label="Vehicle Mileage"
          value={formatMileage(mileageMetrics.overallAverage, targetVehicle?.fuelType)}
          subtitle={
            mileageMetrics.isVerifiedFullToFull
              ? `Verified Full-to-Full (Best: ${formatMileage(mileageMetrics.bestMileage, targetVehicle?.fuelType)})`
              : mileageMetrics.overallAverage > 0
              ? `From logged km & fuel (Best: ${formatMileage(mileageMetrics.bestMileage, targetVehicle?.fuelType)})`
              : 'Add fuel & ride km to calculate'
          }
          color="amber"
        />

        {/* 5. Cost Per Kilometre */}
        <StatCard
          icon={TrendingUp}
          label="Cost Per Kilometre"
          value={mileageMetrics.costPerKm ? `${formatCurrency(mileageMetrics.costPerKm)}/km` : '—'}
          subtitle="Based on verified distance"
          color="electric"
        />

        {/* 6. Current Month Spend */}
        <StatCard
          icon={Calendar}
          label="This Month Spend"
          value={formatCurrency(currentMonthExpense)}
          subtitle={dayjs().format('MMMM YYYY')}
          color="emerald"
        />

        {/* 7. Previous Month Spend */}
        <StatCard
          icon={Calendar}
          label="Last Month Spend"
          value={formatCurrency(prevMonthExpense)}
          subtitle={dayjs().subtract(1, 'month').format('MMMM YYYY')}
          color="purple"
        />

        {/* 8. Top Fuel Station */}
        <StatCard
          icon={MapPin}
          label="Frequent Fuel Station"
          value={mostUsedStation.split('(')[0].trim() || '—'}
          subtitle={mostUsedStation.includes('(') ? mostUsedStation.split('(')[1].replace(')', '') + ' visits' : 'No entries'}
          color="amber"
        />
      </div>

      {/* Quick Visual Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">
              <DollarSign className="w-5 h-5 text-electric-400" />
              <span>Monthly Fuel Spending</span>
            </h3>
            <Link to="/analytics" className="text-xs text-electric-400 hover:underline flex items-center gap-1">
              <span>View All 8 Charts</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <MonthlyExpenseChart data={mileageMetrics.chartTrends || mileageMetrics.monthlyTrends} />
        </div>

        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">
              <Zap className="w-5 h-5 text-amber-400" />
              <span>Monthly Mileage Performance</span>
            </h3>
            <Link to="/analytics" className="text-xs text-electric-400 hover:underline flex items-center gap-1">
              <span>Full Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <MonthlyMileageChart
            data={mileageMetrics.chartTrends || mileageMetrics.monthlyTrends}
            fuelType={targetVehicle?.fuelType}
          />
        </div>
      </div>

      {/* Recent Fuel Transactions Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="section-title">
            <Fuel className="w-5 h-5 text-electric-400" />
            <span>Recent Fuel Refuels</span>
          </h3>
          <Link to="/add-fuel" className="text-xs text-electric-400 hover:underline flex items-center gap-1">
            <span>Manage Entries</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <FuelEntryTable
          entries={filteredFuelEntries.slice(0, 5)}
          vehicles={vehicles}
          onAddFirst={() => navigate('/add-fuel')}
        />
      </div>

      <QuickRideModal
        isOpen={isQuickRideOpen}
        onClose={() => setIsQuickRideOpen(false)}
        defaultVehicle={targetVehicle}
      />
    </div>
  )
}

export default Dashboard
