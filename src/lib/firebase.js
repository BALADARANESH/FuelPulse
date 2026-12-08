import { initializeApp, getApps, getApp, deleteApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const RUNTIME_CONFIG_KEY = 'fuelpulse_firebase_config'

const isValidKey = (val) => {
  return Boolean(
    val &&
    typeof val === 'string' &&
    val.trim().length > 8 &&
    val !== 'your_api_key_here' &&
    !val.includes('Dummy')
  )
}

/**
 * Parse Firebase config from JS snippet, JSON string, or .env lines
 */
export const parseFirebaseConfig = (rawInput) => {
  if (!rawInput) return null
  if (typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    return isValidKey(rawInput.apiKey) && rawInput.projectId ? rawInput : null
  }

  const text = String(rawInput).trim()

  // 1. Try direct JSON parse
  try {
    const parsed = JSON.parse(text)
    if (isValidKey(parsed.apiKey) && parsed.projectId) return parsed
  } catch {
    // continue to regex extraction
  }

  // 2. Try extracting from .env format (VITE_FIREBASE_API_KEY=...)
  const envExtract = (envKey) => {
    const m = text.match(new RegExp(`${envKey}\\s*=\\s*["']?([^"'\\s\\r\\n]+)["']?`, 'i'))
    return m ? m[1].trim() : ''
  }

  // 3. Try extracting from JS object (apiKey: "..." or apiKey: '...')
  const jsExtract = (prop) => {
    const m = text.match(new RegExp(`["']?${prop}["']?\\s*:\\s*["']([^"']+)["']`))
    return m ? m[1].trim() : ''
  }

  const config = {
    apiKey: jsExtract('apiKey') || envExtract('VITE_FIREBASE_API_KEY'),
    authDomain: jsExtract('authDomain') || envExtract('VITE_FIREBASE_AUTH_DOMAIN'),
    projectId: jsExtract('projectId') || envExtract('VITE_FIREBASE_PROJECT_ID'),
    storageBucket: jsExtract('storageBucket') || envExtract('VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: jsExtract('messagingSenderId') || envExtract('VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: jsExtract('appId') || envExtract('VITE_FIREBASE_APP_ID'),
  }

  if (!config.authDomain && config.projectId) {
    config.authDomain = `${config.projectId}.firebaseapp.com`
  }
  if (!config.storageBucket && config.projectId) {
    config.storageBucket = `${config.projectId}.appspot.com`
  }

  if (isValidKey(config.apiKey) && config.projectId) {
    return config
  }

  return null
}

/**
 * Check URL params for 1-tap cloud pairing (?cloudConfig=base64)
 */
const checkUrlForCloudConfig = () => {
  if (typeof window === 'undefined') return null
  try {
    const params = new URLSearchParams(window.location.search)
    const encoded = params.get('cloudConfig')
    if (encoded) {
      const decoded = decodeURIComponent(atob(encoded))
      const parsed = parseFirebaseConfig(decoded)
      if (parsed) {
        localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(parsed))
        // Clean URL without reloading
        params.delete('cloudConfig')
        const cleanSearch = params.toString()
        const newUrl = window.location.pathname + (cleanSearch ? `?${cleanSearch}` : '') + window.location.hash
        window.history.replaceState({}, document.title, newUrl)
        return parsed
      }
    }
  } catch (err) {
    console.warn('Could not parse URL cloudConfig:', err)
  }
  return null
}

export const getRuntimeFirebaseConfig = () => {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(RUNTIME_CONFIG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return isValidKey(parsed?.apiKey) && parsed?.projectId ? parsed : null
  } catch {
    return null
  }
}

export const getEnvFirebaseConfig = () => {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID
  if (!isValidKey(apiKey) || !projectId) return null
  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com`,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  }
}

export const getActiveFirebaseConfig = () => {
  return getEnvFirebaseConfig() || getRuntimeFirebaseConfig()
}

let app = null
let auth = null
let db = null
let storage = null
let cloudReady = false

export const initFirebaseServices = () => {
  checkUrlForCloudConfig()
  const activeConfig = getActiveFirebaseConfig()

  if (!activeConfig) {
    cloudReady = false
    app = null
    auth = null
    db = null
    storage = null
    return false
  }

  try {
    if (getApps().length > 0) {
      const existing = getApp()
      if (existing.options?.apiKey === activeConfig.apiKey && existing.options?.projectId === activeConfig.projectId) {
        app = existing
      } else {
        // Re-create if config changed
        deleteApp(existing).catch(() => {})
        app = initializeApp(activeConfig, 'fuelpulse-cloud-' + Date.now())
      }
    } else {
      app = initializeApp(activeConfig)
    }

    auth = getAuth(app)
    try {
      db = initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      })
    } catch {
      // Fallback if Firestore instance was already initialized in this tab
      db = getFirestore(app)
    }
    storage = getStorage(app)
    cloudReady = true
    return true
  } catch (err) {
    console.warn('Firebase initialization failed:', err)
    cloudReady = false
    return false
  }
}

// Initialize on module load
initFirebaseServices()

export const isCloudReady = () => cloudReady && Boolean(auth && db)
export const getAuthInstance = () => auth
export const getDbInstance = () => db
export const getStorageInstance = () => storage
export const getFirebaseProjectInfo = () => {
  const cfg = getActiveFirebaseConfig()
  return cfg ? { projectId: cfg.projectId, authDomain: cfg.authDomain, isEnv: Boolean(getEnvFirebaseConfig()) } : null
}

export const saveRuntimeFirebaseConfig = (rawInput) => {
  const parsed = parseFirebaseConfig(rawInput)
  if (!parsed) {
    throw new Error('Invalid Firebase configuration. Make sure apiKey and projectId are included.')
  }
  localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify(parsed))
  const ok = initFirebaseServices()
  if (!ok) {
    throw new Error('Could not initialize Firebase with the provided credentials.')
  }
  return parsed
}

export const clearRuntimeFirebaseConfig = () => {
  localStorage.removeItem(RUNTIME_CONFIG_KEY)
  initFirebaseServices()
}

export const buildCloudShareUrl = () => {
  const cfg = getActiveFirebaseConfig()
  if (!cfg || typeof window === 'undefined') return null
  const encoded = btoa(encodeURIComponent(JSON.stringify(cfg)))
  return `${window.location.origin}/?cloudConfig=${encodeURIComponent(encoded)}`
}

// Backward-compatible exports
export const isFirebaseConfigured = cloudReady
export { auth, db, storage }
export default app
