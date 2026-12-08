/**
 * FuelPulse Automotive Email & Service Notification Service
 * Handles service interval checks, email alert dispatch, mailto fallbacks,
 * browser notifications, and audit logging.
 */

import dayjs from 'dayjs'
import toast from 'react-hot-toast'

// Default email service configuration
const STORAGE_PREFIX = 'fuelpulse_email_alerts'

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
  user,
}) => {
  const isOverdue = remainingKm < 0
  const absRemaining = Math.abs(remainingKm)
  const vehicleName = vehicle.name || 'Vehicle'
  const regNumber = vehicle.regNumber || 'N/A'

  const subject = isOverdue
    ? `🚨 [OVERDUE] Service Alert: ${vehicleName} (${regNumber}) is ${absRemaining.toLocaleString('en-IN')} km overdue!`
    : `⚠️ [DUE SOON] Service Reminder: ${vehicleName} (${regNumber}) service due in ${absRemaining.toLocaleString('en-IN')} km`

  const bodyText = `
FUELPULSE – SMART VEHICLE SERVICE ALERT
========================================
Tagline: Smart Fuel. Smarter Journeys.
Date: ${dayjs().format('DD MMMM YYYY, hh:mm A')}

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
https://fuelpulse-smart-tracker.netlify.app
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
export const sendServiceAlertEmail = async ({
  vehicle,
  currentOdometer,
  nextServiceOdometer,
  remainingKm,
  status,
  user,
  customRecipient = null,
  isManual = false,
}) => {
  if (!vehicle) return { success: false, error: 'Vehicle required' }

  const settings = getServiceAlertSettings(user?.uid || 'guest')
  const recipient =
    customRecipient ||
    settings.recipientEmail ||
    user?.email ||
    'baladaranesh.c.s@gmail.com'

  const { subject, bodyText } = formatServiceAlertEmail({
    vehicle,
    currentOdometer,
    nextServiceOdometer,
    remainingKm,
    status,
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
    status: remainingKm < 0 ? 'overdue' : 'due_soon',
    isManual,
    subject,
  }

  // 1. Try sending via Vercel /api/send-email, custom Webhook, or FormSubmit AJAX
  let sentViaApi = false
  let needsActivation = false

  try {
    const apiResp = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: recipient, subject, text: bodyText }),
    })
    const apiData = await apiResp.json().catch(() => ({}))
    if (apiResp.ok && apiData?.ok) {
      sentViaApi = true
    }
  } catch {
    // static / offline host — continue to fallback
  }

  if (!sentViaApi) {
    try {
      const webhookUrl = import.meta.env?.VITE_SERVICE_ALERT_WEBHOOK_URL
      if (webhookUrl) {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: recipient,
            subject,
            text: bodyText,
            vehicleName: vehicle.name,
            currentOdometer,
            remainingKm,
          }),
        })
        if (resp.ok) sentViaApi = true
      }
    } catch (apiErr) {
      console.warn('Webhook dispatch skipped:', apiErr)
    }
  }

  if (!sentViaApi) {
    try {
      const formSubmitUrl = `https://formsubmit.co/ajax/${encodeURIComponent(recipient)}`
      const resp = await fetch(formSubmitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          _subject: subject,
          _template: 'table',
          _captcha: 'false',
          Vehicle: `${vehicle.name} (${vehicle.regNumber?.toUpperCase() || ''})`,
          Odometer: `${currentOdometer} km`,
          NextService: `${nextServiceOdometer} km`,
          Status: remainingKm < 0 ? `OVERDUE by ${Math.abs(remainingKm)} km` : `${remainingKm} km remaining`,
          Details: bodyText,
        }),
      })
      const data = await resp.json().catch(() => ({}))
      const okFlag = data?.success === true || String(data?.success).toLowerCase() === 'true'
      if (resp.ok && okFlag) {
        sentViaApi = true
      } else if (
        String(data?.message || '').toLowerCase().includes('activat') ||
        String(data?.success).toLowerCase() === 'false'
      ) {
        needsActivation = true
      }
    } catch (fsErr) {
      console.warn('FormSubmit alert dispatch skipped:', fsErr)
    }
  }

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

  // 3. Record in audit history
  recordAlertSent(user?.uid || 'guest', alertRecord)

  // 4. In-App Notification Toast
  if (needsActivation) {
    toast(
      `Check Gmail (Inbox/Spam) for FormSubmit activation link to receive automated emails at ${recipient}, or tap Send via Gmail.`,
      { icon: '✉️', duration: 6000 }
    )
  } else if (remainingKm < 0) {
    toast.error(
      `🚨 Service Overdue Alert ${sentViaApi ? 'emailed' : 'logged'} for ${recipient} (${Math.abs(remainingKm)} km overdue).`,
      { duration: 6000 }
    )
  } else {
    toast(
      `⚠️ Service Due Alert ${sentViaApi ? 'emailed' : 'logged'} for ${recipient} (${remainingKm} km remaining).`,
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
https://fuelpulse-smart-tracker.netlify.app
  `.trim()

  let sentViaApi = false
  let needsActivation = false
  let apiMessage = ''

  // 0. Try Vercel /api/send-email if RESEND_API_KEY is configured
  try {
    const apiResp = await fetch('/api/send-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: email, subject, text: bodyText }),
    })
    const apiData = await apiResp.json().catch(() => ({}))
    if (apiResp.ok && apiData?.ok) {
      sentViaApi = true
    }
  } catch {
    // continue to FormSubmit fallback
  }

  // 1. Send via FormSubmit AJAX directly to the user's email inbox
  if (!sentViaApi) {
    try {
      const formSubmitUrl = `https://formsubmit.co/ajax/${encodeURIComponent(email)}`
      const resp = await fetch(formSubmitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          _subject: subject,
          _template: 'table',
          _captcha: 'false',
          'Verification Code': code,
          'Expires In': '10 Minutes',
          'Account Email': email,
          'User Name': recipientName,
          'Instructions': `Enter code ${code} into FuelPulse to complete registration.`,
        }),
      })
      const data = await resp.json().catch(() => ({}))
      const okFlag = data?.success === true || String(data?.success).toLowerCase() === 'true'
      if (resp.ok && okFlag) {
        sentViaApi = true
        console.log('Verification code email sent via FormSubmit to:', email)
      } else if (
        String(data?.message || '').toLowerCase().includes('activat') ||
        String(data?.success).toLowerCase() === 'false'
      ) {
        needsActivation = true
        apiMessage = data?.message || 'First-time FormSubmit activation email sent to your inbox.'
        console.warn('FormSubmit requires 1-time activation:', apiMessage)
      }
    } catch (err) {
      console.warn('FormSubmit dispatch failed:', err)
    }
  }

  // 2. Try configured email webhook if available
  if (!sentViaApi) {
    try {
      const webhookUrl =
        import.meta.env?.VITE_SERVICE_ALERT_WEBHOOK_URL ||
        import.meta.env?.VITE_EMAIL_WEBHOOK_URL
      if (webhookUrl) {
        const resp = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: email,
            subject,
            text: bodyText,
            code,
            type: 'verification',
          }),
        })
        if (resp.ok) sentViaApi = true
      }
    } catch (err) {
      console.warn('Webhook dispatch skipped:', err)
    }
  }

  // 3. Record audit history in local storage
  try {
    const raw = localStorage.getItem('fuelpulse_sent_verification_emails')
    const history = raw ? JSON.parse(raw) : []
    const updated = [
      {
        email,
        code,
        sentAt: new Date().toISOString(),
        sentViaApi,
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
 * Helper to open user's default desktop/mobile email client pre-populated
 */
export const openMailClient = (recipient, subject, body) => {
  const mailtoUrl = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`
  window.open(mailtoUrl, '_blank')
}

/**
 * Helper to open Gmail web compose pre-populated
 */
export const openGmailCompose = (recipient, subject, body) => {
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    recipient
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  window.open(gmailUrl, '_blank')
}

/**
 * Automatic evaluation triggered whenever an odometer increases
 */
export const checkAndTriggerServiceAlert = async (
  vehicle,
  newOdometer,
  user,
  lastRecord = null
) => {
  if (!vehicle || !newOdometer) return null

  const settings = getServiceAlertSettings(user?.uid || 'guest')
  if (!settings.enabled) return null

  const currentOdo = Number(newOdometer)
  const lastServiceOdo = Number(
    lastRecord?.odometer || vehicle.lastServiceOdometer || vehicle.initialOdometer || 0
  )
  const interval = Number(vehicle.serviceIntervalKm || 3000)
  const nextServiceOdo = Number(lastRecord?.nextServiceOdometer || (lastServiceOdo + interval))
  const remainingKm = nextServiceOdo - currentOdo

  const isOverdue = remainingKm < 0
  const isApproaching = remainingKm <= (settings.thresholdKm || 500)

  if (isOverdue || isApproaching) {
    // Check if we already alerted today to prevent repetitive emails on every 5 km ride
    const history = getEmailAlertHistory(user?.uid || 'guest')
    const recentAlert = history.find(
      (h) =>
        h.vehicleId === vehicle.id &&
        dayjs().diff(dayjs(h.date), 'hour') < 12 // once every 12 hours max unless forced
    )

    if (!recentAlert) {
      return await sendServiceAlertEmail({
        vehicle,
        currentOdometer: currentOdo,
        nextServiceOdometer: nextServiceOdo,
        remainingKm,
        status: isOverdue ? 'overdue' : 'due_soon',
        user,
        isManual: false,
      })
    }
  }

  return null
}
