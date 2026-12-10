import { useState, useEffect, useMemo } from 'react'
import {
  Database, Users, Car, Fuel, Route, Wrench, MapPin,
  Settings, ExternalLink, RefreshCw, Download, Search,
  Copy, ShieldCheck, AlertTriangle, Code2, Table,
  Folder, FolderOpen, Activity, PlusCircle, Trash2, Eye,
  BarChart3, FileSpreadsheet, FileText, Radio, Clock, ChevronDown, ChevronUp
} from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, PieChart, Pie, Cell
} from 'recharts'
import { useAuth } from '../context/AuthContext'
import {
  getAdminDatabaseOverview,
  isAdminUser,
  ADMIN_EMAIL,
} from '../lib/firestore'
import { getFirebaseProjectInfo } from '../lib/firebase'
import {
  computeVehicleAToZ,
  exportAllDatabaseToExcel,
  exportAllDatabaseToPDF,
  exportUserFolderToExcel,
  exportUserFolderToPDF,
  exportVehicleToExcel,
  exportVehicleToPDF,
  exportVehicleToJSON,
} from '../lib/adminExport'
import { formatCurrency, formatDistance, formatQuantity, formatMileage } from '../lib/formatters'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import toast from 'react-hot-toast'

const FIRESTORE_ADMIN_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && (
        request.auth.uid == userId ||
        request.auth.token.email == "${ADMIN_EMAIL}"
      );
      match /{subcollection=**} {
        allow read, write: if request.auth != null && (
          request.auth.uid == userId ||
          request.auth.token.email == "${ADMIN_EMAIL}"
        );
      }
    }
    match /app_telemetry/{document=**} {
      allow read: if request.auth != null && request.auth.token.email == "${ADMIN_EMAIL}";
      allow write: if request.auth != null;
    }
  }
}`

const CHART_COLORS = ['#619DC6', '#10B981', '#E07F5B', '#8B5CF6', '#F59E0B', '#EC4899']

const formatCellValue = (val) => {
  if (val === null || val === undefined || val === '') return '—'
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleString('en-IN')
  if (typeof val === 'object') {
    if ('seconds' in val && typeof val.seconds === 'number') {
      return new Date(val.seconds * 1000).toLocaleString('en-IN')
    }
    return JSON.stringify(val)
  }
  return String(val)
}

const formatTimestamp = (val) => {
  if (!val) return 'Never'
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleString('en-IN')
  if (typeof val === 'object' && 'seconds' in val) {
    return new Date(val.seconds * 1000).toLocaleString('en-IN')
  }
  const d = new Date(val)
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString('en-IN')
}

const FOLDER_TABS = [
  { id: 'vehicles', label: 'Vehicles A–Z', icon: Car },
  { id: 'fuelEntries', label: 'Fuel Entries', icon: Fuel },
  { id: 'trips', label: 'Trips & Rides', icon: Route },
  { id: 'serviceRecords', label: 'Service Records', icon: Wrench },
  { id: 'fuelStations', label: 'Fuel Stations', icon: MapPin },
  { id: 'activityLogs', label: 'Activity Feed', icon: Activity },
  { id: 'preferences', label: 'Preferences', icon: Settings },
]

const AdminDatabase = () => {
  const { user } = useAuth()
  const projectInfo = getFirebaseProjectInfo()
  const projectId = projectInfo?.projectId || 'fuelpulse2026'

  const [dbData, setDbData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedUid, setSelectedUid] = useState(null)
  const [expandedVehicleId, setExpandedVehicleId] = useState(null)
  const [folderTab, setFolderTab] = useState('vehicles')
  const [folderSort, setFolderSort] = useState('username')
  const [userSearch, setUserSearch] = useState('')
  const [rowSearch, setRowSearch] = useState('')
  const [viewMode, setViewMode] = useState('table') // 'table' | 'json'
  const [liveSync, setLiveSync] = useState(true)
  const [lastRefreshedAt, setLastRefreshedAt] = useState(null)

  const loadDatabase = async (silent = false) => {
    if (!user) return
    if (!silent) setLoading(true)
    try {
      const overview = await getAdminDatabaseOverview()
      setDbData(overview)
      setLastRefreshedAt(new Date())
      if (!selectedUid && overview?.userFolders?.length > 0) {
        setSelectedUid(overview.userFolders[0].uid)
      }
    } catch (err) {
      console.error(err)
      if (!silent) toast.error('Failed to read database overview.')
    } finally {
      if (!silent) setLoading(false)
    }
  }

  useEffect(() => {
    loadDatabase(false)
  }, [user])

  // Auto-refresh live telemetry & new additions every 15s when enabled
  useEffect(() => {
    if (!user || !liveSync) return
    const timer = setInterval(() => {
      loadDatabase(true)
    }, 15000)
    return () => clearInterval(timer)
  }, [user, liveSync])

  const sortedFolders = useMemo(() => {
    const folders = [...(dbData?.userFolders || [])]
    const q = userSearch.trim().toLowerCase()
    const filtered = q
      ? folders.filter((f) =>
          `${f.username} ${f.displayName} ${f.email} ${f.uid}`.toLowerCase().includes(q)
        )
      : folders

    return filtered.sort((a, b) => {
      if (folderSort === 'opens') return (b.appOpens || 0) - (a.appOpens || 0)
      if (folderSort === 'activity') {
        const actA = (a.detailsAdded || 0) + (a.detailsDeleted || 0)
        const actB = (b.detailsAdded || 0) + (b.detailsDeleted || 0)
        return actB - actA
      }
      return String(a.username || a.email || '').localeCompare(
        String(b.username || b.email || ''),
        undefined,
        { sensitivity: 'base' }
      )
    })
  }, [dbData, userSearch, folderSort])

  const activeFolder = useMemo(() => {
    return (
      sortedFolders.find((f) => f.uid === selectedUid) ||
      (dbData?.userFolders || []).find((f) => f.uid === selectedUid) ||
      sortedFolders[0] ||
      null
    )
  }, [sortedFolders, dbData, selectedUid])

  // Recharts datasets
  const userTelemetryChartData = useMemo(() => {
    return (dbData?.userFolders || []).map((f) => ({
      name: f.username.length > 12 ? f.username.slice(0, 12) + '…' : f.username,
      Opens: Number(f.appOpens || 0),
      Added: Number(f.detailsAdded || 0),
      Deleted: Number(f.detailsDeleted || 0),
      Records:
        (f.vehicles?.length || 0) +
        (f.fuelEntries?.length || 0) +
        (f.trips?.length || 0) +
        (f.serviceRecords?.length || 0),
    }))
  }, [dbData])

  const spendComparisonChartData = useMemo(() => {
    return (dbData?.userFolders || []).map((f) => ({
      name: f.username.length > 12 ? f.username.slice(0, 12) + '…' : f.username,
      FuelSpend: Number(
        (f.fuelEntries || []).reduce((sum, e) => sum + (Number(e.amountPaid) || 0), 0).toFixed(0)
      ),
      ServiceSpend: Number(
        (f.serviceRecords || []).reduce((sum, s) => sum + (Number(s.cost) || 0), 0).toFixed(0)
      ),
    }))
  }, [dbData])

  const globalCollectionMix = useMemo(() => {
    const s = dbData?.summary || {}
    return [
      { name: 'Vehicles', value: s.totalVehicles || 0 },
      { name: 'Fuel Entries', value: s.totalFuelEntries || 0 },
      { name: 'Trips', value: s.totalTrips || 0 },
      { name: 'Services', value: s.totalServiceRecords || 0 },
      { name: 'Stations', value: s.totalFuelStations || 0 },
    ].filter((d) => d.value > 0)
  }, [dbData])

  const globalRecentActivity = useMemo(() => {
    const all = (dbData?.userFolders || []).flatMap((f) =>
      (f.activityLogs || []).map((log) => ({
        ...log,
        username: f.username,
        email: f.email,
      }))
    )
    return all
      .sort((a, b) => new Date(b.timestampIso || 0) - new Date(a.timestampIso || 0))
      .slice(0, 25)
  }, [dbData])

  const activeFolderRows = useMemo(() => {
    if (!activeFolder) return []
    const base =
      folderTab === 'preferences'
        ? activeFolder.preferences
          ? [{ id: 'preferences', ...activeFolder.preferences }]
          : []
        : activeFolder[folderTab] || []

    const q = rowSearch.trim().toLowerCase()
    if (!q) return base
    return base.filter((row) => JSON.stringify(row).toLowerCase().includes(q))
  }, [activeFolder, folderTab, rowSearch])

  const tableColumns = useMemo(() => {
    if (!activeFolderRows.length) return []
    const keySet = new Set()
    activeFolderRows.slice(0, 20).forEach((row) => {
      Object.keys(row || {}).forEach((k) => {
        if (k !== 'passwordHash') keySet.add(k)
      })
    })
    return Array.from(keySet).slice(0, 9)
  }, [activeFolderRows])

  const handleDownloadJson = (targetFolder = null) => {
    try {
      const payload = targetFolder
        ? { exportedAt: new Date().toISOString(), userFolder: targetFolder }
        : { exportedAt: new Date().toISOString(), adminOverview: dbData }
      const filename = targetFolder
        ? `FuelPulse_Folder_${(targetFolder.username || 'user').replace(/[^a-z0-9_-]/gi, '_')}.json`
        : `FuelPulse_Admin_Complete_DB_${new Date().toISOString().slice(0, 10)}.json`

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      toast.success(targetFolder ? `Exported ${targetFolder.username}'s folder JSON!` : 'Complete DB JSON exported!')
    } catch {
      toast.error('Failed to export JSON.')
    }
  }

  if (!isAdminUser(user)) {
    return (
      <div className="card max-w-xl mx-auto text-center py-10 space-y-3">
        <ShieldCheck className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-lg font-bold">Admin Access Only</h2>
        <p className="text-xs text-[#486B8A] dark:text-coastal-sky">
          Sign in with your administrator email (<strong>{ADMIN_EMAIL}</strong>) to inspect database collections.
        </p>
      </div>
    )
  }

  if (loading && !dbData) {
    return <LoadingSpinner text="Loading FuelPulse Admin Telemetry, Graphs & A-to-Z Folders..." />
  }

  const summary = dbData?.summary || {
    totalUsers: 0,
    totalAppOpens: 0,
    totalDetailsAdded: 0,
    totalDetailsDeleted: 0,
    totalVehicles: 0,
    totalFuelEntries: 0,
    totalTrips: 0,
    totalServiceRecords: 0,
    totalOtaUpdates: 0,
  }
  const otaSummary = dbData?.otaSummary || { otaUpdateCount: 0, events: [] }
  const avgOtaMs = otaSummary.events?.length
    ? Math.round(
        otaSummary.events.reduce((s, e) => s + (Number(e.durationMs) || 0), 0) /
          otaSummary.events.length
      )
    : 0

  return (
    <div className="space-y-6">
      {/* Header & All-DB Exports */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <div className="inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-full bg-coastal-sky/30 border border-coastal-sky text-[#225073] dark:text-coastal-sky text-[11px] font-bold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Exclusive Admin Vault · {ADMIN_EMAIL} · {projectId}</span>
            {lastRefreshedAt && (
              <span className="opacity-75">· Synced {lastRefreshedAt.toLocaleTimeString('en-IN')}</span>
            )}
          </div>
          <h1 className="page-title">Admin Telemetry, OTA &amp; A–Z Database</h1>
          <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1">
            Live multi-user monitoring, OTA update timing &amp; counts, interactive graphs, and full Excel / PDF / JSON exports per database, user, and vehicle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLiveSync((v) => !v)}
            className={`text-xs px-3 py-2 rounded-xl border font-bold inline-flex items-center gap-1.5 ${
              liveSync
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-300'
                : 'bg-[#FAF7EE] dark:bg-[#272436] border-[#DFD7C4] dark:border-[#3A3650] text-[#486B8A]'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${liveSync ? 'animate-pulse' : ''}`} />
            <span>{liveSync ? 'Live Sync ON (15s)' : 'Live Sync OFF'}</span>
          </button>

          <button onClick={() => loadDatabase(false)} disabled={loading} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh DB</span>
          </button>

          <button
            onClick={() => {
              exportAllDatabaseToExcel(dbData)
              toast.success('Exported complete database to Excel (.xlsx)!')
            }}
            className="btn-secondary text-xs text-emerald-800 dark:text-emerald-300 border-emerald-500/40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>All Excel (.xlsx)</span>
          </button>

          <button
            onClick={() => {
              exportAllDatabaseToPDF(dbData)
              toast.success('Exported complete Admin PDF report!')
            }}
            className="btn-secondary text-xs text-rose-700 dark:text-rose-300 border-rose-500/40"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>All PDF</span>
          </button>

          <button onClick={() => handleDownloadJson(null)} className="btn-secondary text-xs">
            <Download className="w-3.5 h-3.5" />
            <span>All JSON</span>
          </button>

          <a
            href={`https://console.firebase.google.com/project/${projectId}/firestore/databases/-default-/data`}
            target="_blank"
            rel="noreferrer"
            className="btn-primary text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Firestore Console</span>
          </a>
        </div>
      </div>

      {/* Firestore Rules Banner */}
      {dbData?.cloudUsersError && (
        <div className="card border-amber-500/40 bg-amber-500/10 space-y-2.5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>
                Cross-user Firestore query blocked by rule ({dbData.cloudUsersError}). Paste the Admin Rule once into Firebase Console → Rules.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(FIRESTORE_ADMIN_RULES)
                toast.success('Admin Firestore Security Rules copied!')
              }}
              className="btn-secondary text-[11px] py-1 px-2.5"
            >
              <Copy className="w-3 h-3" />
              <span>Copy Admin Firestore Rules</span>
            </button>
          </div>
        </div>
      )}

      {/* Global Usage + OTA Telemetry KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="card p-4 border-l-4 border-l-[#619DC6]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#486B8A] dark:text-coastal-sky">
              Registered Users
            </span>
            <Users className="w-4 h-4 text-coastal-blue" />
          </div>
          <div className="text-2xl font-black mt-1">{summary.totalUsers}</div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            {summary.totalVehicles} vehicles · {summary.totalFuelEntries} fuel logs
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-indigo-500">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-indigo-700 dark:text-indigo-300">
              App Opens
            </span>
            <Eye className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black mt-1">{summary.totalAppOpens}</div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            Tracked sessions across users
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Details Added
            </span>
            <PlusCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black mt-1">{summary.totalDetailsAdded}</div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            Live additions logged
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-[#E07F5B]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-[#8A3B22] dark:text-coastal-peach">
              Details Deleted
            </span>
            <Trash2 className="w-4 h-4 text-[#E07F5B]" />
          </div>
          <div className="text-2xl font-black mt-1">{summary.totalDetailsDeleted}</div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            Deletions recorded
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-teal-500 col-span-2 md:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-teal-700 dark:text-teal-300">
              OTA Updates
            </span>
            <Clock className="w-4 h-4 text-teal-500" />
          </div>
          <div className="text-2xl font-black mt-1">{otaSummary.otaUpdateCount || 0}</div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1 truncate">
            {otaSummary.lastOtaUpdateAt
              ? `Last: ${formatTimestamp(otaSummary.lastOtaUpdateAt)}`
              : 'Waiting for first OTA event'}
          </div>
        </div>
      </div>

      {/* Statistical Graphs for Admin Database */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-coastal-blue" />
            <h3 className="text-sm font-bold">User Opens &amp; Activity Graph</h3>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={userTelemetryChartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Opens" fill="#6366F1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Added" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Deleted" fill="#E07F5B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Records" fill="#619DC6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <Fuel className="w-4 h-4 text-emerald-500" />
            <h3 className="text-sm font-bold">Fuel vs Service Spend by User (Rs.)</h3>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendComparisonChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="FuelSpend" name="Fuel Spend" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ServiceSpend" name="Service Spend" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card space-y-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#E07F5B]" />
            <h3 className="text-sm font-bold">Database Records Mix</h3>
          </div>
          <div className="h-56 w-full">
            {globalCollectionMix.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#486B8A]">
                No database records stored yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={globalCollectionMix}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {globalCollectionMix.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* OTA Updates Timing & Live Activity Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-teal-500" />
              <h3 className="text-sm font-bold">OTA Updates Timing &amp; Count</h3>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300">
              Total: {otaSummary.otaUpdateCount || 0} · Avg: {avgOtaMs ? `${avgOtaMs} ms` : 'Instant'}
            </span>
          </div>

          <div className="overflow-x-auto max-h-52">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5DEC9] dark:border-[#3A3650] bg-[#FAF7EE] dark:bg-[#1E1B2B]">
                  <th className="py-2 px-2.5 font-bold">Applied At</th>
                  <th className="py-2 px-2.5 font-bold">User</th>
                  <th className="py-2 px-2.5 font-bold">Trigger</th>
                  <th className="py-2 px-2.5 font-bold">Version</th>
                  <th className="py-2 px-2.5 font-bold text-right">Time</th>
                </tr>
              </thead>
              <tbody>
                {!(otaSummary.events || []).length ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#486B8A]">
                      No OTA updates applied yet on this deployment.
                    </td>
                  </tr>
                ) : (
                  otaSummary.events.slice(0, 15).map((e, i) => (
                    <tr key={e.id || i} className="border-b border-[#E5DEC9]/60 dark:border-[#3A3650]/60">
                      <td className="py-2 px-2.5 whitespace-nowrap">{formatTimestamp(e.appliedAt || e.createdAt)}</td>
                      <td className="py-2 px-2.5 truncate max-w-[140px]">{e.userEmail || 'anonymous'}</td>
                      <td className="py-2 px-2.5 font-mono text-[10px]">{e.trigger || 'auto-sw'}</td>
                      <td className="py-2 px-2.5 font-mono text-[10px]">
                        {e.fromVersion || 'init'} → <strong>{e.toVersion || 'latest'}</strong>
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono">
                        {e.durationMs ? `${e.durationMs} ms` : 'Instant'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-coastal-blue" />
              <h3 className="text-sm font-bold">Live Activity Feed (Added / Updated / Deleted)</h3>
            </div>
            <span className="text-[11px] font-semibold text-[#486B8A]">
              Latest {globalRecentActivity.length}
            </span>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {globalRecentActivity.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#486B8A]">
                Every new add, edit, or delete from any user will appear here with exact timestamp.
              </div>
            ) : (
              globalRecentActivity.map((act, idx) => (
                <div
                  key={act.id || idx}
                  className="p-2.5 rounded-xl bg-[#FAF7EE] dark:bg-[#1E1B2B] border border-[#E5DEC9] dark:border-[#3A3650] flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#1E293B] dark:text-coastal-cream truncate">
                      {act.username}: <span className="font-medium">{act.summary}</span>
                    </div>
                    <div className="text-[10px] text-[#486B8A] dark:text-coastal-sky">
                      {act.email} · {act.collection} ({act.eventType})
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-[#486B8A] whitespace-nowrap">
                    {formatTimestamp(act.timestampIso || act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Per-User Usage Summary Table */}
      <div className="card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-coastal-blue" />
            <h2 className="text-sm font-bold">Per-User Usage Statistics ({sortedFolders.length})</h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#486B8A] font-semibold">Sort by:</span>
            <select
              value={folderSort}
              onChange={(e) => setFolderSort(e.target.value)}
              className="input-field py-1 px-2.5 text-xs w-auto"
            >
              <option value="username">Username (A–Z)</option>
              <option value="opens">Most App Opens</option>
              <option value="activity">Most Added/Deleted</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5DEC9] dark:border-[#3A3650] bg-[#FAF7EE] dark:bg-[#1E1B2B]">
                <th className="py-2.5 px-3 font-bold">Username</th>
                <th className="py-2.5 px-3 font-bold">Email</th>
                <th className="py-2.5 px-3 font-bold text-center text-indigo-600">Opens</th>
                <th className="py-2.5 px-3 font-bold text-center text-emerald-600">Added</th>
                <th className="py-2.5 px-3 font-bold text-center text-[#A84D30]">Deleted</th>
                <th className="py-2.5 px-3 font-bold text-center text-teal-600">OTA</th>
                <th className="py-2.5 px-3 font-bold text-center">Vehicles / Fuel</th>
                <th className="py-2.5 px-3 font-bold">Last Active</th>
                <th className="py-2.5 px-3 font-bold text-right">Source</th>
              </tr>
            </thead>
            <tbody>
              {sortedFolders.map((f) => {
                const isSelected = activeFolder?.uid === f.uid
                return (
                  <tr
                    key={f.uid}
                    onClick={() => setSelectedUid(f.uid)}
                    className={`border-b border-[#E5DEC9]/60 dark:border-[#3A3650]/60 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-coastal-sky/20 dark:bg-coastal-blue/20'
                        : 'hover:bg-[#FAF7EE]/80 dark:hover:bg-[#272436]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-bold flex items-center gap-2">
                      {isSelected ? (
                        <FolderOpen className="w-4 h-4 text-coastal-blue flex-shrink-0" />
                      ) : (
                        <Folder className="w-4 h-4 text-[#E07F5B] flex-shrink-0" />
                      )}
                      <span>{f.username}</span>
                    </td>
                    <td className="py-2.5 px-3 text-[#486B8A] dark:text-coastal-sky">{f.email}</td>
                    <td className="py-2.5 px-3 text-center font-black text-indigo-600">{f.appOpens || 0}</td>
                    <td className="py-2.5 px-3 text-center font-black text-emerald-600">{f.detailsAdded || 0}</td>
                    <td className="py-2.5 px-3 text-center font-black text-[#A84D30]">{f.detailsDeleted || 0}</td>
                    <td className="py-2.5 px-3 text-center font-black text-teal-600">{f.otaUpdateCount || 0}</td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      {f.vehicles?.length || 0}V · {f.fuelEntries?.length || 0}F · {f.trips?.length || 0}T
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{formatTimestamp(f.lastActiveAt)}</td>
                    <td className="py-2.5 px-3 text-right">
                      <span className="px-2 py-0.5 rounded-lg bg-coastal-sky/30 text-[10px] font-bold">
                        {f.source}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sorted Separate User Folders + A-to-Z Vehicle Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Sorted Folder List */}
        <div className="lg:col-span-4 card space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Folder className="w-4 h-4 text-[#E07F5B]" />
              <span>User Folders ({sortedFolders.length})</span>
            </h3>
            <span className="text-[10px] font-bold uppercase text-[#486B8A]">Sorted</span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#486B8A] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Filter user folder..."
              className="input-field py-1.5 pl-8 text-xs"
            />
          </div>

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
            {sortedFolders.map((folder) => {
              const isOpen = activeFolder?.uid === folder.uid
              return (
                <button
                  key={folder.uid}
                  type="button"
                  onClick={() => {
                    setSelectedUid(folder.uid)
                    setRowSearch('')
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-2.5 ${
                    isOpen
                      ? 'bg-coastal-sky/25 dark:bg-coastal-blue/20 border-coastal-blue shadow-[0_3px_0_#A6C8E2]'
                      : 'bg-[#FAF7EE] dark:bg-[#1E1B2B] border-[#DFD7C4] dark:border-[#3A3650] hover:border-coastal-blue/60'
                  }`}
                >
                  {isOpen ? (
                    <FolderOpen className="w-5 h-5 text-coastal-blue flex-shrink-0 mt-0.5" />
                  ) : (
                    <Folder className="w-5 h-5 text-[#E07F5B] flex-shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold truncate">{folder.username}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650]">
                        {folder.vehicles?.length || 0}V · {folder.fuelEntries?.length || 0}F
                      </span>
                    </div>
                    <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky truncate">{folder.email}</div>
                    <div className="flex items-center gap-2 mt-1 text-[10px] font-semibold text-[#486B8A]">
                      <span>Opens: {folder.appOpens || 0}</span>
                      <span>·</span>
                      <span className="text-emerald-700 dark:text-emerald-300">+{folder.detailsAdded || 0}</span>
                      <span>·</span>
                      <span className="text-[#A84D30] dark:text-coastal-peach">-{folder.detailsDeleted || 0}</span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Right: Selected User Folder + Per-Vehicle A-to-Z Cards + Exports */}
        <div className="lg:col-span-8 card space-y-4">
          {!activeFolder ? (
            <div className="py-16 text-center text-xs text-[#486B8A]">
              Select a user folder on the left to inspect A-to-Z details.
            </div>
          ) : (
            <>
              {/* Folder Header + User Excel / PDF / JSON Export Buttons */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9] dark:border-[#3A3650]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-coastal-peach/30 border border-coastal-peach flex items-center justify-center flex-shrink-0">
                    <FolderOpen className="w-5 h-5 text-[#8A3B22] dark:text-coastal-peach" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black truncate">{activeFolder.username}</h3>
                    <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky truncate">
                      {activeFolder.email} · UID: <span className="font-mono">{activeFolder.uid}</span> · {activeFolder.source}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      exportUserFolderToExcel(activeFolder)
                      toast.success(`Exported ${activeFolder.username}'s Excel workbook!`)
                    }}
                    className="btn-secondary text-[11px] py-1.5 px-2.5 text-emerald-800 dark:text-emerald-300 border-emerald-500/40"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Folder Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      exportUserFolderToPDF(activeFolder)
                      toast.success(`Exported ${activeFolder.username}'s PDF statement!`)
                    }}
                    className="btn-secondary text-[11px] py-1.5 px-2.5 text-rose-700 dark:text-rose-300 border-rose-500/40"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Folder PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadJson(activeFolder)}
                    className="btn-secondary text-[11px] py-1.5 px-2.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Folder JSON</span>
                  </button>
                </div>
              </div>

              {/* Folder Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {FOLDER_TABS.map(({ id, label, icon: Icon }) => {
                  const count =
                    id === 'preferences'
                      ? activeFolder.preferences
                        ? 1
                        : 0
                      : activeFolder[id]?.length || 0
                  const active = folderTab === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFolderTab(id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        active
                          ? 'bg-coastal-blue text-white border-coastal-blue shadow-[0_2px_0_#3B6F94]'
                          : 'bg-[#FAF7EE] dark:bg-[#1E1B2B] text-[#486B8A] dark:text-coastal-sky border-[#DFD7C4] dark:border-[#3A3650]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                      <span className={`px-1.5 rounded-full text-[10px] font-black ${active ? 'bg-white/25' : 'bg-coastal-sky/30'}`}>
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* A-to-Z Vehicles Rich View (with per-vehicle Excel / PDF / JSON!) */}
              {folderTab === 'vehicles' ? (
                <div className="space-y-3">
                  {!(activeFolder.vehicles || []).length ? (
                    <div className="py-10 text-center text-xs text-[#486B8A] bg-[#FAF7EE] dark:bg-[#1A1726] rounded-xl border border-[#DFD7C4]">
                      No vehicles registered in {activeFolder.username}&apos;s folder yet.
                    </div>
                  ) : (
                    activeFolder.vehicles.map((veh) => {
                      const { vEntries, vTrips, vServices, stats } = computeVehicleAToZ(veh, activeFolder)
                      const isExpanded = expandedVehicleId === veh.id
                      return (
                        <div
                          key={veh.id}
                          className="p-4 rounded-2xl bg-[#FAF7EE] dark:bg-[#1E1B2B] border border-[#DFD7C4] dark:border-[#3A3650] space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-black">{veh.name}</span>
                                <span className="px-2 py-0.5 rounded-md bg-coastal-sky/30 text-[#225073] dark:text-coastal-sky font-mono text-[11px] font-bold">
                                  {(veh.regNumber || 'N/A').toUpperCase()}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-coastal-peach/30 text-[#8A3B22] dark:text-coastal-peach text-[10px] font-bold">
                                  {veh.type || 'Vehicle'} · {veh.fuelType || 'Petrol'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky mt-0.5">
                                {veh.brand || '—'} {veh.model || ''} ({veh.year || '—'}) · Tank: {veh.tankCapacity || '—'} L · ID: <span className="font-mono">{veh.id}</span>
                              </div>
                            </div>

                            {/* Per-Vehicle Exports: Excel, PDF, JSON */}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  exportVehicleToExcel(veh, activeFolder)
                                  toast.success(`Exported ${veh.name} Excel (.xlsx)!`)
                                }}
                                className="btn-secondary text-[11px] py-1 px-2.5 text-emerald-800 dark:text-emerald-300 border-emerald-500/40"
                              >
                                <FileSpreadsheet className="w-3 h-3" />
                                <span>Excel</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  exportVehicleToPDF(veh, activeFolder)
                                  toast.success(`Exported ${veh.name} PDF statement!`)
                                }}
                                className="btn-secondary text-[11px] py-1 px-2.5 text-rose-700 dark:text-rose-300 border-rose-500/40"
                              >
                                <FileText className="w-3 h-3" />
                                <span>PDF</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  exportVehicleToJSON(veh, activeFolder)
                                  toast.success(`Exported ${veh.name} JSON!`)
                                }}
                                className="btn-secondary text-[11px] py-1 px-2.5"
                              >
                                <Download className="w-3 h-3" />
                                <span>JSON</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedVehicleId(isExpanded ? null : veh.id)}
                                className="btn-secondary text-[11px] py-1 px-2"
                              >
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                <span>A–Z Logs</span>
                              </button>
                            </div>
                          </div>

                          {/* Complete A-to-Z Vehicle Metrics Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Current / Initial Odo</div>
                              <div className="font-bold">{stats.currentOdo} / {veh.initialOdometer || 0} km</div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Service Due / Remaining</div>
                              <div className={`font-bold ${stats.remainingServiceKm <= 250 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-300'}`}>
                                {stats.nextServiceDueOdo} km ({stats.remainingServiceKm} km left)
                              </div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Fuel Logs / Spend</div>
                              <div className="font-bold">{vEntries.length} logs · {formatCurrency(stats.totalExpense)}</div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Distance / Mileage</div>
                              <div className="font-bold">
                                {formatDistance(stats.totalDistance)} · {formatMileage(stats.overallAverage, veh.fuelType)}
                              </div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Fuel Volume</div>
                              <div className="font-bold">{formatQuantity(stats.totalFuelConsumed, veh.fuelType)}</div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Trips / Service Cost</div>
                              <div className="font-bold">{vTrips.length} trips · {formatCurrency(stats.totalServiceSpend)}</div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Last Service Odo</div>
                              <div className="font-bold">{stats.lastServiceOdo} km (every {stats.serviceInterval} km)</div>
                            </div>
                            <div className="p-2 rounded-xl bg-white/80 dark:bg-[#272436] border border-[#E5DEC9] dark:border-[#3A3650]">
                              <div className="text-[#486B8A] text-[10px]">Last Updated</div>
                              <div className="font-bold truncate">{formatTimestamp(veh.updatedAt || veh.createdAt)}</div>
                            </div>
                          </div>

                          {/* Expandable Vehicle Logs inside Folder */}
                          {isExpanded && (
                            <div className="pt-2 border-t border-[#E5DEC9] dark:border-[#3A3650] space-y-2 text-xs">
                              <div className="font-bold text-[#225073] dark:text-coastal-sky">
                                Vehicle History ({vEntries.length} Fuel · {vTrips.length} Trips · {vServices.length} Services)
                              </div>
                              {vEntries.length > 0 ? (
                                <div className="overflow-x-auto max-h-48">
                                  <table className="w-full text-left text-[11px] border-collapse">
                                    <thead>
                                      <tr className="bg-white/70 dark:bg-[#272436] border-b border-[#E5DEC9]">
                                        <th className="py-1.5 px-2">Date</th>
                                        <th className="py-1.5 px-2">Station / Note</th>
                                        <th className="py-1.5 px-2 text-right">Qty</th>
                                        <th className="py-1.5 px-2 text-right">Amount</th>
                                        <th className="py-1.5 px-2 text-right">Odo</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {vEntries.map((e, i) => (
                                        <tr key={e.id || i} className="border-b border-[#E5DEC9]/50">
                                          <td className="py-1.5 px-2 whitespace-nowrap">{formatTimestamp(e.date)}</td>
                                          <td className="py-1.5 px-2">{e.stationName || e.notes || '—'}</td>
                                          <td className="py-1.5 px-2 text-right font-mono">{Number(e.quantity || 0).toFixed(2)} L</td>
                                          <td className="py-1.5 px-2 text-right font-bold text-emerald-700">{formatCurrency(e.amountPaid || 0)}</td>
                                          <td className="py-1.5 px-2 text-right font-mono">{e.odometer} km</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <p className="text-[11px] text-[#486B8A]">No fuel or ride entries recorded for this vehicle yet.</p>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              ) : (
                /* Raw Table + JSON Inspector for Fuel Entries / Trips / Services / Stations / Activity / Preferences */
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[#486B8A] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={rowSearch}
                        onChange={(e) => setRowSearch(e.target.value)}
                        placeholder={`Search ${folderTab} inside ${activeFolder.username}'s folder...`}
                        className="input-field py-1.5 pl-8 text-xs"
                      />
                    </div>

                    <div className="flex items-center rounded-xl border border-[#DFD7C4] dark:border-[#3A3650] overflow-hidden text-xs self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => setViewMode('table')}
                        className={`px-2.5 py-1.5 flex items-center gap-1 font-semibold ${
                          viewMode === 'table' ? 'bg-coastal-blue text-white' : 'text-[#486B8A]'
                        }`}
                      >
                        <Table className="w-3.5 h-3.5" />
                        <span>Table</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('json')}
                        className={`px-2.5 py-1.5 flex items-center gap-1 font-semibold ${
                          viewMode === 'json' ? 'bg-coastal-blue text-white' : 'text-[#486B8A]'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>JSON</span>
                      </button>
                    </div>
                  </div>

                  {activeFolderRows.length === 0 ? (
                    <div className="py-10 text-center text-xs text-[#486B8A] bg-[#FAF7EE] dark:bg-[#1A1726] rounded-xl border border-[#DFD7C4]">
                      No records in <span className="font-bold">{folderTab}</span> for {activeFolder.username}.
                    </div>
                  ) : viewMode === 'json' ? (
                    <pre className="p-4 rounded-xl bg-[#1E1B2B] text-coastal-cream text-[11px] font-mono overflow-x-auto max-h-[420px]">
                      {JSON.stringify(activeFolderRows, null, 2)}
                    </pre>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[#E5DEC9] dark:border-[#3A3650] bg-[#FAF7EE] dark:bg-[#1E1B2B]">
                            {tableColumns.map((col) => (
                              <th key={col} className="py-2.5 px-3 font-bold text-[#486B8A] whitespace-nowrap">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activeFolderRows.map((row, idx) => (
                            <tr
                              key={row.id || idx}
                              className="border-b border-[#E5DEC9]/60 dark:border-[#3A3650]/60 hover:bg-[#FAF7EE]/70"
                            >
                              {tableColumns.map((col) => (
                                <td
                                  key={col}
                                  className="py-2 px-3 max-w-[200px] truncate font-mono text-[11px]"
                                  title={formatCellValue(row[col])}
                                >
                                  {formatCellValue(row[col])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default AdminDatabase
