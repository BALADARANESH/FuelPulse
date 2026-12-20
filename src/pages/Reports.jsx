import { useState, useEffect, useMemo } from 'react'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'
dayjs.extend(isBetween)

import {
  FileText, Download, Calendar, Car, Fuel, Route, Wrench,
  Gauge, Wallet, Sparkles
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  subscribeFuelEntries, subscribeTrips, subscribeServiceRecords
} from '../lib/firestore'
import { calculateMileageMetrics } from '../lib/mileageEngine'
import { generateStatementPDF } from '../lib/pdfGenerator'
import { formatCurrency, formatDistance, formatQuantity, formatMileage, formatDate } from '../lib/formatters'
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

  const mileageStats = useMemo(() => {
    return calculateMileageMetrics(reportFuelEntries, activeVehicle)
  }, [reportFuelEntries, activeVehicle])

  const totalTripDist = reportTrips.reduce((acc, t) => acc + (Number(t.distance) || 0), 0)
  const totalServiceSpend = reportService.reduce((acc, s) => acc + (Number(s.cost) || 0), 0)
  const combinedDistance = Math.max(mileageStats.totalDistance, totalTripDist)
  const totalOutflow = Number(mileageStats.totalExpense || 0) + totalServiceSpend
  const fuelSharePct = totalOutflow > 0 ? Math.round((mileageStats.totalExpense / totalOutflow) * 100) : 0
  const serviceSharePct = totalOutflow > 0 ? 100 - fuelSharePct : 0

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
          totalDistance: combinedDistance,
          totalExpense: mileageStats.totalExpense,
          totalFuel: mileageStats.totalFuelConsumed,
          averageMileage: mileageStats.overallAverage,
          costPerKm: mileageStats.costPerKm,
          openingOdo,
          closingOdo,
          totalServiceCost: totalServiceSpend,
        },
      })
      toast.success('Downloaded colorful PDF statement!')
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-coastal-peach/30 border border-coastal-peach text-[#8A3B22] dark:text-coastal-peach text-[11px] font-bold mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Vibrant Statement Studio · Color-Coded PDF</span>
          </div>
          <h1 className="page-title">Reports &amp; Statements</h1>
          <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1">
            Generate colorful visual expense &amp; mileage PDF statements for monthly summaries and vehicle records.
          </p>
        </div>

        <button
          onClick={handleDownloadPDF}
          className="btn-primary py-2.5 px-5 text-sm shadow-lg"
        >
          <Download className="w-4 h-4" />
          <span>Download Colorful PDF</span>
        </button>
      </div>

      {/* Statement Configuration Card */}
      <div className="card space-y-5">
        <h3 className="section-title">
          <Calendar className="w-5 h-5 text-coastal-blue" />
          <span>Statement Filters</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
              <div className="flex-1">
                <label className="label">From Date</label>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="input-field"
                />
              </div>
              <div className="flex-1">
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
      </div>

      {/* Colorful Visual Live Statement Sheet Preview */}
      <div className="rounded-2xl overflow-hidden border border-[#DFD7C4] dark:border-[#3A3650] bg-[#FFFDF8] dark:bg-[#221F30] shadow-[0_8px_0_#DDD4C1] dark:shadow-[0_8px_0_#12101B]">
        {/* Tricolor Top Ribbon */}
        <div className="grid grid-cols-3 h-2">
          <div className="bg-[#619DC6]" />
          <div className="bg-[#10B981]" />
          <div className="bg-[#E07F5B]" />
        </div>

        {/* Rich Ocean Header */}
        <div className="bg-gradient-to-r from-[#246394] via-[#3B82B6] to-[#619DC6] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xl font-black tracking-tight">FuelPulse Statement</div>
            <div className="text-xs text-[#F4F0E2] font-medium">
              Smart Fuel. Smarter Journeys. · {activeVehicle ? `${activeVehicle.name} (${activeVehicle.regNumber?.toUpperCase()})` : `Consolidated (${vehicles.length} Vehicles)`}
            </div>
          </div>
          <div className="sm:text-right">
            <span className="inline-block px-3 py-1 rounded-full bg-white/20 text-white text-xs font-bold">
              {periodLabel}
            </span>
            <div className="text-[11px] text-sky-100 mt-1">
              Odometer Range: {openingOdo} km → {closingOdo} km
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Vibrant Color-Coded KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3.5 rounded-xl bg-sky-50 dark:bg-sky-950/35 border-t-4 border-sky-500 border border-sky-200 dark:border-sky-800/60">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
                <Car className="w-3.5 h-3.5" />
                <span>Distance</span>
              </div>
              <div className="text-base font-black text-sky-900 dark:text-sky-100 mt-1">
                {formatDistance(combinedDistance)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border-t-4 border-emerald-500 border border-emerald-200 dark:border-emerald-800/60">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
                <Wallet className="w-3.5 h-3.5" />
                <span>Fuel Spend</span>
              </div>
              <div className="text-base font-black text-emerald-900 dark:text-emerald-100 mt-1">
                {formatCurrency(mileageStats.totalExpense)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/35 border-t-4 border-teal-500 border border-teal-200 dark:border-teal-800/60">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-teal-700 dark:text-teal-300">
                <Fuel className="w-3.5 h-3.5" />
                <span>Fuel Volume</span>
              </div>
              <div className="text-base font-black text-teal-900 dark:text-teal-100 mt-1">
                {formatQuantity(mileageStats.totalFuelConsumed, activeVehicle?.fuelType)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-violet-50 dark:bg-violet-950/35 border-t-4 border-violet-500 border border-violet-200 dark:border-violet-800/60">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-violet-700 dark:text-violet-300">
                <Gauge className="w-3.5 h-3.5" />
                <span>Avg Mileage</span>
              </div>
              <div className="text-base font-black text-violet-900 dark:text-violet-100 mt-1">
                {formatMileage(mileageStats.overallAverage, activeVehicle?.fuelType)}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border-t-4 border-amber-500 border border-amber-200 dark:border-amber-800/60">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
                <Route className="w-3.5 h-3.5" />
                <span>Trips Logged</span>
              </div>
              <div className="text-base font-black text-amber-900 dark:text-amber-100 mt-1">
                {reportTrips.length} trips
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border-t-4 border-rose-500 border border-rose-200 dark:border-rose-800/60">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase text-rose-700 dark:text-rose-300">
                <Wrench className="w-3.5 h-3.5" />
                <span>Service Cost</span>
              </div>
              <div className="text-base font-black text-rose-900 dark:text-rose-100 mt-1">
                {formatCurrency(totalServiceSpend)}
              </div>
            </div>
          </div>

          {/* Stacked Expense Allocation Bar */}
          {totalOutflow > 0 && (
            <div className="p-4 rounded-xl bg-[#FAF7EE] dark:bg-[#1A1726] border border-[#E5DEC9] dark:border-[#3A3650] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                <span className="text-[#1E293B] dark:text-coastal-cream">
                  Total Outflow: {formatCurrency(totalOutflow)}
                </span>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Fuel {fuelSharePct}%
                  </span>
                  <span className="flex items-center gap-1.5 text-[#A84D30] dark:text-coastal-peach">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#E07F5B]" />
                    Service {serviceSharePct}%
                  </span>
                </div>
              </div>
              <div className="h-3 rounded-full overflow-hidden bg-[#E6DFCF] dark:bg-[#2E2A3E] flex">
                <div style={{ width: `${fuelSharePct}%` }} className="bg-emerald-500 transition-all" />
                <div style={{ width: `${serviceSharePct}%` }} className="bg-[#E07F5B] transition-all" />
              </div>
            </div>
          )}

          {/* Colorful Transactions Preview Table */}
          {reportFuelEntries.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#246394] dark:text-coastal-sky flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5" />
                <span>Recent Fuel &amp; Ride Statement Rows ({reportFuelEntries.length})</span>
              </div>
              <div className="overflow-x-auto rounded-xl border border-[#DFD7C4] dark:border-[#3A3650]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#246394] text-white">
                      <th className="py-2 px-3 font-bold">Date</th>
                      <th className="py-2 px-3 font-bold">Station / Ride Note</th>
                      <th className="py-2 px-3 font-bold text-right">Qty</th>
                      <th className="py-2 px-3 font-bold text-right">Amount</th>
                      <th className="py-2 px-3 font-bold text-right">Odometer</th>
                      <th className="py-2 px-3 font-bold text-center">Mode</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportFuelEntries.slice(0, 8).map((e, idx) => (
                      <tr
                        key={e.id || idx}
                        className={
                          idx % 2 === 0
                            ? 'bg-white dark:bg-[#221F30]'
                            : 'bg-sky-50/70 dark:bg-[#272436]'
                        }
                      >
                        <td className="py-2 px-3 font-medium whitespace-nowrap">{formatDate(e.date, 'DD MMM YY')}</td>
                        <td className="py-2 px-3 truncate max-w-[180px]">{e.stationName || '—'}</td>
                        <td className="py-2 px-3 text-right font-mono">{Number(e.quantity || 0).toFixed(2)} L</td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-700 dark:text-emerald-300">
                          {formatCurrency(e.amountPaid || 0)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">
                          <div>{e.odometer} km</div>
                          {(e.hitReserve || Number(e.beforeReserveKm) > 0 || Number(e.afterReserveKm) > 0) && (
                            <div className="text-[10px] text-[#A84D30] dark:text-coastal-peach">
                              Res: {Number(e.beforeReserveKm || 0)}+{Number(e.afterReserveKm || 0)} km
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              e.fillingType === 'no_refuel' || e.fillingType === 'Ride Only'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
                                : 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'
                            }`}
                          >
                            {e.fillingType === 'no_refuel' || e.fillingType === 'Ride Only' ? 'No Refuel' : (e.fillingType || 'Full')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {reportFuelEntries.length > 8 && (
                <p className="text-[11px] text-[#486B8A] dark:text-coastal-sky text-right">
                  Showing first 8 of {reportFuelEntries.length} rows — click <strong>Download Colorful PDF</strong> for the full statement.
                </p>
              )}
            </div>
          ) : (
            <div className="p-6 text-center rounded-xl bg-[#FAF7EE] dark:bg-[#1A1726] border border-[#E5DEC9] dark:border-[#3A3650] text-xs text-[#486B8A] dark:text-coastal-sky">
              No fuel or ride logs found in this period yet. Adjust filters or download an empty summary PDF.
            </div>
          )}

          {/* Action Footer */}
          <div className="pt-2 flex items-center justify-end">
            <button
              onClick={handleDownloadPDF}
              className="btn-primary py-3 px-6 text-sm shadow-xl"
            >
              <Download className="w-4 h-4" />
              <span>Download Colorful PDF Statement</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Reports
