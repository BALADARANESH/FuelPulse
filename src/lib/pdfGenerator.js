import jsPDF from 'jspdf'
import 'jspdf-autotable'
import dayjs from 'dayjs'
import { formatCurrency, formatDistance, formatQuantity, formatMileage, formatDate } from './formatters'

const pdfCurrency = (amount, includeDecimals = true) => {
  return formatCurrency(amount, includeDecimals).replace(/₹/g, 'Rs. ')
}

// Vibrant Coastal & Jewel Palette
const PALETTE = {
  ocean: [36, 99, 148],
  coastalBlue: [97, 157, 198],
  skyBlue: [166, 200, 226],
  coral: [224, 127, 91],
  peach: [244, 186, 163],
  cream: [250, 246, 236],
  emerald: [16, 155, 110],
  teal: [13, 148, 136],
  violet: [109, 40, 217],
  amber: [217, 119, 6],
  rose: [225, 29, 72],
  ink: [30, 41, 59],
  muted: [72, 107, 138],
}

const KPI_THEMES = [
  { fill: [232, 244, 252], border: [59, 130, 246], text: [29, 78, 216] },     // Distance - Blue
  { fill: [232, 250, 243], border: [16, 185, 129], text: [4, 120, 87] },      // Fuel Spend - Emerald
  { fill: [230, 249, 247], border: [20, 184, 166], text: [15, 118, 110] },    // Fuel Qty - Teal
  { fill: [243, 238, 255], border: [139, 92, 246], text: [109, 40, 217] },    // Avg Mileage - Violet
  { fill: [255, 241, 242], border: [244, 63, 94], text: [190, 18, 60] },      // Cost/km - Rose
  { fill: [254, 247, 232], border: [245, 158, 11], text: [180, 83, 9] },      // Opening Odo - Amber
  { fill: [236, 246, 255], border: [97, 157, 198], text: [34, 80, 115] },     // Closing Odo - Coastal Blue
  { fill: [255, 240, 233], border: [224, 127, 91], text: [168, 77, 48] },     // Service Cost - Coral
  { fill: [236, 253, 245], border: [34, 197, 94], text: [21, 128, 61] },      // Refuel Events - Green
  { fill: [238, 242, 255], border: [99, 102, 241], text: [67, 56, 202] },     // Total Trips - Indigo
]

/**
 * Generates a Vibrant Colorful Modern Statement PDF Report
 */
