import { useState, useEffect } from 'react'
import { Fuel, Plus, Download, Filter } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import {
  subscribeFuelEntries, subscribeFuelStations, addFuelEntry, updateFuelEntry, deleteFuelEntry
} from '../lib/firestore'
import { exportFuelEntriesToCSV } from '../lib/csvExport'
import { triggerServiceAlertByVehicleId } from '../lib/emailService'
import FuelEntryForm from '../components/fuel/FuelEntryForm'
import FuelEntryTable from '../components/fuel/FuelEntryTable'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import toast from 'react-hot-toast'

const AddFuel = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle } = useVehicle()

  const [fuelEntries, setFuelEntries] = useState([])
  const [stations, setStations] = useState([])
  const [loading, setLoading] = useState(true)

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingEntry, setEditingEntry] = useState(null)
  const [deletingEntry, setDeletingEntry] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  // Filter by vehicle
  const [filterVehicleId, setFilterVehicleId] = useState('all')

  useEffect(() => {
    if (!user) return
    setLoading(true)

    const unsubEntries = subscribeFuelEntries(user.uid, null, (list) => {
      setFuelEntries(list)
      setLoading(false)
    })
    const unsubStations = subscribeFuelStations(user.uid, (list) => setStations(list))

    return () => {
      unsubEntries()
      unsubStations()
    }
  }, [user])

  const handleCreateEntry = async (data) => {
    if (!user) return
    setActionLoading(true)
    try {
      await addFuelEntry(user.uid, data)
      triggerServiceAlertByVehicleId(user, data.vehicleId, data.odometer, vehicles)
      toast.success('Fuel entry saved successfully!')
      setIsAddModalOpen(false)
    } catch (err) {
      console.error(err)
      toast.error('Failed to save fuel entry.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateEntry = async (data) => {
    if (!user || !editingEntry) return
    setActionLoading(true)
    try {
      await updateFuelEntry(user.uid, editingEntry.id, data)
      triggerServiceAlertByVehicleId(user, data.vehicleId, data.odometer, vehicles)
      toast.success('Fuel entry updated!')
      setEditingEntry(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to update fuel entry.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteEntry = async () => {
    if (!user || !deletingEntry) return
    setActionLoading(true)
    try {
      await deleteFuelEntry(user.uid, deletingEntry.id)
      toast.success('Fuel entry deleted.')
      setDeletingEntry(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete fuel entry.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleExportCSV = () => {
    const vName = filterVehicleId === 'all'
      ? 'All_Vehicles'
      : (vehicles.find((v) => v.id === filterVehicleId)?.name || 'Vehicle')
    exportFuelEntriesToCSV(displayedEntries, vName)
    toast.success('Exported fuel entries to CSV!')
  }

  const displayedEntries = filterVehicleId === 'all'
    ? fuelEntries
    : fuelEntries.filter((e) => e.vehicleId === filterVehicleId)

  if (loading) {
    return <LoadingSpinner text="Loading refuelling logs..." />
  }

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Fuel Entries</h1>
          <p className="text-xs text-slate-400 mt-1">
            Log petrol, diesel, CNG, or EV charging with auto-calculated quantities and prices.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {displayedEntries.length > 0 && (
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
            <span>Add Fuel Entry</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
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
            <option value="all">All Vehicles ({fuelEntries.length})</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs text-[#486B8A] dark:text-coastal-sky">
          Total Recorded: <strong className="text-[#1E293B] dark:text-coastal-cream">{displayedEntries.length}</strong>
        </span>
      </div>

      {/* Fuel Entries Table */}
      <div className="card">
        <FuelEntryTable
          entries={displayedEntries}
          vehicles={vehicles}
          onEdit={(e) => setEditingEntry(e)}
          onDelete={(e) => setDeletingEntry(e)}
          onAddFirst={() => setIsAddModalOpen(true)}
        />
      </div>

      {/* Add Entry Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Record New Refuelling"
        maxWidth="max-w-2xl"
      >
        <FuelEntryForm
          vehicles={vehicles}
          selectedVehicle={selectedVehicle}
          fuelStations={stations}
          fuelEntries={fuelEntries}
          onSubmit={handleCreateEntry}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={actionLoading}
        />
      </Modal>

      {/* Edit Entry Modal */}
      <Modal
        isOpen={Boolean(editingEntry)}
        onClose={() => setEditingEntry(null)}
        title="Edit Fuel Entry"
        maxWidth="max-w-2xl"
      >
        {editingEntry && (
          <FuelEntryForm
            vehicles={vehicles}
            selectedVehicle={selectedVehicle}
            initialData={editingEntry}
            fuelStations={stations}
            fuelEntries={fuelEntries}
            onSubmit={handleUpdateEntry}
            onCancel={() => setEditingEntry(null)}
            isLoading={actionLoading}
          />
        )}
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={Boolean(deletingEntry)}
        onClose={() => setDeletingEntry(null)}
        onConfirm={handleDeleteEntry}
        title="Delete Fuel Entry"
        message="Are you sure you want to delete this fuel purchase record? This will adjust your overall mileage calculations."
        confirmText="Delete Entry"
        isLoading={actionLoading}
      />
    </div>
  )
}

export default AddFuel
