/**
 * Twilio voice + SMS webhooks — inbound/outbound two-way Jarvis calls.
 * Caller ID alone is not enough: a numeric access PIN must be verified first.
 */
import jwt from 'jsonwebtoken';
import {
  findExecutiveByPhone,
  getRevanAccessPin,
  revanTurnFromUtterance,
  revanUnauthenticatedReply,
  verifyRevanAccessPin,
} from './revanPhoneAgent.js';
import { twilioConfigured, escapeXml } from './twilioClient.js';
import { getJwtSecret } from './jwtSecret.js';

const callSessions = new Map();

function voiceName() {
  return process.env.TWILIO_POLLY_VOICE || 'Polly.Matthew';
}

export function syntheticRevanReq() {
  const base = (process.env.PUBLIC_APP_URL || process.env.APP_ORIGIN || 'https://fleetcomanagement.org').replace(/\/$/, '');
  try {
    const host = new URL(base).host;
    return {
      get(name) {
        if (name === 'host') return host;
        if (name === 'x-forwarded-proto') return 'https';
        return null;
      },
      protocol: 'https',
    };
  } catch {
    return { get: () => null, protocol: 'https' };
  }
}

function apiBase(req) {
  const env = (process.env.PUBLIC_APP_URL || process.env.APP_ORIGIN || '').replace(/\/$/, '');
  if (env) return env;
  if (!req?.get) return 'https://fleetcomanagement.org';
  const host = req.get('host');
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  return host ? `${proto}://${host}` : '';
}

function gatherUrl(req, callSid, mode = 'speech') {
  const q = new URLSearchParams();
  if (callSid) q.set('CallSid', callSid);
  if (mode === 'dtmf') q.set('pin', '1');
  return `${apiBase(req)}/api/twilio/revan/voice/gather?${q.toString()}`;
}

function twimlPinPrompt(req, callSid) {
  const action = gatherUrl(req, callSid, 'dtmf');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${voiceName()}">This is Revan. Enter your access PIN, then press pound.</Say>
  <Gather input="dtmf" numDigits="8" finishOnKey="#" action="${escapeXml(action)}" method="POST" timeout="12" />
  <Say voice="${voiceName()}">No PIN received. Goodbye.</Say>
</Response>`;
}

function twimlGatherSay(spoken, req, callSid) {
  const action = gatherUrl(req, callSid, 'speech');
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${voiceName()}">${escapeXml(spoken)}</Say>
  <Gather input="speech" action="${escapeXml(action)}" speechTimeout="auto" language="en-US" method="POST" />
  <Say voice="${voiceName()}">I will be here when you need me. Goodbye.</Say>
</Response>`;
}

export function signRevanOutboundToken(userId) {
  return jwt.sign({ sub: userId, purpose: 'revan_outbound_voice' }, getJwtSecret(), { expiresIn: '15m' });
}

export function verifyRevanOutboundToken(token) {
  try {
    const payload = jwt.verify(token, getJwtSecret());
    if (payload.purpose !== 'revan_outbound_voice') return null;
    return payload.sub;
  } catch {
    return null;
  }
}

function sessionForCall(callSid, from) {
  let s = callSessions.get(callSid);
  if (!s) {
    const user = findExecutiveByPhone(from);
    s = { user, started: Date.now(), pinVerified: false };
    callSessions.set(callSid, s);
    setTimeout(() => callSessions.delete(callSid), 45 * 60 * 1000);
  }
  return s;
}

export async function handleRevanVoiceInbound(req, res) {
  res.type('text/xml');
  if (!twilioConfigured()) {
    res.send(`<Response><Say>Revan phone line is not configured yet.</Say></Response>`);
    return;
  }
  if (!getRevanAccessPin()) {
    res.send(`<Response><Say>Revan phone access is locked until an access PIN is configured.</Say></Response>`);
    return;
  }
  const from = req.body?.From || '';
  const callSid = req.body?.CallSid || '';
  const user = findExecutiveByPhone(from);
  if (!user) {
    res.send(`<Response><Say>Revan does not recognize this number. Save your mobile in the FleetCo portal first.</Say></Response>`);
    return;
  }
  sessionForCall(callSid, from);
  res.send(twimlPinPrompt(req, callSid));
}

