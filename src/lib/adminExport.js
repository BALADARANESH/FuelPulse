import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import 'jspdf-autotable'
import dayjs from 'dayjs'
import { calculateMileageMetrics } from './mileageEngine'
import { generateStatementPDF } from './pdfGenerator'

const safeStr = (val, fallback = '—') => {
  if (val === null || val === undefined || val === '') return fallback
  if (typeof val?.toDate === 'function') return dayjs(val.toDate()).format('YYYY-MM-DD HH:mm:ss')
  if (typeof val === 'object' && 'seconds' in val) {
    return dayjs(val.seconds * 1000).format('YYYY-MM-DD HH:mm:ss')
  }
  if (typeof val === 'object') return JSON.stringify(val)
  return String(val)
}

const safeDate = (val) => {
  if (!val) return '—'
  if (typeof val?.toDate === 'function') return dayjs(val.toDate()).format('YYYY-MM-DD HH:mm')
  if (typeof val === 'object' && 'seconds' in val) {
    return dayjs(val.seconds * 1000).format('YYYY-MM-DD HH:mm')
  }
  const d = dayjs(val)
  return d.isValid() ? d.format('YYYY-MM-DD HH:mm') : String(val)
}

const cleanFilename = (str) => String(str || 'export').replace(/[^a-zA-Z0-9_-]/g, '_')

const appendSheet = (wb, name, rows) => {
  const safeName = String(name).slice(0, 31)
  const data = rows.length ? rows : [{ Status: 'No records present' }]
  const ws = XLSX.utils.json_to_sheet(data)
  XLSX.utils.book_append_sheet(wb, ws, safeName)
}

export const computeVehicleAToZ = (vehicle, folder) => {
  const vEntries = (folder.fuelEntries || []).filter((e) => e.vehicleId === vehicle.id)
  const vTrips = (folder.trips || []).filter((t) => t.vehicleId === vehicle.id)
  const vServices = (folder.serviceRecords || []).filter((s) => s.vehicleId === vehicle.id)
  const metrics = calculateMileageMetrics(vEntries, vehicle)

  const tripDistance = vTrips.reduce((sum, t) => sum + (Number(t.distance) || 0), 0)
  const totalDistance = Math.max(metrics.totalDistance || 0, tripDistance)
  const totalServiceSpend = vServices.reduce((sum, s) => sum + (Number(s.cost) || 0), 0)
  const currentOdo = Number(vehicle.currentOdometer || vehicle.initialOdometer || 0)
  const lastServiceOdo = Number(vehicle.lastServiceOdometer || vehicle.initialOdometer || 0)
  const serviceInterval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceDueOdo = lastServiceOdo + serviceInterval
  const remainingServiceKm = nextServiceDueOdo - currentOdo

  return {
    vEntries,
    vTrips,
    vServices,
    stats: {
      totalDistance,
      totalExpense: Number(metrics.totalExpense || 0),
      totalFuelConsumed: Number(metrics.totalFuelConsumed || 0),
      overallAverage: Number(metrics.overallAverage || 0),
      costPerKm: Number(metrics.costPerKm || 0),
      totalServiceSpend,
      currentOdo,
      lastServiceOdo,
      serviceInterval,
      nextServiceDueOdo,
      remainingServiceKm,
    },
  }
}

