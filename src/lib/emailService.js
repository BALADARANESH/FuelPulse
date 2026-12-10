/**
 * FuelPulse Automotive Email & Service Notification Service
 * Handles service interval checks, email alert dispatch, mailto fallbacks,
 * browser notifications, and audit logging.
 */

import dayjs from 'dayjs'
import toast from 'react-hot-toast'
import { getLocalCollection, getServiceRecords, getVehicle } from './firestore'

// Default email service configuration
const STORAGE_PREFIX = 'fuelpulse_email_alerts'
const MAIL_WEBHOOK_GLOBAL_KEY = 'fuelpulse_global_mail_webhook_url'

export const GOOGLE_APPS_SCRIPT_SNIPPET = `function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  MailApp.sendEmail({
    to: data.to,
    subject: data.subject,
    body: data.text
  });
  return ContentService.createTextOutput("OK").setMimeType(ContentService.MimeType.TEXT);
}`

export const getMailWebhookUrl = (userId = 'guest') => {
  try {
    const settings = getServiceAlertSettings(userId)
    if (settings?.mailWebhookUrl) return settings.mailWebhookUrl
    return localStorage.getItem(MAIL_WEBHOOK_GLOBAL_KEY) || ''
  } catch {
    return ''
  }
}

export const saveMailWebhookUrl = (userId = 'guest', url = '') => {
  const clean = String(url || '').trim()
  try {
    if (clean) {
      localStorage.setItem(MAIL_WEBHOOK_GLOBAL_KEY, clean)
    } else {
      localStorage.removeItem(MAIL_WEBHOOK_GLOBAL_KEY)
    }
    const existing = getServiceAlertSettings(userId)
    saveServiceAlertSettings(userId, { ...existing, mailWebhookUrl: clean })
  } catch (err) {
    console.warn('Could not save mail webhook URL:', err)
  }
  return clean
}

export const getMailServerStatus = async () => {
  try {
    const resp = await fetch('/api/send-email')
    if (resp.ok) {
      return await resp.json()
    }
  } catch {
    // ignore offline/dev errors
  }
  return { configured: false, provider: null }
}

/**
 * Retrieve user's service alert email preferences
 */
export const getServiceAlertSettings = (userId) => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}_settings_${userId}`)
    if (raw) return JSON.parse(raw)
  } catch (err) {
    console.warn('Error reading alert settings:', err)
  }
  return {
    enabled: true,
    recipientEmail: '',
    thresholdKm: 500, // Alert when remaining km <= 500
    alertOnOverdue: true,
    alertOnApproaching: true,
  }
}

/**
 * Save user's service alert email preferences
 */
export const saveServiceAlertSettings = (userId, settings) => {
  try {
    localStorage.setItem(
      `${STORAGE_PREFIX}_settings_${userId}`,
      JSON.stringify(settings)
    )
  } catch (err) {
    console.error('Error saving alert settings:', err)
  }
}

/**
 * Retrieve history of dispatched service alert emails
 */
export const getEmailAlertHistory = (userId) => {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}_history_${userId}`)
    if (raw) return JSON.parse(raw)
  } catch (err) {
    console.warn('Error reading alert history:', err)
  }
  return []
}

/**
 * Append to email alert history
 */
const recordAlertSent = (userId, alertRecord) => {
  try {
    const history = getEmailAlertHistory(userId)
    const updated = [alertRecord, ...history].slice(0, 50) // keep last 50
    localStorage.setItem(`${STORAGE_PREFIX}_history_${userId}`, JSON.stringify(updated))
  } catch (err) {
    console.error('Error recording alert history:', err)
  }
}

/**
 * Format email subject and plain-text / HTML body
 */
