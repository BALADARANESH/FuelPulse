import {
  getVehicles,
  getFuelEntries,
  addVehicle,
  addFuelEntry,
  addFuelStation,
  getFuelStations,
} from './firestore'

export const RECOVERY_OWNER_EMAIL = 'baladaranesh.c.s@gmail.com'
export const BULLET_VEHICLE_ID = 'veh_bullet_tn37cj8205'

export const RECOVERED_BULLET_VEHICLE = {
  id: BULLET_VEHICLE_ID,
  name: 'Bullet',
  regNumber: 'TN37CJ8205',
  type: 'Motorcycle',
  brand: 'Royal Enfield',
  model: 'Thunderbird 350',
  year: 2014,
  fuelType: 'Petrol',
  tankCapacity: 15,
  initialOdometer: 1069,
  currentOdometer: 1284,
  serviceIntervalKm: 3000,
  lastServiceOdometer: 1069,
  purchaseDate: '2014-01-01',
  createdAt: '2026-11-14T09:00:00.000Z',
}

export const RECOVERED_BULLET_FUEL_ENTRIES = [
  {
    id: 'fuel_bullet_20261114_1069',
    vehicleId: BULLET_VEHICLE_ID,
    date: '2026-11-14T10:00:00.000Z',
    stationName: 'Muthukumaran Traders',
    brand: 'Indian Oil (IOCL)',
    fuelType: 'Petrol',
    quantity: 0.93,
    pricePerUnit: 108.0,
    amountPaid: 100,
    odometer: 1069,
    distance: 0,
    fillingType: 'custom',
    paymentMethod: 'UPI',
    notes: 'Recovered from Bullet Statement PDF',
  },
  {
    id: 'fuel_bullet_20261121_1109',
    vehicleId: BULLET_VEHICLE_ID,
    date: '2026-11-21T10:00:00.000Z',
    stationName: 'Bharat Petroleum Highway Hub',
    brand: 'Bharat Petroleum (BPCL)',
    fuelType: 'Petrol',
    quantity: 1.85,
    pricePerUnit: 108.0,
    amountPaid: 200,
    odometer: 1109,
    distance: 40,
    fillingType: 'custom',
    paymentMethod: 'UPI',
    notes: 'Recovered from Bullet Statement PDF',
  },
  {
    id: 'fuel_bullet_20261204_1149',
    vehicleId: BULLET_VEHICLE_ID,
    date: '2026-12-04T10:00:00.000Z',
    stationName: '',
    brand: 'Indian Oil (IOCL)',
    fuelType: 'Petrol',
    quantity: 1.85,
    pricePerUnit: 108.0,
    amountPaid: 200,
    odometer: 1149,
    distance: 40,
    fillingType: 'full',
    paymentMethod: 'UPI',
    notes: 'Recovered from Bullet Statement PDF',
  },
  {
    id: 'fuel_bullet_20261203_1189',
    vehicleId: BULLET_VEHICLE_ID,
    date: '2026-12-03T10:00:00.000Z',
    stationName: '',
    brand: 'Indian Oil (IOCL)',
    fuelType: 'Petrol',
    quantity: 1.85,
    pricePerUnit: 108.0,
    amountPaid: 200,
    odometer: 1189,
    distance: 40,
    fillingType: 'full',
    paymentMethod: 'UPI',
    notes: 'Recovered from Bullet Statement PDF',
  },
  {
    id: 'fuel_bullet_20261206_1249',
    vehicleId: BULLET_VEHICLE_ID,
    date: '2026-12-06T10:00:00.000Z',
    stationName: '',
    brand: 'Indian Oil (IOCL)',
    fuelType: 'Petrol',
    quantity: 0.09,
    pricePerUnit: 108.0,
    amountPaid: 10,
    odometer: 1249,
    distance: 60,
    fillingType: 'custom',
    paymentMethod: 'UPI',
    notes: 'Recovered from Bullet Statement PDF',
  },
  {
    id: 'fuel_bullet_20261207_1284',
    vehicleId: BULLET_VEHICLE_ID,
    date: '2026-12-07T10:00:00.000Z',
    stationName: 'Muthukumaran Traders',
    brand: 'Indian Oil (IOCL)',
    fuelType: 'Petrol',
    quantity: 2.04,
    pricePerUnit: 108.0,
    amountPaid: 220,
    odometer: 1284,
    distance: 35,
    fillingType: 'custom',
    paymentMethod: 'UPI',
    notes: 'Recovered from Bullet Statement PDF',
  },
]