const buildVehicleRow = (vehicle, folder) => {
  const { vEntries, vTrips, vServices, stats } = computeVehicleAToZ(vehicle, folder)
  return {
    Owner_Username: folder.username,
    Owner_Email: folder.email,
    Vehicle_ID: vehicle.id,
    Vehicle_Name: vehicle.name || '—',
    Registration_No: (vehicle.regNumber || '—').toUpperCase(),
    Vehicle_Type: vehicle.type || 'Car',
    Brand: vehicle.brand || '—',
    Model: vehicle.model || '—',
    Year: vehicle.year || '—',
    Fuel_Type: vehicle.fuelType || 'Petrol',
    Tank_Capacity_L: Number(vehicle.tankCapacity || 0),
    Initial_Odometer_km: Number(vehicle.initialOdometer || 0),
    Current_Odometer_km: stats.currentOdo,
    Last_Service_Odo_km: stats.lastServiceOdo,
    Service_Interval_km: stats.serviceInterval,
    Next_Service_Due_km: stats.nextServiceDueOdo,
    Remaining_To_Service_km: stats.remainingServiceKm,
    Fuel_Refills_Count: vEntries.length,
    Trips_Count: vTrips.length,
    Service_Records_Count: vServices.length,
    Total_Distance_km: Number(stats.totalDistance.toFixed(2)),
    Total_Fuel_Consumed: Number(stats.totalFuelConsumed.toFixed(2)),
    Total_Fuel_Spend_INR: Number(stats.totalExpense.toFixed(2)),
    Average_Mileage_km_L: Number(stats.overallAverage.toFixed(2)),
    Cost_Per_Km_INR: Number(stats.costPerKm.toFixed(2)),
    Total_Service_Spend_INR: Number(stats.totalServiceSpend.toFixed(2)),
    Created_At: safeDate(vehicle.createdAt),
    Updated_At: safeDate(vehicle.updatedAt),
  }
}

const buildFuelRow = (entry, folder) => {
  const veh = (folder.vehicles || []).find((v) => v.id === entry.vehicleId)
  return {
    Owner_Username: folder.username,
    Owner_Email: folder.email,
    Vehicle_Name: veh?.name || entry.vehicleId || '—',
    Registration_No: (veh?.regNumber || '—').toUpperCase(),
    Entry_ID: entry.id,
    Date: safeDate(entry.date),
    Entry_Mode: entry.entryMode === 'no_refuel' ? 'Ride Without Refuel' : 'Fuel Refill',
    Station_Name: entry.stationName || '—',
    Brand: entry.brand || '—',
    Fuel_Type: entry.fuelType || veh?.fuelType || '—',
    Quantity_L_or_kWh: Number(entry.quantity || 0),
    Price_Per_Unit: Number(entry.pricePerUnit || 0),
    Amount_Paid_INR: Number(entry.amountPaid || 0),
    Odometer_km: Number(entry.odometer || 0),
    Trip_Distance_km: Number(entry.distance || 0),
    Speedometer_Prev: Number(entry.speedometerPrev || 0),
    Speedometer_Curr: Number(entry.speedometerCurr || 0),
    Hit_Reserve: entry.hitReserve ? 'Yes' : 'No',
    Before_Reserve_km: Number(entry.beforeReserveKm || 0),
    After_Reserve_km: Number(entry.afterReserveKm || 0),
    Filling_Type: entry.fillingType || 'full',
    Payment_Method: entry.paymentMethod || '—',
    Notes: entry.notes || '',
  }
}

const buildTripRow = (trip, folder) => {
  const veh = (folder.vehicles || []).find((v) => v.id === trip.vehicleId)
  return {
    Owner_Username: folder.username,
    Owner_Email: folder.email,
    Vehicle_Name: veh?.name || trip.vehicleId || '—',
    Registration_No: (veh?.regNumber || '—').toUpperCase(),
    Trip_ID: trip.id,
    Date: safeDate(trip.date),
    Start_Location: trip.startLocation || '—',
    Destination: trip.destination || '—',
    Start_Odometer_km: Number(trip.startOdometer || 0),
    End_Odometer_km: Number(trip.endOdometer || 0),
    Distance_km: Number(trip.distance || 0),
    Purpose: trip.purpose || 'Personal',
    Notes: trip.notes || '',
  }
}

const buildServiceRow = (srv, folder) => {
  const veh = (folder.vehicles || []).find((v) => v.id === srv.vehicleId)
  return {
    Owner_Username: folder.username,
    Owner_Email: folder.email,
    Vehicle_Name: veh?.name || srv.vehicleId || '—',
    Registration_No: (veh?.regNumber || '—').toUpperCase(),
    Record_ID: srv.id,
    Service_Date: safeDate(srv.serviceDate),
    Service_Type: srv.serviceType || 'General Service',
    Workshop: srv.workshop || '—',
    Odometer_km: Number(srv.odometer || 0),
    Service_Interval_km: Number(srv.serviceIntervalKm || 3000),
    Next_Service_Due_km: Number(srv.nextServiceOdometer || 0),
    Cost_INR: Number(srv.cost || 0),
    Notes: srv.notes || '',
  }
}

