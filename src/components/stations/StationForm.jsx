import { useState, useEffect } from 'react'
import { MapPin, Building, DollarSign, Star, AlertCircle } from 'lucide-react'
import { INDIAN_FUEL_BRANDS } from '../../lib/formatters'

const StationForm = ({
  initialData = null,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const [formData, setFormData] = useState({
    name: '',
    brand: 'Indian Oil (IOCL)',
    location: '',
    city: '',
    state: '',
    manualPrice: '',
    isFavorite: true,
  })

  const [error, setError] = useState('')

  useEffect(() => {
    if (initialData) {
      setFormData({
        name: initialData.name || '',
        brand: initialData.brand || 'Indian Oil (IOCL)',
        location: initialData.location || '',
        city: initialData.city || '',
        state: initialData.state || '',
        manualPrice: initialData.manualPrice ? String(initialData.manualPrice) : '',
        isFavorite: initialData.isFavorite !== undefined ? initialData.isFavorite : true,
      })
    }
  }, [initialData])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!formData.name.trim()) {
      setError('Please provide a station name.')
      return
    }

    try {
      await onSubmit({
        ...formData,
        manualPrice: formData.manualPrice ? parseFloat(formData.manualPrice) : null,
      })
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to save fuel station.')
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

      <div>
        <label className="label">Station Name / Bunk Name *</label>
        <input
          type="text"
          required
          name="name"
          value={formData.name}
          onChange={handleChange}
          placeholder="e.g. Indian Oil COCO, Ring Road"
          className="input-field"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Fuel Brand</label>
          <select
            name="brand"
            value={formData.brand}
            onChange={handleChange}
            className="input-field"
          >
            {INDIAN_FUEL_BRANDS.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Manual Fuel Price (₹ / L) (Optional)</label>
          <input
            type="number"
            step="0.01"
            name="manualPrice"
            value={formData.manualPrice}
            onChange={handleChange}
            placeholder="e.g. 102.50"
            className="input-field"
          />
        </div>
      </div>

      <div>
        <label className="label">Location / Address</label>
        <input
          type="text"
          name="location"
          value={formData.location}
          onChange={handleChange}
          placeholder="e.g. Near HSR Flyover, Outer Ring Road"
          className="input-field"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">City</label>
          <input
            type="text"
            name="city"
            value={formData.city}
            onChange={handleChange}
            placeholder="e.g. Bengaluru"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">State</label>
          <input
            type="text"
            name="state"
            value={formData.state}
            onChange={handleChange}
            placeholder="e.g. Karnataka"
            className="input-field"
          />
        </div>
      </div>

      <div className="p-3 bg-navy-900/60 rounded-xl border border-navy-700/60 flex items-center gap-2">
        <input
          type="checkbox"
          id="isFavorite"
          name="isFavorite"
          checked={formData.isFavorite}
          onChange={handleChange}
          className="rounded border-navy-700 text-electric-600 focus:ring-0"
        />
        <label htmlFor="isFavorite" className="text-xs text-slate-300 font-medium cursor-pointer">
          Save as Frequently Used / Favorite Station for quick 1-click refuel entry
        </label>
      </div>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-navy-700">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="btn-secondary"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary"
        >
          {isLoading ? 'Saving...' : initialData ? 'Update Station' : 'Add Station'}
        </button>
      </div>
    </form>
  )
}

export default StationForm
