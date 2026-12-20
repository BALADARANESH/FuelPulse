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
 * Removes undefined / NaN values recursively so Firestore setDoc/addDoc never throws
 * "Unsupported field value: undefined".
 */
const stripUndefined = (val) => {
  if (val === undefined) return undefined
  if (val === null || typeof val !== 'object') {
    return typeof val === 'number' && Number.isNaN(val) ? 0 : val
  }
  if (val instanceof Date || typeof val?.toDate === 'function' || val?._methodName) {
    return val
  }
  if (Array.isArray(val)) {
    return val.map(stripUndefined).filter((v) => v !== undefined)
  }
  const clean = {}
  Object.entries(val).forEach(([k, v]) => {
    if (k === '_pendingSync' || v === undefined) return
    const next = stripUndefined(v)
    if (next !== undefined) clean[k] = next
  })
  return clean
}

const mergeUniqueById = (primary = [], secondary = []) => {
  const map = new Map()
  ;(primary || []).forEach((item) => {
    if (item?.id) map.set(item.id, item)
  })
  ;(secondary || []).forEach((item) => {
    if (item?.id && !map.has(item.id)) map.set(item.id, item)
  })
  return Array.from(map.values())
}

/**
 * Shared instant-cache + live Firestore subscription helper.
 * Emits cached data immediately on mount so tab switches take 0ms and never get stuck spinning.
 * Preserves offline _pendingSync items until they finish uploading to Firestore.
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
          const pendingLocal = getLocalCollection(userId, colName).filter(
            (item) => item?._pendingSync && !rawDocs.some((r) => r.id === item.id)
          )
          // Automatically retry uploading any pending offline items to Cloud Firestore
          pendingLocal.forEach((item) => {
            setDoc(
              doc(db, 'users', userId, colName, item.id),
              stripUndefined({ ...item, updatedAt: serverTimestamp() }),
              { merge: true }
            ).catch(() => {})
          })

          const combined = [...pendingLocal, ...rawDocs]
          const allList = sortField ? sortDescByField(combined, sortField) : combined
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
        stripUndefined({
          ...data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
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
        stripUndefined({
          ...data,
          updatedAt: serverTimestamp(),
        }),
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
      await setDoc(ref, stripUndefined({ ...data, updatedAt: serverTimestamp() }), { merge: true })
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
      const docRef = await addDoc(colRef, stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
      if (!options?.skipUsageTracking) {
        trackUsageEvent(userId, 'details_added', {
          collection: 'vehicles',
          itemId: docRef.id,
          summary: `Added vehicle: ${payload.name} (${payload.regNumber})`,
        })
      }
      return docRef.id
    } catch (err) {
      console.warn('Firestore addVehicle fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'vehicles')
  const newId = vehicleData.id || 'veh_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((v) => v.id === newId)
  const newVeh = { id: newId, ...payload, _pendingSync: true, createdAt: vehicleData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newVeh }
    setLocalCollection(userId, 'vehicles', updated)
  } else {
    setLocalCollection(userId, 'vehicles', [newVeh, ...list])
    if (!options?.skipUsageTracking) {
      trackUsageEvent(userId, 'details_added', {
        collection: 'vehicles',
        itemId: newId,
        summary: `Added vehicle: ${payload.name} (${payload.regNumber})`,
      })
    }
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
  trackUsageEvent(userId, 'details_deleted', {
    collection: 'vehicles',
    itemId: vehicleId,
    summary: `Deleted vehicle (${vehicleId})`,
  })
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
  const payload = stripUndefined({
    ...entryData,
    quantity: Number(entryData.quantity || 0),
    amountPaid: Number(entryData.amountPaid || 0),
    pricePerUnit: Number(entryData.pricePerUnit || 0),
    odometer: Number(entryData.odometer || 0),
    distance: Number(entryData.distance || 0),
    speedometerPrev: Number(entryData.speedometerPrev || 0),
    speedometerCurr: Number(entryData.speedometerCurr || 0),
    hitReserve: Boolean(entryData.hitReserve),
    beforeReserveKm: Number(entryData.beforeReserveKm || 0),
    afterReserveKm: Number(entryData.afterReserveKm || 0),
  })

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
      const docRef = await addDoc(colRef, stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
      if (!options?.skipUsageTracking) {
        trackUsageEvent(userId, 'details_added', {
          collection: 'fuel_entries',
          itemId: docRef.id,
          vehicleId: payload.vehicleId,
          summary:
            payload.entryMode === 'no_refuel'
              ? `Logged Ride Without Refuel (+${payload.distance || 0} km @ Odo ${payload.odometer} km)`
              : `Added Fuel Refill: Rs.${payload.amountPaid} (${payload.quantity}L @ Odo ${payload.odometer} km)`,
        })
      }
      return docRef.id
    } catch (err) {
      console.warn('Firestore addFuelEntry fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_entries')
  const newId = entryData.id || 'fuel_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((e) => e.id === newId)
  const newEntry = { id: newId, ...payload, _pendingSync: true, createdAt: entryData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newEntry }
    setLocalCollection(userId, 'fuel_entries', sortDescByField(updated, 'date'))
  } else {
    setLocalCollection(userId, 'fuel_entries', sortDescByField([newEntry, ...list], 'date'))
    if (!options?.skipUsageTracking) {
      trackUsageEvent(userId, 'details_added', {
        collection: 'fuel_entries',
        itemId: newId,
        vehicleId: payload.vehicleId,
        summary:
          payload.entryMode === 'no_refuel'
            ? `Logged Ride Without Refuel (+${payload.distance || 0} km @ Odo ${payload.odometer} km)`
            : `Added Fuel Refill: Rs.${payload.amountPaid} (${payload.quantity}L @ Odo ${payload.odometer} km)`,
      })
    }
  }
  return newId
}

export const updateFuelEntry = async (userId, entryId, entryData) => {
  const payload = stripUndefined({
    ...entryData,
    quantity: Number(entryData.quantity),
    amountPaid: Number(entryData.amountPaid),
    pricePerUnit: Number(entryData.pricePerUnit),
    odometer: Number(entryData.odometer),
  })

  const db = getDbInstance()
  if (isCloudReady() && db) {
    try {
      const ref = doc(db, 'users', userId, 'fuel_entries', entryId)
      await setDoc(ref, { ...payload, updatedAt: serverTimestamp() }, { merge: true })
      trackUsageEvent(userId, 'details_updated', {
        collection: 'fuel_entries',
        itemId: entryId,
        vehicleId: payload.vehicleId,
        summary: `Updated Fuel Entry: Rs.${payload.amountPaid} (${payload.quantity}L @ Odo ${payload.odometer} km)`,
      })
      return
    } catch (err) {
      console.warn('Firestore updateFuelEntry fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_entries')
  const updated = list.map((e) =>
    e.id === entryId ? { ...e, ...payload, _pendingSync: true, updatedAt: new Date().toISOString() } : e
  )
  setLocalCollection(userId, 'fuel_entries', updated)
  trackUsageEvent(userId, 'details_updated', {
    collection: 'fuel_entries',
    itemId: entryId,
    vehicleId: payload.vehicleId,
    summary: `Updated Fuel Entry: Rs.${payload.amountPaid} (${payload.quantity}L @ Odo ${payload.odometer} km)`,
  })
}

export const deleteFuelEntry = async (userId, entryId) => {
  trackUsageEvent(userId, 'details_deleted', {
    collection: 'fuel_entries',
    itemId: entryId,
    summary: `Deleted fuel entry (${entryId})`,
  })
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
      const docRef = await addDoc(colRef, stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
      if (!options?.skipUsageTracking) {
        trackUsageEvent(userId, 'details_added', {
          collection: 'trips',
          itemId: docRef.id,
          vehicleId: payload.vehicleId,
          summary: `Logged Trip: ${payload.startLocation || 'Start'} -> ${payload.destination || 'End'} (+${payload.distance} km)`,
        })
      }
      return docRef.id
    } catch (err) {
      console.warn('Firestore addTrip fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'trips')
  const newId = tripData.id || 'trip_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((t) => t.id === newId)
  const newTrip = { id: newId, ...payload, _pendingSync: true, createdAt: tripData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newTrip }
    setLocalCollection(userId, 'trips', updated)
  } else {
    setLocalCollection(userId, 'trips', [newTrip, ...list])
    if (!options?.skipUsageTracking) {
      trackUsageEvent(userId, 'details_added', {
        collection: 'trips',
        itemId: newId,
        vehicleId: payload.vehicleId,
        summary: `Logged Trip: ${payload.startLocation || 'Start'} -> ${payload.destination || 'End'} (+${payload.distance} km)`,
      })
    }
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
  trackUsageEvent(userId, 'details_deleted', {
    collection: 'trips',
    itemId: tripId,
    summary: `Deleted trip (${tripId})`,
  })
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
      const docRef = await addDoc(colRef, stripUndefined({
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
      if (!options?.skipUsageTracking) {
        trackUsageEvent(userId, 'details_added', {
          collection: 'service_records',
          itemId: docRef.id,
          vehicleId: payload.vehicleId,
          summary: `Logged Service: ${payload.serviceType || 'Service'} (Rs.${payload.cost} @ Odo ${payload.odometer} km)`,
        })
      }
      return docRef.id
    } catch (err) {
      console.warn('Firestore addServiceRecord fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'service_records')
  const newId = serviceData.id || 'srv_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = list.findIndex((r) => r.id === newId)
  const newRec = { id: newId, ...payload, _pendingSync: true, createdAt: serviceData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...list]
    updated[existingIdx] = { ...updated[existingIdx], ...newRec }
    setLocalCollection(userId, 'service_records', updated)
  } else {
    setLocalCollection(userId, 'service_records', [newRec, ...list])
    if (!options?.skipUsageTracking) {
      trackUsageEvent(userId, 'details_added', {
        collection: 'service_records',
        itemId: newId,
        vehicleId: payload.vehicleId,
        summary: `Logged Service: ${payload.serviceType || 'Service'} (Rs.${payload.cost} @ Odo ${payload.odometer} km)`,
      })
    }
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
  trackUsageEvent(userId, 'details_deleted', {
    collection: 'service_records',
    itemId: recordId,
    summary: `Deleted service record (${recordId})`,
  })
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
  { id: 'st_1', name: 'Indian Oil COCO Bunk', brand: 'Indian Oil (IOCL)', location: 'Ring Road', city: 'Bengaluru', state: 'Karnataka', manualPrice: 108.00, isFavorite: true },
  { id: 'st_2', name: 'Bharat Petroleum Highway Hub', brand: 'Bharat Petroleum (BPCL)', location: 'NH 44 Expressway', city: 'Bengaluru', state: 'Karnataka', manualPrice: 108.00, isFavorite: true },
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
      const docRef = await addDoc(colRef, stripUndefined({
        ...stationData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }))
      if (!options?.skipUsageTracking) {
        trackUsageEvent(userId, 'details_added', {
          collection: 'fuel_stations',
          itemId: docRef.id,
          summary: `Added Station: ${stationData.name || 'Station'} (${stationData.brand || ''})`,
        })
      }
      return docRef.id
    } catch (err) {
      console.warn('Firestore addFuelStation fallback:', err)
    }
  }

  const list = getLocalCollection(userId, 'fuel_stations')
  const baseList = list.length ? list : DEFAULT_STATIONS
  const newId = stationData.id || 'stn_' + Date.now() + Math.random().toString(36).substring(2, 6)
  const existingIdx = baseList.findIndex((s) => s.id === newId)
  const newStn = { id: newId, ...stationData, _pendingSync: true, createdAt: stationData.createdAt || new Date().toISOString() }
  if (existingIdx >= 0) {
    const updated = [...baseList]
    updated[existingIdx] = { ...updated[existingIdx], ...newStn }
    setLocalCollection(userId, 'fuel_stations', updated)
  } else {
    setLocalCollection(userId, 'fuel_stations', [newStn, ...baseList])
    if (!options?.skipUsageTracking) {
      trackUsageEvent(userId, 'details_added', {
        collection: 'fuel_stations',
        itemId: newId,
        summary: `Added Station: ${stationData.name || 'Station'} (${stationData.brand || ''})`,
      })
    }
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
  trackUsageEvent(userId, 'details_deleted', {
    collection: 'fuel_stations',
    itemId: stationId,
    summary: `Deleted fuel station (${stationId})`,
  })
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

  const uidsToScan = Array.from(new Set([...sourceLocalUids, cloudUserId].filter(Boolean)))
  let migratedCount = 0

  const uploadBatch = async (colName, items) => {
    for (const item of items) {
      if (!item?.id) continue
      try {
        await setDoc(
          doc(db, 'users', cloudUserId, colName, item.id),
          stripUndefined({ ...item, updatedAt: serverTimestamp() }),
          { merge: true }
        )
        migratedCount++
      } catch (err) {
        console.warn(`Migration warning (${colName}/${item.id}):`, err)
      }
    }
  }

  for (const srcUid of uidsToScan) {
    await uploadBatch('vehicles', getLocalCollection(srcUid, 'vehicles'))
    await uploadBatch('fuel_entries', getLocalCollection(srcUid, 'fuel_entries'))
    await uploadBatch('trips', getLocalCollection(srcUid, 'trips'))
    await uploadBatch('service_records', getLocalCollection(srcUid, 'service_records'))
    await uploadBatch('fuel_stations', getLocalCollection(srcUid, 'fuel_stations'))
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
 * Background telemetry + audit log tracker for per-user usage stats
 * (appOpens, detailsAdded, detailsDeleted, activity_logs).
 */
