import { useState, useEffect } from 'react'
import dayjs from 'dayjs'
import { Wrench, Calendar, Gauge, DollarSign, Upload, AlertCircle } from 'lucide-react'
import { SERVICE_CATEGORIES } from '../../lib/formatters'
import { uploadFile } from '../../lib/storage'
import { useAuth } from '../../context/AuthContext'

const ServiceForm = ({
  vehicles = [],
  selectedVehicle = null,
  initialData = null,
  onSubmit,
  onCancel,
  isLoading = false,
}) => {
  const { user } = useAuth()
  const [vehicleId, setVehicleId] = useState(
    initialData?.vehicleId || selectedVehicle?.id || (vehicles[0]?.id || '')
  )

  const activeVehicle = vehicles.find((v) => v.id === vehicleId) || selectedVehicle

  const [serviceDate, setServiceDate] = useState(
    initialData?.serviceDate
      ? dayjs(initialData.serviceDate?.toDate ? initialData.serviceDate.toDate() : initialData.serviceDate).format('YYYY-MM-DD')
      : dayjs().format('YYYY-MM-DD')
  )
  const [serviceType, setServiceType] = useState(initialData?.serviceType || 'General servicing')
  const [odometer, setOdometer] = useState(
    initialData?.odometer ? String(initialData.odometer) : String(activeVehicle?.currentOdometer || '')
  )
  const [serviceIntervalKm, setServiceIntervalKm] = useState(
    initialData?.serviceIntervalKm ? String(initialData.serviceIntervalKm) : String(activeVehicle?.serviceIntervalKm || '3000')
  )
  const [nextServiceOdometer, setNextServiceOdometer] = useState(
    initialData?.nextServiceOdometer ? String(initialData.nextServiceOdometer) : ''
  )
  const [cost, setCost] = useState(initialData?.cost ? String(initialData.cost) : '')
  const [workshop, setWorkshop] = useState(initialData?.workshop || '')
  const [notes, setNotes] = useState(initialData?.notes || '')
  const [invoiceFile, setInvoiceFile] = useState(null)
  const [invoiceURL, setInvoiceURL] = useState(initialData?.invoiceURL || '')

  const [uploadingInvoice, setUploadingInvoice] = useState(false)
  const [error, setError] = useState('')

  // Auto-calculate next service odometer
  useEffect(() => {
    const o = parseFloat(odometer) || 0
    const interval = parseFloat(serviceIntervalKm) || 3000
    if (o > 0 && !initialData) {
      setNextServiceOdometer(String(o + interval))
    }
  }, [odometer, serviceIntervalKm, initialData])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!vehicleId) {
      setError('Please select a vehicle.')
      return
    }

    const o = parseFloat(odometer)
    const nextO = parseFloat(nextServiceOdometer)
    const interval = parseFloat(serviceIntervalKm)

    if (isNaN(o) || o < 0) {
      setError('Please provide a valid odometer reading at service.')
      return
    }

    try {
      let finalInvoiceUrl = invoiceURL
      if (invoiceFile && user) {
        setUploadingInvoice(true)
        const uploaded = await uploadFile(user.uid, 'invoices', invoiceFile)
        if (uploaded) finalInvoiceUrl = uploaded
        setUploadingInvoice(false)
      }

      await onSubmit({
        vehicleId,
        serviceDate: new Date(serviceDate).toISOString(),
        serviceType,
        odometer: o,
        serviceIntervalKm: interval || 3000,
        nextServiceOdometer: nextO || (o + (interval || 3000)),
        cost: parseFloat(cost) || 0,
        workshop,
        notes,
        invoiceURL: finalInvoiceUrl,
      })
    } catch (err) {
      console.error(err)
      setError(err.message || 'Failed to save service record.')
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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Vehicle *</label>
          <select
            value={vehicleId}
            onChange={(e) => setVehicleId(e.target.value)}
            className="input-field"
            required
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name} ({v.regNumber?.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Service Date *</label>
          <input
            type="date"
            required
            value={serviceDate}
            onChange={(e) => setServiceDate(e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Service Type *</label>
          <select
            value={serviceType}
            onChange={(e) => setServiceType(e.target.value)}
            className="input-field"
          >
            {SERVICE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Workshop / Service Centre</label>
          <input
            type="text"
            value={workshop}
            onChange={(e) => setWorkshop(e.target.value)}
            placeholder="e.g. Authorized Service Center / Bosch"
            className="input-field"
          />
        </div>
      </div>

      {/* Odometer & Schedules */}
      <div className="p-3 bg-navy-900/60 rounded-xl border border-navy-700/60">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="label">Odometer at Service (km) *</label>
            <input
              type="number"
              required
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              placeholder="e.g. 5000"
              className="input-field font-mono"
            />
          </div>

          <div>
            <label className="label">Service Interval (km)</label>
            <input
              type="number"
              value={serviceIntervalKm}
              onChange={(e) => setServiceIntervalKm(e.target.value)}
              placeholder="3000"
              className="input-field"
            />
          </div>

          <div>
            <label className="label">Next Service Due Odometer (km)</label>
            <input
              type="number"
              value={nextServiceOdometer}
              onChange={(e) => setNextServiceOdometer(e.target.value)}
              placeholder="e.g. 8000"
              className="input-field font-mono font-bold text-electric-400"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="label">Service Cost (₹)</label>
          <input
            type="number"
            step="0.01"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            placeholder="e.g. 1850"
            className="input-field"
          />
        </div>

        <div>
          <label className="label">Invoice / Bill Photo</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => e.target.files?.[0] && setInvoiceFile(e.target.files[0])}
            className="text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-navy-800 file:text-electric-400 hover:file:bg-navy-700 cursor-pointer"
          />
        </div>
      </div>

      <div>
        <label className="label">Notes / Parts Replaced</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Motul 10W40 synthetic oil, genuine oil filter replaced"
          className="input-field"
        />
      </div>

      <div className="flex items-center justify-end gap-3 pt-4 border-t border-navy-700">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading || uploadingInvoice}
            className="btn-secondary"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isLoading || uploadingInvoice}
          className="btn-primary"
        >
          {isLoading || uploadingInvoice ? 'Saving...' : initialData ? 'Update Service Record' : 'Record Service'}
        </button>
      </div>
    </form>
  )
}

export default ServiceForm