export const formatServiceAlertEmail = ({
  vehicle,
  currentOdometer,
  nextServiceOdometer,
  remainingKm,
  status,
  milestoneLabel = '',
  user,
}) => {
  const isOverdue = remainingKm <= 0
  const absRemaining = Math.abs(remainingKm)
  const vehicleName = vehicle.name || 'Vehicle'
  const regNumber = vehicle.regNumber || 'N/A'
  const stageTag = milestoneLabel ? `[${milestoneLabel}] ` : ''

  const subject = isOverdue
    ? `🚨 ${stageTag}Service Alert: ${vehicleName} (${regNumber}) is ${absRemaining.toLocaleString('en-IN')} km overdue!`
    : `⚠️ ${stageTag}Service Reminder: ${vehicleName} (${regNumber}) has only ${absRemaining.toLocaleString('en-IN')} km remaining`

  const bodyText = `
FUELPULSE – SMART VEHICLE SERVICE ALERT
========================================
Tagline: Smart Fuel. Smarter Journeys.
Date: ${dayjs().format('DD MMMM YYYY, hh:mm A')}
${milestoneLabel ? `Trigger Stage: ${milestoneLabel}\n` : ''}
VEHICLE DETAILS:
----------------------------------------
Vehicle:           ${vehicleName}
Registration No:   ${regNumber}
Vehicle Type:      ${vehicle.type || 'Automobile'} (${vehicle.fuelType || 'Petrol'})
Current Odometer:  ${Number(currentOdometer).toLocaleString('en-IN')} km
Next Service Due:  ${Number(nextServiceOdometer).toLocaleString('en-IN')} km
Service Interval:  ${Number(vehicle.serviceIntervalKm || 3000).toLocaleString('en-IN')} km
Status:            ${isOverdue ? `OVERDUE BY ${absRemaining.toLocaleString('en-IN')} KM` : `APPROACHING (${absRemaining.toLocaleString('en-IN')} KM REMAINING)`}

RECOMMENDED MAINTENANCE CHECKLIST:
----------------------------------------
[ ] Engine Oil Replacement & Level Check
[ ] Oil Filter Replacement
[ ] Air Filter Cleaning / Replacement
[ ] Brake Pad Inspection & Fluid Top-up
[ ] Chain / Belt Lubrication & Tension Adjustment
[ ] Tyre Pressure & Tread Depth Inspection
[ ] Battery Terminal & Voltage Check
[ ] Coolant / Radiator Inspection (if liquid cooled)

ACTION REQUIRED:
Please schedule an appointment with your authorized workshop or service center.
Once serviced, remember to log the maintenance record in FuelPulse to reset your countdown.

Safe riding & happy driving,
FuelPulse Smart Fleet Assistant
https://fuel-pulse-three.vercel.app
  `.trim()

  return { subject, bodyText }
}

/**
 * Dispatch Service Alert Email
 * 1. Sends via available Web Email API or Webhook
 * 2. Prepares mailto link for instant 1-click fallback
 * 3. Shows push notification & in-app toast
 * 4. Logs to local audit history
 */
/**
 * Shared email dispatcher helper:
 * 1) Vercel /api/send-email (Personal Google Apps Script relay / Brevo / Resend)
 * 2) Optional client Webhook
 * 3) FormSubmit AJAX fallback (15s timeout)
 */
const dispatchEmailPayload = async ({
  to,
  subject,
  text,
  userId = 'guest',
  overrideWebhookUrl = '',
  formSubmitFields = {},
  webhookExtra = {},
}) => {
  let sentViaApi = false
  let needsActivation = false
  let apiMessage = ''
  let provider = null

  const savedWebhookUrl = overrideWebhookUrl?.trim() || getMailWebhookUrl(userId)

  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const t = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null
    const apiResp = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to,
        subject,
        text,
        ...(savedWebhookUrl ? { webhookUrl: savedWebhookUrl } : {}),
      }),
      signal: ctrl?.signal,
    })
    if (t) clearTimeout(t)
    const apiData = await apiResp.json().catch(() => ({}))
    if (apiResp.ok && apiData?.ok) {
      sentViaApi = true
      provider = apiData?.provider || 'api'
    } else if (apiData?.error) {
      apiMessage = apiData.error
    } else if (apiData?.configured === false && apiData?.reason) {
      apiMessage = apiData.reason
    }
  } catch {
    // static / offline host — continue to fallback
  }

  if (!sentViaApi) {
    try {
      const webhookUrl =
        import.meta.env?.VITE_SERVICE_ALERT_WEBHOOK_URL ||
        import.meta.env?.VITE_EMAIL_WEBHOOK_URL
      if (webhookUrl) {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to, subject, text, ...webhookExtra }),
        })
        if (resp.ok) {
          sentViaApi = true
          provider = 'webhook'
        }
      }
    } catch (apiErr) {
      console.warn('Webhook dispatch skipped:', apiErr)
    }
  }

  if (!sentViaApi) {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
      const t = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null
      const formSubmitUrl = `https://formsubmit.co/ajax/${encodeURIComponent(to)}`
      const resp = await fetch(formSubmitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: subject,
          _template: 'table',
          _captcha: 'false',
          ...formSubmitFields,
        }),
        signal: ctrl?.signal,
      })
      if (t) clearTimeout(t)
      const data = await resp.json().catch(() => ({}))
      const okFlag = data?.success === true || String(data?.success).toLowerCase() === 'true'
      if (resp.ok && okFlag) {
        sentViaApi = true
        provider = 'formsubmit'
      } else if (
        String(data?.message || '').toLowerCase().includes('activat') ||
        String(data?.success).toLowerCase() === 'false'
      ) {
        needsActivation = true
        apiMessage = data?.message || 'FormSubmit requires clicking the 1-time Activate Form link in your inbox.'
      }
    } catch (fsErr) {
      console.warn('FormSubmit dispatch timed out or skipped:', fsErr)
      if (!apiMessage) {
        apiMessage = 'Mail server is not connected yet. Connect Personal Gmail Script in Settings to send automatically.'
      }
    }
  }

  return { sentViaApi, needsActivation, apiMessage, provider }
}

