import dayjs from 'dayjs'

const triggerDownload = (csvContent, filename) => {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const escapeCSV = (val) => {
  if (val === null || val === undefined) return '""'
  const str = String(val).replace(/"/g, '""')
  return `"${str}"`
}

export const exportFuelEntriesToCSV = (entries = [], vehicleName = 'Vehicle') => {
  if (!entries.length) return
  const headers = [
    'Date',
    'Station Name',
    'Brand',
    'Fuel Type',
    'Quantity',
    'Price Per Unit',
    'Amount Paid (INR)',
    'Odometer (km)',
    'Distance Ridden (km)',
    'Speedometer Prev',
    'Speedometer Curr',
    'Hit Reserve',
    'Before Reserve (km)',
    'After Reserve (km)',
    'Filling Type',
    'Payment Method',
    'Notes',
  ]

  const rows = entries.map((e) => {
    const dateStr = e.date?.toDate ? dayjs(e.date.toDate()).format('YYYY-MM-DD HH:mm') : e.date
    return [
      escapeCSV(dateStr),
      escapeCSV(e.stationName || ''),
      escapeCSV(e.brand || ''),
      escapeCSV(e.fuelType || ''),
      escapeCSV(e.quantity),
      escapeCSV(e.pricePerUnit),
      escapeCSV(e.amountPaid),
      escapeCSV(e.odometer),
      escapeCSV(e.distance || 0),
      escapeCSV(e.speedometerPrev || ''),
      escapeCSV(e.speedometerCurr || ''),
      escapeCSV(e.hitReserve ? 'Yes' : 'No'),
      escapeCSV(e.beforeReserveKm || 0),
      escapeCSV(e.afterReserveKm || 0),
      escapeCSV(e.fillingType),
      escapeCSV(e.paymentMethod || ''),
      escapeCSV(e.notes || ''),
    ].join(',')
  })

  const csv = [headers.join(','), ...rows].join('\r\n')
  const cleanVehicle = vehicleName.replace(/[^a-zA-Z0-9]/g, '_')
  triggerDownload(csv, `FuelPulse_${cleanVehicle}_Fuel_Entries_${dayjs().format('YYYY-MM-DD')}.csv`)
}

export const exportTripsToCSV = (trips = [], vehicleName = 'Vehicle') => {
  if (!trips.length) return
  const headers = [
    'Date',
    'Start Location',
    'Destination',
    'Start Odometer',
    'End Odometer',
    'Distance (km)',
    'Purpose',
    'Notes',
  ]

  const rows = trips.map((t) => {
    const dateStr = t.date?.toDate ? dayjs(t.date.toDate()).format('YYYY-MM-DD') : t.date
    return [
      escapeCSV(dateStr),
      escapeCSV(t.startLocation || ''),
      escapeCSV(t.destination || ''),
      escapeCSV(t.startOdometer),
      escapeCSV(t.endOdometer),
      escapeCSV(t.distance),
      escapeCSV(t.purpose || ''),
      escapeCSV(t.notes || ''),
    ].join(',')
  })

  const csv = [headers.join(','), ...rows].join('\r\n')
  const cleanVehicle = vehicleName.replace(/[^a-zA-Z0-9]/g, '_')
  triggerDownload(csv, `FuelPulse_${cleanVehicle}_Trips_${dayjs().format('YYYY-MM-DD')}.csv`)
}

export const exportServiceRecordsToCSV = (records = [], vehicleName = 'Vehicle') => {
  if (!records.length) return
  const headers = [
    'Service Date',
    'Service Type',
    'Odometer (km)',
    'Next Due Odometer',
    'Interval (km)',
    'Cost (INR)',
    'Workshop',
    'Notes',
  ]

  const rows = records.map((r) => {
    const dateStr = r.serviceDate?.toDate ? dayjs(r.serviceDate.toDate()).format('YYYY-MM-DD') : r.serviceDate
    return [
      escapeCSV(dateStr),
      escapeCSV(r.serviceType || ''),
      escapeCSV(r.odometer),
      escapeCSV(r.nextServiceOdometer),
      escapeCSV(r.serviceIntervalKm),
      escapeCSV(r.cost),
      escapeCSV(r.workshop || ''),
      escapeCSV(r.notes || ''),
    ].join(',')
  })

  const csv = [headers.join(','), ...rows].join('\r\n')
  const cleanVehicle = vehicleName.replace(/[^a-zA-Z0-9]/g, '_')
  triggerDownload(csv, `FuelPulse_${cleanVehicle}_Service_Records_${dayjs().format('YYYY-MM-DD')}.csv`)
}
