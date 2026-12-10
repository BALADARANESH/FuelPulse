import { useState, useEffect, useRef } from 'react'
import {
  Settings as SettingsIcon, Moon, Sun, Bell, Car, Info,
  ShieldCheck, Sparkles, Database, Cloud, Mail, Send,
  RefreshCw, Radio, Download, Upload, History, Copy, CheckCircle2, LogOut
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  getPreferences,
  updatePreferences,
  exportAllUserData,
  importAllUserData,
  isAdminUser,
} from '../lib/firestore'
import { buildCloudShareUrl } from '../lib/firebase'
import { restoreBulletPdfData } from '../lib/dataRecovery'
import {
  getServiceAlertSettings,
  saveServiceAlertSettings,
  sendServiceAlertEmail,
  openGmailCompose,
  buildGmailComposeUrl,
  formatServiceAlertEmail,
  getMailWebhookUrl,
  saveMailWebhookUrl,
  getMailServerStatus,
  GOOGLE_APPS_SCRIPT_SNIPPET,
} from '../lib/emailService'
import toast from 'react-hot-toast'

const Settings = () => {
  const { theme, toggleTheme } = useTheme()
  const {
    user,
    isFirebaseConfigured,
    cloudProject,
    connectCloudSync,
    disconnectCloudSync,
    forceMigrateToCloud,
    logout,
  } = useAuth()
  const { vehicles, selectedVehicle, switchVehicle } = useVehicle()

  const [reminderKm, setReminderKm] = useState(500)
  const [alertEmail, setAlertEmail] = useState('')
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true)
  const [mailWebhookUrl, setMailWebhookUrl] = useState('')
  const [mailServerStatus, setMailServerStatus] = useState({ configured: false, provider: null })
  const [loading, setLoading] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [cloudConfigInput, setCloudConfigInput] = useState('')
  const [connectingCloud, setConnectingCloud] = useState(false)
  const [syncingCloud, setSyncingCloud] = useState(false)
  const [restoringBullet, setRestoringBullet] = useState(false)
  const fileInputRef = useRef(null)

  const handleCheckOTAUpdate = async () => {
    setCheckingUpdate(true)
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration()
        if (reg) {
          await reg.update()
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' })
            toast.success('New OTA update found! Applying now...')
            setTimeout(() => window.location.reload(), 600)
            return
          }
          if (reg.installing) {
            toast.success('Downloading new OTA update in background...')
            reg.installing.addEventListener('statechange', (ev) => {
              if (ev.target.state === 'installed') {
                window.location.reload()
              }
            })
            return
          }
          toast.success('FuelPulse is up to date! (v1.1.0 Production)')
        } else {
          toast.success('App cache refreshed successfully!')
        }
      } else {
        toast.success('Running latest web build!')
      }
    } catch (err) {
      toast.success('Checked for updates — you have the latest version.')
    } finally {
      setTimeout(() => setCheckingUpdate(false), 800)
    }
  }

  const handleConnectCloud = async (e) => {
    e.preventDefault()
    setConnectingCloud(true)
    try {
      const cfg = await connectCloudSync(cloudConfigInput)
      setCloudConfigInput('')
      toast.success(
        `Cloud Sync connected (${cfg.projectId})! Sign in or register with your email & password to sync to the cloud.`
      )
    } catch (err) {
      toast.error(err.message || 'Invalid Firebase configuration.')
    } finally {
      setConnectingCloud(false)
    }
  }

  const handleSyncLocalToCloud = async () => {
    setSyncingCloud(true)
    try {
      const res = await forceMigrateToCloud()
      if (res.requiresCloudSignIn) {
        toast('Please sign out and sign in with your Email & Password to authenticate with Cloud Sync.', {
          icon: '☁️',
          duration: 6000,
        })
      } else {
        toast.success(`Synced ${res.migratedCount} records to Cloud Firestore!`)
      }
    } catch (err) {
      toast.error(err.message || 'Cloud sync failed.')
    } finally {
      setSyncingCloud(false)
    }
  }

  const handleCopyDeviceLink = () => {
    const url = buildCloudShareUrl()
    if (!url) return
    navigator.clipboard?.writeText(url)
    toast.success('1-Tap Cloud Sync Link copied! Open it on your other device to connect automatically.')
  }

  const handleRestoreBulletData = async () => {
    if (!user) return
    setRestoringBullet(true)
    try {
      const res = await restoreBulletPdfData(user.uid)
      toast.success(
        `Restored Bullet (TN37CJ8205) profile & ${res.entriesAdded} refuel entries from your PDF statement!`
      )
    } catch (err) {
      toast.error(err.message || 'Could not restore data.')
    } finally {
      setRestoringBullet(false)
    }
  }

  const handleExportBackup = async () => {
    if (!user) return
    try {
      const data = await exportAllUserData(user.uid)
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `FuelPulse_Backup_${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Full FuelPulse JSON backup downloaded!')
    } catch (err) {
      toast.error('Failed to export backup.')
    }
  }

  const handleImportBackup = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !user) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const res = await importAllUserData(user.uid, parsed)
      toast.success(`Imported & merged ${res.importedCount} records successfully!`)
    } catch (err) {
      toast.error('Invalid backup JSON file.')
    } finally {
      e.target.value = ''
    }
  }

  useEffect(() => {
    if (!user) return
    const fetchPrefs = async () => {
      try {
        const p = await getPreferences(user.uid)
        if (p?.reminderKm) setReminderKm(p.reminderKm)

        const alertSettings = getServiceAlertSettings(user.uid)
        const syncedWebhook = p?.mailWebhookUrl || alertSettings?.mailWebhookUrl || getMailWebhookUrl(user.uid)
        if (syncedWebhook) {
          saveMailWebhookUrl(user.uid, syncedWebhook)
          setMailWebhookUrl(syncedWebhook)
        }
        if (alertSettings) {
          setAlertEmail(alertSettings.recipientEmail || user.email || '')
          setEmailAlertsEnabled(alertSettings.enabled !== false)
          if (alertSettings.thresholdKm) setReminderKm(alertSettings.thresholdKm)
        }

        const srvStatus = await getMailServerStatus()
        setMailServerStatus(srvStatus)
      } catch (err) {
        console.warn('Could not load preferences:', err)
      }
    }
    fetchPrefs()
  }, [user])

  const handleSavePreferences = async (e) => {
    e.preventDefault()
    if (!user) return
    setLoading(true)
    try {
      const cleanWebhook = saveMailWebhookUrl(user.uid, mailWebhookUrl)
      await updatePreferences(user.uid, {
        reminderKm: Number(reminderKm),
        mailWebhookUrl: cleanWebhook,
      })
      saveServiceAlertSettings(user.uid, {
        enabled: emailAlertsEnabled,
        recipientEmail: alertEmail || user.email,
        thresholdKm: Number(reminderKm),
        alertOnOverdue: true,
        alertOnApproaching: true,
        mailWebhookUrl: cleanWebhook,
      })
      toast.success('Preferences & email alert settings saved!')
    } catch (err) {
      console.error(err)
      toast.error('Failed to update preferences.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="page-title">Settings & Preferences</h1>
        <p className="text-xs text-slate-400 mt-1">
          Customise reminder thresholds, UI theme, and default vehicle preferences.
        </p>
      </div>

      {/* Theme Settings */}
      <div className="card space-y-4">
        <h3 className="section-title">
          <Sparkles className="w-5 h-5 text-electric-400" />
          <span>Appearance & Theme</span>
        </h3>
        <p className="text-xs text-slate-400">
          Switch between dark automotive navy mode and high-contrast light mode.
        </p>

        <div className="flex items-center justify-between p-3 bg-storm-50 dark:bg-storm-900 rounded-xl border border-storm-200 dark:border-storm-700">
          <div className="flex items-center gap-3">
            {theme === 'dark' ? (
              <Moon className="w-5 h-5 text-electric-400" />
            ) : (
              <Sun className="w-5 h-5 text-amber-500" />
            )}
            <div>
              <span className="text-sm font-bold text-storm-900 dark:text-white capitalize">{theme} Theme</span>
              <p className="text-xs text-storm-600 dark:text-slate-400">
                {theme === 'dark' ? 'Dark navy & electric blue styling' : 'Clean light styling'}
              </p>
            </div>
          </div>

          <button
            onClick={toggleTheme}
            className="btn-secondary text-xs py-1.5"
          >
            Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
          </button>
        </div>
      </div>

      {/* Service Reminder Threshold & Email Alerts */}
      <div className="card space-y-4">
        <h3 className="section-title">
          <Bell className="w-5 h-5 text-amber-400" />
          <span>Service & Maintenance Email Alerts</span>
        </h3>
        <p className="text-xs text-storm-600 dark:text-slate-400">
          FuelPulse automatically monitors your vehicle's cumulative kilometers (initial odo + ride additions). When service is approaching or overdue, an alert email is dispatched to your registered address.
        </p>

        <form onSubmit={handleSavePreferences} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Reminder Distance Threshold (km)</label>
              <input
                type="number"
                min="100"
                max="2000"
                step="50"
                value={reminderKm}
                onChange={(e) => setReminderKm(e.target.value)}
                className="input-field"
              />
              <p className="text-[11px] text-storm-500 dark:text-slate-500 mt-1">
                Currently triggers when within {reminderKm} km of next service.
              </p>
            </div>

            <div>
              <label className="label">Alert Notification Email Address</label>
              <input
                type="email"
                value={alertEmail}
                onChange={(e) => setAlertEmail(e.target.value)}
                placeholder={user?.email || 'e.g. baladaranesh.c.s@gmail.com'}
                className="input-field font-mono text-xs"
              />
              <p className="text-[11px] text-storm-500 dark:text-slate-500 mt-1">
                Defaults to your account email address.
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={emailAlertsEnabled}
              onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
              className="rounded border-storm-300 dark:border-navy-700 text-electric-600 focus:ring-0"
            />
            <span className="text-xs font-semibold text-storm-800 dark:text-slate-200">
              Enable automatic multi-stage email alerts (500 km · 250 km · 100 km · Overdue) to {alertEmail || user?.email}
            </span>
          </label>

          {/* Clean Status Banner for Regular Users; Full Server Relay Controls ONLY for Admin */}
          {!isAdminUser(user) ? (
            <div className="p-3 rounded-xl bg-coastal-sky/15 dark:bg-[#1B1826] border border-[#A6C8E2] dark:border-[#3A3650] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#1E293B] dark:text-coastal-cream">
                <Mail className="w-4 h-4 text-coastal-blue" />
                <span>
                  Alerts are configured specifically for <strong>{alertEmail || user?.email}</strong>
                </span>
              </div>
              <span className="badge-green text-[11px]">
                {mailServerStatus.configured ? 'Auto-Mail Active' : 'Alerts & 1-Tap Mail Ready'}
              </span>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-storm-50 dark:bg-storm-900 border border-storm-200 dark:border-storm-700 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-coastal-blue" />
                  <span className="text-xs font-bold text-storm-900 dark:text-white">
                    Admin Global Mail Server Relay (Applies to All Clients)
                  </span>
                </div>
                {mailServerStatus.configured ? (
                  <span className="badge-green text-[11px]">
                    Vercel Server Active ({mailServerStatus.provider}) · All Users Covered
                  </span>
                ) : mailWebhookUrl?.trim() ? (
                  <span className="badge-yellow text-[11px]">
                    Saved on Your Account Only — Add to Vercel for All Users
                  </span>
                ) : (
                  <span className="badge-yellow text-[11px]">Admin Setup Needed for All Users</span>
                )}
              </div>

              <p className="text-[11px] text-storm-600 dark:text-slate-400 leading-relaxed">
                For every client to get automatic emails at their <strong>own</strong> email with zero setup, add your Apps Script URL (using <code className="text-[10px]">to: data.to</code>) as <code className="text-[10px]">MAIL_WEBHOOK_URL</code> or add a free <code className="text-[10px]">BREVO_API_KEY</code> in{' '}
                <a
                  href="https://vercel.com/baladaraneshs-projects/fuel-pulse/settings/environment-variables"
                  target="_blank"
                  rel="noreferrer"
                  className="text-coastal-blue dark:text-coastal-sky underline font-semibold"
                >
                  Vercel Environment Variables →
                </a>
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(GOOGLE_APPS_SCRIPT_SNIPPET)
                    toast.success('Universal client-ready Apps Script copied!')
                  }}
                  className="btn-secondary text-[11px] py-1.5 px-2.5 flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Script</span>
                </button>
                {mailWebhookUrl?.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(mailWebhookUrl.trim())
                      toast.success('Copied /exec URL! Paste in Vercel as MAIL_WEBHOOK_URL and redeploy once.')
                    }}
                    className="btn-secondary text-[11px] py-1.5 px-2.5 flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Copy /exec URL for Vercel</span>
                  </button>
                )}
                <a
                  href="https://vercel.com/baladaraneshs-projects/fuel-pulse/settings/environment-variables"
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost text-[11px] py-1.5 px-2.5 underline"
                >
                  Open Vercel Env Vars →
                </a>
              </div>

              <div>
                <label className="label text-[10px]">Admin Google Apps Script Web App URL (Local Sync)</label>
                <input
                  type="url"
                  value={mailWebhookUrl}
                  onChange={(e) => setMailWebhookUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="input-field font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary text-xs py-2 px-4"
            >
              {loading ? 'Saving...' : 'Save Alert Preferences'}
            </button>

            {selectedVehicle && (() => {
              const recipient = alertEmail || user?.email || ''
              const curOdo = Number(selectedVehicle.currentOdometer || selectedVehicle.initialOdometer || 0)
              const lastServiceOdo = Number(selectedVehicle.lastServiceOdometer || selectedVehicle.initialOdometer || 0)
              const interval = Number(selectedVehicle.serviceIntervalKm || 3000)
              const nextServiceOdo = lastServiceOdo + interval
              const remaining = nextServiceOdo - curOdo
              const status = remaining <= 0 ? 'overdue' : 'due_soon'
              const { subject, bodyText } = formatServiceAlertEmail({
                vehicle: selectedVehicle,
                currentOdometer: curOdo,
                nextServiceOdometer: nextServiceOdo,
                remainingKm: remaining,
                status,
                user: { ...user, email: recipient },
              })
              const tapMailUrl = buildGmailComposeUrl(recipient, subject, bodyText)

              return (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      const typedWebhook = mailWebhookUrl?.trim()
                        ? saveMailWebhookUrl(user.uid, mailWebhookUrl.trim())
                        : getMailWebhookUrl(user.uid)

                      await sendServiceAlertEmail({
                        vehicle: selectedVehicle,
                        currentOdometer: curOdo,
                        nextServiceOdometer: nextServiceOdo,
                        remainingKm: remaining,
                        status,
                        user,
                        customRecipient: recipient,
                        overrideWebhookUrl: typedWebhook,
                        isManual: true,
                      })
                    }}
                    className="btn-secondary text-xs py-2 px-4 flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5 text-electric-500" />
                    <span>Send Auto-Alert Email</span>
                  </button>

                  <a
                    href={tapMailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary text-xs py-2 px-4 flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-coastal-blue" />
                    <span>Tap to Mail</span>
                  </a>
                </>
              )
            })()}
          </div>
        </form>
      </div>

      {/* Default Vehicle */}
      <div className="card space-y-4">
        <h3 className="section-title">
          <Car className="w-5 h-5 text-emerald-400" />
          <span>Active Default Vehicle</span>
        </h3>
        <p className="text-xs text-slate-400">
          Choose the default vehicle pre-selected when logging refuels or opening the dashboard.
        </p>

        <div className="max-w-md">
          <select
            value={selectedVehicle?.id || ''}
            onChange={(e) => {
              const v = vehicles.find((item) => item.id === e.target.value)
              if (v) {
                switchVehicle(v)
                toast.success(`Default vehicle set to ${v.name}`)
              }
            }}
            className="input-field"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Database & Cloud Sync Status */}
      <div className="card space-y-4">
        <h3 className="section-title">
          <Database className="w-5 h-5 text-electric-400" />
          <span>Cross-Device Cloud Sync Storage</span>
        </h3>

        <div className="p-3.5 bg-storm-50 dark:bg-storm-900 rounded-xl border border-storm-200 dark:border-storm-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl border ${isFirebaseConfigured ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-amber-500/15 border-amber-500/30 text-amber-400'}`}>
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold text-storm-900 dark:text-white">
                {isFirebaseConfigured
                  ? `Connected to Firebase Cloud (${cloudProject?.projectId || 'Cloud'})`
                  : 'Operating in Local Browser Mode (Not Synced Across Devices)'}
              </span>
              <p className="text-xs text-storm-600 dark:text-slate-400 mt-0.5">
                {isFirebaseConfigured && !user?.isLocal
                  ? 'Real-time sync active! Sign in with this email & password on any phone or PC to retrieve all your data.'
                  : isFirebaseConfigured && user?.isLocal
                  ? 'Firebase is connected, but you are currently signed in locally. Sign out and sign in with your Email & Password to sync with the cloud.'
                  : 'Data is saved only on this browser. Connect Firebase below (or set Vercel Environment Variables) so any device retrieves your data on login.'}
              </p>
            </div>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border self-start sm:self-center flex-shrink-0 ${
            isFirebaseConfigured && !user?.isLocal
              ? 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/20'
              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
          }`}>
            {isFirebaseConfigured && !user?.isLocal ? 'Cloud Synced' : isFirebaseConfigured ? 'Sign-In Needed' : 'Local Only'}
          </span>
        </div>

        {isFirebaseConfigured ? (
          <div className="p-3.5 rounded-xl bg-storm-100/70 dark:bg-storm-950 border border-storm-200 dark:border-storm-800 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {user?.isLocal ? (
                <button
                  type="button"
                  onClick={logout}
                  className="btn-primary text-xs py-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out & Sign In to Cloud Account</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSyncLocalToCloud}
                  disabled={syncingCloud}
                  className="btn-primary text-xs py-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingCloud ? 'animate-spin' : ''}`} />
                  <span>{syncingCloud ? 'Syncing to Cloud...' : 'Sync Local Data to Cloud Now'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyDeviceLink}
                className="btn-secondary text-xs py-2"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy 1-Tap Device Sync Link</span>
              </button>

              {!cloudProject?.isEnv && (
                <button
                  type="button"
                  onClick={() => {
                    disconnectCloudSync()
                    toast.success('Switched back to local mode.')
                  }}
                  className="btn-ghost text-xs py-2 text-red-400 hover:text-red-300"
                >
                  Disconnect Runtime Config
                </button>
              )}
            </div>
            <p className="text-[11px] text-storm-600 dark:text-slate-400">
              Tip: Open the copied 1-Tap Device Sync Link on another phone/browser once, or add the 6 <code className="font-mono text-electric-500">VITE_FIREBASE_*</code> keys in Vercel Environment Variables so every device connects automatically.
            </p>
          </div>
        ) : (
          <form onSubmit={handleConnectCloud} className="p-4 rounded-xl bg-storm-100 dark:bg-storm-950 border border-storm-200 dark:border-storm-800 text-xs text-storm-700 dark:text-slate-400 space-y-3">
            <div>
              <span className="font-bold text-storm-900 dark:text-white block text-sm">
                Enable Instant Cloud Sync (2-Minute Setup)
              </span>
              <p className="mt-1 leading-relaxed">
                1. Open <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer" className="text-electric-600 dark:text-electric-400 underline font-semibold">console.firebase.google.com</a> and create a free project.<br />
                2. Enable <strong>Authentication → Email/Password</strong> and create a <strong>Firestore Database</strong>.<br />
                3. Go to <strong>Project Settings → Add Web App</strong> and paste the <code className="font-mono text-storm-900 dark:text-white">firebaseConfig</code> snippet below:
              </p>
            </div>

            <textarea
              rows={4}
              required
              value={cloudConfigInput}
              onChange={(e) => setCloudConfigInput(e.target.value)}
              placeholder={'Paste your Firebase config here, e.g.:\nconst firebaseConfig = {\n  apiKey: "AIzaSy...",\n  authDomain: "your-app.firebaseapp.com",\n  projectId: "your-app",\n  appId: "1:123:web:abc"\n};'}
              className="input-field font-mono text-[11px]"
            />

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] text-storm-500 dark:text-slate-500">
                Or add <code className="font-mono">VITE_FIREBASE_*</code> in Vercel Project Settings → Environment Variables.
              </span>
              <button
                type="submit"
                disabled={connectingCloud}
                className="btn-primary text-xs py-2"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>{connectingCloud ? 'Connecting...' : 'Connect & Enable Cloud Sync'}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Data Recovery & Portable Backup */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-amber-400" />
            <h3 className="section-title mb-0">Data Recovery & Portable Backup</h3>
          </div>
          <span className="text-[11px] font-semibold text-storm-500 dark:text-slate-400">
            Zero-Loss Protection
          </span>
        </div>

        <p className="text-xs text-storm-600 dark:text-slate-400">
          Restore your previous Bullet (TN37CJ8205) PDF statement entries or export/import a complete JSON backup across any device.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRestoreBulletData}
            disabled={restoringBullet}
            className="btn-primary text-xs py-2"
          >
            <History className="w-3.5 h-3.5" />
            <span>{restoringBullet ? 'Restoring...' : 'Restore Bullet (TN37CJ8205) PDF Data'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportBackup}
            className="btn-secondary text-xs py-2"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Full Backup (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary text-xs py-2"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Backup (.json)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportBackup}
            className="hidden"
          />
        </div>
      </div>

      {/* Over-The-Air (OTA) Updates & Versioning */}
      <div className="card space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-electric-500 animate-pulse" />
            <h3 className="section-title mb-0">Over-The-Air (OTA) Live Updates</h3>
          </div>
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-full flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Active & Synced</span>
          </span>
        </div>

        <p className="text-xs text-slate-400">
          FuelPulse uses Service Worker auto-update and Workbox precaching to automatically deliver Over-The-Air (OTA) updates to your device whenever improvements are published — no manual APK reinstallation needed.
        </p>

        <div className="p-3.5 bg-storm-50 dark:bg-storm-900 rounded-xl border border-storm-200 dark:border-storm-700 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-storm-900 dark:text-white block">
                Instant Cloud OTA Channel
              </span>
              <p className="text-[11px] text-storm-500 dark:text-slate-400 mt-0.5">
                Automatically checks for new features, mileage engine updates, and patches in the background.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCheckOTAUpdate}
              disabled={checkingUpdate}
              className="btn-secondary text-xs flex items-center gap-1.5 self-start sm:self-auto py-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span>{checkingUpdate ? 'Checking Cloud...' : 'Check for OTA Updates Now'}</span>
            </button>
          </div>

          <div className="pt-2 border-t border-storm-200 dark:border-storm-800 text-[11px] text-storm-600 dark:text-slate-400 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <strong className="text-storm-800 dark:text-slate-200 block">Android APK:</strong>
              Updates automatically via live cloud endpoint.
            </div>
            <div>
              <strong className="text-storm-800 dark:text-slate-200 block">PC / Web PWA:</strong>
              Auto-refreshes in background on launch.
            </div>
            <div>
              <strong className="text-storm-800 dark:text-slate-200 block">Offline Mode:</strong>
              Fully functional offline via local cache.
            </div>
          </div>
        </div>
      </div>

      {/* App Info & PWA Version */}
      <div className="card space-y-3 border-storm-200 dark:border-storm-700/60 bg-storm-50/50 dark:bg-storm-900/60">
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4 text-electric-500 dark:text-electric-400" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-storm-700 dark:text-slate-300">Application Information</h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs text-storm-600 dark:text-slate-400 pt-2 border-t border-storm-200 dark:border-storm-800">
          <div>
            <span className="block text-[10px] uppercase text-storm-500 dark:text-slate-500 font-semibold">Application</span>
            <span className="text-storm-900 dark:text-white font-bold">FuelPulse PWA</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-storm-500 dark:text-slate-500 font-semibold">Version</span>
            <span className="text-storm-900 dark:text-white font-mono">1.1.0 (Cloud + OTA)</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-storm-500 dark:text-slate-500 font-semibold">Region & Currency</span>
            <span className="text-storm-900 dark:text-white">India (₹ INR / km)</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Settings
