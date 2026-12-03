/**
 * Shared Twilio SMS + voice (used by Revan Jarvis outbound calls).
 */
import crypto from 'crypto';

function normalizeE164(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s.startsWith('+')) return `+${s.replace(/\D/g, '')}`;
  const digits = s.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return digits.length >= 10 ? `+${digits}` : null;
}

export function escapeXml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function twilioConfigured() {
  return !!(
    process.env.TWILIO_ACCOUNT_SID
    && process.env.TWILIO_AUTH_TOKEN
    && process.env.TWILIO_FROM_NUMBER
  );
}

export function getTwilioFromNumber() {
  return process.env.TWILIO_FROM_NUMBER || null;
}

export async function sendSms({ to, body }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const dest = normalizeE164(to);

  if (!sid || !token || !from) {
    return { sent: false, reason: 'missing_twilio_env' };
  }
  if (!dest) {
    return { sent: false, reason: 'invalid_phone' };
  }
  if (!body?.trim()) {
    return { sent: false, reason: 'empty_body' };
  }

  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: dest, From: from, Body: body.slice(0, 1500) }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Twilio SMS error ${res.status}`);
  }
  return { sent: true, sid: data.sid, to: dest };
}

export async function placeVoiceCall({ to, sayText }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const dest = normalizeE164(to);
  const text = String(sayText || '').trim().slice(0, 1200);

  if (!sid || !token || !from) {
    return { placed: false, reason: 'missing_twilio_env' };
  }
  if (!dest) {
    return { placed: false, reason: 'invalid_phone' };
  }
  if (!text) {
    return { placed: false, reason: 'empty_script' };
  }

  const voice = process.env.TWILIO_POLLY_VOICE || 'Polly.Matthew';
  const twiml = `<Response><Say voice="${voice}">${escapeXml(text)}</Say><Pause length="1"/><Say voice="${voice}">Revan standing by. Goodbye.</Say></Response>`;

  const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: dest, From: from, Twiml: twiml }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Twilio voice error ${res.status}`);
  }
  return { placed: true, sid: data.sid, to: dest };
}

export async function placeVoiceCallUrl({ to, url }) {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;
  const dest = normalizeE164(to);

  if (!sid || !token || !from) {
    return { placed: false, reason: 'missing_twilio_env' };
  }
  if (!dest) {
    return { placed: false, reason: 'invalid_phone' };
  }
  if (!url) {
    return { placed: false, reason: 'missing_twiml_url' };
  }

  const api = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');
  const res = await fetch(api, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: dest, From: from, Url: url }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Twilio voice error ${res.status}`);
  }
  return { placed: true, sid: data.sid, to: dest, interactive: true };
}

export { normalizeE164 };

/** Build the absolute URL Twilio used when signing the request. */
export function twilioRequestUrl(req) {
  const envBase = (process.env.PUBLIC_APP_URL || process.env.APP_ORIGIN || '').replace(/\/$/, '');
  if (envBase) return `${envBase}${req.originalUrl || req.url || ''}`;
  const host = req.get?.('host');
  const proto = (req.get?.('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  if (!host) return null;
  return `${proto}://${host}${req.originalUrl || req.url || ''}`;
}

/**
 * Validate X-Twilio-Signature. Returns false when Twilio is not configured
 * or the signature is missing/invalid — callers must reject the request.
 */
export function validateTwilioSignature(req) {
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (!authToken) return false;

  const signature = req.get?.('X-Twilio-Signature') || req.get?.('x-twilio-signature');
  if (!signature || typeof signature !== 'string') return false;

  const url = twilioRequestUrl(req);
  if (!url) return false;

  const params = req.body && typeof req.body === 'object' ? req.body : {};
  let data = url;
  for (const key of Object.keys(params).sort()) {
    const value = params[key];
    data += key + (value == null ? '' : String(value));
  }

  const expected = crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Express middleware — reject unsigned Twilio webhooks. */
export function requireTwilioSignature(req, res, next) {
  if (!validateTwilioSignature(req)) {
    return res.status(403).type('text/plain').send('Forbidden');
  }
  return next();
}