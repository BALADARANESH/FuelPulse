import dayjs from 'dayjs'

export const formatCurrency = (amount, includeDecimals = true) => {
  if (amount === undefined || amount === null || isNaN(amount)) return '₹0'
  const num = Number(amount)
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: includeDecimals ? 2 : 0,
    minimumFractionDigits: includeDecimals ? 2 : 0,
  }).format(num)
}

export const formatDistance = (km) => {
  if (km === undefined || km === null || isNaN(km)) return '0 km'
  return `${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(km)} km`
}

export const formatRegNumber = (reg) => {
  if (!reg) return ''
  return String(reg).trim().toUpperCase()
}

export const formatNumber = (num, decimals = 2) => {
  if (num === undefined || num === null || isNaN(num)) return '0'
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  }).format(num)
}

export const formatQuantity = (qty, fuelType = 'Petrol') => {
  if (qty === undefined || qty === null || isNaN(qty)) return '0'
  const unit = fuelType === 'CNG' ? 'kg' : fuelType === 'Electric' ? 'kWh' : 'L'
  return `${formatNumber(qty, 2)} ${unit}`
}

export const formatMileage = (mileage, fuelType = 'Petrol') => {
  if (mileage === undefined || mileage === null || isNaN(mileage) || mileage <= 0) return '—'
  if (fuelType === 'Electric') {
    return `${formatNumber(mileage, 1)} kWh/100km`
  }
  const unit = fuelType === 'CNG' ? 'km/kg' : 'km/L'
  return `${formatNumber(mileage, 2)} ${unit}`
}

export const formatDate = (date, format = 'DD MMM YYYY') => {
  if (!date) return '—'
  // Support Firestore timestamp or ISO string or Date
  const d = date?.toDate ? dayjs(date.toDate()) : dayjs(date)
  return d.isValid() ? d.format(format) : '—'
}

export const formatDateTime = (date) => {
  return formatDate(date, 'DD MMM YYYY, hh:mm A')
}

export const INDIAN_FUEL_BRANDS = [
  'Indian Oil (IOCL)',
  'Bharat Petroleum (BPCL)',
  'Hindustan Petroleum (HPCL)',
  'Nayara Energy',
  'Shell',
  'Reliance',
  'Jio-bp',
  'Other',
]

export const FUEL_TYPES = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid']

export const VEHICLE_TYPES = ['Motorcycle', 'Scooter', 'Car', 'Other']

export const SERVICE_CATEGORIES = [
  'Engine oil replacement',
  'Oil filter replacement',
  'Air filter cleaning/replacement',
  'Brake pad replacement',
  'Chain lubrication and adjustment',
  'Tyre replacement',
  'Coolant replacement',
  'General servicing',
  'Battery replacement',
  'Other',
]

export const TRIP_PURPOSES = ['Personal', 'Office', 'Business', 'Other']

export const PAYMENT_METHODS = ['UPI', 'Cash', 'Card', 'Other']
