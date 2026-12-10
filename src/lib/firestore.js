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
  orderBy,
  onSnapshot,
  serverTimestamp,
  increment,
} from 'firebase/firestore'
import { getDbInstance, isCloudReady } from './firebase'

/* ================= LOCAL STORAGE CACHE & FALLBACK ADAPTER ================= */
const listeners = new Map()

const notify = (key, data) => {
  const set = listeners.get(key)
  if (set) {
    set.forEach((cb) => cb(data))
  }
}

export const getLocalCollection = (userId, colName) => {
  if (!userId) return []
  const key = `fuelpulse_${userId}_${colName}`
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export const hasLocalCollection = (userId, colName) => {
  if (!userId) return false
  try {
    return localStorage.getItem(`fuelpulse_${userId}_${colName}`) !== null
  } catch {
    return false
  }
}

export const setLocalCollection = (userId, colName, items) => {
  if (!userId) return
  const key = `fuelpulse_${userId}_${colName}`
  try {
    localStorage.setItem(key, JSON.stringify(items))
    notify(key, items)
  } catch (err) {
    console.error('LocalStorage write error:', err)
  }
}

/**
 * Shared instant-cache + live Firestore subscription helper.
 * Emits cached data immediately on mount so tab switches take 0ms and never get stuck spinning.
 */
const subscribeFirestoreCollection = ({
  userId,
  colName,
  callback,
  sortField = 'date',
  filterFn = null,
  transformList = null,
}) => {
  const applyTransform = (rawList) => {
    const filtered = filterFn ? rawList.filter(filterFn) : rawList
    return transformList ? transformList(filtered) : filtered
  }

  let receivedSnapshot = false
  if (hasLocalCollection(userId, colName)) {
    receivedSnapshot = true
    callback(applyTransform(getLocalCollection(userId, colName)))
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    // Failsafe so slow cellular connections never spin indefinitely
    const safetyTimer = setTimeout(() => {
      if (!receivedSnapshot) {
        receivedSnapshot = true
        callback(applyTransform(getLocalCollection(userId, colName)))
      }
    }, 2000)

    try {
      const colRef = collection(db, 'users', userId, colName)
      const unsubSnap = onSnapshot(
        colRef,
        (snap) => {
          receivedSnapshot = true
          clearTimeout(safetyTimer)
          const rawDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          const allList = sortField ? sortDescByField(rawDocs, sortField) : rawDocs
          setLocalCollection(userId, colName, allList)
          callback(applyTransform(allList))
        },
        (err) => {
          receivedSnapshot = true
          clearTimeout(safetyTimer)
          console.warn(`Firestore subscribe ${colName} fallback:`, err)
          callback(applyTransform(getLocalCollection(userId, colName)))
        }
      )

      return () => {
        clearTimeout(safetyTimer)
        unsubSnap()
      }
    } catch (err) {
      clearTimeout(safetyTimer)
      console.warn(`Firestore subscribe ${colName} error:`, err)
    }
  }

  return subscribeLocalCollection(userId, colName, (items) => {
    callback(transformList ? transformList(items) : items)
  }, filterFn)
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

  const initial = getLocalCollection(userId, colName)
  handler(initial)

  return () => {
    const set = listeners.get(key)
    if (set) set.delete(handler)
  }
}

const getTimeMs = (val) => {
  if (!val) return 0
  if (val?.toDate) return val.toDate().getTime()
  const t = new Date(val).getTime()
  return isNaN(t) ? 0 : t
}

const sortDescByField = (items, field = 'date') => {
  return [...items].sort((a, b) => getTimeMs(b[field]) - getTimeMs(a[field]))
}

/* ================= USER PROFILE & PREFERENCES ================= */
export const createProfile = async (userId, data) => {
  const key = `fuelpulse_${userId}_profile`
  const localObj = { ...data, id: userId, updatedAt: new Date().toISOString() }
  localStorage.setItem(key, JSON.stringify(localObj))

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId)
      await setDoc(
        ref,
        {
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      return
    } catch (err) {
      console.warn('Firestore fallback on createProfile:', err)
    }
  }
}

