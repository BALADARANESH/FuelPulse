/**
 * Vercel Serverless Function for sending transactional FuelPulse emails
 * (Service Alerts & Verification Codes) using Resend API when RESEND_API_KEY is configured.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' })
  }

  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    return res.status(200).json({ ok: false, configured: false, reason: 'RESEND_API_KEY not configured' })
  }

  try {
    const { to, subject, text } = req.body || {}
    if (!to || !subject || !text) {
      return res.status(400).json({ ok: false, error: 'Missing to, subject, or text' })
    }

    const fromAddress = process.env.RESEND_FROM_EMAIL || 'FuelPulse <onboarding@resend.dev>'

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [to],
        subject,
        text,
      }),
    })

    const data = await resp.json().catch(() => ({}))
    if (!resp.ok) {
      return res.status(200).json({ ok: false, configured: true, error: data?.message || 'Resend error' })
    }

    return res.status(200).json({ ok: true, configured: true, id: data?.id })
  } catch (err) {
    return res.status(200).json({ ok: false, error: err?.message || 'Dispatch failed' })
  }
}
