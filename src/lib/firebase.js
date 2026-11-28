import { initializeApp, getApps, getApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

export const isFirebaseConfigured = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_API_KEY !== 'your_api_key_here' &&
  !import.meta.env.VITE_FIREBASE_API_KEY.includes('Dummy')
)

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyDemoDummyKeyForFuelPulseDev123',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'fuelpulse-demo.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'fuelpulse-demo',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'fuelpulse-demo.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '123456789012',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:123456789012:web:abcdef123456',
}

let app = null
let auth = null
let db = null
let storage = null

try {
  app = !getApps().length ? initializeApp(firebaseConfig) : getApp()
  auth = getAuth(app)
  db = getFirestore(app)
  storage = getStorage(app)
} catch (err) {
  console.warn('Firebase initialization in fallback mode:', err)
}

export { auth, db, storage }
export default app
