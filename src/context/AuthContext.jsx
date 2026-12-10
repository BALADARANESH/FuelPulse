import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile as updateFirebaseProfile,
  onAuthStateChanged,
} from 'firebase/auth'
import {
  getAuthInstance,
  isCloudReady,
  getFirebaseProjectInfo,
  saveRuntimeFirebaseConfig,
  clearRuntimeFirebaseConfig,
} from '../lib/firebase'
import {
  createProfile,
  getProfile,
  updateProfile,
  migrateLocalDataToCloud,
  isAdminUser,
  trackUsageEvent,
  recordOtaUpdateEvent,
} from '../lib/firestore'
import { sendVerificationCodeEmail } from '../lib/emailService'
import { validateStrongPassword } from '../lib/validation'

const ADMIN_2FA_SESSION_KEY = 'fuelpulse_admin_2fa_uid'

const AuthContext = createContext(null)

const LOCAL_ACCOUNTS_KEY = 'fuelpulse_local_accounts'

const normalizeEmail = (email) => String(email || '').trim().toLowerCase()

export const getHashUid = (emailStr) => {
  const s = String(emailStr || '')
  return 'usr_' + Math.abs(s.split('').reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0))
}

const getCandidateLocalUids = (email) => {
  const raw = String(email || '').trim()
  const norm = normalizeEmail(email)
  return Array.from(new Set([getHashUid(norm), getHashUid(raw)].filter(Boolean)))
}

const hashPassword = async (password) => {
  const text = String(password || '')
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode('fp_salt_' + text)
      const digest = await crypto.subtle.digest('SHA-256', data)
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
    }
  } catch {
    // fallback below
  }
  let h = 0
  for (let i = 0; i < text.length; i++) {
    h = (h << 5) - h + text.charCodeAt(i)
    h |= 0
  }
  return 'h_' + h.toString(16)
}