/* ==================== ALL DATABASE A-TO-Z EXCEL EXPORT ==================== */
export const exportAllDatabaseToExcel = (dbData) => {
  const wb = XLSX.utils.book_new()
  const folders = dbData?.userFolders || []

  const userRows = folders.map((f) => ({
    UID: f.uid,
    Username: f.username,
    Display_Name: f.displayName,
    Email: f.email,
    Data_Source: f.source,
    App_Opens: Number(f.appOpens || 0),
    Details_Added: Number(f.detailsAdded || 0),
    Details_Deleted: Number(f.detailsDeleted || 0),
    OTA_Updates_Count: Number(f.otaUpdateCount || 0),
    Last_OTA_Update: safeDate(f.lastOtaUpdateAt),
    App_Version: f.lastAppVersion || '—',
    Vehicles_Count: f.vehicles?.length || 0,
    Fuel_Entries_Count: f.fuelEntries?.length || 0,
    Trips_Count: f.trips?.length || 0,
    Service_Records_Count: f.serviceRecords?.length || 0,
    Fuel_Stations_Count: f.fuelStations?.length || 0,
    Total_Fuel_Spend_INR: (f.fuelEntries || []).reduce((s, e) => s + (Number(e.amountPaid) || 0), 0),
    Total_Service_Spend_INR: (f.serviceRecords || []).reduce((s, r) => s + (Number(r.cost) || 0), 0),
    Reminder_Threshold_km: f.preferences?.reminderKm ?? 500,
    Alert_Email: f.preferences?.alertEmail || f.email,
    Last_Active: safeDate(f.lastActiveAt),
    Created_At: safeDate(f.createdAt),
  }))

  const vehicleRows = folders.flatMap((f) => (f.vehicles || []).map((v) => buildVehicleRow(v, f)))
  const fuelRows = folders.flatMap((f) => (f.fuelEntries || []).map((e) => buildFuelRow(e, f)))
  const tripRows = folders.flatMap((f) => (f.trips || []).map((t) => buildTripRow(t, f)))
  const serviceRows = folders.flatMap((f) => (f.serviceRecords || []).map((s) => buildServiceRow(s, f)))
  const stationRows = folders.flatMap((f) =>
    (f.fuelStations || []).map((st) => ({
      Owner_Username: f.username,
      Owner_Email: f.email,
      Station_ID: st.id,
      Station_Name: st.name || '—',
      Brand: st.brand || '—',
      Location: st.location || '—',
      City: st.city || '—',
      State: st.state || '—',
      Price_INR: Number(st.manualPrice || 0),
      Favorite: st.isFavorite ? 'Yes' : 'No',
    }))
  )

  const otaRows = (dbData?.otaSummary?.events || []).map((o) => ({
    Event_ID: o.id,
    User_Email: o.userEmail || 'anonymous',
    Display_Name: o.displayName || 'Rider',
    Trigger: o.trigger || 'auto-sw',
    From_Version: o.fromVersion || '—',
    To_Version: o.toVersion || '—',
    Duration_ms: Number(o.durationMs || 0),
    Applied_At: safeDate(o.appliedAt || o.createdAt),
  }))

  const activityRows = folders.flatMap((f) =>
    (f.activityLogs || []).map((a) => ({
      Owner_Username: f.username,
      Owner_Email: f.email,
      Event_Type: a.eventType,
      Collection: a.collection,
      Summary: a.summary,
      Item_ID: a.itemId || '—',
      Timestamp: safeDate(a.timestampIso || a.createdAt),
    }))
  )

  appendSheet(wb, '1_Users_Usage_Summary', userRows)
  appendSheet(wb, '2_All_Vehicles_AtoZ', vehicleRows)
  appendSheet(wb, '3_All_Fuel_Entries', fuelRows)
  appendSheet(wb, '4_All_Trips', tripRows)
  appendSheet(wb, '5_All_Service_Records', serviceRows)
  appendSheet(wb, '6_All_Fuel_Stations', stationRows)
  appendSheet(wb, '7_OTA_Updates_Log', otaRows)
  appendSheet(wb, '8_Activity_Audit_Log', activityRows)

  XLSX.writeFile(wb, `FuelPulse_Admin_Complete_Database_${dayjs().format('YYYY-MM-DD')}.xlsx`)
}

