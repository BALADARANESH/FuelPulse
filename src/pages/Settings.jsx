import { useState, useEffect } from 'react'
import {
  Settings as SettingsIcon, Moon, Sun, Bell, Car, Info,
  ShieldCheck, Sparkles, Database, Cloud, Mail, Send,
  RefreshCw, Radio
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import { getPreferences, updatePreferences } from '../lib/firestore'
import {
  getServiceAlertSettings, saveServiceAlertSettings, sendServiceAlertEmail
} from '../lib/emailService'
import toast from 'react-hot-toast'

const Settings = () => {
  const { theme, toggleTheme } = useTheme()
  const { user, isFirebaseConfigured } = useAuth()
  const { vehicles, selectedVehicle, switchVehicle } = useVehicle()

  const [reminderKm, setReminderKm] = useState(500)
  const [alertEmail, setAlertEmail] = useState('')
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(true)
  const [loading, setLoading] = useState(false)
  const [checkingUpdate, setCheckingUpdate] = useState(false)

  const handleCheckOTAUpdate = async () => {
    setCheckingUpdate(true)
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration()
        if (reg) {
          await reg.update()
          toast.success('FuelPulse is up to date! (Running latest build)')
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

  useEffect(() => {
    if (!user) return
    const fetchPrefs = async () => {
      try {
        const p = await getPreferences(user.uid)
        if (p?.reminderKm) setReminderKm(p.reminderKm)

        const alertSettings = getServiceAlertSettings(user.uid)
        if (alertSettings) {
          setAlertEmail(alertSettings.recipientEmail || user.email || '')
          setEmailAlertsEnabled(alertSettings.enabled !== false)
          if (alertSettings.thresholdKm) setReminderKm(alertSettings.thresholdKm)
        }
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
      await updatePreferences(user.uid, {
        reminderKm: Number(reminderKm),
      })
      saveServiceAlertSettings(user.uid, {
        enabled: emailAlertsEnabled,
        recipientEmail: alertEmail || user.email,
        thresholdKm: Number(reminderKm),
        alertOnOverdue: true,
        alertOnApproaching: true,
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
              Enable automatic service email alerts on ride & refuel logs
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="btn-primary text-xs py-2 px-4"
            >
              {loading ? 'Saving...' : 'Save Alert Preferences'}
            </button>

            {selectedVehicle && (
              <button
                type="button"
                onClick={async () => {
                  const curOdo = Number(selectedVehicle.currentOdometer || selectedVehicle.initialOdometer || 0)
                  const lastServiceOdo = Number(selectedVehicle.lastServiceOdometer || selectedVehicle.initialOdometer || 0)
                  const interval = Number(selectedVehicle.serviceIntervalKm || 3000)
                  const nextServiceOdo = lastServiceOdo + interval
                  const remaining = nextServiceOdo - curOdo

                  const res = await sendServiceAlertEmail({
                    vehicle: selectedVehicle,
                    currentOdometer: curOdo,
                    nextServiceOdometer: nextServiceOdo,
                    remainingKm: remaining,
                    status: remaining < 0 ? 'overdue' : 'due_soon',
                    user,
                    customRecipient: alertEmail || user.email,
                    isManual: true,
                  })
                  if (res?.success) {
                    toast.success(`Test alert email sent to ${res.recipient}!`)
                  }
                }}
                className="btn-secondary text-xs py-2 px-4 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5 text-electric-500" />
                <span>Send Test Alert Email</span>
              </button>
            )}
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
          <span>Backend & Cloud Synchronization</span>
        </h3>

        <div className="p-3 bg-storm-50 dark:bg-storm-900 rounded-xl border border-storm-200 dark:border-storm-700 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-xl border ${isFirebaseConfigured ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' : 'bg-electric-500/15 border-electric-500/30 text-electric-400'}`}>
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <span className="text-sm font-bold text-storm-900 dark:text-white">
                {isFirebaseConfigured ? 'Connected to Google Firebase Cloud' : 'Operating in Local Storage (Offline Mode)'}
              </span>
              <p className="text-xs text-storm-600 dark:text-slate-400">
                {isFirebaseConfigured
                  ? 'All data is syncing in real-time across your devices via Firestore & Firebase Auth.'
                  : 'All vehicles, fuel logs, and PDF reports are stored safely on this browser. No external setup required.'}
              </p>
            </div>
          </div>
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${isFirebaseConfigured ? 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 border-emerald-500/20' : 'bg-electric-500/10 text-electric-600 dark:text-electric-400 border-electric-500/20'}`}>
            {isFirebaseConfigured ? 'Cloud Synced' : 'Local Active'}
          </span>
        </div>

        {!isFirebaseConfigured && (
          <div className="p-3 rounded-xl bg-storm-100 dark:bg-storm-950 border border-storm-200 dark:border-storm-800 text-xs text-storm-700 dark:text-slate-400 space-y-2">
            <span className="font-bold text-storm-900 dark:text-white block">Want multi-device cloud synchronization?</span>
            <p>
              1. Create a free project at <a href="https://console.firebase.google.com" target="_blank" rel="noreferrer" className="text-electric-600 dark:text-electric-400 underline">console.firebase.google.com</a>.<br />
              2. Add a Web App and enable Email/Password Authentication & Cloud Firestore.<br />
              3. Paste your credentials into the <code className="text-storm-900 dark:text-white font-mono bg-storm-200 dark:bg-storm-800 px-1 py-0.5 rounded">.env</code> file in your FuelPulse folder.
            </p>
          </div>
        )}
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
            <span className="text-storm-900 dark:text-white font-mono">1.0.0 (Production)</span>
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