export const generateStatementPDF = ({
  title = 'Vehicle Statement',
  periodLabel = 'All Time',
  vehicle = null,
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
  const margin = 13
  const contentWidth = pageWidth - margin * 2

  // Top Dual-Tone Rainbow Ribbon Header
  doc.setFillColor(...PALETTE.ocean)
  doc.rect(0, 0, pageWidth, 30, 'F')

  // Right decorative coral diagonal/accent block
  doc.setFillColor(...PALETTE.coral)
  doc.rect(pageWidth * 0.62, 0, pageWidth * 0.38, 5, 'F')
  doc.setFillColor(...PALETTE.emerald)
  doc.rect(pageWidth * 0.34, 0, pageWidth * 0.28, 5, 'F')
  doc.setFillColor(...PALETTE.coastalBlue)
  doc.rect(0, 0, pageWidth * 0.34, 5, 'F')

  // Bottom header accent bar
  doc.setFillColor(...PALETTE.peach)
  doc.rect(0, 29, pageWidth, 2, 'F')

  // Brand Title & Tagline
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(17)
  doc.setFont('helvetica', 'bold')
  doc.text('FuelPulse', margin, 15)

  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(244, 240, 226)
  doc.text('Smart Fuel. Smarter Journeys.', margin, 21)

  // Right aligned statement badge
  doc.setFontSize(12.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(255, 255, 255)
  doc.text(title.toUpperCase(), pageWidth - margin, 14.5, { align: 'right' })

  doc.setFontSize(8)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(214, 234, 248)
  doc.text(`Period: ${periodLabel}`, pageWidth - margin, 20, { align: 'right' })
  doc.text(`Generated: ${dayjs().format('DD MMM YYYY, hh:mm A')}`, pageWidth - margin, 25, { align: 'right' })

  let currentY = 36

  // Vehicle / Fleet Profile Card (Warm Cream + Coral Ribbon)
  doc.setFillColor(...PALETTE.cream)
  doc.roundedRect(margin, currentY, contentWidth, 22, 2.5, 2.5, 'F')
  doc.setDrawColor(...PALETTE.skyBlue)
  doc.roundedRect(margin, currentY, contentWidth, 22, 2.5, 2.5, 'S')

  // Left vertical coral stripe
  doc.setFillColor(...PALETTE.coral)
  doc.roundedRect(margin, currentY, 3, 22, 1.5, 1.5, 'F')

  doc.setFontSize(7.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...PALETTE.coral)
  doc.text(vehicle ? 'VEHICLE STATEMENT PROFILE' : 'CONSOLIDATED FLEET STATEMENT', margin + 6.5, currentY + 6)

  doc.setFontSize(10.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...PALETTE.ink)

  if (vehicle) {
    doc.text(`${vehicle.name || 'Vehicle'}  •  ${(vehicle.regNumber || 'N/A').toUpperCase()}`, margin + 6.5, currentY + 12.5)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...PALETTE.muted)
    const vehDetails = `Brand: ${vehicle.brand || '—'}   |   Model: ${vehicle.model || '—'} (${vehicle.year || '—'})   |   Fuel: ${vehicle.fuelType || 'Petrol'}   |   Tank: ${vehicle.tankCapacity ? vehicle.tankCapacity + ' L' : '—'}   |   Type: ${vehicle.type || 'Vehicle'}`
    doc.text(vehDetails, margin + 6.5, currentY + 18.5)
  } else {
    doc.text(`All Vehicles Summary (${vehicles.length} Active Vehicles)`, margin + 6.5, currentY + 12.5)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...PALETTE.muted)
    const listNames = vehicles.map((v) => `${v.name} (${(v.regNumber || '').toUpperCase()})`).join(', ') || 'All vehicles'
    doc.text(listNames.length > 88 ? listNames.slice(0, 85) + '...' : listNames, margin + 6.5, currentY + 18.5)
  }

  currentY += 27

  // Section Heading: Colorful Analytics Snapshot
  doc.setFontSize(9.5)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...PALETTE.ocean)
  doc.text('PERFORMANCE & EXPENSE HIGHLIGHTS', margin, currentY)
  currentY += 4

  const summaryMetrics = [
    { label: 'Total Distance', val: formatDistance(summary.totalDistance || 0) },
    { label: 'Fuel Spend', val: pdfCurrency(summary.totalExpense || 0) },
    { label: 'Fuel Volume', val: formatQuantity(summary.totalFuel || 0, vehicle?.fuelType) },
    { label: 'Avg Mileage', val: formatMileage(summary.averageMileage, vehicle?.fuelType) },
    { label: 'Cost Per Km', val: summary.costPerKm ? pdfCurrency(summary.costPerKm) + '/km' : '—' },
    { label: 'Opening Odo', val: summary.openingOdo ? `${summary.openingOdo} km` : '—' },
    { label: 'Closing Odo', val: summary.closingOdo ? `${summary.closingOdo} km` : '—' },
    { label: 'Service Spend', val: pdfCurrency(summary.totalServiceCost || 0) },
    { label: 'Fuel Logs', val: `${fuelEntries.length} entries` },
    { label: 'Trips Logged', val: `${trips.length} trips` },
  ]

  const gap = 2.2
  const cardWidth = (contentWidth - gap * 4) / 5
  const rowHeight = 13.5

  for (let i = 0; i < summaryMetrics.length; i++) {
    const colIndex = i % 5
    const rowIndex = Math.floor(i / 5)
    const cardX = margin + colIndex * (cardWidth + gap)
    const cardY = currentY + rowIndex * (rowHeight + gap)
    const theme = KPI_THEMES[i % KPI_THEMES.length]

    doc.setFillColor(...theme.fill)
    doc.setDrawColor(...theme.border)
    doc.roundedRect(cardX, cardY, cardWidth, rowHeight, 1.8, 1.8, 'FD')

    // Colorful top accent bar on each KPI card
    doc.setFillColor(...theme.border)
    doc.rect(cardX, cardY, cardWidth, 1.4, 'F')

    doc.setFontSize(6.3)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PALETTE.muted)
    doc.text(summaryMetrics[i].label.toUpperCase(), cardX + 2.2, cardY + 5.2)

    doc.setFontSize(8.5)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...theme.text)
    doc.text(summaryMetrics[i].val, cardX + 2.2, cardY + 10.6)
  }

  currentY += 2 * (rowHeight + gap) + 3

  // Visual Expense Mix Stacked Color Bar (Fuel vs Maintenance)
  const fuelSpendNum = Number(summary.totalExpense || 0)
  const serviceSpendNum = Number(summary.totalServiceCost || 0)
  const combinedSpend = fuelSpendNum + serviceSpendNum

  if (combinedSpend > 0) {
    const fuelPct = Math.round((fuelSpendNum / combinedSpend) * 100)
    const servicePct = 100 - fuelPct

    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(218, 226, 238)
    doc.roundedRect(margin, currentY, contentWidth, 13, 2, 2, 'FD')

    doc.setFontSize(7)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PALETTE.ink)
    doc.text(`COST DISTRIBUTION  •  Total Outflow: ${pdfCurrency(combinedSpend, false)}`, margin + 3, currentY + 4.8)

    doc.setFontSize(7)
    doc.setTextColor(...PALETTE.emerald)
    doc.text(`Fuel: ${fuelPct}% (${pdfCurrency(fuelSpendNum, false)})`, margin + contentWidth - 46, currentY + 4.8, { align: 'right' })

    doc.setTextColor(...PALETTE.coral)
    doc.text(`Service: ${servicePct}% (${pdfCurrency(serviceSpendNum, false)})`, margin + contentWidth - 3, currentY + 4.8, { align: 'right' })

    const barX = margin + 3
    const barY = currentY + 7.2
    const barW = contentWidth - 6
    const barH = 3.2
    const fuelW = Math.max(0, (fuelSpendNum / combinedSpend) * barW)
    const serviceW = Math.max(0, barW - fuelW)

    if (fuelW > 0) {
      doc.setFillColor(...PALETTE.emerald)
      doc.roundedRect(barX, barY, fuelW, barH, 1, 1, 'F')
    }
    if (serviceW > 0) {
      doc.setFillColor(...PALETTE.coral)
      doc.roundedRect(barX + fuelW, barY, serviceW, barH, 1, 1, 'F')
    }

    currentY += 17
  } else {
    currentY += 2
  }

  // 1. Fuel Transactions Table (Ocean Blue Header)
  if (fuelEntries.length > 0) {
    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PALETTE.ocean)
    doc.text(`FUEL REFUEL & RIDE LOGS (${fuelEntries.length})`, margin, currentY)
    currentY += 3

    doc.autoTable({
      startY: currentY,
      margin: { left: margin, right: margin },
      head: [['Date', 'Station / Type', 'Fuel', 'Qty', 'Rate', 'Amount', 'Odometer', 'Reserve Split', 'Mode']],
      body: fuelEntries.map((e) => [
        formatDate(e.date, 'DD/MM/YYYY'),
        e.stationName || '—',
        e.fuelType || '—',
        Number(e.quantity || 0).toFixed(2),
        Number(e.pricePerUnit || 0).toFixed(2),
        pdfCurrency(e.amountPaid || 0, false),
        e.speedometerPrev && e.speedometerCurr
          ? `${e.odometer} km (${e.speedometerPrev}->${e.speedometerCurr})`
          : `${e.odometer} km`,
        e.hitReserve || Number(e.beforeReserveKm) > 0 || Number(e.afterReserveKm) > 0
          ? `B:${Number(e.beforeReserveKm || 0)} + A:${Number(e.afterReserveKm || 0)} km`
          : '—',
        e.fillingType === 'no_refuel' || e.fillingType === 'Ride Only' ? 'No Refuel' : (e.fillingType || 'Full'),
      ]),
      theme: 'grid',
      headStyles: {
        fillColor: PALETTE.ocean,
        textColor: [255, 255, 255],
        fontSize: 7.2,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 6.8,
        textColor: PALETTE.ink,
      },
      alternateRowStyles: {
        fillColor: [238, 247, 254],
      },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] },
        6: { halign: 'right' },
      },
    })
    currentY = doc.lastAutoTable.finalY + 8
  }

  // 2. Trip History Table (Teal Header)
  if (trips.length > 0) {
    if (currentY + 30 > pageHeight) {
      doc.addPage()
      currentY = 20
    }

    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PALETTE.teal)
    doc.text(`TRIP & JOURNEY LOGS (${trips.length})`, margin, currentY)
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
        fillColor: PALETTE.teal,
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7,
        textColor: PALETTE.ink,
      },
      alternateRowStyles: {
        fillColor: [236, 253, 248],
      },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
        5: { halign: 'right', fontStyle: 'bold', textColor: [15, 118, 110] },
      },
    })
    currentY = doc.lastAutoTable.finalY + 8
  }

  // 3. Maintenance Records Table (Coastal Coral Header)
  if (serviceRecords.length > 0) {
    if (currentY + 30 > pageHeight) {
      doc.addPage()
      currentY = 20
    }

    doc.setFontSize(9)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PALETTE.coral)
    doc.text(`MAINTENANCE & SERVICE EXPENSES (${serviceRecords.length})`, margin, currentY)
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
        fillColor: PALETTE.coral,
        textColor: [255, 255, 255],
        fontSize: 7.5,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 7,
        textColor: PALETTE.ink,
      },
      alternateRowStyles: {
        fillColor: [255, 243, 238],
      },
      columnStyles: {
        3: { halign: 'right', fontStyle: 'bold', textColor: [168, 77, 48] },
        4: { halign: 'right' },
        5: { halign: 'right' },
      },
    })
    currentY = doc.lastAutoTable.finalY + 8
  }

  // Colorful Footer on all pages
  const totalPages = doc.internal.getNumberOfPages()
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i)
    const segW = contentWidth / 3
    doc.setFillColor(...PALETTE.coastalBlue)
    doc.rect(margin, pageHeight - 12, segW, 0.8, 'F')
    doc.setFillColor(...PALETTE.emerald)
    doc.rect(margin + segW, pageHeight - 12, segW, 0.8, 'F')
    doc.setFillColor(...PALETTE.coral)
    doc.rect(margin + segW * 2, pageHeight - 12, segW, 0.8, 'F')

    doc.setFontSize(7.2)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...PALETTE.muted)
    doc.text('FuelPulse  •  Smart Fuel. Smarter Journeys.  •  Colorful Executive Statement', margin, pageHeight - 7)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PALETTE.ocean)
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 7, { align: 'right' })
  }

  const cleanTitle = vehicle
    ? `FuelPulse_${vehicle.name.replace(/[^a-zA-Z0-9]/g, '_')}_${periodLabel.replace(/[^a-zA-Z0-9]/g, '_')}`
    : `FuelPulse_All_Vehicles_${periodLabel.replace(/[^a-zA-Z0-9]/g, '_')}`
  doc.save(`${cleanTitle}.pdf`)
}