/* ==================== ALL DATABASE COLORFUL PDF EXPORT ==================== */
export const exportAllDatabaseToPDF = (dbData) => {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 12
  const contentWidth = pageWidth - margin * 2
  const summary = dbData?.summary || {}
  const ota = dbData?.otaSummary || {}
  const folders = dbData?.userFolders || []

  doc.setFillColor(36, 99, 148)
  doc.rect(0, 0, pageWidth, 28, 'F')
  doc.setFillColor(224, 127, 91)
  doc.rect(0, 27, pageWidth, 2, 'F')

  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text('FuelPulse Admin Database Report', margin, 13)
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.text('Complete Multi-User A-to-Z Fleet, Telemetry & OTA Report', margin, 20)
  doc.text(`Generated: ${dayjs().format('DD MMM YYYY, hh:mm A')}`, pageWidth - margin, 20, { align: 'right' })

  let y = 35
  const kpis = [
    ['Users', String(summary.totalUsers || 0)],
    ['App Opens', String(summary.totalAppOpens || 0)],
    ['Added / Del', `${summary.totalDetailsAdded || 0} / ${summary.totalDetailsDeleted || 0}`],
    ['Vehicles / Fuel', `${summary.totalVehicles || 0} / ${summary.totalFuelEntries || 0}`],
    ['OTA Updates', String(ota.otaUpdateCount || 0)],
  ]
  const boxW = (contentWidth - 8) / 5
  kpis.forEach(([label, val], idx) => {
    const x = margin + idx * (boxW + 2)
    doc.setFillColor(240, 248, 255)
    doc.setDrawColor(97, 157, 198)
    doc.roundedRect(x, y, boxW, 13, 1.5, 1.5, 'FD')
    doc.setFontSize(6.5)
    doc.setTextColor(72, 107, 138)
    doc.text(label.toUpperCase(), x + 2, y + 4.5)
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(30, 41, 59)
    doc.text(val, x + 2, y + 10.2)
  })
  y += 18

  doc.setFontSize(9.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(36, 99, 148)
  doc.text('REGISTERED USERS & USAGE TELEMETRY', margin, y)
  y += 3

  doc.autoTable({
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Username', 'Email', 'Opens', 'Added', 'Deleted', 'Vehicles', 'Fuel Logs', 'OTA']],
    body: folders.map((f) => [
      f.username,
      f.email,
      String(f.appOpens || 0),
      String(f.detailsAdded || 0),
      String(f.detailsDeleted || 0),
      String(f.vehicles?.length || 0),
      String(f.fuelEntries?.length || 0),
      String(f.otaUpdateCount || 0),
    ]),
    theme: 'grid',
    headStyles: { fillColor: [36, 99, 148], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7 },
    alternateRowStyles: { fillColor: [240, 248, 255] },
  })

  y = doc.lastAutoTable.finalY + 8
  if (y + 30 > pageHeight) {
    doc.addPage()
    y = 18
  }

  const allVehicles = folders.flatMap((f) => (f.vehicles || []).map((v) => buildVehicleRow(v, f)))
  doc.setFontSize(9.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(224, 127, 91)
  doc.text(`ALL VEHICLES A-TO-Z (${allVehicles.length})`, margin, y)
  y += 3

  doc.autoTable({
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Owner', 'Vehicle', 'Reg No', 'Fuel', 'Odo (km)', 'Next Srv', 'Refills', 'Fuel Spend']],
    body: allVehicles.map((v) => [
      v.Owner_Username,
      v.Vehicle_Name,
      v.Registration_No,
      v.Fuel_Type,
      String(v.Current_Odometer_km),
      `${v.Next_Service_Due_km} km`,
      String(v.Fuel_Refills_Count),
      `Rs. ${v.Total_Fuel_Spend_INR}`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [224, 127, 91], textColor: 255, fontSize: 7.5 },
    bodyStyles: { fontSize: 7 },
    alternateRowStyles: { fillColor: [255, 245, 240] },
  })

  if ((ota.events || []).length > 0) {
    y = doc.lastAutoTable.finalY + 8
    if (y + 30 > pageHeight) {
      doc.addPage()
      y = 18
    }
    doc.setFontSize(9.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(13, 148, 136)
    doc.text(`OTA UPDATES TIMING LOG (${ota.events.length})`, margin, y)
    y += 3
    doc.autoTable({
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Applied At', 'User', 'Trigger', 'From -> To', 'Duration']],
      body: ota.events.slice(0, 40).map((e) => [
        safeDate(e.appliedAt || e.createdAt),
        e.userEmail || 'anonymous',
        e.trigger || 'auto-sw',
        `${e.fromVersion || 'init'} -> ${e.toVersion || 'latest'}`,
        e.durationMs ? `${e.durationMs} ms` : 'Instant',
      ]),
      theme: 'grid',
      headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7 },
      alternateRowStyles: { fillColor: [240, 253, 250] },
    })
  }

  doc.save(`FuelPulse_Admin_Complete_Report_${dayjs().format('YYYY-MM-DD')}.pdf`)
}

/* ==================== USER FOLDER EXCEL & PDF EXPORT ==================== */
export const exportUserFolderToExcel = (folder) => {
  if (!folder) return
  const wb = XLSX.utils.book_new()

  appendSheet(wb, '1_User_Profile_Stats', [
    {
      UID: folder.uid,
      Username: folder.username,
      Email: folder.email,
      Source: folder.source,
      App_Opens: Number(folder.appOpens || 0),
      Details_Added: Number(folder.detailsAdded || 0),
      Details_Deleted: Number(folder.detailsDeleted || 0),
      OTA_Count: Number(folder.otaUpdateCount || 0),
      Last_OTA: safeDate(folder.lastOtaUpdateAt),
      Last_Active: safeDate(folder.lastActiveAt),
      Preferences_JSON: safeStr(folder.preferences, '{}'),
    },
  ])
  appendSheet(wb, '2_Vehicles_AtoZ', (folder.vehicles || []).map((v) => buildVehicleRow(v, folder)))
  appendSheet(wb, '3_Fuel_Entries', (folder.fuelEntries || []).map((e) => buildFuelRow(e, folder)))
  appendSheet(wb, '4_Trips', (folder.trips || []).map((t) => buildTripRow(t, folder)))
  appendSheet(wb, '5_Service_Records', (folder.serviceRecords || []).map((s) => buildServiceRow(s, folder)))
  appendSheet(
    wb,
    '6_Fuel_Stations',
    (folder.fuelStations || []).map((st) => ({
      Station_ID: st.id,
      Name: st.name,
      Brand: st.brand,
      Location: st.location,
      City: st.city,
      State: st.state,
      Price_INR: st.manualPrice,
      Favorite: st.isFavorite ? 'Yes' : 'No',
    }))
  )
  appendSheet(
    wb,
    '7_Activity_Log',
    (folder.activityLogs || []).map((a) => ({
      Event: a.eventType,
      Collection: a.collection,
      Summary: a.summary,
      Timestamp: safeDate(a.timestampIso || a.createdAt),
    }))
  )

  XLSX.writeFile(wb, `FuelPulse_${cleanFilename(folder.username)}_Complete_Folder_${dayjs().format('YYYY-MM-DD')}.xlsx`)
}

export const exportUserFolderToPDF = (folder) => {
  if (!folder) return
  const metrics = calculateMileageMetrics(folder.fuelEntries || [], null)
  const totalServiceCost = (folder.serviceRecords || []).reduce((s, r) => s + (Number(r.cost) || 0), 0)
  const totalTripDist = (folder.trips || []).reduce((s, t) => s + (Number(t.distance) || 0), 0)

  generateStatementPDF({
    title: `${folder.username} Fleet Statement`,
    periodLabel: `All Recorded Data (${folder.email})`,
    vehicle: null,
    vehicles: folder.vehicles || [],
    fuelEntries: folder.fuelEntries || [],
    trips: folder.trips || [],
    serviceRecords: folder.serviceRecords || [],
    summary: {
      totalDistance: Math.max(metrics.totalDistance || 0, totalTripDist),
      totalExpense: metrics.totalExpense || 0,
      totalFuel: metrics.totalFuelConsumed || 0,
      averageMileage: metrics.overallAverage || 0,
      costPerKm: metrics.costPerKm || 0,
      openingOdo: 0,
      closingOdo: 0,
      totalServiceCost,
    },
  })
}

/* ==================== PER-VEHICLE A-TO-Z EXCEL, PDF & JSON EXPORTS ==================== */
export const exportVehicleToExcel = (vehicle, folder) => {
  if (!vehicle || !folder) return
  const { vEntries, vTrips, vServices } = computeVehicleAToZ(vehicle, folder)
  const wb = XLSX.utils.book_new()

  appendSheet(wb, '1_Vehicle_AtoZ_Profile', [buildVehicleRow(vehicle, folder)])
  appendSheet(wb, '2_Fuel_Entries', vEntries.map((e) => buildFuelRow(e, folder)))
  appendSheet(wb, '3_Trips', vTrips.map((t) => buildTripRow(t, folder)))
  appendSheet(wb, '4_Service_Records', vServices.map((s) => buildServiceRow(s, folder)))

  XLSX.writeFile(
    wb,
    `FuelPulse_${cleanFilename(folder.username)}_${cleanFilename(vehicle.name)}_${cleanFilename(vehicle.regNumber)}.xlsx`
  )
}

export const exportVehicleToPDF = (vehicle, folder) => {
  if (!vehicle || !folder) return
  const { vEntries, vTrips, vServices, stats } = computeVehicleAToZ(vehicle, folder)
  const odoReadings = vEntries.map((e) => Number(e.odometer) || 0).filter((n) => n > 0)

  generateStatementPDF({
    title: `${vehicle.name} (${(vehicle.regNumber || '').toUpperCase()}) Statement`,
    periodLabel: `Owner: ${folder.username} (${folder.email})`,
    vehicle,
    vehicles: [vehicle],
    fuelEntries: vEntries,
    trips: vTrips,
    serviceRecords: vServices,
    summary: {
      totalDistance: stats.totalDistance,
      totalExpense: stats.totalExpense,
      totalFuel: stats.totalFuelConsumed,
      averageMileage: stats.overallAverage,
      costPerKm: stats.costPerKm,
      openingOdo: odoReadings.length ? Math.min(...odoReadings) : Number(vehicle.initialOdometer || 0),
      closingOdo: stats.currentOdo,
      totalServiceCost: stats.totalServiceSpend,
    },
  })
}

export const exportVehicleToJSON = (vehicle, folder) => {
  if (!vehicle || !folder) return
  const { vEntries, vTrips, vServices, stats } = computeVehicleAToZ(vehicle, folder)
  const payload = {
    exportedAt: new Date().toISOString(),
    owner: { uid: folder.uid, username: folder.username, email: folder.email },
    vehicle,
    computedStats: stats,
    fuelEntries: vEntries,
    trips: vTrips,
    serviceRecords: vServices,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `FuelPulse_${cleanFilename(vehicle.name)}_${cleanFilename(vehicle.regNumber)}.json`
  a.click()
  URL.revokeObjectURL(url)
}
