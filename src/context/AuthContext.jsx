import { createContext, useContext, useEffect, useState } from 'react'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile as updateFirebaseProfile,
  onAuthStateChanged,
} from 'firebase/auth'
import { auth, isFirebaseConfigured } from '../lib/firebase'
import { createProfile, getProfile, updateProfile } from '../lib/firestore'
import { sendVerificationCodeEmail } from '../lib/emailService'

const AuthContext = createContext(null)

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [pendingRegistration, setPendingRegistration] = useState(() => {
    try {
      const raw = localStorage.getItem('fuelpulse_pending_reg')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })

  useEffect(() => {
    // Check local storage for persistent local login session
    const localUserRaw = localStorage.getItem('fuelpulse_local_user')
    if (localUserRaw) {
      try {
        const u = JSON.parse(localUserRaw)
        if (u.isVerified !== false) {
          setUser(u)
          getProfile(u.uid).then((p) => setProfile(p)).catch(() => {})
        }
        setLoading(false)
        return
      } catch (err) {
        localStorage.removeItem('fuelpulse_local_user')
      }
    }

    if (isFirebaseConfigured && auth) {
      try {
        const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
          if (firebaseUser) {
            setUser(firebaseUser)
            try {
              const p = await getProfile(firebaseUser.uid)
              setProfile(p)
            } catch {
              setProfile(null)
            }
          } else {
            setUser(null)
            setProfile(null)
          }
          setLoading(false)
        })
        return unsub
      } catch (err) {
        console.warn('Firebase auth listener skipped:', err)
      }
    }

    setLoading(false)
  }, [])

  // Step 1: Initiate registration and generate verification code
  const initiateRegistration = async (email, password, displayName) => {
    // Generate secure 6-digit OTP code
    const code = Math.floor(100000 + Math.random() * 900000).toString()
    const pendingData = {
      email,
      password,
      displayName,
      code,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    }
    setPendingRegistration(pendingData)
    localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(pendingData))

    // Send code to user's real email address
    try {
      await sendVerificationCodeEmail(email, code, displayName)
    } catch (err) {
      console.warn('Verification email dispatch returned error:', err)
    }

    return { code, email }
  }

  // Step 2: Verify code and complete account registration
  const verifyRegistrationCode = async (enteredCode) => {
    if (!pendingRegistration) {
      throw new Error('No pending registration found. Please register again.')
    }

    if (Date.now() > pendingRegistration.expiresAt) {
      throw new Error('Verification code has expired. Please request a new code.')
    }

    if (enteredCode.trim() !== String(pendingRegistration.code).trim()) {
      throw new Error('Invalid verification code. Please check and try again.')
    }

    const { email, password, displayName } = pendingRegistration

    let activeUser = null

    if (isFirebaseConfigured && auth) {
      try {
        const { user: newUser } = await createUserWithEmailAndPassword(auth, email, password)
        await updateFirebaseProfile(newUser, { displayName })
        await createProfile(newUser.uid, { email, displayName, photoURL: null, isVerified: true })
        activeUser = { ...newUser, isVerified: true }
      } catch (err) {
        const code = err.code || ''
        const msg = err.message || ''
        if (
          code.includes('api-key-not-valid') ||
          code.includes('invalid-api-key') ||
          msg.includes('api-key-not-valid')
        ) {
          console.warn('Firebase key not valid, finalizing local verified account.')
        } else {
          throw err
        }
      }
    }

    if (!activeUser) {
      // Local Verified Registration
      const uid = 'usr_' + Math.abs(email.split('').reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0))
      activeUser = {
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        isLocal: true,
        isVerified: true,
      }
      localStorage.setItem('fuelpulse_local_user', JSON.stringify(activeUser))
      await createProfile(uid, { email, displayName: activeUser.displayName, isVerified: true })
    }

    // Clear pending registration
    setPendingRegistration(null)
    localStorage.removeItem('fuelpulse_pending_reg')

    setUser(activeUser)
    setProfile({ id: activeUser.uid, email, displayName: activeUser.displayName, isVerified: true })
    return activeUser
  }

  // Resend verification code
  const resendRegistrationCode = async () => {
    if (!pendingRegistration) return null
    const newCode = Math.floor(100000 + Math.random() * 900000).toString()
    const updated = {
      ...pendingRegistration,
      code: newCode,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    }
    setPendingRegistration(updated)
    localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(updated))

    try {
      await sendVerificationCodeEmail(updated.email, newCode, updated.displayName)
    } catch (err) {
      console.warn('Resend verification email dispatch error:', err)
    }

    return newCode
  }

  const cancelRegistration = () => {
    setPendingRegistration(null)
    localStorage.removeItem('fuelpulse_pending_reg')
  }

  const login = async (email, password) => {
    if (isFirebaseConfigured && auth) {
      try {
        const res = await signInWithEmailAndPassword(auth, email, password)
        setUser(res.user)
        return res.user
      } catch (err) {
        const code = err.code || ''
        const msg = err.message || ''
        if (
          code.includes('api-key-not-valid') ||
          code.includes('invalid-api-key') ||
          msg.includes('api-key-not-valid')
        ) {
          console.warn('Firebase API key not valid; logging in with local account.')
        } else {
          throw err
        }
      }
    }

    // Local Login
    const uid = 'usr_' + Math.abs(email.split('').reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0))
    const localUser = {
      uid,
      email,
      displayName: email.split('@')[0],
      isLocal: true,
      isVerified: true,
    }
    localStorage.setItem('fuelpulse_local_user', JSON.stringify(localUser))
    const p = await getProfile(uid)
    setUser(localUser)
    setProfile(p || { id: uid, email, displayName: localUser.displayName, isVerified: true })
    return localUser
  }

  const logout = async () => {
    localStorage.removeItem('fuelpulse_local_user')
    setUser(null)
    setProfile(null)
    if (isFirebaseConfigured && auth) {
      try {
        await signOut(auth)
      } catch (err) {
        console.warn('Firebase signout skipped:', err)
      }
    }
  }

  const forgotPassword = async (email) => {
    if (isFirebaseConfigured && auth) {
      try {
        return await sendPasswordResetEmail(auth, email)
      } catch (err) {
        const msg = err.message || ''
        if (!msg.includes('api-key-not-valid')) throw err
      }
    }
    return Promise.resolve()
  }

  const refreshProfile = async () => {
    if (user) {
      const p = await getProfile(user.uid)
      setProfile(p)
    }
  }

  const updateUserProfile = async (data) => {
    if (!user) return
    if (user.isLocal) {
      const updatedUser = { ...user, ...data }
      localStorage.setItem('fuelpulse_local_user', JSON.stringify(updatedUser))
      setUser(updatedUser)
    } else if (auth?.currentUser) {
      if (data.displayName) await updateFirebaseProfile(auth.currentUser, { displayName: data.displayName })
      if (data.photoURL) await updateFirebaseProfile(auth.currentUser, { photoURL: data.photoURL })
    }
    await updateProfile(user.uid, data)
    await refreshProfile()
  }

  return (
    <AuthContext.Provider value={{
      user, profile, loading,
      initiateRegistration, verifyRegistrationCode, resendRegistrationCode, cancelRegistration,
      pendingRegistration,
      login, logout, forgotPassword,
      updateUserProfile, refreshProfile,
      isFirebaseConfigured
    }}>
      {children}
    </AuthContext.Provider>
  )
}
