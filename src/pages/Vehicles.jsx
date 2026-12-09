import { useState } from 'react'
import { Plus, Car, Bike, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useVehicle } from '../context/VehicleContext'
import { addVehicle, updateVehicle, deleteVehicle } from '../lib/firestore'
import { checkAndTriggerServiceAlert } from '../lib/emailService'
import VehicleCard from '../components/vehicles/VehicleCard'
import VehicleForm from '../components/vehicles/VehicleForm'
import QuickRideModal from '../components/vehicles/QuickRideModal'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import EmptyState from '../components/ui/EmptyState'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import toast from 'react-hot-toast'

const Vehicles = () => {
  const { user } = useAuth()
  const { vehicles, selectedVehicle, switchVehicle, loading } = useVehicle()

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingVehicle, setEditingVehicle] = useState(null)
  const [deletingVehicle, setDeletingVehicle] = useState(null)
  const [rideModalVehicle, setRideModalVehicle] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  const handleCreateVehicle = async (data) => {
    if (!user) return
    setActionLoading(true)
    try {
      await addVehicle(user.uid, data)
      toast.success('Vehicle registered successfully!')
      setIsAddModalOpen(false)
    } catch (err) {
      console.error(err)
      toast.error('Failed to add vehicle.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateVehicle = async (data) => {
    if (!user || !editingVehicle) return
    setActionLoading(true)
    try {
      await updateVehicle(user.uid, editingVehicle.id, data)
      if (data.currentOdometer) {
        checkAndTriggerServiceAlert({ ...editingVehicle, ...data }, data.currentOdometer, user)
      }
      toast.success('Vehicle updated successfully!')
      setEditingVehicle(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to update vehicle.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteVehicle = async () => {
    if (!user || !deletingVehicle) return
    setActionLoading(true)
    try {
      await deleteVehicle(user.uid, deletingVehicle.id)
      toast.success('Vehicle deleted.')
      setDeletingVehicle(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete vehicle.')
    } finally {
      setActionLoading(false)
    }
  }

  if (loading) {
    return <LoadingSpinner text="Loading vehicle fleet..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">My Vehicles</h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage your motorcycles, cars, and scooters with independent tracking histories.
          </p>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Vehicle</span>
        </button>
      </div>

      {/* Vehicle Grid */}
      {vehicles.length === 0 ? (
        <EmptyState
          icon={Car}
          title="No vehicles in your garage"
          description="Register your first vehicle (e.g., Royal Enfield, Honda Activa, Tata Nexon, Hyundai i20) to start tracking mileage, fuel, and service records."
          action={
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="btn-primary"
            >
              <Plus className="w-4 h-4" />
              <span>Register First Vehicle</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {vehicles.map((v) => (
            <VehicleCard
              key={v.id}
              vehicle={v}
              isSelected={selectedVehicle?.id === v.id}
              onSelect={(item) => {
                switchVehicle(item)
                toast.success(`Active vehicle switched to ${item.name}`)
              }}
              onEdit={(item) => setEditingVehicle(item)}
              onDelete={(item) => setDeletingVehicle(item)}
              onLogRide={(item) => setRideModalVehicle(item)}
            />
          ))}
        </div>
      )}

      {/* Add Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Register New Vehicle"
        maxWidth="max-w-2xl"
      >
        <VehicleForm
          onSubmit={handleCreateVehicle}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={actionLoading}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={Boolean(editingVehicle)}
        onClose={() => setEditingVehicle(null)}
        title={`Edit Vehicle – ${editingVehicle?.name}`}
        maxWidth="max-w-2xl"
      >
        {editingVehicle && (
          <VehicleForm
            initialData={editingVehicle}
            onSubmit={handleUpdateVehicle}
            onCancel={() => setEditingVehicle(null)}
            isLoading={actionLoading}
          />
        )}
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={Boolean(deletingVehicle)}
        onClose={() => setDeletingVehicle(null)}
        onConfirm={handleDeleteVehicle}
        title="Delete Vehicle"
        message={`Are you sure you want to delete "${deletingVehicle?.name}" (${deletingVehicle?.regNumber?.toUpperCase()})? This vehicle's independent profile will be permanently removed.`}
        confirmText="Delete Vehicle"
        isLoading={actionLoading}
      />

      <QuickRideModal
        isOpen={Boolean(rideModalVehicle)}
        onClose={() => setRideModalVehicle(null)}
        defaultVehicle={rideModalVehicle}
      />
    </div>
  )
}

export default Vehicles