export const trackUsageEvent = (userId, eventType, extraMeta = {}) => {
  if (!userId) return
  if (extraMeta?.email && isAdminUser({ email: extraMeta.email })) return

  const nowIso = new Date().toISOString()
  const { summary, collection: colName, itemId, vehicleId, ...profileFields } = extraMeta || {}

  try {
    const profileKey = `fuelpulse_${userId}_profile`
    const existingRaw = localStorage.getItem(profileKey)
    const existing = existingRaw ? JSON.parse(existingRaw) : { id: userId }
    if (isAdminUser(existing)) return

    const updated = {
      ...existing,
      ...profileFields,
      appOpens: Number(existing.appOpens || 0) + (eventType === 'app_open' ? 1 : 0),
      detailsAdded: Number(existing.detailsAdded || 0) + (eventType === 'details_added' ? 1 : 0),
      detailsDeleted: Number(existing.detailsDeleted || 0) + (eventType === 'details_deleted' ? 1 : 0),
      lastActiveAt: nowIso,
    }
    localStorage.setItem(profileKey, JSON.stringify(updated))

    if (summary || colName) {
      const logKey = `fuelpulse_${userId}_activity_logs`
      const prevLogs = (() => {
        try {
          const r = localStorage.getItem(logKey)
          return r ? JSON.parse(r) : []
        } catch {
          return []
        }
      })()
      const logEntry = {
        id: 'act_' + Date.now() + Math.random().toString(36).slice(2, 6),
        eventType,
        collection: colName || 'app',
        itemId: itemId || '',
        vehicleId: vehicleId || '',
        summary: summary || eventType,
        timestampIso: nowIso,
      }
      localStorage.setItem(logKey, JSON.stringify([logEntry, ...prevLogs].slice(0, 120)))
    }
  } catch {
    // ignore storage errors
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    const cloudUpdate = stripUndefined({
      ...profileFields,
      lastActiveAt: nowIso,
      updatedAt: serverTimestamp(),
    })
    if (eventType === 'app_open') cloudUpdate.appOpens = increment(1)
    if (eventType === 'details_added') cloudUpdate.detailsAdded = increment(1)
    if (eventType === 'details_deleted') cloudUpdate.detailsDeleted = increment(1)

    setDoc(doc(db, 'users', userId), cloudUpdate, { merge: true }).catch(() => {})

    if (summary || colName) {
      addDoc(
        collection(db, 'users', userId, 'activity_logs'),
        stripUndefined({
          eventType,
          collection: colName || 'app',
          itemId: itemId || '',
          vehicleId: vehicleId || '',
          summary: summary || eventType,
          timestampIso: nowIso,
          createdAt: serverTimestamp(),
        })
      ).catch(() => {})
    }
  }
}