const getLocalAccounts = () => {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const saveLocalAccount = (email, accountData) => {
  try {
    const norm = normalizeEmail(email)
    const accounts = getLocalAccounts()
    accounts[norm] = { ...accounts[norm], ...accountData, email: norm }
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts))
  } catch (err) {
    console.warn('Could not save local account metadata:', err)
  }
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [cloudEnabled, setCloudEnabled] = useState(() => isCloudReady())
  const [cloudProject, setCloudProject] = useState(() => getFirebaseProjectInfo())
  const [pendingRegistration, setPendingRegistration] = useState(() => {
    try {
      const raw = localStorage.getItem('fuelpulse_pending_reg')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })
  const adminOtpRef = useRef(null)

  const issueAdminOtpChallenge = useCallback(async (firebaseUser) => {
    if (!firebaseUser?.uid) return null
    const existing = adminOtpRef.current
    if (existing && existing.uid === firebaseUser.uid && Date.now() < existing.expiresAt) {
      setPendingRegistration((prev) => prev || existing)
      return existing
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString()
    const expiresAt = Date.now() + 10 * 60 * 1000
    const challenge = {
      uid: firebaseUser.uid,
      email: firebaseUser.email,
      displayName: 'FuelPulse Admin',
      code,
      mode: 'otp',
      isAdminOtp: true,
      emailStatus: { sentViaApi: false, needsActivation: false, apiMessage: 'Sending...' },
      createdAt: Date.now(),
      expiresAt,
    }
    adminOtpRef.current = challenge
    setPendingRegistration(challenge)

    let emailStatus = { sentViaApi: false, needsActivation: false, apiMessage: '' }
    try {
      const mailRes = await sendVerificationCodeEmail(
        firebaseUser.email,
        code,
        'FuelPulse Admin'
      )
      emailStatus = {
        sentViaApi: Boolean(mailRes?.sentViaApi),
        needsActivation: Boolean(mailRes?.needsActivation),
        apiMessage: mailRes?.apiMessage || '',
      }
    } catch (err) {
      console.warn('Admin OTP email dispatch warning:', err)
    }

    const finalized = { ...challenge, emailStatus }
    adminOtpRef.current = finalized
    setPendingRegistration(finalized)
    return finalized
  }, [])

  // Background non-blocking post-login sync & usage telemetry
  const syncAfterLogin = useCallback(async (activeUser, rawEmail = '') => {
    if (!activeUser?.uid || activeUser.isVerified === false) return
    try {
      if (!isAdminUser(activeUser)) {
        const sessionOpenKey = `fuelpulse_open_tracked_${activeUser.uid}`
        if (!sessionStorage.getItem(sessionOpenKey)) {
          sessionStorage.setItem(sessionOpenKey, '1')
          trackUsageEvent(activeUser.uid, 'app_open', {
            email: normalizeEmail(rawEmail || activeUser.email),
            displayName: activeUser.displayName || normalizeEmail(activeUser.email).split('@')[0],
            isVerified: true,
          })

          // Automatically log OTA version upgrade timing if client jumped builds
          const currentVer = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'latest'
          const prevVer = localStorage.getItem('fuelpulse_installed_version')
          if (!prevVer || prevVer !== currentVer) {
            recordOtaUpdateEvent({
              userId: activeUser.uid,
              userEmail: normalizeEmail(rawEmail || activeUser.email),
              displayName: activeUser.displayName || normalizeEmail(activeUser.email).split('@')[0],
              fromVersion: prevVer || 'first-install',
              toVersion: currentVer,
              trigger: prevVer ? 'auto-sw-build' : 'initial-install',
              durationMs: Math.round(typeof performance !== 'undefined' ? performance.now() : 0),
            })
            localStorage.setItem('fuelpulse_installed_version', currentVer)
          }
        }
      }
      if (isCloudReady() && !activeUser.isLocal) {
        const localUids = getCandidateLocalUids(rawEmail || activeUser.email)
        await migrateLocalDataToCloud(activeUser.uid, localUids)
      }
    } catch (err) {
      console.warn('Post-login data sync warning:', err)
    }
  }, [])

  useEffect(() => {
    setCloudEnabled(isCloudReady())
    setCloudProject(getFirebaseProjectInfo())

    const authInstance = getAuthInstance()
    if (isCloudReady() && authInstance) {
      let resolvedOnce = false
      const authGuardTimer = setTimeout(() => {
        if (!resolvedOnce) setLoading(false)
      }, 3000)

      try {
        const unsub = onAuthStateChanged(authInstance, (firebaseUser) => {
          resolvedOnce = true
          clearTimeout(authGuardTimer)
          if (firebaseUser) {
            // Read cached profile synchronously so the UI unlocks in 0ms
            let cachedProfile = null
            try {
              const rawProfile = localStorage.getItem(`fuelpulse_${firebaseUser.uid}_profile`)
              cachedProfile = rawProfile ? JSON.parse(rawProfile) : null
            } catch {
              cachedProfile = null
            }

            const adminAccount = isAdminUser({ email: firebaseUser.email })
            // Admin MUST pass 6-digit email OTP verification on every fresh session/open
            const isVerified = adminAccount
              ? sessionStorage.getItem(ADMIN_2FA_SESSION_KEY) === firebaseUser.uid
              : Boolean(firebaseUser.emailVerified || cachedProfile?.isVerified === true)

            const cloudUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: adminAccount
                ? 'FuelPulse Admin'
                : (firebaseUser.displayName || cachedProfile?.displayName || firebaseUser.email?.split('@')[0]),
              photoURL: firebaseUser.photoURL || null,
              isLocal: false,
              isVerified,
              emailVerified: firebaseUser.emailVerified,
            }

            localStorage.removeItem('fuelpulse_local_user')
            setUser(cloudUser)
            setProfile(
              cachedProfile || {
                id: firebaseUser.uid,
                email: firebaseUser.email,
                displayName: cloudUser.displayName,
                isVerified,
              }
            )
            setLoading(false)

            // Refresh profile silently in background without blocking initial render
            getProfile(firebaseUser.uid)
              .then((freshProfile) => {
                if (freshProfile) {
                  setProfile(freshProfile)
                  if (!adminAccount && freshProfile.isVerified === true && !isVerified) {
                    setUser((prev) => (prev ? { ...prev, isVerified: true } : prev))
                  }
                }
              })
              .catch(() => {})

            if (isVerified) {
              // Run cloud migration / telemetry in background without blocking UI
              syncAfterLogin(cloudUser, firebaseUser.email)
            } else if (adminAccount) {
              issueAdminOtpChallenge(firebaseUser)
            } else {
              // Keep user on verification screen until email link is clicked
              const pending = {
                email: firebaseUser.email,
                displayName: cloudUser.displayName,
                mode: 'firebase-link',
                createdAt: Date.now(),
              }
              setPendingRegistration(pending)
              localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(pending))
            }
          } else {
            const localUserRaw = localStorage.getItem('fuelpulse_local_user')
            if (localUserRaw) {
              try {
                const u = JSON.parse(localUserRaw)
                if (u.isVerified !== false) {
                  setUser(u)
                  setLoading(false)
                  getProfile(u.uid).then((p) => setProfile(p)).catch(() => {})
                  syncAfterLogin(u, u.email)
                  return
                }
              } catch {
                localStorage.removeItem('fuelpulse_local_user')
              }
            }
            setUser(null)
            setProfile(null)
            setLoading(false)
          }
        })
        return () => {
          clearTimeout(authGuardTimer)
          unsub()
        }
      } catch (err) {
        clearTimeout(authGuardTimer)
        console.warn('Firebase auth listener skipped:', err)
      }
    }

    // Local fallback session (instant non-blocking load)
    const localUserRaw = localStorage.getItem('fuelpulse_local_user')
    if (localUserRaw) {
      try {
        const u = JSON.parse(localUserRaw)
        if (u.isVerified !== false) {
          setUser(u)
          setLoading(false)
          getProfile(u.uid).then((p) => setProfile(p)).catch(() => {})
          syncAfterLogin(u, u.email)
          return
        }
      } catch {
        localStorage.removeItem('fuelpulse_local_user')
      }
    }

    setLoading(false)
  }, [cloudEnabled, syncAfterLogin, issueAdminOtpChallenge])

  // Step 1: Initiate registration
  // - In Cloud Mode: creates Firebase Auth user and sends REAL Google Firebase Verification Email!
  // - In Local Mode: generates 6-digit OTP code.
  const initiateRegistration = async (email, password, displayName) => {
    const pwCheck = validateStrongPassword(password)
    if (!pwCheck.isValid) {
      throw new Error(pwCheck.errorMessage)
    }
    const normEmail = normalizeEmail(email)
    const cleanName = displayName.trim()
    const authInstance = getAuthInstance()

    if (isCloudReady() && authInstance) {
      try {
        let fbUser = null
        try {
          const cred = await createUserWithEmailAndPassword(authInstance, normEmail, password)
          fbUser = cred.user
          await updateFirebaseProfile(fbUser, { displayName: cleanName })
        } catch (createErr) {
          // If user started registration earlier without clicking the email link, allow signing in to resend verification
          if (createErr?.code === 'auth/email-already-in-use') {
            try {
              const signCred = await signInWithEmailAndPassword(authInstance, normEmail, password)
              if (signCred.user.emailVerified) {
                throw new Error('This email is already registered and verified. Please Sign In instead.')
              }
              fbUser = signCred.user
            } catch (signErr) {
              if (signErr.message?.includes('already registered')) throw signErr
              throw createErr
            }
          } else {
            throw createErr
          }
        }

        await createProfile(fbUser.uid, {
          email: normEmail,
          displayName: cleanName,
          photoURL: null,
          isVerified: false,
        })

        // Send genuine Firebase verification email to inbox
        await sendEmailVerification(fbUser)

        const pendingData = {
          email: normEmail,
          displayName: cleanName,
          mode: 'firebase-link',
          createdAt: Date.now(),
        }
        setPendingRegistration(pendingData)
        localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(pendingData))

        return {
          mode: 'firebase-link',
          email: normEmail,
          emailStatus: { sentViaApi: true, provider: 'firebase' },
        }
      } catch (err) {
        const errCode = err?.code || ''
        if (!errCode.includes('api-key-not-valid') && !errCode.includes('invalid-api-key')) {
          throw err
        }
      }
    }

    // Local / Offline Mode 6-digit OTP fallback
    const code = Math.floor(100000 + Math.random() * 900000).toString()
    let emailStatus = { sentViaApi: false, needsActivation: false, apiMessage: '' }
    try {
      const res = await sendVerificationCodeEmail(normEmail, code, cleanName)
      emailStatus = {
        sentViaApi: Boolean(res?.sentViaApi),
        needsActivation: Boolean(res?.needsActivation),
        apiMessage: res?.apiMessage || '',
      }
    } catch (err) {
      console.warn('Verification email dispatch returned error:', err)
    }

    const pendingData = {
      email: normEmail,
      password,
      displayName: cleanName,
      code,
      mode: 'otp',
      emailStatus,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    }
    setPendingRegistration(pendingData)
    localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(pendingData))

    return { mode: 'otp', code, email: normEmail, emailStatus }
  }

  // Check if user has clicked Firebase's real email verification link
  const checkCloudEmailVerified = async () => {
    const authInstance = getAuthInstance()
    if (!isCloudReady() || !authInstance?.currentUser) return false

    await authInstance.currentUser.reload()
    const refreshed = authInstance.currentUser

    if (refreshed.emailVerified) {
      const normEmail = normalizeEmail(refreshed.email)
      await updateProfile(refreshed.uid, { isVerified: true })

      const verifiedUser = {
        uid: refreshed.uid,
        email: refreshed.email,
        displayName: refreshed.displayName || normEmail.split('@')[0],
        photoURL: refreshed.photoURL || null,
        isLocal: false,
        isVerified: true,
        emailVerified: true,
      }

      setPendingRegistration(null)
      localStorage.removeItem('fuelpulse_pending_reg')
      setUser(verifiedUser)
      setProfile({
        id: verifiedUser.uid,
        email: verifiedUser.email,
        displayName: verifiedUser.displayName,
        isVerified: true,
      })

      syncAfterLogin(verifiedUser, verifiedUser.email)
      return true
    }

    return false
  }

  // Step 2 (Local Mode OTP verification OR Admin per-session 2FA OTP verification)
  const verifyRegistrationCode = async (enteredCode) => {
    if (!pendingRegistration) {
      throw new Error('No pending verification found. Please try again.')
    }

    if (Date.now() > pendingRegistration.expiresAt) {
      throw new Error('Verification code has expired. Please request a new code.')
    }

    if (enteredCode.trim() !== String(pendingRegistration.code).trim()) {
      throw new Error('Invalid verification code. Please check and try again.')
    }

    if (pendingRegistration.isAdminOtp) {
      const verifiedUid = pendingRegistration.uid
      sessionStorage.setItem(ADMIN_2FA_SESSION_KEY, verifiedUid)
      adminOtpRef.current = null
      setPendingRegistration(null)
      localStorage.removeItem('fuelpulse_pending_reg')

      const unlockedAdmin = {
        uid: verifiedUid,
        email: pendingRegistration.email,
        displayName: 'FuelPulse Admin',
        isLocal: false,
        isVerified: true,
        emailVerified: true,
      }
      setUser((prev) => (prev ? { ...prev, isVerified: true } : unlockedAdmin))
      syncAfterLogin(unlockedAdmin, unlockedAdmin.email)
      return unlockedAdmin
    }

    const { email, password, displayName } = pendingRegistration
    const normEmail = normalizeEmail(email)
    const pwHash = await hashPassword(password)
    const uid = getHashUid(normEmail)

    const activeUser = {
      uid,
      email: normEmail,
      displayName: displayName || normEmail.split('@')[0],
      isLocal: true,
      isVerified: true,
    }

    saveLocalAccount(normEmail, {
      uid,
      displayName: activeUser.displayName,
      passwordHash: pwHash,
      createdAt: new Date().toISOString(),
    })
    localStorage.setItem('fuelpulse_local_user', JSON.stringify(activeUser))
    await createProfile(uid, { email: normEmail, displayName: activeUser.displayName, isVerified: true })

    setPendingRegistration(null)
    localStorage.removeItem('fuelpulse_pending_reg')

    setUser(activeUser)
    setProfile({ id: activeUser.uid, email: normEmail, displayName: activeUser.displayName, isVerified: true })
    syncAfterLogin(activeUser, normEmail)
    return activeUser
  }

  // Resend verification email / code
  const resendRegistrationCode = async () => {
    if (!pendingRegistration) return null

    const authInstance = getAuthInstance()
    if (isCloudReady() && authInstance?.currentUser && pendingRegistration.mode === 'firebase-link') {
      await sendEmailVerification(authInstance.currentUser)
      return {
        mode: 'firebase-link',
        emailStatus: { sentViaApi: true, provider: 'firebase' },
      }
    }

    const newCode = Math.floor(100000 + Math.random() * 900000).toString()
    let emailStatus = { sentViaApi: false, needsActivation: false, apiMessage: '' }
    try {
      const res = await sendVerificationCodeEmail(
        pendingRegistration.email,
        newCode,
        pendingRegistration.displayName
      )
      emailStatus = {
        sentViaApi: Boolean(res?.sentViaApi),
        needsActivation: Boolean(res?.needsActivation),
        apiMessage: res?.apiMessage || '',
      }
    } catch (err) {
      console.warn('Resend verification email dispatch error:', err)
    }

    const updated = {
      ...pendingRegistration,
      code: newCode,
      emailStatus,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    }
    if (pendingRegistration.isAdminOtp) {
      adminOtpRef.current = updated
    } else {
      localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(updated))
    }
    setPendingRegistration(updated)

    return { mode: 'otp', code: newCode, emailStatus }
  }

  const cancelRegistration = async () => {
    const wasAdminOtp = Boolean(pendingRegistration?.isAdminOtp)
    adminOtpRef.current = null
    sessionStorage.removeItem(ADMIN_2FA_SESSION_KEY)
    setPendingRegistration(null)
    localStorage.removeItem('fuelpulse_pending_reg')
    const authInstance = getAuthInstance()
    if (isCloudReady() && authInstance?.currentUser && (wasAdminOtp || !authInstance.currentUser.emailVerified)) {
      try {
        await signOut(authInstance)
      } catch {
        // ignore
      }
    }
  }

  const login = async (email, password) => {
    const normEmail = normalizeEmail(email)
    const pwHash = await hashPassword(password)
    const authInstance = getAuthInstance()

    if (isCloudReady() && authInstance) {
      try {
        const res = await signInWithEmailAndPassword(authInstance, normEmail, password)
        const adminAccount = isAdminUser({ email: res.user.email || normEmail })

        if (adminAccount) {
          sessionStorage.removeItem(ADMIN_2FA_SESSION_KEY)
          const adminUserPending = {
            uid: res.user.uid,
            email: res.user.email || normEmail,
            displayName: 'FuelPulse Admin',
            photoURL: null,
            isLocal: false,
            isVerified: false,
            emailVerified: res.user.emailVerified,
          }
          localStorage.removeItem('fuelpulse_local_user')
          setUser(adminUserPending)
          setProfile({ id: adminUserPending.uid, email: adminUserPending.email, displayName: 'FuelPulse Admin', isVerified: false })
          await issueAdminOtpChallenge(res.user)
          return adminUserPending
        }

        const p = await getProfile(res.user.uid)
        const isVerified = Boolean(res.user.emailVerified || p?.isVerified === true)

        const cloudUser = {
          uid: res.user.uid,
          email: res.user.email || normEmail,
          displayName: res.user.displayName || p?.displayName || normEmail.split('@')[0],
          photoURL: res.user.photoURL || null,
          isLocal: false,
          isVerified,
          emailVerified: res.user.emailVerified,
        }

        localStorage.removeItem('fuelpulse_local_user')
        setUser(cloudUser)
        setProfile(p || { id: cloudUser.uid, email: cloudUser.email, displayName: cloudUser.displayName, isVerified })

        if (isVerified) {
          setPendingRegistration(null)
          localStorage.removeItem('fuelpulse_pending_reg')
          syncAfterLogin(cloudUser, email)
        } else {
          // Send fresh verification email if unverified user tries signing in
          await sendEmailVerification(res.user).catch(() => {})
          const pending = {
            email: cloudUser.email,
            displayName: cloudUser.displayName,
            mode: 'firebase-link',
            createdAt: Date.now(),
          }
          setPendingRegistration(pending)
          localStorage.setItem('fuelpulse_pending_reg', JSON.stringify(pending))
        }

        return cloudUser
      } catch (err) {
        const code = err.code || ''
        const msg = err.message || ''
        if (
          code.includes('api-key-not-valid') ||
          code.includes('invalid-api-key') ||
          msg.includes('api-key-not-valid')
        ) {
          console.warn('Firebase API key not valid; falling back to local login.')
        } else {
          throw err
        }
      }
    }

    if (isAdminUser({ email: normEmail })) {
      throw new Error('Admin login requires Cloud Sync authentication.')
    }

    // Local Login fallback
    const accounts = getLocalAccounts()
    const existingAccount = accounts[normEmail]
    if (existingAccount?.passwordHash && existingAccount.passwordHash !== pwHash) {
      throw new Error('Invalid email or password. Please check your credentials and try again.')
    }

    const uid = existingAccount?.uid || getHashUid(normEmail)
    const localUser = {
      uid,
      email: normEmail,
      displayName: existingAccount?.displayName || normEmail.split('@')[0],
      isLocal: true,
      isVerified: true,
    }

    if (!existingAccount) {
      saveLocalAccount(normEmail, {
        uid,
        displayName: localUser.displayName,
        passwordHash: pwHash,
        createdAt: new Date().toISOString(),
      })
    }

    localStorage.setItem('fuelpulse_local_user', JSON.stringify(localUser))
    setUser(localUser)
    getProfile(uid).then((p) =>
      setProfile(p || { id: uid, email: normEmail, displayName: localUser.displayName, isVerified: true })
    )
    syncAfterLogin(localUser, email)
    return localUser
  }

  const logout = async () => {
    adminOtpRef.current = null
    sessionStorage.removeItem(ADMIN_2FA_SESSION_KEY)
    localStorage.removeItem('fuelpulse_local_user')
    localStorage.removeItem('fuelpulse_pending_reg')
    setPendingRegistration(null)
    setUser(null)
    setProfile(null)
    const authInstance = getAuthInstance()
    if (isCloudReady() && authInstance) {
      try {
        await signOut(authInstance)
      } catch (err) {
        console.warn('Firebase signout skipped:', err)
      }
    }
  }

  const forgotPassword = async (email) => {
    const normEmail = normalizeEmail(email)
    const authInstance = getAuthInstance()
    if (isCloudReady() && authInstance) {
      try {
        return await sendPasswordResetEmail(authInstance, normEmail)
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
    const authInstance = getAuthInstance()
    if (user.isLocal) {
      const updatedUser = { ...user, ...data }
      localStorage.setItem('fuelpulse_local_user', JSON.stringify(updatedUser))
      setUser(updatedUser)
    } else if (authInstance?.currentUser) {
      if (data.displayName) await updateFirebaseProfile(authInstance.currentUser, { displayName: data.displayName })
      if (data.photoURL) await updateFirebaseProfile(authInstance.currentUser, { photoURL: data.photoURL })
    }
    await updateProfile(user.uid, data)
    await refreshProfile()
  }

  const connectCloudSync = async (rawConfigInput) => {
    const parsed = saveRuntimeFirebaseConfig(rawConfigInput)
    setCloudEnabled(isCloudReady())
    setCloudProject(getFirebaseProjectInfo())
    return parsed
  }

  const disconnectCloudSync = async () => {
    clearRuntimeFirebaseConfig()
    setCloudEnabled(isCloudReady())
    setCloudProject(getFirebaseProjectInfo())
  }

  const forceMigrateToCloud = async () => {
    if (!user || !isCloudReady() || user.isLocal) {
      return { migratedCount: 0, requiresCloudSignIn: true }
    }
    const localUids = getCandidateLocalUids(user.email)
    return await migrateLocalDataToCloud(user.uid, localUids)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        initiateRegistration,
        verifyRegistrationCode,
        checkCloudEmailVerified,
        resendRegistrationCode,
        cancelRegistration,
        pendingRegistration,
        login,
        logout,
        forgotPassword,
        updateUserProfile,
        refreshProfile,
        isFirebaseConfigured: cloudEnabled,
        cloudProject,
        connectCloudSync,
        disconnectCloudSync,
        forceMigrateToCloud,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
