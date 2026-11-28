import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore'
import { db, isFirebaseConfigured } from './firebase'

/* ================= LOCAL STORAGE FALLBACK ADAPTER ================= */
// Allows the app to run completely out of the box with full reactivity even before Firebase keys are entered
const listeners = new Map()

const notify = (key, data) => {
  const set = listeners.get(key)
  if (set) {
    set.forEach((cb) => cb(data))
  }
}

const getLocalCollection = (userId, colName) => {
  const key = `fuelpulse_${userId}_${colName}`
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

const setLocalCollection = (userId, colName, items) => {
  const key = `fuelpulse_${userId}_${colName}`
  try {
    localStorage.setItem(key, JSON.stringify(items))
    notify(key, items)
  } catch (err) {
    console.error('LocalStorage write error:', err)
  }
}

const subscribeLocalCollection = (userId, colName, callback, filterFn = null) => {
  const key = `fuelpulse_${userId}_${colName}`
  if (!listeners.has(key)) {
    listeners.set(key, new Set())
  }
  const handler = (items) => {
    const filtered = filterFn ? items.filter(filterFn) : items
    callback(filtered)
  }
  listeners.get(key).add(handler)

  // Initial emit
  const initial = getLocalCollection(userId, colName)
  handler(initial)

  return () => {
    const set = listeners.get(key)
    if (set) set.delete(handler)
  }
}

/* ================= USER PROFILE & PREFERENCES ================= */
export const createProfile = async (userId, data) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId)
      await setDoc(ref, {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore fallback on createProfile:', err)
    }
  }
  const key = `fuelpulse_${userId}_profile`
  localStorage.setItem(key, JSON.stringify({ ...data, id: userId, updatedAt: new Date().toISOString() }))
}

export const getProfile = async (userId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId)
      const snap = await getDoc(ref)
      if (snap.exists()) return { id: snap.id, ...snap.data() }
    } catch (err) {
      console.warn('Firestore fallback on getProfile:', err)
    }
  }
  const key = `fuelpulse_${userId}_profile`
  const raw = localStorage.getItem(key)
  return raw ? JSON.parse(raw) : null
}

export const updateProfile = async (userId, data) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId)
      await updateDoc(ref, {
        ...data,
        updatedAt: serverTimestamp(),
      })
      return
    } catch (err) {
      console.warn('Firestore fallback on updateProfile:', err)
    }
  }
  const current = (await getProfile(userId)) || {}
  const key = `fuelpulse_${userId}_profile`
  localStorage.setItem(key, JSON.stringify({ ...current, ...data, updatedAt: new Date().toISOString() }))
}

export const getPreferences = async (userId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'meta', 'preferences')
      const snap = await getDoc(ref)
      if (snap.exists()) return snap.data()
    } catch (err) {
      console.warn('Firestore fallback on getPreferences:', err)
    }
  }
  const key = `fuelpulse_${userId}_prefs`
  const raw = localStorage.getItem(key)
  return raw ? JSON.parse(raw) : { theme: 'dark', reminderKm: 500 }
}

export const updatePreferences = async (userId, data) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'meta', 'preferences')
      await setDoc(ref, { ...data, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore fallback on updatePreferences:', err)
    }
  }
  const key = `fuelpulse_${userId}_prefs`
  localStorage.setItem(key, JSON.stringify(data))
}

/* ================= VEHICLES ================= */
export const subscribeVehicles = (userId, callback) => {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, 'users', userId, 'vehicles'),
        orderBy('createdAt', 'desc')
      )
      return onSnapshot(q, (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        callback(list)
      }, (err) => {
        console.warn('Firestore subscribeVehicles error, falling back to local store:', err)
        return subscribeLocalCollection(userId, 'vehicles', callback)
      })
    } catch (err) {
      console.warn('Firestore fallback on subscribeVehicles:', err)
    }
  }
  return subscribeLocalCollection(userId, 'vehicles', callback)
}

export const getVehicles = async (userId) => {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(collection(db, 'users', userId, 'vehicles'), orderBy('createdAt', 'desc'))
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch (err) {
      console.warn('Firestore getVehicles fallback:', err)
    }
  }
  return getLocalCollection(userId, 'vehicles')
}

