import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'
dayjs.extend(isBetween)

import { DollarSign, Fuel, Filter, Calendar, MapPin, CreditCard, ArrowUpDown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import { subscribeFuelEntries } from '../lib/firestore'
import { formatCurrency, formatDistance, formatDate, formatQuantity } from '../lib/formatters'
import StatCard from '../components/ui/StatCard'
import DateRangePicker, { getPresetRange } from '../components/ui/DateRangePicker'
import LoadingSpinner from '../components/ui/LoadingSpinner'

const FuelExpenses = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [fuelEntries, setFuelEntries] = useState([])
  const [loading, setLoading] = useState(true)

  const [filterVehicleId, setFilterVehicleId] = useState('all')
  const [dateRange, setDateRange] = useState({ id: 'this_month', ...getPresetRange('this_month') })

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsub = subscribeFuelEntries(user.uid, null, (list) => {
      setFuelEntries(list)
      setLoading(false)
    })
    return () => unsub()
  }, [user])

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

  // Summary calculations
  const totalExpense = useMemo(() => {
    return filteredEntries.reduce((sum, e) => sum + (Number(e.amountPaid) || 0), 0)
  }, [filteredEntries])

  const totalFuel = useMemo(() => {
    return filteredEntries.reduce((sum, e) => sum + (Number(e.quantity) || 0), 0)
  }, [filteredEntries])

  const avgCostPerLitre = totalFuel > 0 ? totalExpense / totalFuel : 0

  // Brand and Payment Method Breakdown
  const { brandSpend, paymentSpend } = useMemo(() => {
    const bMap = {}
    const pMap = {}
    filteredEntries.forEach((e) => {
      const amt = Number(e.amountPaid) || 0
      const b = e.brand || 'Other'
      const p = e.paymentMethod || 'Other'
      bMap[b] = (bMap[b] || 0) + amt
      pMap[p] = (pMap[p] || 0) + amt
    })
    return {
      brandSpend: Object.entries(bMap).sort((a, b) => b[1] - a[1]),
      paymentSpend: Object.entries(pMap).sort((a, b) => b[1] - a[1]),
    }
  }, [filteredEntries])

  if (loading) {
    return <LoadingSpinner text="Loading expense breakdown..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="page-title">Fuel Expenses</h1>
        <p className="text-xs text-slate-400 mt-1">
          Detailed financial audit of fuel expenditure, pump rates, and payment methods.
        </p>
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

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          icon={DollarSign}
          label="Total Expense in Period"
          value={formatCurrency(totalExpense)}
          subtitle={`${filteredEntries.length} transactions recorded`}
          color="electric"
        />
        <StatCard
          icon={Fuel}
          label="Total Volume Purchased"
          value={formatQuantity(totalFuel)}
          subtitle="All fuel grades"
          color="purple"
        />
        <StatCard
          icon={DollarSign}
          label="Effective Average Price"
          value={avgCostPerLitre ? `${formatCurrency(avgCostPerLitre)}/L` : '—'}
          subtitle="Weighted average rate"
          color="emerald"
        />
      </div>

      {/* Brand & Payment Breakdown Grids */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="section-title mb-4">
            <MapPin className="w-4 h-4 text-electric-400" />
            <span>Spend by Oil Marketing Company / Brand</span>
          </h3>
          <div className="space-y-3">
            {brandSpend.map(([brand, amount]) => {
              const percent = totalExpense > 0 ? (amount / totalExpense) * 100 : 0
              return (
                <div key={brand} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-storm-900 dark:text-white">{brand}</span>
                    <span className="text-storm-700 dark:text-slate-300 font-bold">
                      {formatCurrency(amount)} ({percent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full bg-storm-200 dark:bg-storm-900 rounded-full h-2 overflow-hidden border border-storm-300 dark:border-storm-700/60">
                    <div
                      className="bg-electric-500 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="card">
          <h3 className="section-title mb-4">
            <CreditCard className="w-4 h-4 text-emerald-400" />
            <span>Spend by Payment Method</span>
          </h3>
          <div className="space-y-3">
            {paymentSpend.map(([method, amount]) => {
              const percent = totalExpense > 0 ? (amount / totalExpense) * 100 : 0
              return (
                <div key={method} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-storm-900 dark:text-white">{method}</span>
                    <span className="text-storm-700 dark:text-slate-300 font-bold">
                      {formatCurrency(amount)} ({percent.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="w-full bg-storm-200 dark:bg-storm-900 rounded-full h-2 overflow-hidden border border-storm-300 dark:border-storm-700/60">
                    <div
                      className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export default FuelExpenses