export const sendServiceAlertEmail = async ({
  vehicle,
  currentOdometer,
  nextServiceOdometer,
  remainingKm,
  status,
  milestoneLabel = '',
  stageKey = '',
  user,
  customRecipient = null,
  overrideWebhookUrl = '',
  isManual = false,
}) => {
  if (!vehicle) return { success: false, error: 'Vehicle required' }

  const settings = getServiceAlertSettings(user?.uid || 'guest')
  const recipient = (customRecipient || settings.recipientEmail || user?.email || '').trim()
  if (!recipient) {
    if (isManual) toast.error('Please enter your email address for alerts.')
    return { success: false, error: 'Recipient email required' }
  }

  const { subject, bodyText } = formatServiceAlertEmail({
    vehicle,
    currentOdometer,
    nextServiceOdometer,
    remainingKm,
    status,
    milestoneLabel,
    user,
  })

  const alertRecord = {
    id: 'alert_' + Date.now() + Math.random().toString(36).substring(2, 6),
    date: new Date().toISOString(),
    recipient,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    regNumber: vehicle.regNumber,
    currentOdometer: Number(currentOdometer),
    nextServiceOdometer: Number(nextServiceOdometer),
    remainingKm: Number(remainingKm),
    status: remainingKm <= 0 ? 'overdue' : 'due_soon',
    milestoneLabel,
    stageKey,
    isManual,
    subject,
  }

  const dispatchResult = await dispatchEmailPayload({
    to: recipient,
    subject,
    text: bodyText,
    userId: user?.uid || 'guest',
    overrideWebhookUrl,
    formSubmitFields: {
      Vehicle: `${vehicle.name} (${vehicle.regNumber?.toUpperCase() || ''})`,
      Odometer: `${currentOdometer} km`,
      NextService: `${nextServiceOdometer} km`,
      Status: remainingKm < 0 ? `OVERDUE by ${Math.abs(remainingKm)} km` : `${remainingKm} km remaining`,
      Details: bodyText,
    },
    webhookExtra: {
      vehicleName: vehicle.name,
      currentOdometer,
      remainingKm,
    },
  })

  const { sentViaApi, needsActivation, apiMessage, provider } = dispatchResult

  // 2. Trigger native browser notification if enabled
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'granted') {
      try {
        new Notification(subject, {
          body: `Odometer: ${currentOdometer} km | Next Service: ${nextServiceOdometer} km`,
          icon: '/icons/icon-192x192.png',
        })
      } catch (e) {
        // ignore
      }
    }
  }

  // 3. Record in audit history with real delivery status
  recordAlertSent(user?.uid || 'guest', { ...alertRecord, sentViaApi, provider })

  // 4. Clean User-Friendly In-App Notification Toast (never expose internal server/key wording to clients)
  if (sentViaApi) {
    toast.success(`Service alert email delivered to ${recipient}!`)
  } else if (needsActivation) {
    toast(
      `Check ${recipient} (Inbox/Spam) to confirm 1-time email activation, or tap "Tap to Mail" to send immediately.`,
      { icon: '✉️', duration: 6000 }
    )
  } else if (remainingKm <= 0) {
    toast(
      `🚨 Service Overdue (${Math.abs(remainingKm)} km). Tap "Tap to Mail" to email ${recipient}.`,
      { icon: '⚠️', duration: 6000 }
    )
  } else if (isManual) {
    toast(
      `Ready to send to ${recipient} — tap "Tap to Mail" to dispatch right now.`,
      { icon: '✉️', duration: 5000 }
    )
  }

  return {
    success: true,
    recipient,
    subject,
    bodyText,
    sentViaApi,
    needsActivation,
    apiMessage,
    provider,
    alertRecord,
  }
}