/**
 * Records an OTA update timing & counter event globally and per-user.
 */
export const recordOtaUpdateEvent = ({
  userId = null,
  userEmail = '',
  displayName = '',
  fromVersion = 'initial',
  toVersion = '',
  trigger = 'auto-sw',
  durationMs = 0,
}) => {
  const nowIso = new Date().toISOString()
  const eventRecord = {
    id: 'ota_' + Date.now() + Math.random().toString(36).slice(2, 6),
    userId: userId || 'anonymous',
    userEmail: userEmail || 'anonymous',
    displayName: displayName || (userEmail ? userEmail.split('@')[0] : 'Rider'),
    fromVersion,
    toVersion,
    trigger,
    durationMs: Number(durationMs || 0),
    appliedAt: nowIso,
  }

  try {
    const raw = localStorage.getItem('fuelpulse_ota_logs')
    const prev = raw ? JSON.parse(raw) : []
    localStorage.setItem('fuelpulse_ota_logs', JSON.stringify([eventRecord, ...prev].slice(0, 100)))
  } catch {
    // ignore storage errors
  }

  const db = getDbInstance()
  if (isCloudReady() && db) {
    setDoc(
      doc(db, 'app_telemetry', 'ota_summary'),
      stripUndefined({
        otaUpdateCount: increment(1),
        lastOtaUpdateAt: nowIso,
        lastVersion: toVersion,
        lastTrigger: trigger,
        lastDurationMs: Number(durationMs || 0),
        lastUserEmail: userEmail || 'anonymous',
        updatedAt: serverTimestamp(),
      }),
      { merge: true }
    ).catch(() => {})

    addDoc(
      collection(db, 'app_telemetry', 'ota_summary', 'events'),
      stripUndefined({
        ...eventRecord,
        createdAt: serverTimestamp(),
      })
    ).catch(() => {})

    if (userId) {
      setDoc(
        doc(db, 'users', userId),
        stripUndefined({
          otaUpdateCount: increment(1),
          lastOtaUpdateAt: nowIso,
          lastAppVersion: toVersion,
          updatedAt: serverTimestamp(),
        }),
        { merge: true }
      ).catch(() => {})
    }
  }

  return eventRecord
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
      const pSnap = await getDoc(doc(db, 'users', uid, 'meta', 'preferences'))
      if (pSnap.exists()) return pSnap.data()
      const legacySnap = await getDoc(doc(db, 'users', uid, 'preferences', 'app'))
      return legacySnap.exists() ? legacySnap.data() : null
    } catch {
      return null
    }
  }

  const [vehicles, fuelEntries, trips, serviceRecords, fuelStations, activityLogs, preferences] =
    await Promise.all([
      readCol('vehicles'),
      readCol('fuel_entries'),
      readCol('trips'),
      readCol('service_records'),
      readCol('fuel_stations'),
      readCol('activity_logs'),
      readPrefs(),
    ])

  return { vehicles, fuelEntries, trips, serviceRecords, fuelStations, activityLogs, preferences }
}

