import { useState, useEffect, useMemo } from 'react'
import {
  Database, Users, Car, Fuel, Route, Wrench, MapPin,
  Settings, ExternalLink, RefreshCw, Download, Search,
  Copy, ShieldCheck, AlertTriangle, Code2, Table,
  Folder, FolderOpen, Activity, PlusCircle, Trash2, Eye
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  getAdminDatabaseOverview,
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
  { id: 'vehicles', label: 'Vehicles', icon: Car },
  { id: 'fuelEntries', label: 'Fuel Entries', icon: Fuel },
  { id: 'trips', label: 'Trips & Rides', icon: Route },
  { id: 'serviceRecords', label: 'Service Records', icon: Wrench },
  { id: 'fuelStations', label: 'Fuel Stations', icon: MapPin },
  { id: 'preferences', label: 'Preferences', icon: Settings },
]

const AdminDatabase = () => {
  const { user } = useAuth()
  const projectInfo = getFirebaseProjectInfo()
  const projectId = projectInfo?.projectId || 'fuelpulse2026'

  const [dbData, setDbData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedUid, setSelectedUid] = useState(null)
  const [folderTab, setFolderTab] = useState('vehicles')
  const [folderSort, setFolderSort] = useState('username') // 'username' | 'opens' | 'activity'
  const [userSearch, setUserSearch] = useState('')
  const [rowSearch, setRowSearch] = useState('')
  const [viewMode, setViewMode] = useState('table') // 'table' | 'json'

  const loadDatabase = async () => {
    if (!user) return
    setLoading(true)
    try {
      const overview = await getAdminDatabaseOverview(user.uid)
      setDbData(overview)
      if (!selectedUid && overview?.userFolders?.length > 0) {
        setSelectedUid(overview.userFolders[0].uid)
      }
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

  const sortedFolders = useMemo(() => {
    const folders = [...(dbData?.userFolders || [])]
    const q = userSearch.trim().toLowerCase()
    const filtered = q
      ? folders.filter((f) =>
          `${f.username} ${f.displayName} ${f.email} ${f.uid}`.toLowerCase().includes(q)
        )
      : folders

    return filtered.sort((a, b) => {
      if (folderSort === 'opens') {
        return (b.appOpens || 0) - (a.appOpens || 0)
      }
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
    return Array.from(keySet).slice(0, 8)
  }, [activeFolderRows])

  const handleDownloadJson = (targetFolder = null) => {
    try {
      const payload = targetFolder
        ? { exportedAt: new Date().toISOString(), userFolder: targetFolder }
        : { exportedAt: new Date().toISOString(), adminOverview: dbData }
      const filename = targetFolder
        ? `FuelPulse_Folder_${(targetFolder.username || 'user').replace(/[^a-z0-9_-]/gi, '_')}.json`
        : `FuelPulse_Admin_AllUsers_${new Date().toISOString().slice(0, 10)}.json`

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
      toast.success(targetFolder ? `Exported ${targetFolder.username}'s folder JSON!` : 'Full Admin DB JSON exported!')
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
    return <LoadingSpinner text="Loading FuelPulse Admin Telemetry & User Folders..." />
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
  }

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-coastal-sky/30 border border-coastal-sky text-[#225073] dark:text-coastal-sky text-[11px] font-bold mb-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Exclusive Admin Vault · {ADMIN_EMAIL} · Project: {projectId}</span>
          </div>
          <h1 className="page-title">Admin Telemetry &amp; User Folders</h1>
          <p className="text-xs text-[#486B8A] dark:text-coastal-sky mt-1">
            Monitor app usage statistics (opens, additions, deletions) and browse each user&apos;s sorted folder separately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={loadDatabase} disabled={loading} className="btn-secondary text-xs">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh DB</span>
          </button>
          <button onClick={() => handleDownloadJson(null)} className="btn-secondary text-xs">
            <Download className="w-3.5 h-3.5" />
            <span>Export All JSON</span>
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

      {/* Firestore Security Rules Warning if Cross-User Read Blocked */}
      {dbData?.cloudUsersError && (
        <div className="card border-amber-500/40 bg-amber-500/10 space-y-2.5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>
                Cross-user Firestore query blocked by rule ({dbData.cloudUsersError}). Paste the Admin Rule once to unlock all remote user folders.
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
            Click <strong>Copy Admin Firestore Rules</strong>, then open <strong>Firestore Console → Rules</strong> and publish so <code className="font-mono font-bold">{ADMIN_EMAIL}</code> can inspect every user&apos;s cloud folder live.
          </p>
        </div>
      )}

      {/* Global Usage Statistics KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="card p-4 border-l-4 border-l-[#619DC6]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#486B8A] dark:text-coastal-sky">
              Registered Users
            </span>
            <Users className="w-4 h-4 text-coastal-blue" />
          </div>
          <div className="text-2xl font-black text-[#1E293B] dark:text-coastal-cream mt-1">
            {summary.totalUsers}
          </div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            {summary.totalVehicles} vehicles · {summary.totalFuelEntries} fuel logs
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-indigo-500">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Total App Opens
            </span>
            <Eye className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-[#1E293B] dark:text-coastal-cream mt-1">
            {summary.totalAppOpens}
          </div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            Cumulative rider sessions tracked
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Details Added
            </span>
            <PlusCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-[#1E293B] dark:text-coastal-cream mt-1">
            {summary.totalDetailsAdded}
          </div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            Vehicles, fuel entries, trips, services
          </div>
        </div>

        <div className="card p-4 border-l-4 border-l-[#F4BAA3]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#8A3B22] dark:text-coastal-peach">
              Details Deleted
            </span>
            <Trash2 className="w-4 h-4 text-[#E07F5B]" />
          </div>
          <div className="text-2xl font-black text-[#1E293B] dark:text-coastal-cream mt-1">
            {summary.totalDetailsDeleted}
          </div>
          <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky/80 mt-1">
            Removed records across all accounts
          </div>
        </div>
      </div>

      {/* App Usage Statistics Leaderboard */}
      <div className="card space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-coastal-blue" />
            <h2 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream">
              Per-User Usage Statistics ({sortedFolders.length})
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#486B8A] dark:text-coastal-sky font-semibold">Sort by:</span>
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
                <th className="py-2.5 px-3 font-bold text-[#486B8A] dark:text-coastal-sky">Username</th>
                <th className="py-2.5 px-3 font-bold text-[#486B8A] dark:text-coastal-sky">Email</th>
                <th className="py-2.5 px-3 font-bold text-indigo-700 dark:text-indigo-300 text-center">Opens</th>
                <th className="py-2.5 px-3 font-bold text-emerald-700 dark:text-emerald-300 text-center">Added</th>
                <th className="py-2.5 px-3 font-bold text-[#8A3B22] dark:text-coastal-peach text-center">Deleted</th>
                <th className="py-2.5 px-3 font-bold text-[#486B8A] dark:text-coastal-sky text-center">Records</th>
                <th className="py-2.5 px-3 font-bold text-[#486B8A] dark:text-coastal-sky">Last Active</th>
                <th className="py-2.5 px-3 font-bold text-[#486B8A] dark:text-coastal-sky text-right">Folder</th>
              </tr>
            </thead>
            <tbody>
              {sortedFolders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-6 text-center text-[#486B8A] dark:text-coastal-sky">
                    No non-admin rider folders found yet.
                  </td>
                </tr>
              ) : (
                sortedFolders.map((f) => {
                  const totalRecs =
                    (f.vehicles?.length || 0) +
                    (f.fuelEntries?.length || 0) +
                    (f.trips?.length || 0) +
                    (f.serviceRecords?.length || 0)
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
                      <td className="py-2.5 px-3 font-bold text-[#1E293B] dark:text-coastal-cream flex items-center gap-2">
                        {isSelected ? (
                          <FolderOpen className="w-4 h-4 text-coastal-blue flex-shrink-0" />
                        ) : (
                          <Folder className="w-4 h-4 text-[#E07F5B] flex-shrink-0" />
                        )}
                        <span className="truncate max-w-[140px]">{f.username}</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#486B8A] dark:text-coastal-sky truncate max-w-[190px]">
                        {f.email}
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-indigo-700 dark:text-indigo-300">
                        {f.appOpens || 0}
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-emerald-700 dark:text-emerald-300">
                        {f.detailsAdded || 0}
                      </td>
                      <td className="py-2.5 px-3 text-center font-black text-[#A84D30] dark:text-coastal-peach">
                        {f.detailsDeleted || 0}
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono text-[#1E293B] dark:text-coastal-cream">
                        {totalRecs}
                      </td>
                      <td className="py-2.5 px-3 text-[#486B8A] dark:text-coastal-sky whitespace-nowrap">
                        {formatTimestamp(f.lastActiveAt)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-coastal-sky/30 dark:bg-[#2E2A3E] text-[11px] font-bold text-[#225073] dark:text-coastal-sky">
                          {isSelected ? 'Open' : 'Inspect'}
                        </span>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sorted Separate User Folders Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Sorted Folder Directory */}
        <div className="lg:col-span-4 card space-y-3 h-fit">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1E293B] dark:text-coastal-cream flex items-center gap-2">
              <Folder className="w-4 h-4 text-[#E07F5B]" />
              <span>User Folders ({sortedFolders.length})</span>
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#486B8A] dark:text-coastal-sky">
              Sorted
            </span>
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

          <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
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
                      ? 'bg-coastal-sky/25 dark:bg-coastal-blue/20 border-coastal-blue shadow-[0_3px_0_#A6C8E2] dark:shadow-[0_3px_0_#12101B]'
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
                      <span className="text-xs font-extrabold text-[#1E293B] dark:text-coastal-cream truncate">
                        {folder.username}
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 dark:bg-[#272436] border border-[#DFD7C4] dark:border-[#3A3650]">
                        {folder.vehicles?.length || 0}V · {folder.fuelEntries?.length || 0}F
                      </span>
                    </div>
                    <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky truncate">
                      {folder.email}
                    </div>
                    <div className="flex items-center gap-2 mt-1 text-[10px] font-semibold text-[#486B8A] dark:text-coastal-sky/80">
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

        {/* Right Column: Selected User Folder Contents */}
        <div className="lg:col-span-8 card space-y-4">
          {!activeFolder ? (
            <div className="py-16 text-center text-xs text-[#486B8A] dark:text-coastal-sky">
              Select a user folder on the left to inspect their separate database records.
            </div>
          ) : (
            <>
              {/* Folder Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E5DEC9] dark:border-[#3A3650]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-coastal-peach/30 dark:bg-coastal-peach/20 border border-coastal-peach flex items-center justify-center flex-shrink-0">
                    <FolderOpen className="w-5 h-5 text-[#8A3B22] dark:text-coastal-peach" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-[#1E293B] dark:text-coastal-cream truncate">
                      {activeFolder.username}
                    </h3>
                    <div className="text-[11px] text-[#486B8A] dark:text-coastal-sky truncate">
                      {activeFolder.email} · UID: <span className="font-mono">{activeFolder.uid}</span> · {activeFolder.source}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDownloadJson(activeFolder)}
                  className="btn-secondary text-xs py-1.5 px-3 self-start sm:self-center"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Folder JSON</span>
                </button>
              </div>

              {/* Subcollection Tabs inside User Folder */}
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
                          : 'bg-[#FAF7EE] dark:bg-[#1E1B2B] text-[#486B8A] dark:text-coastal-sky border-[#DFD7C4] dark:border-[#3A3650] hover:border-coastal-blue'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                          active ? 'bg-white/25 text-white' : 'bg-coastal-sky/30 text-[#225073] dark:text-coastal-cream'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Search + Table/JSON Toggle */}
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
                      viewMode === 'table' ? 'bg-coastal-blue text-white' : 'text-[#486B8A] dark:text-coastal-sky'
                    }`}
                  >
                    <Table className="w-3.5 h-3.5" />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('json')}
                    className={`px-2.5 py-1.5 flex items-center gap-1 font-semibold ${
                      viewMode === 'json' ? 'bg-coastal-blue text-white' : 'text-[#486B8A] dark:text-coastal-sky'
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>JSON</span>
                  </button>
                </div>
              </div>

              {/* Records Viewer */}
              {activeFolderRows.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#486B8A] dark:text-coastal-sky bg-[#FAF7EE] dark:bg-[#1A1726] rounded-xl border border-[#DFD7C4] dark:border-[#3A3650]">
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
                          <th
                            key={col}
                            className="py-2.5 px-3 font-bold text-[#486B8A] dark:text-coastal-sky whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {activeFolderRows.map((row, idx) => (
                        <tr
                          key={row.id || idx}
                          className="border-b border-[#E5DEC9]/60 dark:border-[#3A3650]/60 hover:bg-[#FAF7EE]/70 dark:hover:bg-[#272436]"
                        >
                          {tableColumns.map((col) => (
                            <td
                              key={col}
                              className="py-2 px-3 text-[#1E293B] dark:text-coastal-cream max-w-[200px] truncate font-mono text-[11px]"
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
        </div>
      </div>
    </div>
  )
}

export default AdminDatabase