/**
 * Send 6-digit registration verification code to user's real email address
 */
export const sendVerificationCodeEmail = async (email, code, displayName = '') => {
  if (!email || !code) return { success: false, error: 'Email and code are required' }

  const recipientName = displayName || email.split('@')[0] || 'Driver'
  const subject = `Your FuelPulse Verification Code: ${code}`
  const bodyText = `
FUELPULSE – EMAIL VERIFICATION
========================================
Tagline: Smart Fuel. Smarter Journeys.

Hello ${recipientName},

Your 6-digit verification code to complete your FuelPulse registration is:

        ${code}

This code will expire in 10 minutes.
Please enter this code in the FuelPulse app to activate your account and access your dashboard.

If you did not request this verification code, you can safely ignore this email.

Safe riding & happy driving,
FuelPulse Team
https://fuel-pulse-three.vercel.app
  `.trim()

  const { sentViaApi, needsActivation, apiMessage, provider } = await dispatchEmailPayload({
    to: email,
    subject,
    text: bodyText,
    formSubmitFields: {
      'Verification Code': code,
      'Expires In': '10 Minutes',
      'Account Email': email,
      'User Name': recipientName,
      Instructions: `Enter code ${code} into FuelPulse to complete registration.`,
    },
    webhookExtra: {
      code,
      type: 'verification',
    },
  })

  // Record audit history in local storage
  try {
    const raw = localStorage.getItem('fuelpulse_sent_verification_emails')
    const history = raw ? JSON.parse(raw) : []
    const updated = [
      {
        email,
        code,
        sentAt: new Date().toISOString(),
        sentViaApi,
        provider,
      },
      ...history,
    ].slice(0, 20)
    localStorage.setItem('fuelpulse_sent_verification_emails', JSON.stringify(updated))
  } catch (e) {
    // ignore
  }

  return {
    success: true,
    sentViaApi,
    needsActivation,
    apiMessage,
    provider,
    email,
    code,
  }
}

/**
 * Helper to open user's webmail inbox in a new tab
 */
export const openEmailInbox = (email) => {
  if (email && email.toLowerCase().endsWith('@gmail.com')) {
    window.open('https://mail.google.com/mail/u/0/#inbox', '_blank')
  } else if (
    email &&
    (email.toLowerCase().endsWith('@outlook.com') ||
      email.toLowerCase().endsWith('@hotmail.com'))
  ) {
    window.open('https://outlook.live.com/mail/0/inbox', '_blank')
  } else if (email && email.toLowerCase().endsWith('@yahoo.com')) {
    window.open('https://mail.yahoo.com/', '_blank')
  } else {
    window.open(`mailto:${email}?subject=FuelPulse%20Verification`, '_blank')
  }
}

/**
 * Build direct Mailto & Gmail URLs (can be used on <a href> so mobile/desktop never popup-block)
 */
export const buildMailtoUrl = (recipient, subject, body) =>
  `mailto:${encodeURIComponent(recipient || '')}?subject=${encodeURIComponent(
    subject || ''
  )}&body=${encodeURIComponent(body || '')}`

export const buildGmailComposeUrl = (recipient, subject, body) =>
  `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    recipient || ''
  )}&su=${encodeURIComponent(subject || '')}&body=${encodeURIComponent(body || '')}`

/**
 * Helper to open user's default desktop/mobile email client pre-populated
 */
export const openMailClient = (recipient, subject, body) => {
  window.open(buildMailtoUrl(recipient, subject, body), '_blank')
}

/**
 * Helper to open Gmail web compose pre-populated
 */
export const openGmailCompose = (recipient, subject, body) => {
  window.open(buildGmailComposeUrl(recipient, subject, body), '_blank')
}

const MILESTONE_KEY_PREFIX = 'fuelpulse_milestone_alerts_'