export const getProfile = async (userId) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId)
      const snap = await getDoc(ref)
      if (snap.exists()) {
        const profileData = { id: snap.id, ...snap.data() }
        localStorage.setItem(`fuelpulse_${userId}_profile`, JSON.stringify(profileData))
        return profileData
      }
    } catch (err) {
      console.warn('Firestore fallback on getProfile:', err)
    }
  }
  const key = `fuelpulse_${userId}_profile`
  const raw = localStorage.getItem(key)
  return raw ? JSON.parse(raw) : null
}

export const updateProfile = async (userId, data) => {
  const current = (await getProfile(userId)) || {}
  const key = `fuelpulse_${userId}_profile`
  localStorage.setItem(
    key,
    JSON.stringify({ ...current, ...data, updatedAt: new Date().toISOString() })
  )

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId)
      await setDoc(
        ref,
        {
          ...data,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
      return
    } catch (err) {
      console.warn('Firestore fallback on updateProfile:', err)
    }
  }
}

export const getPreferences = async (userId) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'meta', 'preferences')
      const snap = await getDoc(ref)
      if (snap.exists()) {
        const prefs = snap.data()
        localStorage.setItem(`fuelpulse_${userId}_prefs`, JSON.stringify(prefs))
        return prefs
      }
    } catch (err) {
      console.warn('Firestore fallback on getPreferences:', err)
    }
  }
  const key = `fuelpulse_${userId}_prefs`
  const raw = localStorage.getItem(key)
  return raw ? JSON.parse(raw) : { theme: 'dark', reminderKm: 500 }
}

export const updatePreferences = async (userId, data) => {
  const key = `fuelpulse_${userId}_prefs`
  const current = (() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) : {}
    } catch {
      return {}
    }
  })()
  localStorage.setItem(key, JSON.stringify({ ...current, ...data }))

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'meta', 'preferences')
      await setDoc(ref, { ...data, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore fallback on updatePreferences:', err)
    }
  }
}

/* ================= VEHICLES ================= */
export const subscribeVehicles = (userId, callback) => {
  return subscribeFirestoreCollection({
    userId,
    colName: 'vehicles',
    sortField: 'createdAt',
    callback,
  })
}

export const getVehicles = async (userId) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'vehicles'))
      const list = sortDescByField(
        snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'createdAt'
      )
      setLocalCollection(userId, 'vehicles', list)
      return list
    } catch (err) {
      console.warn('Firestore getVehicles fallback:', err)
    }
  }
  return getLocalCollection(userId, 'vehicles')
}

export const getVehicle = async (userId, vehicleId) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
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

