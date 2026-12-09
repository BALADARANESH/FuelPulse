import { useState, useEffect, useMemo } from 'react'
import {
  Database, Users, Car, Fuel, Route, Wrench, MapPin,
  Mail, Settings, ExternalLink, RefreshCw, Download, Search,
  Copy, ShieldCheck, AlertTriangle, Code2, Table
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  getAdminDatabaseOverview,
  exportAllUserData,
  isAdminUser,
  ADMIN_EMAIL,
} from '../lib/firestore'
import { getFirebaseProjectInfo } from '../lib/firebase'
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
  }
}`

const formatCellValue = (val) => {
  if (val === null || val === undefined) return '—'
  if (typeof val?.toDate === 'function') return val.toDate().toLocaleString('en-IN')
  if (typeof val === 'object') {
    if ('seconds' in val && typeof val.seconds === 'number') {
      return new Date(val.seconds * 1000).toLocaleString('en-IN')
    }
    return JSON.stringify(val)
  }
  return String(val)
}

const AdminDatabase = () => {
  const { user } = useAuth()
  const projectInfo = getFirebaseProjectInfo()
  const projectId = projectInfo?.projectId || 'fuelpulse2026'

  const [dbData, setDbData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('vehicles')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState('table') // 'table' | 'json'

  const loadDatabase = async () => {
    if (!user) return
    setLoading(true)
    try {
      const overview = await getAdminDatabaseOverview(user.uid)
      setDbData(overview)
    } catch (err) {
      console.error(err)
      toast.error('Failed to read database overview.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDatabase()
  }, [user])

  const collections = useMemo(() => {
    if (!dbData) return []
    const ds = dbData.activeDataset || {}
    const usersList =
      dbData.cloudUsers?.length > 0
        ? dbData.cloudUsers
        : [
            ...(ds.profile ? [{ source: 'Active Cloud/Profile', ...ds.profile }] : []),
            ...(dbData.localAccounts || []).map((a) => ({ source: 'Local Device Cache', ...a })),
          ]

    return [
      { id: 'users', label: 'Registered Users', icon: Users, rows: usersList },
      { id: 'vehicles', label: 'Vehicles', icon: Car, rows: ds.vehicles || [] },
      { id: 'fuelEntries', label: 'Fuel Entries', icon: Fuel, rows: ds.fuelEntries || [] },
      { id: 'trips', label: 'Trips & Rides', icon: Route, rows: ds.trips || [] },
      { id: 'serviceRecords', label: 'Service Records', icon: Wrench, rows: ds.serviceRecords || [] },
      { id: 'fuelStations', label: 'Fuel Stations', icon: MapPin, rows: ds.fuelStations || [] },
      {
        id: 'mailLogs',
        label: 'Auto-Mail & Milestones',
        icon: Mail,
        rows: [...(dbData.milestoneAlerts || []), ...(dbData.emailAlertHistory || [])],
      },
      {
        id: 'preferences',
        label: 'Preferences & Config',
        icon: Settings,
        rows: ds.preferences ? [{ id: 'preferences', ...ds.preferences }] : [],
      },
    ]
  }, [dbData])

  const currentCollection = collections.find((c) => c.id === activeTab) || collections[0]

  const filteredRows = useMemo(() => {
    const rows = currentCollection?.rows || []
    const q = searchQuery.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((row) => JSON.stringify(row).toLowerCase().includes(q))
  }, [currentCollection, searchQuery])

  const tableColumns = useMemo(() => {
    if (!filteredRows.length) return []
    const keySet = new Set()
    filteredRows.slice(0, 20).forEach((row) => {
      Object.keys(row || {}).forEach((k) => {
        if (k !== 'passwordHash') keySet.add(k)
      })
    })
    return Array.from(keySet).slice(0, 9)
  }, [filteredRows])

  const handleDownloadJson = async () => {
    if (!user) return
    try {
      const fullDump = await exportAllUserData(user.uid)
      const blob = new Blob(
        [JSON.stringify({ ...fullDump, adminInspection: dbData }, null, 2)],
        { type: 'application/json' }
      )
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `FuelPulse_Admin_DB_${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Full database JSON exported!')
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
    return <LoadingSpinner text="Loading FuelPulse Cloud & Local Database..." />
  }

  return (
    <div className="space-y-6">
      {/* Header & Direct Firebase Console Buttons */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-coastal-sky/30 text-[#225073] dark:text-coastal-sky text-[11px] font-bold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Admin Database Explorer · Project: {projectId}</span>
          </div>
          <h1 className="page-title">Database Overview</h1>
          <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1">
            Inspect Cloud Firestore collections, odometer milestone mail tracking, and local offline sync caches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={loadDatabase} disabled={loading} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh DB</span>
          </button>
          <button onClick={handleDownloadJson} className="btn-secondary text-xs">
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON</span>
          </button>
          <a
            href={`https://console.firebase.google.com/project/${projectId}/firestore/databases/-default-/data`}
            target="_blank"
            rel="noreferrer"
            className="btn-primary text-xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Firebase Firestore Console</span>
          </a>
          <a
            href={`https://console.firebase.google.com/project/${projectId}/authentication/users`}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary text-xs"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Auth Users</span>
          </a>
        </div>
      </div>

      {/* Firestore Cross-User Rules Notice (if Firestore default rules restrict root users query) */}
      {dbData?.cloudUsersError && (
        <div className="card border-amber-500/40 bg-amber-500/10 space-y-2.5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>
                Showing your own Cloud collections. Cross-user Firestore query blocked by rule ({dbData.cloudUsersError}).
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
          <p className="text-[11px] text-[#486B8A] dark:text-coastal-sky">
            You can view every user &amp; document anytime in the <strong>Firebase Firestore Console</strong> button above, or paste the copied Admin Rule into <strong>Firebase Console → Firestore Database → Rules</strong> to view all users directly inside this page.
          </p>
        </div>
      )}

      {/* Collection Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {collections.map(({ id, label, icon: Icon, rows }) => {
          const isActive = activeTab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`card text-left p-3.5 transition-all ${
                isActive
                  ? 'ring-2 ring-coastal-blue border-coastal-blue'
                  : 'hover:border-coastal-blue/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <Icon className="w-4 h-4 text-coastal-blue dark:text-coastal-sky" />
                <span className="text-lg font-black text-[#1E293B] dark:text-coastal-cream">
                  {rows.length}
                </span>
              </div>
              <div className="text-xs font-bold text-[#486B8A] dark:text-coastal-sky truncate">
                {label}
              </div>
            </button>
          )
        })}
      </div>

      {/* Collection Browser (Table + JSON) */}
      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-coastal-blue" />
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">
              {currentCollection?.label} ({filteredRows.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#486B8A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search any field..."
                className="input-field py-1.5 pl-8 text-xs"
              />
            </div>

            <div className="flex items-center rounded-xl border border-[#DFD7C4] dark:border-[#3A3650] overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 flex items-center gap-1 font-semibold ${
                  viewMode === 'table'
                    ? 'bg-coastal-blue text-white'
                    : 'text-[#486B8A] dark:text-coastal-sky'
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('json')}
                className={`px-2.5 py-1.5 flex items-center gap-1 font-semibold ${
                  viewMode === 'json'
                    ? 'bg-coastal-blue text-white'
                    : 'text-[#486B8A] dark:text-coastal-sky'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#486B8A] dark:text-coastal-sky">
            No documents found in <strong>{currentCollection?.label}</strong>.
          </div>
        ) : viewMode === 'json' ? (
          <pre className="p-4 rounded-xl bg-storm-950 text-coastal-sky text-[11px] font-mono overflow-x-auto max-h-[460px] overflow-y-auto">
            {JSON.stringify(filteredRows, null, 2)}
          </pre>
        ) : (
          <div className="overflow-x-auto max-h-[460px] overflow-y-auto rounded-xl border border-[#DFD7C4] dark:border-[#3A3650]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-storm-100 dark:bg-storm-900 sticky top-0">
                <tr>
                  {tableColumns.map((col) => (
                    <th
                      key={col}
                      className="px-3 py-2 font-bold text-[#486B8A] dark:text-coastal-sky border-b border-[#DFD7C4] dark:border-[#3A3650] whitespace-nowrap"
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row, idx) => (
                  <tr
                    key={row.id || idx}
                    className="border-b border-[#EFE8D8] dark:border-[#2E2A3E] hover:bg-coastal-sky/10"
                  >
                    {tableColumns.map((col) => (
                      <td
                        key={col}
                        className="px-3 py-2 font-mono text-[11px] text-[#1E293B] dark:text-coastal-cream max-w-[220px] truncate"
                        title={formatCellValue(row?.[col])}
                      >
                        {formatCellValue(row?.[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default AdminDatabase