export const getSentMilestoneHistory = (userId = 'guest') => {
  try {
    const raw = localStorage.getItem(`${MILESTONE_KEY_PREFIX}${userId}`)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

const markMilestoneSent = (userId, milestoneId, payload) => {
  try {
    const existing = getSentMilestoneHistory(userId)
    existing[milestoneId] = { ...payload, sentAt: new Date().toISOString() }
    localStorage.setItem(`${MILESTONE_KEY_PREFIX}${userId}`, JSON.stringify(existing))
  } catch {
    // ignore storage errors
  }
}

const resolveCrossedMilestone = (remainingKm, customThresholdKm = 500) => {
  if (remainingKm <= 0) {
    return { stage: 'overdue', label: 'SERVICE OVERDUE' }
  }
  if (remainingKm <= 100) {
    return { stage: 'critical_100', label: '100 KM URGENT DEADLINE' }
  }
  if (remainingKm <= 250) {
    return { stage: 'warning_250', label: '250 KM SERVICE WARNING' }
  }
  const outerThreshold = Math.max(500, Number(customThresholdKm) || 500)
  if (remainingKm <= outerThreshold) {
    return { stage: `notice_${outerThreshold}`, label: `${outerThreshold} KM REMINDER` }
  }
  return null
}

/**
 * Multi-stage automatic mail evaluation triggered whenever odometer updates
 * (Log Ride, Add Fuel, Log Trip, or Edit Vehicle).
 * Fires silently at 500 km, 250 km, 100 km, and Overdue deadlines.
 */
export const checkAndTriggerServiceAlert = async (
  vehicle,
  newOdometer,
  user,
  lastRecord = null
) => {
  if (!vehicle || newOdometer === undefined || newOdometer === null) return null
  const uid = user?.uid || 'guest'

  const settings = getServiceAlertSettings(uid)
  if (!settings.enabled) return null

  // Resolve latest maintenance record automatically if caller didn't pass one
  let resolvedLastRecord = lastRecord
  if (!resolvedLastRecord && uid !== 'guest') {
    const cachedServices = getLocalCollection(uid, 'service_records')
      .filter((r) => r.vehicleId === vehicle.id)
    if (cachedServices.length > 0) {
      resolvedLastRecord = cachedServices[0]
    } else {
      try {
        const fetched = await getServiceRecords(uid, vehicle.id)
        resolvedLastRecord = fetched?.[0] || null
      } catch {
        resolvedLastRecord = null
      }
    }
  }

  const currentOdo = Number(newOdometer)
  const lastServiceOdo = Number(
    resolvedLastRecord?.odometer || vehicle.lastServiceOdometer || vehicle.initialOdometer || 0
  )
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceOdo = Number(
    resolvedLastRecord?.nextServiceOdometer || (lastServiceOdo + interval)
  )
  const remainingKm = nextServiceOdo - currentOdo

  const milestone = resolveCrossedMilestone(remainingKm, settings.thresholdKm)
  if (!milestone) return null

  const milestoneId = `${vehicle.id}_${nextServiceOdo}_${milestone.stage}`
  const sentMap = getSentMilestoneHistory(uid)
  if (sentMap[milestoneId]) {
    // Already emailed automatically for this exact threshold stage in this service cycle
    return null
  }

  const res = await sendServiceAlertEmail({
    vehicle,
    currentOdometer: currentOdo,
    nextServiceOdometer: nextServiceOdo,
    remainingKm,
    status: remainingKm <= 0 ? 'overdue' : 'due_soon',
    milestoneLabel: milestone.label,
    stageKey: milestone.stage,
    user,
    isManual: false,
  })

  if (res?.sentViaApi) {
    markMilestoneSent(uid, milestoneId, {
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      nextServiceOdo,
      remainingKm,
      stage: milestone.stage,
      label: milestone.label,
    })
  }

  return { ...res, milestone }
}

/**
 * Shared 1-line helper for Fuel, Trip, and Vehicle pages after an odometer change
 */
export const triggerServiceAlertByVehicleId = async (
  user,
  vehicleId,
  candidateOdometer,
  vehiclesList = []
) => {
  if (!user || !vehicleId || !candidateOdometer) return null
  const veh =
    vehiclesList.find((v) => v.id === vehicleId) ||
    (await getVehicle(user.uid, vehicleId).catch(() => null))
  if (!veh) return null
  return checkAndTriggerServiceAlert(veh, Number(candidateOdometer), user)
}