export const RECOVERED_BULLET_STATIONS = [
  {
    id: 'st_muthukumaran_traders',
    name: 'Muthukumaran Traders',
    brand: 'Indian Oil (IOCL)',
    location: 'Coimbatore',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    manualPrice: 108.0,
    isFavorite: true,
  },
]

/**
 * Restores the Bullet (TN37CJ8205) vehicle, 6 refuel entries, and station
 * idempotently into the user's active storage (Cloud Firestore or Local).
 */
export const restoreBulletPdfData = async (userId) => {
  if (!userId) return { restored: false, entriesAdded: 0 }

  const existingVehicles = await getVehicles(userId)
  const existingBullet = existingVehicles.find(
    (v) =>
      v.id === BULLET_VEHICLE_ID ||
      (v.regNumber || '').replace(/\s+/g, '').toUpperCase() === 'TN37CJ8205'
  )

  const targetVehicleId = existingBullet ? existingBullet.id : BULLET_VEHICLE_ID

  if (!existingBullet) {
    await addVehicle(userId, RECOVERED_BULLET_VEHICLE)
  }

  const existingEntries = await getFuelEntries(userId)
  let entriesAdded = 0

  for (const entry of RECOVERED_BULLET_FUEL_ENTRIES) {
    const alreadyExists = existingEntries.some(
      (e) =>
        e.id === entry.id ||
        (e.vehicleId === targetVehicleId &&
          Number(e.odometer) === Number(entry.odometer) &&
          Number(e.amountPaid) === Number(entry.amountPaid))
    )

    if (!alreadyExists) {
      await addFuelEntry(
        userId,
        { ...entry, vehicleId: targetVehicleId },
        { skipOdometerSync: true }
      )
      entriesAdded++
    }
  }

  // Ensure Muthukumaran Traders station is saved
  const existingStations = await getFuelStations(userId)
  for (const st of RECOVERED_BULLET_STATIONS) {
    const hasStation = existingStations.some(
      (s) => s.id === st.id || s.name?.toLowerCase() === st.name.toLowerCase()
    )
    if (!hasStation) {
      await addFuelStation(userId, st)
    }
  }

  localStorage.setItem(`fuelpulse_bullet_restored_${userId}`, 'true')

  return {
    restored: true,
    vehicleCreated: !existingBullet,
    entriesAdded,
    vehicleId: targetVehicleId,
  }
}

/**
 * Automatically restores the Bullet PDF dataset once when the owner logs in
 * with an empty garage (e.g. after update or on a fresh device).
 */
export const autoRestoreOwnerDataIfNeeded = async (user) => {
  if (!user?.uid || !user?.email) return null
  const normEmail = user.email.trim().toLowerCase()
  if (normEmail !== RECOVERY_OWNER_EMAIL) return null

  const alreadyMarker = localStorage.getItem(`fuelpulse_bullet_restored_${user.uid}`)
  const existingVehicles = await getVehicles(user.uid)
  const hasBullet = existingVehicles.some(
    (v) =>
      v.id === BULLET_VEHICLE_ID ||
      (v.regNumber || '').replace(/\s+/g, '').toUpperCase() === 'TN37CJ8205'
  )

  if (alreadyMarker && hasBullet) return null

  if (!alreadyMarker && existingVehicles.length === 0) {
    return await restoreBulletPdfData(user.uid)
  }

  return null
}