export const addVehicle = async (userId, vehicleData, options = {}) => {
  const payload = {
    ...vehicleData,
    regNumber: (vehicleData.regNumber || '').trim().toUpperCase(),
    currentOdometer: Number(vehicleData.currentOdometer || vehicleData.initialOdometer || 0),
    initialOdometer: Number(vehicleData.initialOdometer || 0),
    serviceIntervalKm: Number(vehicleData.serviceIntervalKm || 3000),
    lastServiceOdometer: Number(vehicleData.lastServiceOdometer || vehicleData.initialOdometer || 0),
    tankCapacity: Number(vehicleData.tankCapacity || 0),
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      if (vehicleData.id) {
        const ref = doc(db, 'users', userId, 'vehicles', vehicleData.id)
        await setDoc(
          ref,
          {
            ...payload,
            createdAt: vehicleData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
        return vehicleData.id
      }
      const colRef = collection(db, 'users', userId, 'vehicles')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
      return docRef.id
    } catch (err) {
      console.warn('Firestore addVehicle fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'vehicles')
  const newId = vehicleData.id || 'veh_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((v) => v.id === newId)
  const newVeh = { id: newId, ...payload, createdAt: vehicleData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newVeh }
    setLocalCollection(userId, 'vehicles', updated)
  } else {
    setLocalCollection(userId, 'vehicles', [newVeh, ...list])
    if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
  }
  return newId
}

export const updateVehicle = async (userId, vehicleId, vehicleData) => {
  const updatePayload = { ...vehicleData }
  if (updatePayload.regNumber !== undefined) {
    updatePayload.regNumber = String(updatePayload.regNumber).trim().toUpperCase()
  }
  if (updatePayload.currentOdometer !== undefined) {
    updatePayload.currentOdometer = Number(updatePayload.currentOdometer)
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'vehicles', vehicleId)
      await setDoc(ref, { ...updatePayload, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore updateVehicle fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'vehicles')
  const updated = list.map((v) =>
    v.id === vehicleId ? { ...v, ...updatePayload, updatedAt: new Date().toISOString() } : v
  )
  setLocalCollection(userId, 'vehicles', updated)
}

export const deleteVehicle = async (userId, vehicleId) => {
  trackUsageEvent(userId, 'details_deleted')
  const db = getDbInstance()
  if (isCloudReady() && db) {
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
  return subscribeFirestoreCollection({
    userId,
    colName: 'fuel_entries',
    sortField: 'date',
    filterFn,
    callback,
  })
}

export const getFuelEntries = async (userId, vehicleId = null) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'fuel_entries'))
      const allList = sortDescByField(
        snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'date'
      )
      setLocalCollection(userId, 'fuel_entries', allList)
      return vehicleId ? allList.filter((e) => e.vehicleId === vehicleId) : allList
    } catch (err) {
      console.warn('Firestore getFuelEntries fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'fuel_entries')
  return vehicleId ? list.filter((e) => e.vehicleId === vehicleId) : list
}

export const addFuelEntry = async (userId, entryData, options = {}) => {
  const payload = {
    ...entryData,
    quantity: Number(entryData.quantity),
    amountPaid: Number(entryData.amountPaid),
    pricePerUnit: Number(entryData.pricePerUnit),
    odometer: Number(entryData.odometer),
  }

  // Update vehicle current odometer if higher (unless skipped during historical restore)
  if (!options.skipOdometerSync) {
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
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      if (entryData.id) {
        const ref = doc(db, 'users', userId, 'fuel_entries', entryData.id)
        await setDoc(
          ref,
          {
            ...payload,
            createdAt: entryData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
        return entryData.id
      }
      const colRef = collection(db, 'users', userId, 'fuel_entries')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
      return docRef.id
    } catch (err) {
      console.warn('Firestore addFuelEntry fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_entries')
  const newId = entryData.id || 'fuel_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((e) => e.id === newId)
  const newEntry = { id: newId, ...payload, createdAt: entryData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newEntry }
    setLocalCollection(userId, 'fuel_entries', sortDescByField(updated, 'date'))
  } else {
    setLocalCollection(userId, 'fuel_entries', sortDescByField([newEntry, ...list], 'date'))
    if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
  }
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

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_entries', entryId)
      await setDoc(ref, { ...payload, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore updateFuelEntry fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_entries')
  const updated = list.map((e) =>
    e.id === entryId ? { ...e, ...payload, updatedAt: new Date().toISOString() } : e
  )
  setLocalCollection(userId, 'fuel_entries', updated)
}

export const deleteFuelEntry = async (userId, entryId) => {
  trackUsageEvent(userId, 'details_deleted')
  const db = getDbInstance()
  if (isCloudReady() && db) {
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
  return subscribeFirestoreCollection({
    userId,
    colName: 'trips',
    sortField: 'date',
    filterFn,
    callback,
  })
}

export const getTrips = async (userId, vehicleId = null) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'trips'))
      const allList = sortDescByField(
        snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'date'
      )
      setLocalCollection(userId, 'trips', allList)
      return vehicleId ? allList.filter((t) => t.vehicleId === vehicleId) : allList
    } catch (err) {
      console.warn('Firestore getTrips fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'trips')
  return vehicleId ? list.filter((t) => t.vehicleId === vehicleId) : list
}

export const addTrip = async (userId, tripData, options = {}) => {
  const startOdo = Number(tripData.startOdometer)
  const endOdo = Number(tripData.endOdometer)
  const distance = tripData.distance !== undefined ? Number(tripData.distance) : endOdo - startOdo

  const payload = {
    ...tripData,
    startOdometer: startOdo,
    endOdometer: endOdo,
    distance: distance > 0 ? distance : 0,
  }

  if (!options.skipOdometerSync) {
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
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      if (tripData.id) {
        const ref = doc(db, 'users', userId, 'trips', tripData.id)
        await setDoc(
          ref,
          {
            ...payload,
            createdAt: tripData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
        return tripData.id
      }
      const colRef = collection(db, 'users', userId, 'trips')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
      return docRef.id
    } catch (err) {
      console.warn('Firestore addTrip fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'trips')
  const newId = tripData.id || 'trip_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((t) => t.id === newId)
  const newTrip = { id: newId, ...payload, createdAt: tripData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newTrip }
    setLocalCollection(userId, 'trips', updated)
  } else {
    setLocalCollection(userId, 'trips', [newTrip, ...list])
    if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
  }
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

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'trips', tripId)
      await setDoc(ref, { ...payload, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore updateTrip fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'trips')
  const updated = list.map((t) =>
    t.id === tripId ? { ...t, ...payload, updatedAt: new Date().toISOString() } : t
  )
  setLocalCollection(userId, 'trips', updated)
}

export const deleteTrip = async (userId, tripId) => {
  trackUsageEvent(userId, 'details_deleted')
  const db = getDbInstance()
  if (isCloudReady() && db) {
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
  return subscribeFirestoreCollection({
    userId,
    colName: 'service_records',
    sortField: 'serviceDate',
    filterFn,
    callback,
  })
}

export const getServiceRecords = async (userId, vehicleId = null) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'service_records'))
      const allList = sortDescByField(
        snap.docs.map((d) => ({ id: d.id, ...d.data() })),
        'serviceDate'
      )
      setLocalCollection(userId, 'service_records', allList)
      return vehicleId ? allList.filter((s) => s.vehicleId === vehicleId) : allList
    } catch (err) {
      console.warn('Firestore getServiceRecords fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'service_records')
  return vehicleId ? list.filter((s) => s.vehicleId === vehicleId) : list
}

export const addServiceRecord = async (userId, serviceData, options = {}) => {
  const odo = Number(serviceData.odometer)
  const interval = Number(serviceData.serviceIntervalKm || 3000)
  const nextOdo = Number(serviceData.nextServiceOdometer || odo + interval)

  const payload = {
    ...serviceData,
    odometer: odo,
    serviceIntervalKm: interval,
    nextServiceOdometer: nextOdo,
    cost: Number(serviceData.cost || 0),
  }

  if (!options.skipOdometerSync) {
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
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      if (serviceData.id) {
        const ref = doc(db, 'users', userId, 'service_records', serviceData.id)
        await setDoc(
          ref,
          {
            ...payload,
            createdAt: serviceData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
        return serviceData.id
      }
      const colRef = collection(db, 'users', userId, 'service_records')
      const docRef = await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
      return docRef.id
    } catch (err) {
      console.warn('Firestore addServiceRecord fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'service_records')
  const newId = serviceData.id || 'srv_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((r) => r.id === newId)
  const newRec = { id: newId, ...payload, createdAt: serviceData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newRec }
    setLocalCollection(userId, 'service_records', updated)
  } else {
    setLocalCollection(userId, 'service_records', [newRec, ...list])
    if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
  }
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

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'service_records', recordId)
      await setDoc(ref, { ...payload, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore updateServiceRecord fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'service_records')
  const updated = list.map((r) =>
    r.id === recordId ? { ...r, ...payload, updatedAt: new Date().toISOString() } : r
  )
  setLocalCollection(userId, 'service_records', updated)
}

export const deleteServiceRecord = async (userId, recordId) => {
  trackUsageEvent(userId, 'details_deleted')
  const db = getDbInstance()
  if (isCloudReady() && db) {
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
  return subscribeFirestoreCollection({
    userId,
    colName: 'fuel_stations',
    sortField: null,
    transformList: (items) => (items.length > 0 ? items : DEFAULT_STATIONS),
    callback,
  })
}

export const getFuelStations = async (userId) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const snap = await getDocs(collection(db, 'users', userId, 'fuel_stations'))
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      return list.length > 0 ? list : DEFAULT_STATIONS
    } catch (err) {
      console.warn('Firestore getFuelStations fallback:', err)
    }
  }
  const list = getLocalCollection(userId, 'fuel_stations')
  return list.length > 0 ? list : DEFAULT_STATIONS
}

export const addFuelStation = async (userId, stationData, options = {}) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      if (stationData.id) {
        const ref = doc(db, 'users', userId, 'fuel_stations', stationData.id)
        await setDoc(
          ref,
          {
            ...stationData,
            createdAt: stationData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
        return stationData.id
      }
      const colRef = collection(db, 'users', userId, 'fuel_stations')
      const docRef = await addDoc(colRef, {
        ...stationData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
      return docRef.id
    } catch (err) {
      console.warn('Firestore addFuelStation fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_stations')
  const baseList = list.length ? list : DEFAULT_STATIONS
  const newId = stationData.id || 'stn_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = baseList.findIndex((s) => s.id === newId)
  const newStn = { id: newId, ...stationData, createdAt: stationData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...baseList]
    updated[existingIdx] = { ...updated[existingIdx], ...newStn }
    setLocalCollection(userId, 'fuel_stations', updated)
  } else {
    setLocalCollection(userId, 'fuel_stations', [newStn, ...baseList])
    if (!options?.skipUsageTracking) trackUsageEvent(userId, 'details_added')
  }
  return newId
}

export const updateFuelStation = async (userId, stationId, stationData) => {
  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_stations', stationId)
      await setDoc(ref, { ...stationData, updatedAt: serverTimestamp() }, { merge: true })
      return
    } catch (err) {
      console.warn('Firestore updateFuelStation fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_stations')
  const source = list.length ? list : DEFAULT_STATIONS
  const updated = source.map((s) =>
    s.id === stationId ? { ...s, ...stationData, updatedAt: new Date().toISOString() } : s
  )
  setLocalCollection(userId, 'fuel_stations', updated)
}

export const deleteFuelStation = async (userId, stationId) => {
  trackUsageEvent(userId, 'details_deleted')
  const db = getDbInstance()
  if (isCloudReady() && db) {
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

/* ================= CLOUD SYNC MIGRATION & BACKUP ================= */

/**
 * Migrate any local browser data (e.g. from local UID(s)) into Cloud Firestore for cloudUserId
 */
export const migrateLocalDataToCloud = async (cloudUserId, sourceLocalUids = []) => {
  const db = getDbInstance()
  if (!isCloudReady() || !db || !cloudUserId) return { migratedCount: 0 }

  // Also check cloudUserId's own local cache in case user saved offline while signed in
  const uidsToScan = Array.from(new Set([...sourceLocalUids, cloudUserId].filter(Boolean)))
  let migratedCount = 0

  for (const srcUid of uidsToScan) {
    const vehicles = getLocalCollection(srcUid, 'vehicles')
    for (const v of vehicles) {
      if (!v?.id) continue
      await setDoc(
        doc(db, 'users', cloudUserId, 'vehicles', v.id),
        { ...v, updatedAt: serverTimestamp() },
        { merge: true }
      )
      migratedCount++
    }

    const fuelEntries = getLocalCollection(srcUid, 'fuel_entries')
    for (const e of fuelEntries) {
      if (!e?.id) continue
      await setDoc(
        doc(db, 'users', cloudUserId, 'fuel_entries', e.id),
        { ...e, updatedAt: serverTimestamp() },
        { merge: true }
      )
      migratedCount++
    }

    const trips = getLocalCollection(srcUid, 'trips')
    for (const t of trips) {
      if (!t?.id) continue
      await setDoc(
        doc(db, 'users', cloudUserId, 'trips', t.id),
        { ...t, updatedAt: serverTimestamp() },
        { merge: true }
      )
      migratedCount++
    }

    const services = getLocalCollection(srcUid, 'service_records')
    for (const s of services) {
      if (!s?.id) continue
      await setDoc(
        doc(db, 'users', cloudUserId, 'service_records', s.id),
        { ...s, updatedAt: serverTimestamp() },
        { merge: true }
      )
      migratedCount++
    }

    const stations = getLocalCollection(srcUid, 'fuel_stations')
    for (const st of stations) {
      if (!st?.id) continue
      await setDoc(
        doc(db, 'users', cloudUserId, 'fuel_stations', st.id),
        { ...st, updatedAt: serverTimestamp() },
        { merge: true }
      )
      migratedCount++
    }
  }

  return { migratedCount }
}

/**
 * Export complete user dataset as a portable JSON object
 */
export const exportAllUserData = async (userId) => {
  const [profile, preferences, vehicles, fuelEntries, trips, serviceRecords, fuelStations] =
    await Promise.all([
      getProfile(userId),
      getPreferences(userId),
      getVehicles(userId),
      getFuelEntries(userId),
      getTrips(userId),
      getServiceRecords(userId),
      getFuelStations(userId),
    ])

  return {
    app: 'FuelPulse',
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    profile,
    preferences,
    vehicles,
    fuelEntries,
    trips,
    serviceRecords,
    fuelStations,
  }
}

/**
 * Import & merge complete user dataset into active storage (Cloud Firestore or Local)
 */
export const importAllUserData = async (userId, backupData) => {
  if (!userId || !backupData) throw new Error('Invalid backup data.')

  let importedCount = 0

  if (Array.isArray(backupData.vehicles)) {
    for (const v of backupData.vehicles) {
      await addVehicle(userId, v, { skipUsageTracking: true })
      importedCount++
    }
  }

  if (Array.isArray(backupData.fuelEntries)) {
    for (const e of backupData.fuelEntries) {
      await addFuelEntry(userId, e, { skipOdometerSync: true, skipUsageTracking: true })
      importedCount++
    }
  }

  if (Array.isArray(backupData.trips)) {
    for (const t of backupData.trips) {
      await addTrip(userId, t, { skipOdometerSync: true, skipUsageTracking: true })
      importedCount++
    }
  }

  if (Array.isArray(backupData.serviceRecords)) {
    for (const s of backupData.serviceRecords) {
      await addServiceRecord(userId, s, { skipOdometerSync: true, skipUsageTracking: true })
      importedCount++
    }
  }

  if (Array.isArray(backupData.fuelStations)) {
    for (const st of backupData.fuelStations) {
      await addFuelStation(userId, st, { skipUsageTracking: true })
      importedCount++
    }
  }

  if (backupData.preferences) {
    await updatePreferences(userId, backupData.preferences)
  }

  return { importedCount }
}

export const ADMIN_EMAIL = 'dailythirukkurall@gmail.com'

export const isAdminUser = (user) =>
  String(user?.email || '').trim().toLowerCase() === ADMIN_EMAIL

/**
 * Background telemetry tracker for per-user usage stats (appOpens, detailsAdded, detailsDeleted).
 * Automatically updates both local cache and Cloud Firestore without blocking UI.
 */
export const trackUsageEvent = (userId, eventType, extraMeta = {}) => {
  if (!userId) return
  if (extraMeta?.email && isAdminUser({ email: extraMeta.email })) return

  const nowIso = new Date().toISOString()

  try {
    const profileKey = `fuelpulse_${userId}_profile`
    const existingRaw = localStorage.getItem(profileKey)
    const existing = existingRaw ? JSON.parse(existingRaw) : { id: userId }
    if (isAdminUser(existing)) return

    const updated = {
      ...existing,
      ...extraMeta,
      appOpens: Number(existing.appOpens || 0) + (eventType === 'app_open' ? 1 : 0),
      detailsAdded: Number(existing.detailsAdded || 0) + (eventType === 'details_added' ? 1 : 0),
      detailsDeleted: Number(existing.detailsDeleted || 0) + (eventType === 'details_deleted' ? 1 : 0),
      lastActiveAt: nowIso,
    }
    localStorage.setItem(profileKey, JSON.stringify(updated))
  } catch {
    // ignore storage errors
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    const cloudUpdate = {
      ...extraMeta,
      lastActiveAt: nowIso,
      updatedAt: serverTimestamp(),
    }
    if (eventType === 'app_open') cloudUpdate.appOpens = increment(1)
    if (eventType === 'details_added') cloudUpdate.detailsAdded = increment(1)
    if (eventType === 'details_deleted') cloudUpdate.detailsDeleted = increment(1)

    setDoc(doc(db, 'users', userId), cloudUpdate, { merge: true }).catch(() => {})
  }
}

const fetchUserSubCollectionsCloud = async (db, uid) => {
  const readCol = async (colName) => {
    try {
      const snap = await getDocs(collection(db, 'users', uid, colName))
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    } catch {
      return []
    }
  }

  const readPrefs = async () => {
    try {
      const pSnap = await getDoc(doc(db, 'users', uid, 'preferences', 'app'))
      return pSnap.exists() ? pSnap.data() : null
    } catch {
      return null
    }
  }

  const [vehicles, fuelEntries, trips, serviceRecords, fuelStations, preferences] = await Promise.all([
    readCol('vehicles'),
    readCol('fuel_entries'),
    readCol('trips'),
    readCol('service_records'),
    readCol('fuel_stations'),
    readPrefs(),
  ])

  return { vehicles, fuelEntries, trips, serviceRecords, fuelStations, preferences }
}

/**
 * Admin Database Inspector: collects EVERY user's sorted folder (alphabetical by username)
 * along with app usage telemetry (appOpens, detailsAdded, detailsDeleted, lastActiveAt)
 * and complete subcollections (vehicles, fuelEntries, trips, serviceRecords, fuelStations, preferences).
 */
export const getAdminDatabaseOverview = async () => {
  let cloudUsers = []
  let cloudUsersError = null
  const folderMap = new Map()

  const readJson = (key, fallback = []) => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? JSON.parse(raw) : fallback
    } catch {
      return fallback
    }
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const usersSnap = await getDocs(collection(db, 'users'))
      cloudUsers = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() }))

      const nonAdminCloudUsers = cloudUsers.filter(
        (u) => !isAdminUser({ email: u.email })
      )

      const folderResults = await Promise.all(
        nonAdminCloudUsers.map(async (u) => {
          const cols = await fetchUserSubCollectionsCloud(db, u.id)
          const rawName = u.displayName || (u.email ? u.email.split('@')[0] : '') || u.id
          return {
            uid: u.id,
            username: rawName,
            displayName: u.displayName || rawName,
            email: u.email || '—',
            source: 'Cloud Firestore',
            appOpens: Number(u.appOpens || 0),
            detailsAdded: Number(u.detailsAdded || 0),
            detailsDeleted: Number(u.detailsDeleted || 0),
            lastActiveAt: u.lastActiveAt || u.updatedAt || u.createdAt || null,
            createdAt: u.createdAt || null,
            isVerified: Boolean(u.isVerified),
            ...cols,
          }
        })
      )

      folderResults.forEach((folder) => {
        folderMap.set(folder.uid, folder)
      })
    } catch (err) {
      cloudUsersError = err?.code || err?.message || 'permission-denied'
    }
  }

  // Merge any local cached users not present in Cloud Firestore
  const localAccountsMap = readJson('fuelpulse_local_accounts', {})
  const localAccounts = Object.values(localAccountsMap)
  localAccounts.forEach((acc) => {
    const uid = acc?.uid
    if (!uid || isAdminUser({ email: acc.email }) || folderMap.has(uid)) return
    const localProf = readJson(`fuelpulse_${uid}_profile`, {})
    const vehicles = readJson(`fuelpulse_${uid}_vehicles`, [])
    const fuelEntries = readJson(`fuelpulse_${uid}_fuel_entries`, [])
    const trips = readJson(`fuelpulse_${uid}_trips`, [])
    const serviceRecords = readJson(`fuelpulse_${uid}_service_records`, [])
    const fuelStations = readJson(`fuelpulse_${uid}_fuel_stations`, [])
    const preferences = readJson(`fuelpulse_${uid}_preferences`, null)
    const rawName = localProf.displayName || acc.displayName || acc.email?.split('@')[0] || uid

    folderMap.set(uid, {
      uid,
      username: rawName,
      displayName: rawName,
      email: acc.email || localProf.email || '—',
      source: 'Local Cache',
      appOpens: Number(localProf.appOpens || 0),
      detailsAdded: Number(localProf.detailsAdded || 0),
      detailsDeleted: Number(localProf.detailsDeleted || 0),
      lastActiveAt: localProf.lastActiveAt || acc.createdAt || null,
      createdAt: acc.createdAt || null,
      isVerified: true,
      vehicles,
      fuelEntries,
      trips,
      serviceRecords,
      fuelStations,
      preferences,
    })
  })

  // Also scan any fuelpulse_*_profile keys in localStorage for cloud accounts when Firestore rules block cross-user reads
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('fuelpulse_') || !key.endsWith('_profile')) continue
      const uid = key.slice('fuelpulse_'.length, -'_profile'.length)
      if (!uid || uid === 'local') continue
      const prof = readJson(key, {})
      if (isAdminUser(prof)) continue

      const existing = folderMap.get(uid)
      if (existing) {
        existing.appOpens = Math.max(existing.appOpens, Number(prof.appOpens || 0))
        existing.detailsAdded = Math.max(existing.detailsAdded, Number(prof.detailsAdded || 0))
        existing.detailsDeleted = Math.max(existing.detailsDeleted, Number(prof.detailsDeleted || 0))
        if (!existing.lastActiveAt && prof.lastActiveAt) existing.lastActiveAt = prof.lastActiveAt
        continue
      }

      const vehicles = readJson(`fuelpulse_${uid}_vehicles`, [])
      const fuelEntries = readJson(`fuelpulse_${uid}_fuel_entries`, [])
      const trips = readJson(`fuelpulse_${uid}_trips`, [])
      const serviceRecords = readJson(`fuelpulse_${uid}_service_records`, [])
      const fuelStations = readJson(`fuelpulse_${uid}_fuel_stations`, [])
      const preferences = readJson(`fuelpulse_${uid}_preferences`, null)
      const rawName = prof.displayName || (prof.email ? prof.email.split('@')[0] : '') || uid

      folderMap.set(uid, {
        uid,
        username: rawName,
        displayName: rawName,
        email: prof.email || '—',
        source: 'Device Cache',
        appOpens: Number(prof.appOpens || 0),
        detailsAdded: Number(prof.detailsAdded || 0),
        detailsDeleted: Number(prof.detailsDeleted || 0),
        lastActiveAt: prof.lastActiveAt || prof.updatedAt || null,
        createdAt: prof.createdAt || null,
        isVerified: Boolean(prof.isVerified),
        vehicles,
        fuelEntries,
        trips,
        serviceRecords,
        fuelStations,
        preferences,
      })
    }
  } catch {
    // ignore storage iteration failure
  }

  // Sort all user folders alphabetically by username / email
  const userFolders = Array.from(folderMap.values()).sort((a, b) =>
    String(a.username || a.email || '').localeCompare(String(b.username || b.email || ''), undefined, {
      sensitivity: 'base',
    })
  )

  const summary = userFolders.reduce(
    (acc, folder) => {
      acc.totalUsers += 1
      acc.totalAppOpens += Number(folder.appOpens || 0)
      acc.totalDetailsAdded += Number(folder.detailsAdded || 0)
      acc.totalDetailsDeleted += Number(folder.detailsDeleted || 0)
      acc.totalVehicles += folder.vehicles?.length || 0
      acc.totalFuelEntries += folder.fuelEntries?.length || 0
      acc.totalTrips += folder.trips?.length || 0
      acc.totalServiceRecords += folder.serviceRecords?.length || 0
      acc.totalFuelStations += folder.fuelStations?.length || 0
      return acc
    },
    {
      totalUsers: 0,
      totalAppOpens: 0,
      totalDetailsAdded: 0,
      totalDetailsDeleted: 0,
      totalVehicles: 0,
      totalFuelEntries: 0,
      totalTrips: 0,
      totalServiceRecords: 0,
      totalFuelStations: 0,
    }
  )

  const sentVerificationEmails = readJson('fuelpulse_sent_verification_emails', [])

  return {
    cloudReady: isCloudReady(),
    cloudUsersError,
    userFolders,
    summary,
    sentVerificationEmails,
  }
}
