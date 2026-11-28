import { useState, useEffect } from 'react'
import { Car, Fuel, Calendar, Gauge, Image, AlertCircle, Check } from 'lucide-react'
import { VEHICLE_TYPES, FUEL_TYPES } from '../../lib/formatters'
import { uploadFile } from '../../lib/storage'
import { useAuth } from '../../context/AuthContext'
import toast from 'react-hot-toast'

const VehicleForm = ({ initialData = null, onSubmit, onCancel, isLoading = false }) => {
  const { user } = useAuth()
  const [formData, setFormData] = useState({
    name: '',
    regNumber: '',
    type: 'Car',
    brand: '',
    model: '',
    year: new Date().getFullYear(),
    fuelType: 'Petrol',
    tankCapacity: '',
    currentOdometer: '',
    initialOdometer: '',
    purchaseDate: '',
    serviceIntervalKm: '3000',
    lastServiceOdometer: '',
    imageURL: '',
  })

  const [imageFile, setImageFile] = useState(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (initialData) {
      setFormData({
        name: initialData.name || '',
        regNumber: initialData.regNumber || '',
        type: initialData.type || 'Car',
        brand: initialData.brand || '',
        model: initialData.model || '',
        year: initialData.year || new Date().getFullYear(),
        fuelType: initialData.fuelType || 'Petrol',
        tankCapacity: initialData.tankCapacity || '',
        currentOdometer: initialData.currentOdometer || '',
        initialOdometer: initialData.initialOdometer || '',
        purchaseDate: initialData.purchaseDate || '',
        serviceIntervalKm: initialData.serviceIntervalKm || '3000',
        lastServiceOdometer: initialData.lastServiceOdometer || '',
        imageURL: initialData.imageURL || '',
      })
    }
  }, [initialData])

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'regNumber' ? value.toUpperCase() : value,
    }))
  }

  const handleImageChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setImageFile(e.target.files[0])
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!formData.name.trim() || !formData.regNumber.trim()) {
      setError('Please provide vehicle name and registration number.')
      return
    }

    try {
      let finalImageUrl = formData.imageURL
      if (imageFile && user) {
        setUploadingImage(true)
        const uploaded = await uploadFile(user.uid, 'vehicles', imageFile)
        if (uploaded) finalImageUrl = uploaded
        setUploadingImage(false)
      }

      await onSubmit({
        ...formData,
        regNumber: (formData.regNumber || '').trim().toUpperCase(),
        tankCapacity: Number(formData.tankCapacity) || 0,
        currentOdometer: Number(formData.currentOdometer) || Number(formData.initialOdometer) || 0,
        initialOdometer: Number(formData.initialOdometer) || 0,
        serviceIntervalKm: Number(formData.serviceIntervalKm) || 3000,
        lastServiceOdometer: Number(formData.lastServiceOdometer) || Number(formData.initialOdometer) || 0,
        year: Number(formData.year) || new Date().getFullYear(),
        imageURL: finalImageUrl,
      })
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to save vehicle details.')
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Basic Identity */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Vehicle Nickname *</label>
          <input
            type="text"
            required
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="e.g. Royal Enfield Hunter 350"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Registration Number *</label>
          <input
            type="text"
            required
            name="regNumber"
            value={formData.regNumber}
            onChange={handleChange}
            placeholder="e.g. DL 01 AB 1234"
            className="input-field uppercase"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="label">Vehicle Type</label>
          <select
            name="type"
            value={formData.type}
            onChange={handleChange}
            className="input-field"
          >
            {VEHICLE_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Fuel Type</label>
          <select
            name="fuelType"
            value={formData.fuelType}
            onChange={handleChange}
            className="input-field"
          >
            {FUEL_TYPES.map((f) => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">
            Tank Capacity {formData.fuelType === 'CNG' ? '(kg)' : formData.fuelType === 'Electric' ? '(kWh)' : '(L)'}
          </label>
          <input
            type="number"
            step="0.1"
            name="tankCapacity"
            value={formData.tankCapacity}
            onChange={handleChange}
            placeholder="e.g. 13"
            className="input-field"
          />
        </div>
      </div>

      {/* Brand & Model */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="label">Brand</label>
          <input
            type="text"
            name="brand"
            value={formData.brand}
            onChange={handleChange}
            placeholder="e.g. Royal Enfield / Tata"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Model</label>
          <input
            type="text"
            name="model"
            value={formData.model}
            onChange={handleChange}
            placeholder="e.g. Hunter 350 / Nexon"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Mfg Year</label>
          <input
            type="number"
            name="year"
            value={formData.year}
            onChange={handleChange}
            placeholder="2023"
            className="input-field"
          />
        </div>
      </div>

      {/* Odometers & Dates */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="label">Initial Odometer (km)</label>
          <input
            type="number"
            name="initialOdometer"
            value={formData.initialOdometer}
            onChange={handleChange}
            placeholder="e.g. 0"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Current Odometer (km)</label>
          <input
            type="number"
            name="currentOdometer"
            value={formData.currentOdometer}
            onChange={handleChange}
            placeholder="e.g. 4500"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Purchase Date</label>
          <input
            type="date"
            name="purchaseDate"
            value={formData.purchaseDate}
            onChange={handleChange}
            className="input-field"
          />
        </div>
      </div>

      {/* Service Settings */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Service Interval (km)</label>
          <input
            type="number"
            name="serviceIntervalKm"
            value={formData.serviceIntervalKm}
            onChange={handleChange}
            placeholder="3000"
            className="input-field"
          />
          <p className="text-[11px] text-slate-500 mt-1">Recommended service check every X km.</p>
        </div>

        <div>
          <label className="label">Last Service Odometer (km)</label>
          <input
            type="number"
            name="lastServiceOdometer"
            value={formData.lastServiceOdometer}
            onChange={handleChange}
            placeholder="e.g. 1000"
            className="input-field"
          />
        </div>
      </div>

      {/* Image Upload */}
      <div>
        <label className="label">Vehicle Photo (Optional)</label>
        <div className="flex items-center gap-3">
          <input
            type="file"
            accept="image/*"
            onChange={handleImageChange}
            className="text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-navy-800 file:text-electric-400 hover:file:bg-navy-700 cursor-pointer"
          />
          {formData.imageURL && (
            <img
              src={formData.imageURL}
              alt="Preview"
              className="w-10 h-10 object-cover rounded-xl border border-navy-700"
            />
          )}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-navy-700">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading || uploadingImage}
            className="btn-secondary"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isLoading || uploadingImage}
          className="btn-primary"
        >
          {isLoading || uploadingImage ? 'Saving...' : initialData ? 'Update Vehicle' : 'Add Vehicle'}
        </button>
      </div>
    </form>
  )
}

export default VehicleForm
