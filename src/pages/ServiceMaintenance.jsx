import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Wrench, Plus, Download, Filter, AlertTriangle, Mail, Send, Bell, CheckCircle2, Clock } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  subscribeServiceRecords, addServiceRecord, updateServiceRecord, deleteServiceRecord, isAdminUser
} from '../lib/firestore'
import { exportServiceRecordsToCSV } from '../lib/csvExport'
import {
  getEmailAlertHistory,
  sendServiceAlertEmail,
  getMailServerStatus,
  getMailWebhookUrl,
  formatServiceAlertEmail,
  buildGmailComposeUrl,
} from '../lib/emailService'
import EmailAlertModal from '../components/service/EmailAlertModal'
import ServiceReminder from '../components/service/ServiceReminder'
import ServiceCard from '../components/service/ServiceCard'
import ServiceForm from '../components/service/ServiceForm'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import EmptyState from '../components/ui/EmptyState'
import toast from 'react-hot-toast'

const ServiceMaintenance = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)

  const [filterVehicleId, setFilterVehicleId] = useState('all')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [deletingRecord, setDeletingRecord] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false)
  const [mailServerStatus, setMailServerStatus] = useState({ configured: false, provider: null })

  useEffect(() => {
    getMailServerStatus().then(setMailServerStatus)
  }, [])

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsub = subscribeServiceRecords(user.uid, null, (list) => {
      setRecords(list)
      setLoading(false)
    })
    return () => unsub()
  }, [user])

  const handleCreateRecord = async (data) => {
    if (!user) return
    setActionLoading(true)
    try {
      await addServiceRecord(user.uid, data)
      toast.success('Maintenance record logged!')
      setIsAddModalOpen(false)
    } catch (err) {
      console.error(err)
      toast.error('Failed to log service record.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateRecord = async (data) => {
    if (!user || !editingRecord) return
    setActionLoading(true)
    try {
      await updateServiceRecord(user.uid, editingRecord.id, data)
      toast.success('Service record updated!')
      setEditingRecord(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to update record.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteRecord = async () => {
    if (!user || !deletingRecord) return
    setActionLoading(true)
    try {
      await deleteServiceRecord(user.uid, deletingRecord.id)
      toast.success('Service record removed.')
      setDeletingRecord(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete service record.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleExportCSV = () => {
    const vName = filterVehicleId === 'all'
      ? 'All_Vehicles'
      : (vehicles.find((v) => v.id === filterVehicleId)?.name || 'Vehicle')
    exportServiceRecordsToCSV(displayedRecords, vName)
    toast.success('Exported maintenance history to CSV!')
  }

  const displayedRecords = filterVehicleId === 'all'
    ? records
    : records.filter((r) => r.vehicleId === filterVehicleId)

  const activeVehicle = vehicles.find((v) => v.id === filterVehicleId) || selectedVehicle

  if (loading) {
    return <LoadingSpinner text="Loading maintenance logs..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Service & Maintenance</h1>
          <p className="text-xs text-slate-400 mt-1">
            Automated service interval reminders (Green/Yellow/Red) and workshop expense logs.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {displayedRecords.length > 0 && (
            <button
              onClick={handleExportCSV}
              className="btn-secondary"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            <span>Record Maintenance</span>
          </button>
        </div>
      </div>

      {/* Live Service Reminder Status */}
      {activeVehicle && (
        <ServiceReminder
          vehicle={activeVehicle}
          lastRecord={records.find((r) => r.vehicleId === activeVehicle.id)}
          reminderThresholdKm={500}
          onScheduleService={() => setIsAddModalOpen(true)}
        />
      )}

      {/* Filter toolbar */}
      <div className="p-3 bg-white dark:bg-storm-900 rounded-2xl border border-storm-200 dark:border-storm-700/80 flex items-center justify-between gap-3 shadow-sm transition-colors">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-storm-600 dark:text-slate-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-storm-600 dark:text-slate-400">
            Filter Vehicle:
          </span>
          <select
            value={filterVehicleId}
            onChange={(e) => setFilterVehicleId(e.target.value)}
            className="input-field py-1 text-xs max-w-xs"
          >
            <option value="all">All Vehicles ({records.length})</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs text-[#486B8A] dark:text-coastal-sky">
          Services Logged: <strong className="text-[#1E293B] dark:text-coastal-cream">{displayedRecords.length}</strong>
        </span>
      </div>

      {/* Records Grid */}
      {displayedRecords.length === 0 ? (
        <EmptyState
          icon={Wrench}
          title="No service records logged"
          description="Log oil changes, brake pads, chain maintenance, or annual servicing to keep track of maintenance warranties and intervals."
          action={
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="btn-primary"
            >
              <Plus className="w-4 h-4" />
              <span>Record First Service</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedRecords.map((r) => (
            <ServiceCard
              key={r.id}
              record={r}
              onEdit={(rec) => setEditingRecord(rec)}
              onDelete={(rec) => setDeletingRecord(rec)}
            />
          ))}
        </div>
      )}

      {/* Automated Email Alerts Status & Configuration Card */}
      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-storm-200 dark:border-storm-700/80 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-electric-500/10 text-electric-600 dark:text-electric-400 border border-electric-500/30">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-storm-900 dark:text-white">
                Automated Service Email Notifications
              </h3>
              <p className="text-xs text-storm-600 dark:text-slate-400">
                FuelPulse automatically dispatches an alert email to your inbox when cumulative ride km reach or exceed service thresholds.
              </p>
            </div>
          </div>

          {activeVehicle && (() => {
            const curOdo = Number(activeVehicle.currentOdometer || activeVehicle.initialOdometer || 0)
            const lastRec = records.find((r) => r.vehicleId === activeVehicle.id)
            const lastServiceOdo = Number(lastRec?.odometer || activeVehicle.lastServiceOdometer || activeVehicle.initialOdometer || 0)
            const interval = Number(activeVehicle.serviceIntervalKm || 3000)
            const nextServiceOdo = Number(lastRec?.nextServiceOdometer || (lastServiceOdo + interval))
            const remaining = nextServiceOdo - curOdo
            const recipient = user?.email || ''
            const { subject, bodyText } = formatServiceAlertEmail({
              vehicle: activeVehicle,
              currentOdometer: curOdo,
              nextServiceOdometer: nextServiceOdo,
              remainingKm: remaining,
              status: remaining <= 0 ? 'overdue' : 'due_soon',
              user,
            })
            const tapUrl = buildGmailComposeUrl(recipient, subject, bodyText)
            return (
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <a
                  href={tapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary text-xs flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-coastal-blue" />
                  <span>Tap to Mail</span>
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await sendServiceAlertEmail({
                      vehicle: activeVehicle,
                      currentOdometer: curOdo,
                      nextServiceOdometer: nextServiceOdo,
                      remainingKm: remaining,
                      status: remaining <= 0 ? 'overdue' : 'due_soon',
                      user,
                      isManual: true,
                    })
                    if (res && !res.sentViaApi) {
                      setIsEmailModalOpen(true)
                    }
                  }}
                  className="btn-primary text-xs flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Auto-Alert</span>
                </button>
              </div>
            )
          })()}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-storm-100/60 dark:bg-storm-900/60 border border-storm-200/80 dark:border-storm-800">
            <span className="text-[10px] text-storm-500 dark:text-slate-500 uppercase font-semibold block">Notification Recipient</span>
            <span className="font-bold text-storm-900 dark:text-white font-mono">{user?.email || 'Set email in Settings'}</span>
          </div>

          <div className="p-3 rounded-xl bg-storm-100/60 dark:bg-storm-900/60 border border-storm-200/80 dark:border-storm-800">
            <span className="text-[10px] text-storm-500 dark:text-slate-500 uppercase font-semibold block">Auto-Mail Milestones</span>
            <span className="font-bold text-storm-900 dark:text-white">500 km · 250 km · 100 km · Overdue</span>
          </div>

          <div className="p-3 rounded-xl bg-storm-100/60 dark:bg-storm-900/60 border border-storm-200/80 dark:border-storm-800">
            <span className="text-[10px] text-storm-500 dark:text-slate-500 uppercase font-semibold block">Automation Status</span>
            {mailServerStatus.configured || getMailWebhookUrl(user?.uid) ? (
              <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Auto-Delivery Active</span>
              </span>
            ) : isAdminUser(user) ? (
              <Link
                to="/settings"
                className="font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 mt-0.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Admin: Finish Server Mail Config →</span>
              </Link>
            ) : (
              <span className="font-bold text-coastal-blue dark:text-coastal-sky flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Monitoring + 1-Tap Mail Ready</span>
              </span>
            )}
          </div>
        </div>

        {/* Audit Log / Sent Alerts */}
        {(() => {
          const history = getEmailAlertHistory(user?.uid || 'guest')
          if (!history || history.length === 0) return null
          return (
            <div className="pt-2 border-t border-storm-200 dark:border-storm-700/60 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-storm-700 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-storm-500" />
                <span>Recent Service Alert Attempts ({history.length})</span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {history.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded-lg bg-storm-100/40 dark:bg-storm-900/40 border border-storm-200/60 dark:border-storm-800 flex items-center justify-between gap-2 text-xs font-mono"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-storm-900 dark:text-white">{item.vehicleName}: </span>
                      <span className="text-storm-600 dark:text-slate-300">
                        Odometer {item.currentOdometer?.toLocaleString('en-IN')} km ({item.status === 'overdue' ? `🚨 Overdue by ${Math.abs(item.remainingKm)} km` : `⚠️ Due in ${item.remainingKm} km`})
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          item.sentViaApi
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {item.sentViaApi ? 'Delivered' : 'Setup Needed'}
                      </span>
                      <span className="text-[10px] text-storm-500 dark:text-slate-500">
                        {new Date(item.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}
      </div>

      {/* Interactive Alert & Gmail Compose Modal */}
      {activeVehicle && (
        <EmailAlertModal
          isOpen={isEmailModalOpen}
          onClose={() => setIsEmailModalOpen(false)}
          vehicle={activeVehicle}
          lastRecord={records.find((r) => r.vehicleId === activeVehicle.id) || null}
          user={user}
        />
      )}

      {/* Add Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Record Vehicle Maintenance"
        maxWidth="max-w-xl"
      >
        <ServiceForm
          vehicles={vehicles}
          selectedVehicle={activeVehicle}
          onSubmit={handleCreateRecord}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={actionLoading}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title="Edit Maintenance Record"
        maxWidth="max-w-xl"
      >
        {editingRecord && (
          <ServiceForm
            vehicles={vehicles}
            selectedVehicle={activeVehicle}
            initialData={editingRecord}
            onSubmit={handleUpdateRecord}
            onCancel={() => setEditingRecord(null)}
            isLoading={actionLoading}
          />
        )}
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={Boolean(deletingRecord)}
        onClose={() => setDeletingRecord(null)}
        onConfirm={handleDeleteRecord}
        title="Delete Service Record"
        message="Are you sure you want to delete this maintenance record?"
        confirmText="Delete Record"
        isLoading={actionLoading}
      />
    </div>
  )
}

export default ServiceMaintenance