export async function handleRevanVoiceOutbound(req, res) {
  res.type('text/xml');
  const userId = verifyRevanOutboundToken(req.query?.token);
  if (!userId) {
    res.send(`<Response><Say>Revan call authorization failed.</Say></Response>`);
    return;
  }
  if (!getRevanAccessPin()) {
    res.send(`<Response><Say>Revan phone access is locked until an access PIN is configured.</Say></Response>`);
    return;
  }
  const { findUserById } = await import('./db.js');
  const user = findUserById(userId);
  const callSid = req.body?.CallSid || req.query?.CallSid || '';
  if (user) {
    const s = sessionForCall(callSid, user.phone);
    s.user = user;
    s.pinVerified = false;
  }
  res.send(twimlPinPrompt(req, callSid));
}

export async function handleRevanVoiceGather(req, res) {
  res.type('text/xml');
  const speech = (req.body?.SpeechResult || '').trim();
  const digits = String(req.body?.Digits || '').replace(/\D/g, '');
  const callSid = req.body?.CallSid || req.query?.CallSid || '';
  const from = req.body?.From || '';
  const awaitingPin = req.query?.pin === '1' || (!!digits && !speech);
  const session = sessionForCall(callSid, from);
  const user = session?.user || findExecutiveByPhone(from);

  if (awaitingPin || (!session.pinVerified && digits)) {
    if (verifyRevanAccessPin(digits)) {
      session.pinVerified = true;
      const greet = `PIN accepted. How may I help you today, ${user?.full_name?.split(' ')[0] || 'Sir'}?`;
      res.send(twimlGatherSay(greet, req, callSid));
      return;
    }
    res.send(`<Response><Say voice="${voiceName()}">Incorrect PIN. Goodbye.</Say></Response>`);
    callSessions.delete(callSid);
    return;
  }

  if (!session.pinVerified) {
    res.send(twimlPinPrompt(req, callSid));
    return;
  }

  if (!speech) {
    res.send(twimlGatherSay('I did not catch that. Please repeat.', req, callSid));
    return;
  }

  if (/goodbye|hang up|that is all|that's all|bye revan/i.test(speech)) {
    res.send(`<Response><Say voice="${voiceName()}">Understood. Revan standing by. Goodbye.</Say></Response>`);
    callSessions.delete(callSid);
    return;
  }

  try {
    const turn = await revanTurnFromUtterance(user, speech, {
      channel: 'voice',
      pinVerified: !!session.pinVerified,
    });
    res.send(twimlGatherSay(turn.spoken, req, callSid));
  } catch (err) {
    console.error('[revan voice gather]', err.message);
    res.send(twimlGatherSay('Sorry, I hit a fault. Try again in a moment.', req, callSid));
  }
}

const smsPinSessions = new Map();

export async function handleRevanSmsInbound(req, res) {
  res.type('text/xml');
  const body = (req.body?.Body || '').trim();
  const from = req.body?.From || '';
  if (!body) {
    res.send('<Response></Response>');
    return;
  }
  if (!getRevanAccessPin()) {
    res.send('<Response><Message>Revan SMS is locked until an access PIN is configured.</Message></Response>');
    return;
  }
  const user = findExecutiveByPhone(from);
  if (!user) {
    res.send('<Response><Message>Revan: unknown number. Add your phone in the FleetCo portal under Revan.</Message></Response>');
    return;
  }

  const key = normalizeSmsKey(from);
  let session = smsPinSessions.get(key);
  if (!session) {
    session = { pinVerified: false, started: Date.now() };
    smsPinSessions.set(key, session);
    setTimeout(() => smsPinSessions.delete(key), 45 * 60 * 1000);
  }

  const digitsOnly = body.replace(/\D/g, '');
  if (!session.pinVerified) {
    if (verifyRevanAccessPin(digitsOnly) && digitsOnly.length >= 4) {
      session.pinVerified = true;
      res.send('<Response><Message>Revan: PIN accepted. Send your request.</Message></Response>');
      return;
    }
    const hint = revanUnauthenticatedReply('sms');
    res.send(`<Response><Message>${escapeXml(hint.content)}</Message></Response>`);
    return;
  }

  try {
    const turn = await revanTurnFromUtterance(user, body, {
      channel: 'sms',
      pinVerified: true,
    });
    res.send(`<Response><Message>${escapeXml(turn.spoken.slice(0, 1500))}</Message></Response>`);
  } catch (err) {
    res.send('<Response><Message>Revan: temporary error. Try again shortly.</Message></Response>');
  }
}

function normalizeSmsKey(from) {
  return String(from || '').replace(/\D/g, '') || 'unknown';
}
