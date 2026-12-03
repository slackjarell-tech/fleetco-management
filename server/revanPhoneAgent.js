/**
 * Phone / SMS agent turns — requires PIN second factor (caller ID alone is not enough).
 */
import { filterUsers } from './db.js';
import { normalizeE164 } from './twilioClient.js';
import { runInternalRevanAssistant, runRevanJarvisFallback, runRevanConversationalReply } from './revanExecutiveAssistant.js';
import { markdownToSpoken } from './revanPersonality.js';
import { appendRevanMemoryTurn, getRevanMemoryThread } from './revanMemory.js';
import { getAiStatus } from './aiProvider.js';

export function findExecutiveByPhone(phone) {
  const target = normalizeE164(phone);
  if (!target) return null;
  const execs = filterUsers({}).filter(
    (u) => ['owner', 'executive'].includes(u.role) && u.status !== 'suspended',
  );
  const match = execs.find((u) => normalizeE164(u.phone) === target);
  if (match) return match;
  return null;
}

/** Shared voice/SMS PIN — required before tools run. Unset = phone channels refuse agent access. */
export function getRevanAccessPin() {
  const pin = String(process.env.REVAN_ACCESS_PIN || '').trim();
  if (!/^\d{4,8}$/.test(pin)) return null;
  return pin;
}

export function verifyRevanAccessPin(digits) {
  const expected = getRevanAccessPin();
  if (!expected) return false;
  const got = String(digits || '').replace(/\D/g, '');
  return got === expected;
}

function shortForVoice(text, max = 420) {
  const spoken = markdownToSpoken(text);
  if (spoken.length <= max) return spoken;
  return `${spoken.slice(0, max - 3)}...`;
}

/**
 * Read-only reply when PIN is not verified — never run agent tools.
 */
export function revanUnauthenticatedReply(channel = 'voice') {
  const content =
    channel === 'sms'
      ? 'Revan: send your access PIN as the first message (digits only), then your request.'
      : 'Please enter your Revan access PIN using the keypad, then ask your question.';
  return {
    content,
    spoken: content,
    messages: [],
    authenticated: false,
  };
}

export async function revanTurnFromUtterance(user, utterance, { channel = 'voice', pinVerified = false } = {}) {
  const text = String(utterance || '').trim();
  if (!user) {
    return {
      content: 'Revan could not verify your executive account.',
      spoken: 'Revan could not verify your executive account.',
      messages: [],
      authenticated: false,
    };
  }

  if (!pinVerified || !getRevanAccessPin()) {
    return {
      ...revanUnauthenticatedReply(channel),
      authenticated: false,
    };
  }

  const prior = getRevanMemoryThread(user.id).flatMap((t) => [
    { role: 'user', content: t.user },
    { role: 'assistant', content: t.assistant },
  ]);
  const messages = [...prior.slice(-16), { role: 'user', content: text }];

  let assistantContent = '';
  let assistantMessage = null;

  const internal = await runInternalRevanAssistant(user, text);
  if (internal.handled) {
    assistantMessage = internal.message;
    assistantContent = internal.message?.content || '';
  } else {
    const status = getAiStatus();
    if (!status.configured) {
      const fb = await runRevanJarvisFallback(user, text);
      if (fb.handled) {
        assistantMessage = fb.message;
        assistantContent = fb.message?.content || '';
      } else {
        const dialogue = await runRevanConversationalReply(user, messages);
        assistantMessage = dialogue.message;
        assistantContent = dialogue.message?.content || '';
      }
    } else {
      const { runAgent } = await import('./aiAgent.js');
      const result = await runAgent({ user, messages, agentName: 'revan' });
      assistantMessage = result.message;
      assistantContent = result.message?.content || '';
    }
  }

  if (!assistantContent) {
    assistantContent = 'At your service. What should I handle next?';
  }

  appendRevanMemoryTurn(user.id, text, assistantContent);

  const spoken = shortForVoice(
    assistantMessage?.spoken || assistantContent,
  );

  return {
    content: assistantContent,
    spoken,
    messages,
    authenticated: true,
  };
}
