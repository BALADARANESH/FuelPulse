import { useState, useEffect } from 'react'
import { MapPin, Plus, Star, Filter } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import {
  subscribeFuelStations, subscribeFuelEntries, addFuelStation, updateFuelStation, deleteFuelStation
} from '../lib/firestore'
import StationList from '../components/stations/StationList'
import StationForm from '../components/stations/StationForm'
import Modal from '../components/ui/Modal'
import ConfirmDialog from '../components/ui/ConfirmDialog'
import LoadingSpinner from '../components/ui/LoadingSpinner'
import toast from 'react-hot-toast'

const FuelStations = () => {
  const { user } = useAuth()

  const [stations, setStations] = useState([])
  const [fuelEntries, setFuelEntries] = useState([])
  const [loading, setLoading] = useState(true)

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingStation, setEditingStation] = useState(null)
  const [deletingStation, setDeletingStation] = useState(null)
  const [actionLoading, setActionLoading] = useState(false)

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsubStations = subscribeFuelStations(user.uid, (list) => {
      setStations(list)
      setLoading(false)
    })
    const unsubEntries = subscribeFuelEntries(user.uid, null, (list) => setFuelEntries(list))

    return () => {
      unsubStations()
      unsubEntries()
    }
  }, [user])

  const handleCreateStation = async (data) => {
    if (!user) return
    setActionLoading(true)
    try {
      await addFuelStation(user.uid, data)
      toast.success('Fuel station added!')
      setIsAddModalOpen(false)
    } catch (err) {
      console.error(err)
      toast.error('Failed to add station.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateStation = async (data) => {
    if (!user || !editingStation) return
    setActionLoading(true)
    try {
      await updateFuelStation(user.uid, editingStation.id, data)
      toast.success('Station updated!')
      setEditingStation(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to update station.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteStation = async () => {
    if (!user || !deletingStation) return
    setActionLoading(true)
    try {
      await deleteFuelStation(user.uid, deletingStation.id)
      toast.success('Station removed.')
      setDeletingStation(null)
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete station.')
    } finally {
      setActionLoading(false)
    }
  }

  const handleToggleFavorite = async (station) => {
    if (!user) return
    try {
      await updateFuelStation(user.uid, station.id, { isFavorite: !station.isFavorite })
      toast.success(station.isFavorite ? 'Removed from favorites' : 'Marked as favorite!')
    } catch (err) {
      console.error(err)
      toast.error('Could not update favorite.')
    }
  }

  if (loading) {
    return <LoadingSpinner text="Loading fuel station network..." />
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Fuel Stations</h1>
          <p className="text-xs text-slate-400 mt-1">
            Save regular petrol bunks across Indian Oil, Bharat Petroleum, Shell, Nayara, HPCL & Reliance.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="btn-primary"
        >
          <Plus className="w-4 h-4" />
          <span>Add Petrol Bunk</span>
        </button>
      </div>

      {/* Stations List */}
      <StationList
        stations={stations}
        fuelEntries={fuelEntries}
        onEdit={(st) => setEditingStation(st)}
        onDelete={(st) => setDeletingStation(st)}
        onToggleFavorite={handleToggleFavorite}
        onAddFirst={() => setIsAddModalOpen(true)}
      />

      {/* Add Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Fuel Station"
        maxWidth="max-w-xl"
      >
        <StationForm
          onSubmit={handleCreateStation}
          onCancel={() => setIsAddModalOpen(false)}
          isLoading={actionLoading}
        />
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={Boolean(editingStation)}
        onClose={() => setEditingStation(null)}
        title={`Edit Station – ${editingStation?.name}`}
        maxWidth="max-w-xl"
      >
        {editingStation && (
          <StationForm
            initialData={editingStation}
            onSubmit={handleUpdateStation}
            onCancel={() => setEditingStation(null)}
            isLoading={actionLoading}
          />
        )}
      </Modal>

      {/* Confirm Delete */}
      <ConfirmDialog
        isOpen={Boolean(deletingStation)}
        onClose={() => setDeletingStation(null)}
        onConfirm={handleDeleteStation}
        title="Delete Fuel Station"
        message={`Are you sure you want to remove "${deletingStation?.name}" from your saved bunks?`}
        confirmText="Delete Station"
        isLoading={actionLoading}
      />
    </div>
  )
}

export default FuelStations
