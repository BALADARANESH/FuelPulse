import { useState, useEffect } from 'react'
import { Route, Plus, Download, Filter } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  subscribeTrips, addTrip, updateTrip, deleteTrip
} from '../lib/firestore'
import { exportTripsToCSV } from '../lib/csvExport'
import { triggerServiceAlertByVehicleId } from '../lib/emailService'
import TripForm from '../components/trips/TripForm'
import TripTable from '../components/trips/TripTable'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import toast from 'react-hot-toast'

const TripHistory = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingTrip, setEditingTrip] = useState(null)
  const [deletingTrip, setDeletingTrip] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const [filterVehicleId, setFilterVehicleId] = useState('all')

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsub = subscribeTrips(user.uid, null, (list) => {
      setTrips(list)
      setLoading(false)
    })
    return () => unsub()
  }, [user])

  const handleCreateTrip = async (data) => {
    if (!user) return
    setActionLoading(true)
    try {
      await addTrip(user.uid, data)
      triggerServiceAlertByVehicleId(user, data.vehicleId, data.endOdometer, vehicles)
      toast.success('Trip saved successfully!')
      setIsAddModalOpen(false)
    } catch (err) {
      console.error(err)
      toast.error('Failed to save trip.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateTrip = async (data) => {
    if (!user || !editingTrip) return
    setActionLoading(true)
    try {
      await updateTrip(user.uid, editingTrip.id, data)
      triggerServiceAlertByVehicleId(user, data.vehicleId, data.endOdometer, vehicles)
      toast.success('Trip updated!')
      setEditingTrip(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to update trip.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteTrip = async () => {
    if (!user || !deletingTrip) return
    setActionLoading(true)
    try {
      await deleteTrip(user.uid, deletingTrip.id)
      toast.success('Trip deleted.')
      setDeletingTrip(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete trip.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleExportCSV = () => {
    const vName = filterVehicleId === 'all'
      ? 'All_Vehicles'
      : (vehicles.find((v) => v.id === filterVehicleId)?.name || 'Vehicle')
    exportTripsToCSV(displayedTrips, vName)
    toast.success('Exported trip logs to CSV!')
  }

  const displayedTrips = filterVehicleId === 'all'
    ? trips
    : trips.filter((t) => t.vehicleId === filterVehicleId)

  if (loading) {
    return <LoadingSpinner text="Loading trip records..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Trip History</h1>
          <p className="text-xs text-slate-400 mt-1">
            Track daily commutes, highway road trips, and odometer progress.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {displayedTrips.length > 0 && (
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
            <span>Record Trip</span>
          </button>
        </div>
      </div>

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
            <option value="all">All Vehicles ({trips.length})</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs text-[#486B8A] dark:text-coastal-sky">
          Total Trips: <strong className="text-[#1E293B] dark:text-coastal-cream">{displayedTrips.length}</strong>
        </span>
      </div>

      {/* Trips Table */}
      <div className="card">
        <TripTable
          trips={displayedTrips}
          vehicles={vehicles}
          onEdit={(t) => setEditingTrip(t)}
          onDelete={(t) => setDeletingTrip(t)}
          onAddFirst={() => setIsAddModalOpen(true)}
        />
      </div>

      {/* Add Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Record New Trip"
        maxWidth="max-w-xl"
      >
        <TripForm
          vehicles={vehicles}
          selectedVehicle={selectedVehicle}
          existingTrips={trips}
          onSubmit={handleCreateTrip}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={actionLoading}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={Boolean(editingTrip)}
        onClose={() => setEditingTrip(null)}
        title="Edit Trip"
        maxWidth="max-w-xl"
      >
        {editingTrip && (
          <TripForm
            vehicles={vehicles}
            selectedVehicle={selectedVehicle}
            initialData={editingTrip}
            existingTrips={trips}
            onSubmit={handleUpdateTrip}
            onCancel={() => setEditingTrip(null)}
            isLoading={actionLoading}
          />
        )}
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={Boolean(deletingTrip)}
        onClose={() => setDeletingTrip(null)}
        onConfirm={handleDeleteTrip}
        title="Delete Trip"
        message="Are you sure you want to delete this trip record?"
        confirmText="Delete Trip"
        isLoading={actionLoading}
      />
    </div>
  )
}

export default TripHistory
