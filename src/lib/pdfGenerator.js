import jsPDF from 'jspdf'
import 'jspdf-autotable'
import dayjs from 'dayjs'
import { formatCurrency, formatDistance, formatQuantity, formatMileage, formatDate } from './formatters'

const pdfCurrency = (amount, includeDecimals = true) => {
  return formatCurrency(amount, includeDecimals).replace(/₹/g, 'Rs. ')
}

/**
 * Generates a Bank-Statement-Style Professional PDF Report
 */
export const generateStatementPDF = ({
  title = 'Vehicle Statement',
  periodLabel = 'All Time',
  vehicle = null, // null if consolidated
  vehicles = [],
  fuelEntries = [],
  trips = [],
  serviceRecords = [],
  summary = {},
}) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 14

  // Colors
  const primaryColor = [15, 23, 42] // Navy 900
  const accentColor = [14, 165, 233] // Electric Blue 500
  const lightGrey = [241, 245, 249]
  const darkText = [15, 23, 42]
  const mutedText = [100, 116, 139]

  // Header Bar
  doc.setFillColor(...primaryColor)
  doc.rect(0, 0, pageWidth, 28, 'F')

  // Top accent line
  doc.setFillColor(...accentColor)
  doc.rect(0, 27, pageWidth, 1.5, 'F')

  // Header Title & Tagline
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.text('FuelPulse', margin, 12)

  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(186, 230, 253)
  doc.text('Smart Fuel. Smarter Journeys.', margin, 17)

  // Report Title (Right aligned)
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(255, 255, 255)
  doc.text(title.toUpperCase(), pageWidth - margin, 12, { align: 'right' })

  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(203, 213, 225)
  doc.text(`Period: ${periodLabel}`, pageWidth - margin, 17, { align: 'right' })
  doc.text(`Generated: ${dayjs().format('DD MMM YYYY, hh:mm A')}`, pageWidth - margin, 22, { align: 'right' })

  let currentY = 34

  // Vehicle Information Section
  doc.setFillColor(...lightGrey)
  doc.roundedRect(margin, currentY, pageWidth - margin * 2, 22, 2, 2, 'F')
  doc.setDrawColor(226, 232, 240)
  doc.roundedRect(margin, currentY, pageWidth - margin * 2, 22, 2, 2, 'S')

  doc.setFontSize(8)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...accentColor)
  doc.text('VEHICLE PROFILE', margin + 4, currentY + 6)

  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...darkText)

  if (vehicle) {
    doc.text(`${vehicle.name || 'Vehicle'} (${(vehicle.regNumber || 'N/A').toUpperCase()})`, margin + 4, currentY + 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...mutedText)
    const vehDetails = `Brand: ${vehicle.brand || '—'} | Model: ${vehicle.model || '—'} (${vehicle.year || '—'}) | Fuel: ${vehicle.fuelType || 'Petrol'} | Tank: ${vehicle.tankCapacity ? vehicle.tankCapacity + ' L' : '—'} | Type: ${vehicle.type || 'Car'}`
    doc.text(vehDetails, margin + 4, currentY + 18)
  } else {
    doc.text(`Consolidated Statement (${vehicles.length} Vehicles)`, margin + 4, currentY + 12)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...mutedText)
    const listNames = vehicles.map(v => v.name).join(', ') || 'All vehicles'
    doc.text(listNames.length > 80 ? listNames.slice(0, 77) + '...' : listNames, margin + 4, currentY + 18)
  }

  currentY += 26

  // Financial & Performance Summary Cards (Grid of metrics)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...darkText)
  doc.text('FINANCIAL & PERFORMANCE SUMMARY', margin, currentY)
  currentY += 4

  const summaryMetrics = [
    { label: 'Total Distance', val: formatDistance(summary.totalDistance || 0) },
    { label: 'Fuel Expenditure', val: pdfCurrency(summary.totalExpense || 0) },
    { label: 'Fuel Quantity', val: formatQuantity(summary.totalFuel || 0, vehicle?.fuelType) },
    { label: 'Average Mileage', val: formatMileage(summary.averageMileage, vehicle?.fuelType) },
    { label: 'Cost Per Km', val: summary.costPerKm ? pdfCurrency(summary.costPerKm) + '/km' : '—' },
    { label: 'Opening Odometer', val: summary.openingOdo ? `${summary.openingOdo} km` : '—' },
    { label: 'Closing Odometer', val: summary.closingOdo ? `${summary.closingOdo} km` : '—' },
    { label: 'Maintenance Cost', val: pdfCurrency(summary.totalServiceCost || 0) },
    { label: 'Refuel Events', val: String(fuelEntries.length) },
    { label: 'Total Trips', val: String(trips.length) },
  ]

  const colWidth = (pageWidth - margin * 2) / 5
  const rowHeight = 12

  for (let i = 0; i < summaryMetrics.length; i++) {
    const colIndex = i % 5
    const rowIndex = Math.floor(i / 5)
    const cardX = margin + colIndex * colWidth
    const cardY = currentY + rowIndex * (rowHeight + 2)

    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(226, 232, 240)
    doc.roundedRect(cardX, cardY, colWidth - 2, rowHeight, 1.5, 1.5, 'FD')

    doc.setFontSize(6.5)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...mutedText)
    doc.text(summaryMetrics[i].label.toUpperCase(), cardX + 2, cardY + 4)

    doc.setFontSize(8.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...darkText)
    doc.text(summaryMetrics[i].val, cardX + 2, cardY + 9.5)
  }

  currentY += 2 * (rowHeight + 2) + 6

  // 1. Detailed Fuel Transactions Table
  if (fuelEntries.length > 0) {
    doc.autoTable({
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Date', 'Station', 'Brand', 'Fuel', 'Qty', 'Rate (Rs.)', 'Amount (Rs.)', 'Odometer', 'Filling']],
      body: fuelEntries.map((e) => [
        formatDate(e.date, 'DD/MM/YYYY'),
        e.stationName || '—',
        e.brand || '—',
        e.fuelType || '—',
        Number(e.quantity).toFixed(2),
        Number(e.pricePerUnit).toFixed(2),
        pdfCurrency(e.amountPaid, false),
        `${e.odometer} km`,
        e.fillingType || 'Full',
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: primaryColor,
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
        halign: 'left',
      },
      bodyStyles: {
        fontSize: 7,
        textColor: darkText,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
        7: { halign: 'right' },
      },
    })
    currentY = doc.lastAutoTable.finalY + 8
  }

  // 2. Trip History Table
  if (trips.length > 0) {
    if (currentY + 30 > pageHeight) {
      doc.addPage()
      currentY = 20
    }

    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...darkText)
    doc.text('TRIP LOGS', margin, currentY)
    currentY += 3

    doc.autoTable({
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Date', 'Origin', 'Destination', 'Start Odo', 'End Odo', 'Distance', 'Purpose']],
      body: trips.map((t) => [
        formatDate(t.date, 'DD/MM/YYYY'),
        t.startLocation || '—',
        t.destination || '—',
        `${t.startOdometer} km`,
        `${t.endOdometer} km`,
        `${t.distance} km`,
        t.purpose || 'Personal',
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: [30, 41, 59],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7,
        textColor: darkText,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold' },
      },
    })
    currentY = doc.lastAutoTable.finalY + 8
  }

  // 3. Maintenance Records Table
  if (serviceRecords.length > 0) {
    if (currentY + 30 > pageHeight) {
      doc.addPage()
      currentY = 20
    }

    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...darkText)
    doc.text('MAINTENANCE & SERVICE EXPENSES', margin, currentY)
    currentY += 3

    doc.autoTable({
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Date', 'Service Type', 'Workshop', 'Cost (Rs.)', 'Odometer', 'Next Due']],
      body: serviceRecords.map((r) => [
        formatDate(r.serviceDate, 'DD/MM/YYYY'),
        r.serviceType || 'General Service',
        r.workshop || '—',
        pdfCurrency(r.cost, false),
        `${r.odometer} km`,
        `${r.nextServiceOdometer} km`,
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7,
        textColor: darkText,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        3: { halign: 'right', fontStyle: 'bold' },
        4: { halign: 'right' },
        5: { halign: 'right' },
      },
    })
    currentY = doc.lastAutoTable.finalY + 8
  }

  // Footer on all pages
  const totalPages = doc.internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...mutedText)
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10)
    doc.text('FuelPulse – Smart Fuel. Smarter Journeys. | Confidential Statement', margin, pageHeight - 6)
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 6, { align: 'right' })
  }

  // Generate file name per convention
  const cleanTitle = vehicle
    ? `FuelPulse_${vehicle.name.replace(/[^a-zA-Z0-9]/g, '_')}_${periodLabel.replace(/[^a-zA-Z0-9]/g, '_')}`
    : `FuelPulse_All_Vehicles_${periodLabel.replace(/[^a-zA-Z0-9]/g, '_')}`
  doc.save(`${cleanTitle}.pdf`)
}