/**
 * Admin Database Inspector: collects EVERY user's sorted folder (alphabetical by username),
 * full A-to-Z vehicles/entries/trips/services/stations/activity logs, plus OTA update timing & counts.
 */
export const getAdminDatabaseOverview = async () => {
  let cloudUsers = []
  let cloudUsersError = null
  let otaSummary = { otaUpdateCount: 0, lastOtaUpdateAt: null, lastVersion: null, lastDurationMs: 0 }
  let otaEvents = []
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
      const [usersSnap, otaSummarySnap, otaEventsSnap] = await Promise.all([
        getDocs(collection(db, 'users')),
        getDoc(doc(db, 'app_telemetry', 'ota_summary')).catch(() => null),
        getDocs(collection(db, 'app_telemetry', 'ota_summary', 'events')).catch(() => null),
      ])

      if (otaSummarySnap?.exists?.()) {
        otaSummary = { ...otaSummary, ...otaSummarySnap.data() }
      }
      if (otaEventsSnap?.docs) {
        otaEvents = otaEventsSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
      }

      cloudUsers = usersSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
      const nonAdminCloudUsers = cloudUsers.filter((u) => !isAdminUser({ email: u.email }))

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
            otaUpdateCount: Number(u.otaUpdateCount || 0),
            lastOtaUpdateAt: u.lastOtaUpdateAt || null,
            lastAppVersion: u.lastAppVersion || null,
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

  // Merge local accounts not in Cloud Firestore
  const localAccountsMap = readJson('fuelpulse_local_accounts', {})
  const localAccounts = Object.values(localAccountsMap)
  localAccounts.forEach((acc) => {
    const uid = acc?.uid
    if (!uid || isAdminUser({ email: acc.email }) || folderMap.has(uid)) return
    const localProf = readJson(`fuelpulse_${uid}_profile`, {})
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
      otaUpdateCount: Number(localProf.otaUpdateCount || 0),
      lastOtaUpdateAt: localProf.lastOtaUpdateAt || null,
      lastAppVersion: localProf.lastAppVersion || null,
      lastActiveAt: localProf.lastActiveAt || acc.createdAt || null,
      createdAt: acc.createdAt || null,
      isVerified: true,
      vehicles: readJson(`fuelpulse_${uid}_vehicles`, []),
      fuelEntries: readJson(`fuelpulse_${uid}_fuel_entries`, []),
      trips: readJson(`fuelpulse_${uid}_trips`, []),
      serviceRecords: readJson(`fuelpulse_${uid}_service_records`, []),
      fuelStations: readJson(`fuelpulse_${uid}_fuel_stations`, []),
      activityLogs: readJson(`fuelpulse_${uid}_activity_logs`, []),
      preferences: readJson(`fuelpulse_${uid}_prefs`, null) || readJson(`fuelpulse_${uid}_preferences`, null),
    })
  })

  // Also merge local device caches even for Cloud accounts (surfaces any unsynced device entries immediately)
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('fuelpulse_') || !key.endsWith('_profile')) continue
      const uid = key.slice('fuelpulse_'.length, -'_profile'.length)
      if (!uid || uid === 'local') continue
      const prof = readJson(key, {})
      if (isAdminUser(prof)) continue

      const localVehicles = readJson(`fuelpulse_${uid}_vehicles`, [])
      const localFuel = readJson(`fuelpulse_${uid}_fuel_entries`, [])
      const localTrips = readJson(`fuelpulse_${uid}_trips`, [])
      const localService = readJson(`fuelpulse_${uid}_service_records`, [])
      const localStations = readJson(`fuelpulse_${uid}_fuel_stations`, [])
      const localActivity = readJson(`fuelpulse_${uid}_activity_logs`, [])
      const localPrefs = readJson(`fuelpulse_${uid}_prefs`, null) || readJson(`fuelpulse_${uid}_preferences`, null)

      const existing = folderMap.get(uid)
      if (existing) {
        existing.appOpens = Math.max(existing.appOpens, Number(prof.appOpens || 0))
        existing.detailsAdded = Math.max(existing.detailsAdded, Number(prof.detailsAdded || 0))
        existing.detailsDeleted = Math.max(existing.detailsDeleted, Number(prof.detailsDeleted || 0))
        existing.otaUpdateCount = Math.max(existing.otaUpdateCount || 0, Number(prof.otaUpdateCount || 0))
        if (!existing.lastOtaUpdateAt && prof.lastOtaUpdateAt) existing.lastOtaUpdateAt = prof.lastOtaUpdateAt
        if (!existing.lastActiveAt && prof.lastActiveAt) existing.lastActiveAt = prof.lastActiveAt

        const hadLocalOnly =
          localFuel.some((l) => !existing.fuelEntries?.some((c) => c.id === l.id)) ||
          localVehicles.some((l) => !existing.vehicles?.some((c) => c.id === l.id))

        existing.vehicles = mergeUniqueById(existing.vehicles, localVehicles)
        existing.fuelEntries = mergeUniqueById(existing.fuelEntries, localFuel)
        existing.trips = mergeUniqueById(existing.trips, localTrips)
        existing.serviceRecords = mergeUniqueById(existing.serviceRecords, localService)
        existing.fuelStations = mergeUniqueById(existing.fuelStations, localStations)
        existing.activityLogs = mergeUniqueById(existing.activityLogs, localActivity)
        if (!existing.preferences && localPrefs) existing.preferences = localPrefs
        if (hadLocalOnly) existing.source = 'Cloud + Device Cache'
        continue
      }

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
        otaUpdateCount: Number(prof.otaUpdateCount || 0),
        lastOtaUpdateAt: prof.lastOtaUpdateAt || null,
        lastAppVersion: prof.lastAppVersion || null,
        lastActiveAt: prof.lastActiveAt || prof.updatedAt || null,
        createdAt: prof.createdAt || null,
        isVerified: Boolean(prof.isVerified),
        vehicles: localVehicles,
        fuelEntries: localFuel,
        trips: localTrips,
        serviceRecords: localService,
        fuelStations: localStations,
        activityLogs: localActivity,
        preferences: localPrefs,
      })
    }
  } catch {
    // ignore storage iteration failure
  }

  // Sort user folders alphabetically, and sort sub-items chronologically inside each folder
  const userFolders = Array.from(folderMap.values())
    .map((folder) => ({
      ...folder,
      fuelEntries: sortDescByField(folder.fuelEntries || [], 'date'),
      trips: sortDescByField(folder.trips || [], 'date'),
      serviceRecords: sortDescByField(folder.serviceRecords || [], 'serviceDate'),
      activityLogs: sortDescByField(folder.activityLogs || [], 'timestampIso'),
    }))
    .sort((a, b) =>
      String(a.username || a.email || '').localeCompare(String(b.username || b.email || ''), undefined, {
        sensitivity: 'base',
      })
    )

  const localOtaLogs = readJson('fuelpulse_ota_logs', [])
  const mergedOtaEvents = mergeUniqueById(otaEvents, localOtaLogs).sort(
    (a, b) => getTimeMs(b.appliedAt || b.createdAt) - getTimeMs(a.appliedAt || a.createdAt)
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
      acc.totalOtaUpdates = Math.max(acc.totalOtaUpdates, Number(otaSummary.otaUpdateCount || 0), mergedOtaEvents.length)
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
      totalOtaUpdates: Math.max(Number(otaSummary.otaUpdateCount || 0), mergedOtaEvents.length),
    }
  )

  return {
    cloudReady: isCloudReady(),
    cloudUsersError,
    userFolders,
    summary,
    otaSummary: {
      ...otaSummary,
      otaUpdateCount: Math.max(Number(otaSummary.otaUpdateCount || 0), mergedOtaEvents.length),
      lastOtaUpdateAt: otaSummary.lastOtaUpdateAt || mergedOtaEvents[0]?.appliedAt || null,
      events: mergedOtaEvents,
    },
    sentVerificationEmails: readJson('fuelpulse_sent_verification_emails', []),
  }
}
