import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'
dayjs.extend(isBetween)

import { FileText, Download, Calendar, Car, Shield, Check, Printer } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  subscribeFuelEntries, subscribeTrips, subscribeServiceRecords
} from '../lib/firestore'
import { calculateMileageMetrics } from '../lib/mileageEngine'
import { generateStatementPDF } from '../lib/pdfGenerator'
import { formatCurrency, formatDistance, formatDate } from '../lib/formatters'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import toast from 'react-hot-toast'

const Reports = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [fuelEntries, setFuelEntries] = useState([])
  const [trips, setTrips] = useState([])
  const [serviceRecords, setServiceRecords] = useState([])
  const [loading, setLoading] = useState(true)

  // Report configuration
  const [reportType, setReportType] = useState('monthly') // 'monthly' | 'yearly' | 'custom' | 'all_time'
  const [selectedMonth, setSelectedMonth] = useState(dayjs().format('YYYY-MM'))
  const [selectedYear, setSelectedYear] = useState(dayjs().format('YYYY'))
  const [customStart, setCustomStart] = useState(dayjs().startOf('month').format('YYYY-MM-DD'))
  const [customEnd, setCustomEnd] = useState(dayjs().format('YYYY-MM-DD'))
  const [targetVehicleId, setTargetVehicleId] = useState('selected') // 'selected' | 'consolidated' | vehicleId

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsubFuel = subscribeFuelEntries(user.uid, null, (list) => {
      setFuelEntries(list)
      setLoading(false)
    })
    const unsubTrips = subscribeTrips(user.uid, null, (list) => setTrips(list))
    const unsubService = subscribeServiceRecords(user.uid, null, (list) => setServiceRecords(list))

    return () => {
      unsubFuel()
      unsubTrips()
      unsubService()
    }
  }, [user])

  // Determine active vehicle for statement
  const activeVehicle = useMemo(() => {
    if (targetVehicleId === 'consolidated') return null
    if (targetVehicleId === 'selected') return selectedVehicle
    return vehicles.find((v) => v.id === targetVehicleId) || selectedVehicle
  }, [targetVehicleId, selectedVehicle, vehicles])

  // Determine date bounds
  const { startDate, endDate, periodLabel } = useMemo(() => {
    if (reportType === 'monthly') {
      const m = dayjs(selectedMonth)
      return {
        startDate: m.startOf('month'),
        endDate: m.endOf('month'),
        periodLabel: m.format('MMMM YYYY'),
      }
    } else if (reportType === 'yearly') {
      const y = dayjs(selectedYear, 'YYYY')
      return {
        startDate: y.startOf('year'),
        endDate: y.endOf('year'),
        periodLabel: `Year ${y.format('YYYY')}`,
      }
    } else if (reportType === 'custom') {
      return {
        startDate: dayjs(customStart).startOf('day'),
        endDate: dayjs(customEnd).endOf('day'),
        periodLabel: `${dayjs(customStart).format('DD MMM YYYY')} to ${dayjs(customEnd).format('DD MMM YYYY')}`,
      }
    } else {
      return {
        startDate: null,
        endDate: null,
        periodLabel: 'All Recorded Time',
      }
    }
  }, [reportType, selectedMonth, selectedYear, customStart, customEnd])

  // Filter datasets
  const reportFuelEntries = useMemo(() => {
    return fuelEntries.filter((e) => {
      if (activeVehicle && e.vehicleId !== activeVehicle.id) return false
      if (startDate && endDate) {
        const d = e.date?.toDate ? dayjs(e.date.toDate()) : dayjs(e.date)
        if (!d.isBetween(startDate, endDate, null, '[]')) return false
      }
      return true
    })
  }, [fuelEntries, activeVehicle, startDate, endDate])

  const reportTrips = useMemo(() => {
    return trips.filter((t) => {
      if (activeVehicle && t.vehicleId !== activeVehicle.id) return false
      if (startDate && endDate) {
        const d = t.date?.toDate ? dayjs(t.date.toDate()) : dayjs(t.date)
        if (!d.isBetween(startDate, endDate, null, '[]')) return false
      }
      return true
    })
  }, [trips, activeVehicle, startDate, endDate])

  const reportService = useMemo(() => {
    return serviceRecords.filter((s) => {
      if (activeVehicle && s.vehicleId !== activeVehicle.id) return false
      if (startDate && endDate) {
        const d = s.serviceDate?.toDate ? dayjs(s.serviceDate.toDate()) : dayjs(s.serviceDate)
        if (!d.isBetween(startDate, endDate, null, '[]')) return false
      }
      return true
    })
  }, [serviceRecords, activeVehicle, startDate, endDate])

  // Calculate metrics for summary block
  const mileageStats = useMemo(() => {
    return calculateMileageMetrics(reportFuelEntries, activeVehicle)
  }, [reportFuelEntries, activeVehicle])

  const totalTripDist = reportTrips.reduce((acc, t) => acc + (Number(t.distance) || 0), 0)
  const totalServiceSpend = reportService.reduce((acc, s) => acc + (Number(s.cost) || 0), 0)

  // Determine opening and closing odometers
  const { openingOdo, closingOdo } = useMemo(() => {
    let minOdo = Infinity
    let maxOdo = 0

    reportFuelEntries.forEach((e) => {
      const o = Number(e.odometer) || 0
      if (o > 0) {
        if (o < minOdo) minOdo = o
        if (o > maxOdo) maxOdo = o
      }
    })

    reportTrips.forEach((t) => {
      const so = Number(t.startOdometer) || 0
      const eo = Number(t.endOdometer) || 0
      if (so > 0 && so < minOdo) minOdo = so
      if (eo > 0 && eo > maxOdo) maxOdo = eo
    })

    return {
      openingOdo: minOdo !== Infinity ? minOdo : (activeVehicle?.initialOdometer || 0),
      closingOdo: maxOdo > 0 ? maxOdo : (activeVehicle?.currentOdometer || 0),
    }
  }, [reportFuelEntries, reportTrips, activeVehicle])

  const handleDownloadPDF = () => {
    try {
      generateStatementPDF({
        title: activeVehicle ? `${activeVehicle.name} Statement` : 'Consolidated Fleet Statement',
        periodLabel,
        vehicle: activeVehicle,
        vehicles,
        fuelEntries: reportFuelEntries,
        trips: reportTrips,
        serviceRecords: reportService,
        summary: {
          totalDistance: Math.max(mileageStats.totalDistance, totalTripDist),
          totalExpense: mileageStats.totalExpense,
          totalFuel: mileageStats.totalFuelConsumed,
          averageMileage: mileageStats.overallAverage,
          costPerKm: mileageStats.costPerKm,
          openingOdo,
          closingOdo,
          totalServiceCost: totalServiceSpend,
        },
      })
      toast.success('Generated PDF statement!')
    } catch (err) {
      console.error('PDF error:', err)
      toast.error('Failed to generate PDF.')
    }
  }

  if (loading) {
    return <LoadingSpinner text="Preparing statement engine..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="page-title">Reports & Statements</h1>
        <p className="text-xs text-slate-400 mt-1">
          Generate bank-account style, printable PDF statements for monthly reimbursements and tax records.
        </p>
      </div>

      {/* Statement Configuration Card */}
      <div className="card space-y-5">
        <h3 className="section-title">
          <FileText className="w-5 h-5 text-electric-400" />
          <span>Statement Configuration</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Target Vehicle */}
          <div>
            <label className="label">Vehicle Statement Target</label>
            <select
              value={targetVehicleId}
              onChange={(e) => setTargetVehicleId(e.target.value)}
              className="input-field"
            >
              <option value="selected">Selected ({selectedVehicle?.name || 'Active'})</option>
              <option value="consolidated">All Vehicles (Consolidated Statement)</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.regNumber?.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {/* Statement Frequency */}
          <div>
            <label className="label">Statement Period Type</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="input-field"
            >
              <option value="monthly">Monthly Statement</option>
              <option value="yearly">Yearly Statement</option>
              <option value="custom">Custom Date Range Statement</option>
              <option value="all_time">All-Time Cumulative Statement</option>
            </select>
          </div>

          {/* Period Selectors */}
          {reportType === 'monthly' && (
            <div>
              <label className="label">Select Month</label>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="input-field"
              />
            </div>
          )}

          {reportType === 'yearly' && (
            <div>
              <label className="label">Select Year</label>
              <input
                type="number"
                min="2000"
                max="2099"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="input-field"
              />
            </div>
          )}

          {reportType === 'custom' && (
            <div className="sm:col-span-2 lg:col-span-1 flex items-center gap-2">
              <div>
                <label className="label">From Date</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="input-field"
                />
              </div>
              <div>
                <label className="label">To Date</label>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
          )}
        </div>

        {/* Live Statement Preview Summary */}
        <div className="p-4 rounded-xl bg-storm-50 dark:bg-storm-900 border border-storm-200 dark:border-storm-700 space-y-3">
          <div className="flex items-center justify-between border-b border-storm-200 dark:border-storm-800 pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-electric-600 dark:text-electric-400">
              Statement Preview: {periodLabel}
            </span>
            <span className="text-xs text-storm-600 dark:text-slate-400">
              {activeVehicle ? `${activeVehicle.name} (${activeVehicle.regNumber?.toUpperCase()})` : 'Consolidated Fleet'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-storm-600 dark:text-slate-400 block text-[10px] uppercase font-semibold">Fuel Transactions</span>
              <span className="font-bold text-storm-900 dark:text-white">{reportFuelEntries.length} entries</span>
            </div>
            <div>
              <span className="text-storm-600 dark:text-slate-400 block text-[10px] uppercase font-semibold">Fuel Spend</span>
              <span className="font-bold text-emerald-500 dark:text-emerald-400">{formatCurrency(mileageStats.totalExpense)}</span>
            </div>
            <div>
              <span className="text-storm-600 dark:text-slate-400 block text-[10px] uppercase font-semibold">Trips Logged</span>
              <span className="font-bold text-storm-900 dark:text-white">{reportTrips.length} trips</span>
            </div>
            <div>
              <span className="text-storm-600 dark:text-slate-400 block text-[10px] uppercase font-semibold">Maintenance Cost</span>
              <span className="font-bold text-amber-500 dark:text-amber-400">{formatCurrency(totalServiceSpend)}</span>
            </div>
          </div>
        </div>

        {/* Generate Button */}
        <div className="pt-2 flex items-center justify-end">
          <button
            onClick={handleDownloadPDF}
            className="btn-primary py-3 px-6 text-base shadow-xl shadow-electric-600/30"
          >
            <Download className="w-5 h-5" />
            <span>Download PDF Statement</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export default Reports