export const getVehicle = async (userId, vehicleId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'vehicles', vehicleId)
      const snap = await getDoc(ref)
      if (snap.exists()) return { id: snap.id, ...snap.data() }
    } catch (err) {
      console.warn('Firestore getVehicle fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'vehicles')
  return list.find((v) => v.id === vehicleId) || null
}

export const addVehicle = async (userId, vehicleData) => {
  const payload = {
    ...vehicleData,
    currentOdometer: Number(vehicleData.currentOdometer || vehicleData.initialOdometer || 0),
    initialOdometer: Number(vehicleData.initialOdometer || 0),
    serviceIntervalKm: Number(vehicleData.serviceIntervalKm || 3000),
    lastServiceOdometer: Number(vehicleData.lastServiceOdometer || vehicleData.initialOdometer || 0),
    tankCapacity: Number(vehicleData.tankCapacity || 0),
  }

  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, 'users', userId, 'vehicles')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return docRef.id
    } catch (err) {
      console.warn('Firestore addVehicle fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'vehicles')
  const newId = 'veh_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const newVeh = { id: newId, ...payload, createdAt: new Date().toISOString() }
  setLocalCollection(userId, 'vehicles', [newVeh, ...list])
  return newId
}

export const updateVehicle = async (userId, vehicleId, vehicleData) => {
  const updatePayload = { ...vehicleData }
  if (updatePayload.currentOdometer !== undefined) {
    updatePayload.currentOdometer = Number(updatePayload.currentOdometer)
  }

  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'vehicles', vehicleId)
      await updateDoc(ref, { ...updatePayload, updatedAt: serverTimestamp() })
      return
    } catch (err) {
      console.warn('Firestore updateVehicle fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'vehicles')
  const updated = list.map((v) => (v.id === vehicleId ? { ...v, ...updatePayload, updatedAt: new Date().toISOString() } : v))
  setLocalCollection(userId, 'vehicles', updated)
}

export const deleteVehicle = async (userId, vehicleId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'vehicles', vehicleId)
      await deleteDoc(ref)
      return
    } catch (err) {
      console.warn('Firestore deleteVehicle fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'vehicles')
  setLocalCollection(userId, 'vehicles', list.filter((v) => v.id !== vehicleId))
}

/* ================= FUEL ENTRIES ================= */
export const subscribeFuelEntries = (userId, vehicleId, callback) => {
  const filterFn = vehicleId ? (e) => e.vehicleId === vehicleId : null

  if (isFirebaseConfigured && db) {
    try {
      let q
      if (vehicleId) {
        q = query(collection(db, 'users', userId, 'fuel_entries'), where('vehicleId', '==', vehicleId), orderBy('date', 'desc'))
      } else {
        q = query(collection(db, 'users', userId, 'fuel_entries'), orderBy('date', 'desc'))
      }
      return onSnapshot(q, (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        callback(list)
      }, (err) => {
        console.warn('Firestore subscribeFuelEntries error, fallback to local store:', err)
        return subscribeLocalCollection(userId, 'fuel_entries', callback, filterFn)
      })
    } catch (err) {
      console.warn('Firestore subscribeFuelEntries fallback:', err)
    }
  }

  return subscribeLocalCollection(userId, 'fuel_entries', callback, filterFn)
}

export const getFuelEntries = async (userId, vehicleId = null) => {
  if (isFirebaseConfigured && db) {
    try {
      let q = vehicleId
        ? query(collection(db, 'users', userId, 'fuel_entries'), where('vehicleId', '==', vehicleId), orderBy('date', 'desc'))
        : query(collection(db, 'users', userId, 'fuel_entries'), orderBy('date', 'desc'))
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch (err) {
      console.warn('Firestore getFuelEntries fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'fuel_entries')
  return vehicleId ? list.filter((e) => e.vehicleId === vehicleId) : list
}

export const addFuelEntry = async (userId, entryData) => {
  const payload = {
    ...entryData,
    quantity: Number(entryData.quantity),
    amountPaid: Number(entryData.amountPaid),
    pricePerUnit: Number(entryData.pricePerUnit),
    odometer: Number(entryData.odometer),
  }

  // Update vehicle current odometer if higher
  try {
    const vehicle = await getVehicle(userId, entryData.vehicleId)
    if (vehicle && Number(entryData.odometer) > Number(vehicle.currentOdometer || 0)) {
      await updateVehicle(userId, entryData.vehicleId, {
        currentOdometer: Number(entryData.odometer),
      })
    }
  } catch (err) {
    console.warn('Odometer sync warning:', err)
  }

  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, 'users', userId, 'fuel_entries')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return docRef.id
    } catch (err) {
      console.warn('Firestore addFuelEntry fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_entries')
  const newId = 'fuel_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const newEntry = { id: newId, ...payload, createdAt: new Date().toISOString() }
  setLocalCollection(userId, 'fuel_entries', [newEntry, ...list])
  return newId
}

export const updateFuelEntry = async (userId, entryId, entryData) => {
  const payload = {
    ...entryData,
    quantity: Number(entryData.quantity),
    amountPaid: Number(entryData.amountPaid),
    pricePerUnit: Number(entryData.pricePerUnit),
    odometer: Number(entryData.odometer),
  }

  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_entries', entryId)
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() })
      return
    } catch (err) {
      console.warn('Firestore updateFuelEntry fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_entries')
  const updated = list.map((e) => (e.id === entryId ? { ...e, ...payload, updatedAt: new Date().toISOString() } : e))
  setLocalCollection(userId, 'fuel_entries', updated)
}

export const deleteFuelEntry = async (userId, entryId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_entries', entryId)
      await deleteDoc(ref)
      return
    } catch (err) {
      console.warn('Firestore deleteFuelEntry fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'fuel_entries')
  setLocalCollection(userId, 'fuel_entries', list.filter((e) => e.id !== entryId))
}

/* ================= TRIPS ================= */
export const subscribeTrips = (userId, vehicleId, callback) => {
  const filterFn = vehicleId ? (t) => t.vehicleId === vehicleId : null

  if (isFirebaseConfigured && db) {
    try {
      let q = vehicleId
        ? query(collection(db, 'users', userId, 'trips'), where('vehicleId', '==', vehicleId), orderBy('date', 'desc'))
        : query(collection(db, 'users', userId, 'trips'), orderBy('date', 'desc'))
      return onSnapshot(q, (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        callback(list)
      }, (err) => {
        console.warn('Firestore subscribeTrips fallback:', err)
        return subscribeLocalCollection(userId, 'trips', callback, filterFn)
      })
    } catch (err) {
      console.warn('Firestore subscribeTrips fallback:', err)
    }
  }

  return subscribeLocalCollection(userId, 'trips', callback, filterFn)
}

export const getTrips = async (userId, vehicleId = null) => {
  if (isFirebaseConfigured && db) {
    try {
      let q = vehicleId
        ? query(collection(db, 'users', userId, 'trips'), where('vehicleId', '==', vehicleId), orderBy('date', 'desc'))
        : query(collection(db, 'users', userId, 'trips'), orderBy('date', 'desc'))
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch (err) {
      console.warn('Firestore getTrips fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'trips')
  return vehicleId ? list.filter((t) => t.vehicleId === vehicleId) : list
}

export const addTrip = async (userId, tripData) => {
  const startOdo = Number(tripData.startOdometer)
  const endOdo = Number(tripData.endOdometer)
  const distance = endOdo - startOdo

  const payload = {
    ...tripData,
    startOdometer: startOdo,
    endOdometer: endOdo,
    distance: distance > 0 ? distance : 0,
  }

  // Update vehicle current odometer if higher
  try {
    const vehicle = await getVehicle(userId, tripData.vehicleId)
    if (vehicle && endOdo > Number(vehicle.currentOdometer || 0)) {
      await updateVehicle(userId, tripData.vehicleId, {
        currentOdometer: endOdo,
      })
    }
  } catch (err) {
    console.warn('Trip vehicle sync warning:', err)
  }

  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, 'users', userId, 'trips')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return docRef.id
    } catch (err) {
      console.warn('Firestore addTrip fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'trips')
  const newId = 'trip_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const newTrip = { id: newId, ...payload, createdAt: new Date().toISOString() }
  setLocalCollection(userId, 'trips', [newTrip, ...list])
  return newId
}

export const updateTrip = async (userId, tripId, tripData) => {
  const startOdo = Number(tripData.startOdometer)
  const endOdo = Number(tripData.endOdometer)
  const distance = endOdo - startOdo

  const payload = {
    ...tripData,
    startOdometer: startOdo,
    endOdometer: endOdo,
    distance: distance > 0 ? distance : 0,
  }

  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'trips', tripId)
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() })
      return
    } catch (err) {
      console.warn('Firestore updateTrip fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'trips')
  const updated = list.map((t) => (t.id === tripId ? { ...t, ...payload, updatedAt: new Date().toISOString() } : t))
  setLocalCollection(userId, 'trips', updated)
}

export const deleteTrip = async (userId, tripId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'trips', tripId)
      await deleteDoc(ref)
      return
    } catch (err) {
      console.warn('Firestore deleteTrip fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'trips')
  setLocalCollection(userId, 'trips', list.filter((t) => t.id !== tripId))
}

/* ================= SERVICE RECORDS ================= */
export const subscribeServiceRecords = (userId, vehicleId, callback) => {
  const filterFn = vehicleId ? (s) => s.vehicleId === vehicleId : null

  if (isFirebaseConfigured && db) {
    try {
      let q = vehicleId
        ? query(collection(db, 'users', userId, 'service_records'), where('vehicleId', '==', vehicleId), orderBy('serviceDate', 'desc'))
        : query(collection(db, 'users', userId, 'service_records'), orderBy('serviceDate', 'desc'))
      return onSnapshot(q, (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        callback(list)
      }, (err) => {
        console.warn('Firestore subscribeServiceRecords fallback:', err)
        return subscribeLocalCollection(userId, 'service_records', callback, filterFn)
      })
    } catch (err) {
      console.warn('Firestore subscribeServiceRecords fallback:', err)
    }
  }

  return subscribeLocalCollection(userId, 'service_records', callback, filterFn)
}

export const getServiceRecords = async (userId, vehicleId = null) => {
  if (isFirebaseConfigured && db) {
    try {
      let q = vehicleId
        ? query(collection(db, 'users', userId, 'service_records'), where('vehicleId', '==', vehicleId), orderBy('serviceDate', 'desc'))
        : query(collection(db, 'users', userId, 'service_records'), orderBy('serviceDate', 'desc'))
      const snap = await getDocs(q)
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch (err) {
      console.warn('Firestore getServiceRecords fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'service_records')
  return vehicleId ? list.filter((s) => s.vehicleId === vehicleId) : list
}

export const addServiceRecord = async (userId, serviceData) => {
  const odo = Number(serviceData.odometer)
  const interval = Number(serviceData.serviceIntervalKm || 3000)
  const nextOdo = Number(serviceData.nextServiceOdometer || (odo + interval))

  const payload = {
    ...serviceData,
    odometer: odo,
    serviceIntervalKm: interval,
    nextServiceOdometer: nextOdo,
    cost: Number(serviceData.cost || 0),
  }

  try {
    const vehicle = await getVehicle(userId, serviceData.vehicleId)
    if (vehicle) {
      const updateObj = { lastServiceOdometer: odo }
      if (odo > Number(vehicle.currentOdometer || 0)) {
        updateObj.currentOdometer = odo
      }
      await updateVehicle(userId, serviceData.vehicleId, updateObj)
    }
  } catch (err) {
    console.warn('Service vehicle sync warning:', err)
  }

  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, 'users', userId, 'service_records')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return docRef.id
    } catch (err) {
      console.warn('Firestore addServiceRecord fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'service_records')
  const newId = 'srv_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const newRec = { id: newId, ...payload, createdAt: new Date().toISOString() }
  setLocalCollection(userId, 'service_records', [newRec, ...list])
  return newId
}

export const updateServiceRecord = async (userId, recordId, serviceData) => {
  const payload = {
    ...serviceData,
    odometer: Number(serviceData.odometer),
    serviceIntervalKm: Number(serviceData.serviceIntervalKm || 3000),
    nextServiceOdometer: Number(serviceData.nextServiceOdometer),
    cost: Number(serviceData.cost || 0),
  }

  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'service_records', recordId)
      await updateDoc(ref, { ...payload, updatedAt: serverTimestamp() })
      return
    } catch (err) {
      console.warn('Firestore updateServiceRecord fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'service_records')
  const updated = list.map((r) => (r.id === recordId ? { ...r, ...payload, updatedAt: new Date().toISOString() } : r))
  setLocalCollection(userId, 'service_records', updated)
}

export const deleteServiceRecord = async (userId, recordId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'service_records', recordId)
      await deleteDoc(ref)
      return
    } catch (err) {
      console.warn('Firestore deleteServiceRecord fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'service_records')
  setLocalCollection(userId, 'service_records', list.filter((r) => r.id !== recordId))
}

/* ================= FUEL STATIONS ================= */
const DEFAULT_STATIONS = [
  { id: 'st_1', name: 'Indian Oil COCO Bunk', brand: 'Indian Oil (IOCL)', location: 'Ring Road', city: 'Bengaluru', state: 'Karnataka', manualPrice: 102.86, isFavorite: true },
  { id: 'st_2', name: 'Bharat Petroleum Highway Hub', brand: 'Bharat Petroleum (BPCL)', location: 'NH 44 Expressway', city: 'Bengaluru', state: 'Karnataka', manualPrice: 102.50, isFavorite: true },
  { id: 'st_3', name: 'Shell Select Outlet', brand: 'Shell', location: 'Whitefield Main Rd', city: 'Bengaluru', state: 'Karnataka', manualPrice: 108.20, isFavorite: false },
]

export const subscribeFuelStations = (userId, callback) => {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(collection(db, 'users', userId, 'fuel_stations'), orderBy('createdAt', 'desc'))
      return onSnapshot(q, (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        callback(list.length > 0 ? list : DEFAULT_STATIONS)
      }, (err) => {
        console.warn('Firestore subscribeFuelStations fallback:', err)
        return subscribeLocalCollection(userId, 'fuel_stations', (items) => {
          callback(items.length > 0 ? items : DEFAULT_STATIONS)
        })
      })
    } catch (err) {
      console.warn('Firestore subscribeFuelStations fallback:', err)
    }
  }

  return subscribeLocalCollection(userId, 'fuel_stations', (items) => {
    callback(items.length > 0 ? items : DEFAULT_STATIONS)
  })
}

export const getFuelStations = async (userId) => {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(collection(db, 'users', userId, 'fuel_stations'), orderBy('createdAt', 'desc'))
      const snap = await getDocs(q)
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      return list.length > 0 ? list : DEFAULT_STATIONS
    } catch (err) {
      console.warn('Firestore getFuelStations fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'fuel_stations')
  return list.length > 0 ? list : DEFAULT_STATIONS
}

export const addFuelStation = async (userId, stationData) => {
  if (isFirebaseConfigured && db) {
    try {
      const colRef = collection(db, 'users', userId, 'fuel_stations')
      const docRef = await addDoc(colRef, {
        ...stationData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return docRef.id
    } catch (err) {
      console.warn('Firestore addFuelStation fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_stations')
  const newId = 'stn_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const newStn = { id: newId, ...stationData, createdAt: new Date().toISOString() }
  setLocalCollection(userId, 'fuel_stations', [newStn, ...(list.length ? list : DEFAULT_STATIONS)])
  return newId
}

export const updateFuelStation = async (userId, stationId, stationData) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_stations', stationId)
      await updateDoc(ref, { ...stationData, updatedAt: serverTimestamp() })
      return
    } catch (err) {
      console.warn('Firestore updateFuelStation fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_stations')
  const source = list.length ? list : DEFAULT_STATIONS
  const updated = source.map((s) => (s.id === stationId ? { ...s, ...stationData, updatedAt: new Date().toISOString() } : s))
  setLocalCollection(userId, 'fuel_stations', updated)
}

export const deleteFuelStation = async (userId, stationId) => {
  if (isFirebaseConfigured && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_stations', stationId)
      await deleteDoc(ref)
      return
    } catch (err) {
      console.warn('Firestore deleteFuelStation fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'fuel_stations')
  const source = list.length ? list : DEFAULT_STATIONS
  setLocalCollection(userId, 'fuel_stations', source.filter((s) => s.id !== stationId))
}
