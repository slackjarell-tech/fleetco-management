import { randomUUID } from 'crypto';
import { createEntity, getEntity, listEntities, nowIso, updateEntity } from './db.js';

const rateBuckets = new Map();

const MAX_MESSAGES_PER_HOUR = 40;
const MAX_MESSAGE_LENGTH = 2000;
const CONVERSATION_TTL_MS = 24 * 60 * 60 * 1000;

function guestKey(req) {
  // Quota key is socket IP only — client X-Marketing-Guest must not reset limits.
  const socketIp = String(req.socket?.remoteAddress || req.ip || 'unknown');
  return `sock:${socketIp}`;
}

/** Stable conversation ownership id (IP + optional guest header). Not used for rate limits. */
function conversationGuestId(req) {
  const socketIp = String(req.socket?.remoteAddress || req.ip || 'unknown');
  const header = (req.headers['x-marketing-guest'] || '').trim();
  const guest = header && header.length >= 8 && header.length <= 64 ? header : 'anon';
  return `sock:${socketIp}|guest:${guest}`;
}

function checkRateLimit(key) {
  const now = Date.now();
  const bucket = rateBuckets.get(key) || { count: 0, resetAt: now + 3600000 };
  if (now > bucket.resetAt) {
    bucket.count = 0;
    bucket.resetAt = now + 3600000;
  }
  bucket.count += 1;
  rateBuckets.set(key, bucket);
  return bucket.count <= MAX_MESSAGES_PER_HOUR;
}

export function consumePublicGuideQuota(key) {
  return checkRateLimit(key || 'anon');
}

function pruneOldConversations() {
  const cutoff = new Date(Date.now() - CONVERSATION_TTL_MS).toISOString();
  const stale = listEntities('MarketingConversation', '-updated_at', 200)
    .filter((c) => (c.updated_at || c.created_at || '') < cutoff);
  for (const conv of stale.slice(0, 50)) {
    updateEntity('MarketingConversation', conv.id, { archived: true });
  }
}

function parseMessages(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const WELCOME = 'Hi — I\'m the FleetCo assistant. I can explain our fleet portal, pricing ($50/unit/mo, 5% off annual), and help you request a demo or get started. What size fleet are you running?';

export function createPublicMarketingConversation(guestId) {
  pruneOldConversations();
  const id = randomUUID();
  const ts = nowIso();
  const messages = [{ role: 'assistant', content: WELCOME }];
  const conversation = createEntity('MarketingConversation', {
    id,
    agent_name: 'fleetco_guide',
    guest_id: guestId,
    messages: JSON.stringify(messages),
    created_at: ts,
    updated_at: ts,
    archived: false,
  });
  return toClientConversation(conversation);
}

export function getPublicMarketingConversation(id, guestId) {
  const conv = getEntity('MarketingConversation', id);
  if (!conv || conv.guest_id !== guestId || conv.archived) return null;
  return toClientConversation(conv);
}

function toClientConversation(stored) {
  return {
    id: stored.id,
    agent_name: stored.agent_name || 'fleetco_guide',
    guest_id: stored.guest_id,
    messages: parseMessages(stored.messages),
    created_at: stored.created_at,
    updated_at: stored.updated_at,
  };
}

export function savePublicMarketingConversation(conversation) {
  updateEntity('MarketingConversation', conversation.id, {
    messages: JSON.stringify(conversation.messages),
    updated_at: conversation.updated_at || nowIso(),
  });
}

export function appendPublicMessage(req, conversationId, content) {
  const quotaKey = guestKey(req);
  if (!checkRateLimit(quotaKey)) {
    return { error: 'Too many messages — please wait an hour or use our contact form.', status: 429 };
  }

  const text = (content || '').trim();
  if (!text) return { error: 'Message required', status: 400 };
  if (text.length > MAX_MESSAGE_LENGTH) {
    return { error: `Message too long (max ${MAX_MESSAGE_LENGTH} characters)`, status: 400 };
  }

  const guestId = conversationGuestId(req);
  const conversation = getPublicMarketingConversation(conversationId, guestId);
  if (!conversation) return { error: 'Conversation not found', status: 404 };

  conversation.messages.push({ role: 'user', content: text });
  conversation.updated_at = nowIso();
  savePublicMarketingConversation(conversation);

  return { conversation, guestId };
}

const PORTAL_AGENTS = new Set(['slt_marketing', 'revan']);
const PORTAL_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function portalGuestId(userId) {
  return `user:${userId}`;
}

export function createPortalAgentConversation(userId, agentName, welcome) {
  if (!PORTAL_AGENTS.has(agentName)) {
    throw new Error('Agent not supported for portal persistence');
  }
  const id = randomUUID();
  const ts = nowIso();
  const messages = [{ role: 'assistant', content: welcome }];
  const conversation = createEntity('MarketingConversation', {
    id,
    agent_name: agentName,
    guest_id: portalGuestId(userId),
    user_id: userId,
    messages: JSON.stringify(messages),
    created_at: ts,
    updated_at: ts,
    archived: false,
  });
  return toClientConversation(conversation);
}

export function getPortalAgentConversation(id, userId) {
  const conv = getEntity('MarketingConversation', id);
  if (!conv || conv.archived) return null;
  if (conv.user_id !== userId && conv.guest_id !== portalGuestId(userId)) return null;
  return toClientConversation(conv);
}

export function savePortalAgentConversation(conversation) {
  updateEntity('MarketingConversation', conversation.id, {
    messages: JSON.stringify(conversation.messages),
    updated_at: conversation.updated_at || nowIso(),
  });
}

export function appendPortalAgentMessage(userId, conversationId, content) {
  const text = (content || '').trim();
  if (!text) return { error: 'Message required', status: 400 };

  const conversation = getPortalAgentConversation(conversationId, userId);
  if (!conversation) return { error: 'Conversation not found', status: 404 };

  conversation.messages.push({ role: 'user', content: text });
  conversation.updated_at = nowIso();
  savePortalAgentConversation(conversation);
  return { conversation };
}

export { guestKey, conversationGuestId };
