import { loadLocalEnv } from './loadEnv.js';
loadLocalEnv();

import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { fileURLToPath } from 'url';
import {
  createEntity,
  createUser,
  deleteEntity,
  deleteUser,
  filterEntities,
  filterUsers,
  findUserByEmail,
  findUserById,
  getEntity,
  getUserRowByEmail,
  getSiteSettings,
  listEntities,
  listUsers,
  nowIso,
  updateEntity,
  updateUser,
  db,
  getStoreStats,
  exportStoreSnapshot,
} from './db.js';
import { seedDatabase } from './seed.js';
import { invokeFunction } from './functions.js';
import { emailPurchaseOrder } from './accountingActions.js';
import { runAgent, simpleLLM } from './aiAgent.js';
import { getBillingSnapshot } from './billing.js';
import { getCustomerNotificationPrefs } from './notificationPreferences.js';
import {
  canListAllUsers,
  canMutateUsers,
  canDeleteUser,
  canProvisionCustomers,
  canManageCustomerTeam,
  canManageDatastore,
  isFleetCoInternal,
  canAssignCustomerRole,
  isCustomerTeamRole,
} from './roles.js';
import {
  assertNotDemotingMasterOwner,
  assertNotDeletingMasterOwner,
  isMasterOwnerEmail,
  isMasterOwnerUser,
} from './ownerAccess.js';
import { consumeRateLimit, resetRateLimit } from './rateLimit.js';
import {
  assertGenericEntityRead,
  assertGenericEntityWrite,
  stripSensitiveFields,
  stripSensitiveList,
} from './sensitiveEntities.js';
import { deliverPasswordReset, resolvePortalLoginEmailForCustomer } from './passwordResetRequest.js';
import { bulkCreateEntities } from './bulkImport.js';
import { prepareLoadForCreate, validateLoadForUpdate } from './loadCarrierPayments.js';
import { stampCustomerNumber, generateNextDriverNumber } from './entityNumbers.js';
import { isDriverCapableUser } from './driverAccess.js';
import { buildCustomerAnalytics, buildAllCustomersAnalytics, trackPortalVisit } from './customerAnalytics.js';
import {
  resolveCustomerContext,
  buildScopeIndex,
  filterEntitiesForContext,
  assertEntityAccess,
  stampEntityForCreate,
  assertDeleteAllowed,
  filterUsersForContext,
  readCustomerContextHeader,
  isInternalRole,
} from './entityScope.js';
import { registerJobBoardRoutes } from './jobBoard.js';
import {
  buildFullBackup,
  buildCredentialsManifest,
  restoreFromBackup,
  validateBackup,
} from './datastoreBackup.js';
import { userMustChangePassword, activatePendingAccount } from './authHelpers.js';
import { isLiveKitConfigured } from './liveKitSettings.js';
import {
  ensureUploadDirs,
  getLiveRecordingsDir,
  getLiveChunksDir,
  getReadableStream,
  replicateToObjectStorage,
  logStorageStartup,
} from './mediaStorage.js';

import { getJwtSecret } from './jwtSecret.js';
import { requireTwilioSignature } from './twilioClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JWT_SECRET = getJwtSecret();
const PORT = process.env.PORT || 3001;

const SELF_PROFILE_FIELDS = new Set([
  'full_name',
  'phone',
  'license_number',
  'license_state',
  'license_expiry',
]);

const PRIVILEGED_ROLES = new Set(['owner', 'executive', 'fleet_manager', 'fleet_coordinator']);

const { root: uploadsDir } = ensureUploadDirs();
const liveRecordingsDir = getLiveRecordingsDir();
const liveChunksDir = getLiveChunksDir();

const app = express();

// Render / nginx sit behind a reverse proxy — needed for correct HTTPS detection
app.set('trust proxy', 1);

const CANONICAL_ORIGIN = (process.env.APP_ORIGIN || process.env.PUBLIC_APP_URL || 'https://fleetcomanagement.org').replace(/\/$/, '');
const CANONICAL_HOST = new URL(CANONICAL_ORIGIN).hostname;

if (process.env.NODE_ENV === 'production') {
  // http:// → https:// and www. → apex
  app.use((req, res, next) => {
    const host = (req.get('host') || '').split(':')[0].toLowerCase();
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();

    if (host === `www.${CANONICAL_HOST}`) {
      return res.redirect(301, `${CANONICAL_ORIGIN}${req.originalUrl}`);
    }
    if (proto === 'http') {
      return res.redirect(301, `${CANONICAL_ORIGIN}${req.originalUrl}`);
    }
    next();
  });

  app.use((_req, res, next) => {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
}

app.use(cors({ origin: true, credentials: true }));

app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const { handleStripeWebhook } = await import('./stripeBilling.js');
    const signature = req.headers['stripe-signature'];
    const result = await handleStripeWebhook(req.body, signature);
    res.json(result);
  } catch (err) {
    console.error('[stripe webhook]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.use(express.json({ limit: '50mb' }));
app.use('/api/twilio', express.urlencoded({ extended: false }));

const DANGEROUS_UPLOAD_EXTS = new Set(['.html', '.htm', '.svg', '.xhtml', '.xml', '.js', '.mjs', '.css']);

function uploadExt(name = '') {
  return path.extname(String(name)).toLowerCase();
}

function rejectDangerousUpload(req, res, next) {
  const original = req.file?.originalname || req.file?.filename || '';
  const ext = uploadExt(original) || uploadExt(req.file?.filename);
  if (DANGEROUS_UPLOAD_EXTS.has(ext)) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    }
    return res.status(400).json({ error: 'This file type is not allowed' });
  }
  return next();
}

function hardenUploadHeaders(res, ext) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('X-Frame-Options', 'DENY');
  if (DANGEROUS_UPLOAD_EXTS.has(ext) || !ext) {
    res.type('application/octet-stream');
  }
}

/** Serve uploads only with tenant ownership or an object-scoped upload_read JWT. */
async function authorizeUploadRequest(req, rel) {
  const token = typeof req.query?.token === 'string' ? req.query.token : '';
  let tokenPayload = null;
  if (token) {
    try {
      tokenPayload = jwt.verify(token, JWT_SECRET);
    } catch {
      tokenPayload = null;
    }
  }
  const { canReadUpload } = await import('./uploadAccess.js');
  return canReadUpload({ user: req.user, rel, tokenPayload });
}

app.use('/uploads', authMiddleware, async (req, res, next) => {
  try {
    const rel = (req.path || '').replace(/^\//, '');
    if (!rel || rel.includes('..')) return next();
    const allowed = await authorizeUploadRequest(req, rel);
    if (!allowed) {
      return res.status(403).json({ error: 'Not authorized to access this upload' });
    }
    const ext = uploadExt(rel);
    if (DANGEROUS_UPLOAD_EXTS.has(ext)) {
      return res.status(404).end();
    }
    hardenUploadHeaders(res, ext);
    const localPath = path.join(uploadsDir, rel);
    const normalized = path.normalize(localPath);
    if (normalized.startsWith(path.normalize(uploadsDir)) && fs.existsSync(normalized)) {
      return res.sendFile(normalized, {
        headers: {
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      });
    }
    const stream = await getReadableStream(`/uploads/${rel}`);
    if (stream) {
      if (!DANGEROUS_UPLOAD_EXTS.has(ext) && ext) res.type(ext);
      return stream.pipe(res);
    }
    return next();
  } catch (err) {
    console.warn('[uploads] serve failed:', err.message);
    return next();
  }
});

const upload = multer({
  dest: uploadsDir,
  fileFilter: (_req, file, cb) => {
    const ext = uploadExt(file.originalname);
    if (DANGEROUS_UPLOAD_EXTS.has(ext)) {
      return cb(new Error('This file type is not allowed'));
    }
    return cb(null, true);
  },
});
const liveVideoUpload = multer({
  storage: multer.diskStorage({
    destination: liveRecordingsDir,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '') || '.webm';
      cb(null, `live-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 512 * 1024 * 1024 },
});

/** Buffer uploads — multer parses text fields after the file part, so diskStorage cannot rely on req.body.seq. */
const liveChunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

const livePreviewUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
});

function writeLiveChunkFile(sessionId, seq, ext, buffer) {
  const safe = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const safeExt = ext === 'mp4' ? 'mp4' : 'webm';
  const dir = path.join(liveChunksDir, safe);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `chunk-${String(seq).padStart(6, '0')}.${safeExt}`;
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, buffer);
  return {
    filePath,
    fileUrl: `/uploads/live-chunks/${safe}/${filename}`,
  };
}

function writeLivePreviewFile(sessionId, seq, buffer) {
  const safe = String(sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  const dir = path.join(liveChunksDir, safe);
  fs.mkdirSync(dir, { recursive: true });
  const filename = `preview-${String(seq).padStart(6, '0')}.jpg`;
  const filePath = path.join(dir, filename);
  fs.writeFileSync(filePath, buffer);
  return {
    filePath,
    fileUrl: `/uploads/live-chunks/${safe}/${filename}`,
  };
}

function signToken(userId) {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '7d' });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    req.user = null;
    return next();
  }
  try {
    const payload = jwt.verify(header.slice(7), JWT_SECRET);
    req.user = findUserById(payload.sub);
  } catch {
    req.user = null;
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

app.use(authMiddleware);

// ─── Auth ───────────────────────────────────────────────────────────────────

/**
 * Local Try Live only (`npm run dev` / `dev:server`).
 * Publish `npm start` sets NODE_ENV=production and ALLOW_SANDBOX_ONE_CLICK=false.
 * Never issue passwordless sessions in production.
 */
function sandboxOneClickEnabled() {
  if (process.env.NODE_ENV === 'production') return false;
  return (
    process.env.ALLOW_SANDBOX_ONE_CLICK === 'true'
    && process.env.GJ_RENTALS_SANDBOX === 'true'
    && process.env.PRODUCT_BRAND === 'gj-rentals'
  );
}

app.post('/api/auth/sandbox-enter', async (req, res) => {
  if (!sandboxOneClickEnabled()) {
    return res.status(403).json({ error: 'Sandbox one-click is disabled. Sign in with email and password.' });
  }
  const roleKey = String(req.body?.role || '').trim().toLowerCase();
  const ROLE_EMAILS = {
    property_manager: 'landlord@gmail.com',
    landlord: 'landlord@gmail.com',
    tech: 'tech@demo.gjrentials.com',
    tenant: 'tenant@gmail.com',
  };
  const email = ROLE_EMAILS[roleKey];
  if (!email) {
    return res.status(400).json({ error: 'Use role "property_manager", "tenant", or "tech".' });
  }
  const socketIp = String(req.socket?.remoteAddress || 'unknown');
  const ipLimit = consumeRateLimit('sandbox-enter-ip', socketIp, { limit: 40, windowMs: 15 * 60 * 1000 });
  if (!ipLimit.ok) {
    res.set('Retry-After', String(ipLimit.retryAfterSec || 60));
    return res.status(429).json({ error: 'Too many sandbox entry attempts. Try again later.' });
  }

  try {
    const { ensureGjRentalsDemo } = await import('./seedGjRentals.js');
    const { resolveSecretPassword } = await import('./demoCredentials.js');
    ensureGjRentalsDemo();
    const row = getUserRowByEmail(email);
    if (!row?.password_hash) {
      return res.status(503).json({ error: 'Demo account is not ready yet. Retry in a moment.' });
    }
    if (row.status === 'suspended') {
      return res.status(403).json({ error: 'This demo account is suspended.' });
    }
    // Prove the account matches the server-side sandbox secret (never returned to the client).
    const sandboxPassword = resolveSecretPassword('DEMO_DRIVER_PASSWORD');
    if (!sandboxPassword || !bcrypt.compareSync(sandboxPassword, row.password_hash)) {
      return res.status(503).json({ error: 'Sandbox demo credentials are not ready yet.' });
    }
    const user = findUserById(row.id);
    const token = signToken(user.id);
    return res.json({
      access_token: token,
      user,
      must_change_password: false,
      demo_role: roleKey === 'landlord' ? 'property_manager' : roleKey,
      email,
    });
  } catch (err) {
    console.error('[sandbox-enter]', err);
    return res.status(500).json({ error: 'Could not start sandbox session.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const { password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  // Ignore spoofable X-Forwarded-For — key limits by email + socket address.
  const socketIp = String(req.socket?.remoteAddress || 'unknown');
  const emailLimit = consumeRateLimit('login-email', email || 'none', { limit: 10, windowMs: 15 * 60 * 1000 });
  const ipLimit = consumeRateLimit('login-ip', socketIp, { limit: 40, windowMs: 15 * 60 * 1000 });
  if (!emailLimit.ok || !ipLimit.ok) {
    const retry = Math.max(emailLimit.retryAfterSec || 0, ipLimit.retryAfterSec || 0);
    res.set('Retry-After', String(retry));
    return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
  }
  const row = getUserRowByEmail(email);
  if (!row || !row.password_hash || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (row.status === 'suspended') {
    return res.status(403).json({ error: 'This account is suspended. Contact your fleet administrator.' });
  }
  resetRateLimit('login-email', email);
  const user = findUserById(row.id);
  const token = signToken(user.id);
  const mustChangePassword = userMustChangePassword(email);
  res.json({ access_token: token, user, must_change_password: mustChangePassword });
});

app.post('/api/auth/register', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Public registration is disabled. Contact your fleet administrator.' });
  }
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  if (getUserRowByEmail(email)) return res.status(409).json({ error: 'User already exists' });
  const hash = bcrypt.hashSync(password, 10);
  const user = createUser({ email, passwordHash: hash, role: 'user' });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  db.setOtp(email.toLowerCase(), code, Date.now() + 3600000);
  console.log(`[OTP] issued for ${email} (code not logged)`);
  res.json({ success: true, message: 'Registration successful. Use the verification code sent for your account.' });
});

app.post('/api/auth/register-broker', async (req, res) => {
  try {
    const socketIp = String(req.socket?.remoteAddress || 'unknown');
    const ipLimit = consumeRateLimit('broker-register-ip', socketIp, { limit: 5, windowMs: 60 * 60 * 1000 });
    if (!ipLimit.ok) {
      res.set('Retry-After', String(ipLimit.retryAfterSec || 60));
      return res.status(429).json({ error: 'Too many registration attempts. Try again later.' });
    }
    const { registerFreightBroker } = await import('./brokerRegistration.js');
    const result = await registerFreightBroker(req.body);
    const token = signToken(result.user.id);
    res.status(201).json({ ...result, access_token: token });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  // Public registration (and thus OTP login) is disabled in production.
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'OTP verification is disabled' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const otpCode = typeof req.body?.otpCode === 'string' ? req.body.otpCode.trim() : '';
  const ip = String(req.socket?.remoteAddress || 'unknown');
  if (!email) return res.status(400).json({ error: 'Email required' });
  if (!otpCode || otpCode.length < 6) {
    return res.status(400).json({ error: 'Invalid verification code' });
  }

  const emailLimit = consumeRateLimit('otp-verify-email', email, { limit: 5, windowMs: 15 * 60 * 1000 });
  const ipLimit = consumeRateLimit('otp-verify-ip', ip, { limit: 20, windowMs: 15 * 60 * 1000 });
  if (!emailLimit.ok || !ipLimit.ok) {
    const retry = Math.max(emailLimit.retryAfterSec || 0, ipLimit.retryAfterSec || 0);
    res.set('Retry-After', String(retry));
    return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  }

  const user = findUserByEmail(email);
  const row = db.getOtp(email);
  if (!user || !row || row.code !== otpCode) {
    return res.status(400).json({ error: 'Invalid verification code' });
  }
  if (row.expires_at && Number(row.expires_at) < Date.now()) {
    db.deleteOtp(email);
    return res.status(400).json({ error: 'Verification code expired' });
  }

  db.deleteOtp(email);
  resetRateLimit('otp-verify-email', email);
  const token = signToken(user.id);
  res.json({ access_token: token, user });
});

app.post('/api/auth/resend-otp', (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'OTP verification is disabled' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const ip = String(req.socket?.remoteAddress || 'unknown');
  if (!email) return res.status(400).json({ error: 'Email required' });

  const emailLimit = consumeRateLimit('otp-resend-email', email, { limit: 3, windowMs: 15 * 60 * 1000 });
  const ipLimit = consumeRateLimit('otp-resend-ip', ip, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!emailLimit.ok || !ipLimit.ok) {
    const retry = Math.max(emailLimit.retryAfterSec || 0, ipLimit.retryAfterSec || 0);
    res.set('Retry-After', String(retry));
    return res.status(429).json({ error: 'Too many requests. Try again later.' });
  }

  // Always return success — do not reveal whether the account exists.
  if (findUserByEmail(email)) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    db.setOtp(email, code, Date.now() + 10 * 60 * 1000);
    console.log(`[OTP] resent for ${email} (code not logged)`);
  }
  res.json({ success: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = { ...req.user, must_change_password: userMustChangePassword(req.user.email) };
  if (user.customer_id) {
    const customer = getEntity('Customer', user.customer_id);
    if (customer) {
      user.billing = getBillingSnapshot(customer);
      user.system_paused = !!customer.system_paused;
      user.customer_name = customer.company_name;
      user.notification_prefs = getCustomerNotificationPrefs(customer);
      user.driver_dual_camera_enabled = customer.driver_dual_camera_enabled !== false;
      user.auto_dashcam_on_driving = customer.auto_dashcam_on_driving !== false;
      user.driver_safety_ai_enabled = customer.driver_safety_ai_enabled !== false;
      user.max_stops_per_route = Number(customer.max_stops_per_route) || 200;
      user.require_pod_signature = !!customer.require_pod_signature;
      user.allow_virtual_pod = customer.allow_virtual_pod !== false;
    }
  }
  user.livekit_configured = isLiveKitConfigured();
  user.dashcam_recording_enabled = true;
  res.json(user);
});

app.patch('/api/auth/me', requireAuth, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const patch = {};
  for (const key of SELF_PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key];
  }
  const updated = updateUser(req.user.id, patch);
  res.json(updated);
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current and new password are required' });
  }
  if (String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }
  const row = getUserRowByEmail(req.user.email);
  if (!row || !bcrypt.compareSync(currentPassword, row.password_hash)) {
    return res.status(400).json({ error: 'Current password is incorrect' });
  }
  if (bcrypt.compareSync(newPassword, row.password_hash)) {
    return res.status(400).json({ error: 'New password must be different from your current password' });
  }
  updateUser(req.user.id, { password_hash: bcrypt.hashSync(newPassword, 10) });
  activatePendingAccount(req.user.email);
  res.json({ success: true, must_change_password: false });
});

app.post('/api/auth/reset-password-request', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  const socketIp = String(req.socket?.remoteAddress || 'unknown');
  const emailLimit = consumeRateLimit('pwd-reset-email', email, { limit: 3, windowMs: 15 * 60 * 1000 });
  const ipLimit = consumeRateLimit('pwd-reset-ip', socketIp, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!emailLimit.ok || !ipLimit.ok) {
    const retry = Math.max(emailLimit.retryAfterSec || 0, ipLimit.retryAfterSec || 0);
    res.set('Retry-After', String(retry));
    return res.status(429).json({ error: 'Too many password reset requests. Try again later.' });
  }

  await deliverPasswordReset(email);

  res.json({
    success: true,
    message: 'If an account exists with that email, a password reset link was sent.',
  });
});

function canSendStaffPasswordReset(actor, targetEmail) {
  if (!actor) return false;
  if (isFleetCoInternal(actor.role)) return true;
  if (!canManageCustomerTeam(actor.role) || !actor.customer_id || !targetEmail) return false;
  const target = findUserByEmail(String(targetEmail).trim().toLowerCase());
  return !!target && target.customer_id === actor.customer_id;
}

/** Authenticated staff — honest status (portal login email, send result). */
app.post('/api/auth/send-password-reset', requireAuth, async (req, res) => {
  const { email, customerId } = req.body || {};
  let targetEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (customerId) {
    if (!isFleetCoInternal(req.user?.role)) {
      return res.status(403).json({ error: 'Only FleetCo staff can reset passwords from the customer record' });
    }
    const customer = getEntity('Customer', customerId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }
    targetEmail = resolvePortalLoginEmailForCustomer(customer) || '';
    if (!targetEmail) {
      return res.status(400).json({
        error: 'No portal login email for this customer',
        message: 'Add a portal login or contact email before sending a password reset.',
      });
    }
  }

  if (!targetEmail) {
    return res.status(400).json({ error: 'Email or customerId is required' });
  }

  if (!canSendStaffPasswordReset(req.user, targetEmail)) {
    return res.status(403).json({ error: 'You cannot send a password reset for this account' });
  }

  const result = await deliverPasswordReset(targetEmail);
  if (!result.ok) {
    return res.status(502).json(result);
  }
  res.json({ success: true, ...result });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { resetToken, newPassword } = req.body;
  if (!resetToken || !newPassword) {
    return res.status(400).json({ error: 'Reset token and new password are required' });
  }
  if (String(newPassword).length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  const socketIp = String(req.socket?.remoteAddress || 'unknown');
  const ipLimit = consumeRateLimit('pwd-reset-confirm-ip', socketIp, { limit: 20, windowMs: 15 * 60 * 1000 });
  if (!ipLimit.ok) {
    res.set('Retry-After', String(ipLimit.retryAfterSec || 60));
    return res.status(429).json({ error: 'Too many attempts. Try again later.' });
  }
  try {
    const payload = jwt.verify(resetToken, JWT_SECRET);
    if (payload.type !== 'reset') throw new Error('Invalid token');
    const user = findUserByEmail(payload.email);
    if (!user) throw new Error('User not found');
    updateUser(user.id, { password_hash: bcrypt.hashSync(newPassword, 10) });
    activatePendingAccount(user.email);
    res.json({ success: true });
  } catch {
    res.status(400).json({ error: 'Invalid or expired reset token' });
  }
});

// Public settings (replaces Base44 public-settings check)
app.get('/api/public-settings', (_req, res) => {
  res.json({
    id: 'fleet-pulse',
    public_settings: {
      auth_required: false,
      site: getSiteSettings(),
      /** When true, UI shows one-click sandbox portal buttons (server grant; no passwords in client). */
      sandbox_demo: sandboxOneClickEnabled(),
    },
  });
});

/** Safe public snapshot — no secrets. Use to verify production subsystems. */
app.get('/api/system/live-status', async (_req, res) => {
  try {
    const { getProductionReadiness } = await import('./productionReadiness.js');
    const readiness = await getProductionReadiness({ verifyAi: true });
    res.json({
      ok: readiness.ok,
      live_count: readiness.live_count,
      total: readiness.total,
      checks: readiness.checks.map((c) => ({ id: c.id, label: c.label, live: c.live })),
      pending: readiness.pending,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Previously allowed unauthenticated outbound email — permanently disabled. */
app.post('/api/public/groq-setup-email', (_req, res) => {
  return res.status(403).json({ error: 'This endpoint is disabled. Use the signed-in SLT marketing tools.' });
});

app.get('/api/slt/system/readiness', requireAuth, async (req, res) => {
  if (!['owner', 'executive', 'fleet_manager', 'admin'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'SLT access required' });
  }
  try {
    const { getProductionReadiness } = await import('./productionReadiness.js');
    res.json(await getProductionReadiness({ verifyAi: true }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── AI Agent (Site Commander) ───────────────────────────────────────────────

const conversations = new Map();

app.get('/api/marketing-ai/status', async (_req, res) => {
  const { verifyAiProvider } = await import('./aiProvider.js');
  const { marketingModeStatus } = await import('./marketingLocalMode.js');
  const status = await verifyAiProvider();
  const mode = marketingModeStatus();
  res.json({
    ...status,
    ...mode,
    public_agent: 'fleetco_guide',
    guide_mode: mode.local_only ? 'rule_based' : 'llm',
    autopilot: true,
    advertising_ai: true,
  });
});

app.post('/api/marketing-ai/conversations', async (req, res) => {
  try {
    const {
      createPublicMarketingConversation,
      guestKey,
      conversationGuestId,
      consumePublicGuideQuota,
    } = await import('./marketingAiSessions.js');
    if (!consumePublicGuideQuota(guestKey(req))) {
      return res.status(429).json({ error: 'Too many requests — try again later' });
    }
    const conversation = createPublicMarketingConversation(conversationGuestId(req));
    res.json(conversation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/marketing-ai/conversations/:id/messages', async (req, res) => {
  try {
    const {
      appendPublicMessage,
      savePublicMarketingConversation,
    } = await import('./marketingAiSessions.js');
    const { content } = req.body || {};
    const result = appendPublicMessage(req, req.params.id, content);
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    const { conversation, guestId } = result;
    // Public guide is rule-based only — never spend paid LLM quota for anonymous visitors.
    const { runPublicGuideBot } = await import('./marketingPublicGuide.js');
    const out = await runPublicGuideBot({ id: guestId }, conversation.messages);
    const message = out.message || { role: 'assistant', content: 'How can FleetCo help your fleet?' };
    const actions = out.actions || [];
    const ai_status = { configured: false, mode: 'rule_based', public: true, ...(out.ai_status || {}) };

    conversation.messages.push({
      role: 'assistant',
      content: message.content,
      actions: actions?.length ? actions : undefined,
    });
    conversation.updated_at = new Date().toISOString();
    savePublicMarketingConversation(conversation);

    res.json({
      ...conversation,
      ai_status,
      last_actions: actions || [],
    });
  } catch (err) {
    console.error('[marketing-ai public]', err);
    res.status(500).json({ error: err.message || 'Marketing AI failed' });
  }
});

app.get('/api/agents/status', requireAuth, async (req, res) => {
  const { getAiStatus } = await import('./aiProvider.js');
  const { isLocalMarketingMode } = await import('./marketingLocalMode.js');
  const ai = getAiStatus();
  res.json({
    ...ai,
    revan_command_mode: ['owner', 'executive'].includes(req.user?.role),
    conversational: ['owner', 'executive'].includes(req.user?.role),
    marketing_command_mode: isLocalMarketingMode() || !ai.configured,
  });
});

app.post('/api/agents/conversations', requireAuth, async (req, res) => {
  try {
    const { agent_name = 'site_commander', metadata = {} } = req.body || {};
    if (agent_name === 'slt_marketing' && !['owner', 'executive', 'fleet_manager'].includes(req.user?.role)) {
      return res.status(403).json({ error: 'SLT access required for Marketing Commander' });
    }
    const welcome =
      agent_name === 'revan'
        ? 'Revan online — executive commander with Cursor-style control. I can change fleetcomanagement.org content, manage fleet records, run audits, and update users. Try: "Run a system health audit" or "Change the homepage headline to …"'
        : agent_name === 'slt_marketing'
          ? 'FleetCo Marketing AI online — works internally with Autopilot + Resend (no HubSpot). Commands like **show dashboard**, **list interested leads**, **draft LinkedIn post**, **run autopilot** work without any LLM key. Optional Groq/Gemini makes free-form chat smarter.'
          : 'Site Commander online. I can read your fleet data and make real changes — like Cursor for your portal. Try: "Show open work orders" or "Change the homepage headline to …"';

    if (agent_name === 'slt_marketing' || agent_name === 'revan') {
      if (agent_name === 'revan' && !['owner', 'executive'].includes(req.user?.role)) {
        return res.status(403).json({ error: 'Revan requires owner or executive role' });
      }
      const { createPortalAgentConversation } = await import('./marketingAiSessions.js');
      const welcomeMsg = agent_name === 'revan'
        ? '**Revan online.** Jarvis executive commander — voice enabled in this panel (toggle speaker). Try **"Morning briefing"**, **"Call me"**, **"Run business operations"**, or **"System health"**. Optional GROQ_API_KEY unlocks free-form chat.'
        : welcome;
      const conversation = createPortalAgentConversation(req.user.id, agent_name, welcomeMsg);
      return res.json({ ...conversation, metadata });
    }

    const id = randomUUID();
    const conversation = {
      id,
      agent_name,
      metadata,
      user_id: req.user.id,
      messages: [{ role: 'assistant', content: welcome }],
      created_at: new Date().toISOString(),
    };
    conversations.set(id, conversation);
    res.json(conversation);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/agents/conversations/:id/messages', requireAuth, async (req, res) => {
  const { role, content } = req.body || {};
  if (role !== 'user' || !content?.trim()) {
    return res.status(400).json({ error: 'Message content required' });
  }

  let conversation = conversations.get(req.params.id);
  let persistPortal = false;

  if (!conversation) {
    const { getPortalAgentConversation, appendPortalAgentMessage } = await import('./marketingAiSessions.js');
    const appendResult = appendPortalAgentMessage(req.user.id, req.params.id, content);
    if (appendResult.error) {
      return res.status(appendResult.status || 404).json({ error: appendResult.error });
    }
    conversation = appendResult.conversation;
    persistPortal = conversation.agent_name === 'slt_marketing' || conversation.agent_name === 'revan';
  } else if (conversation.user_id !== req.user.id) {
    return res.status(404).json({ error: 'Conversation not found' });
  } else {
    conversation.messages.push({ role: 'user', content: content.trim() });
  }

  try {
    let { message, actions, ai_status } = await runAgent({
      user: req.user,
      messages: conversation.messages,
      agentName: conversation.agent_name,
    });

    if (conversation.agent_name === 'revan') {
      const { attachSpoken } = await import('./revanPersonality.js');
      message = attachSpoken(message, req.user);
    }

    conversation.messages.push({
      role: 'assistant',
      content: message.content,
      spoken: message.spoken,
      actions: actions?.length ? actions : undefined,
    });
    conversation.updated_at = new Date().toISOString();

    if (persistPortal) {
      const { savePortalAgentConversation } = await import('./marketingAiSessions.js');
      savePortalAgentConversation(conversation);
    }

    res.json({
      ...conversation,
      ai_status,
      last_actions: actions || [],
    });
  } catch (err) {
    console.error('[agent error]', err);
    res.status(500).json({ error: err.message || 'Agent failed' });
  }
});

// GJ Rentals PMS demo does not expose the public hiring board.
if (process.env.PRODUCT_BRAND !== 'gj-rentals') {
  registerJobBoardRoutes(app, requireAuth);
}

app.post('/api/work-orders/:id/comments', requireAuth, async (req, res) => {
  try {
    const { appendWorkOrderComment } = await import('./workOrderComments.js');
    const ctx = getEntityContext(req);
    const item = appendWorkOrderComment(req.params.id, req.user, req.body?.comment_text, ctx);
    res.json(item);
  } catch (err) {
    res.status(err.message?.includes('not found') ? 404 : 403).json({ error: err.message });
  }
});

app.get('/api/slt-marketing/target-companies/export', requireAuth, async (req, res) => {
  if (!['owner', 'executive', 'fleet_manager'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'SLT access required' });
  }
  try {
    const { buildIcpProspectWorkbookBuffer, ICP_EXPORT_FILENAME } = await import('./marketingTargetExport.js');
    const buf = await buildIcpProspectWorkbookBuffer({ includePortalRecords: true });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${ICP_EXPORT_FILENAME}"`);
    res.send(buf);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/revan/briefing', requireAuth, async (req, res) => {
  if (!['owner', 'executive'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Revan briefing requires owner or executive' });
  }
  try {
    const { buildExecutiveBriefing } = await import('./revanBriefing.js');
    const briefing = await buildExecutiveBriefing({ user: req.user, slot: req.query.slot || 'manual' });
    res.json({ success: true, ...briefing });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/revan/briefing/send', requireAuth, async (req, res) => {
  if (!['owner', 'executive'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Revan briefing requires owner or executive' });
  }
  try {
    const { deliverRevanBriefing } = await import('./revanScheduler.js');
    const slot = req.body?.slot === 'evening' ? 'evening' : 'morning';
    const result = await deliverRevanBriefing(slot, { force: true });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/revan/status', requireAuth, async (req, res) => {
  if (!['owner', 'executive'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Revan requires owner or executive' });
  }
  try {
    const { getRevanCommsStatus } = await import('./revanComms.js');
    const { getAiStatus } = await import('./aiProvider.js');
    res.json({
      ...getRevanCommsStatus(req.user),
      ai: getAiStatus(),
      revan_command_mode: true,
      conversational: true,
      jarvis_voice: true,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/revan/call-me', requireAuth, async (req, res) => {
  if (!['owner', 'executive'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Revan requires owner or executive' });
  }
  try {
    const { callExecutive } = await import('./revanComms.js');
    const slot = req.body?.slot === 'evening' ? 'evening' : req.body?.slot === 'morning' ? 'morning' : 'manual';
    const result = await callExecutive(req.user, { slot, script: req.body?.script, req });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/revan/sms-brief', requireAuth, async (req, res) => {
  if (!['owner', 'executive'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Revan requires owner or executive' });
  }
  try {
    const { smsExecutiveBriefing } = await import('./revanComms.js');
    const slot = req.body?.slot === 'evening' ? 'evening' : req.body?.slot === 'morning' ? 'morning' : 'manual';
    const result = await smsExecutiveBriefing(req.user, { slot, body: req.body?.body });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** Direct Jarvis chat — survives conversation DB issues */
app.post('/api/twilio/revan/voice', requireTwilioSignature, async (req, res) => {
  try {
    const { handleRevanVoiceInbound } = await import('./revanVoiceWebhook.js');
    await handleRevanVoiceInbound(req, res);
  } catch (err) {
    console.error('[twilio revan voice]', err);
    res.type('text/xml').send('<Response><Say>Revan error.</Say></Response>');
  }
});

app.get('/api/twilio/revan/voice/outbound', requireTwilioSignature, async (req, res) => {
  // Token is required inside the handler; refuse empty probes early.
  if (!req.query?.token) {
    res.type('text/xml').send('<Response><Say>Revan call authorization failed.</Say></Response>');
    return;
  }
  try {
    const { handleRevanVoiceOutbound } = await import('./revanVoiceWebhook.js');
    await handleRevanVoiceOutbound(req, res);
  } catch (err) {
    console.error('[twilio revan outbound GET]', err);
    res.type('text/xml').send('<Response><Say>Revan error.</Say></Response>');
  }
});

app.post('/api/twilio/revan/voice/outbound', requireTwilioSignature, async (req, res) => {
  try {
    const { handleRevanVoiceOutbound } = await import('./revanVoiceWebhook.js');
    await handleRevanVoiceOutbound(req, res);
  } catch (err) {
    console.error('[twilio revan outbound]', err);
    res.type('text/xml').send('<Response><Say>Revan error.</Say></Response>');
  }
});

app.post('/api/twilio/revan/voice/gather', requireTwilioSignature, async (req, res) => {
  try {
    const { handleRevanVoiceGather } = await import('./revanVoiceWebhook.js');
    await handleRevanVoiceGather(req, res);
  } catch (err) {
    console.error('[twilio revan gather]', err);
    res.type('text/xml').send('<Response><Say>Revan error.</Say></Response>');
  }
});

app.post('/api/twilio/revan/sms', requireTwilioSignature, async (req, res) => {
  try {
    const { handleRevanSmsInbound } = await import('./revanVoiceWebhook.js');
    await handleRevanSmsInbound(req, res);
  } catch (err) {
    console.error('[twilio revan sms]', err);
    res.type('text/xml').send('<Response><Message>Revan error.</Message></Response>');
  }
});

app.post('/api/revan/chat', requireAuth, async (req, res) => {
  if (!['owner', 'executive'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'Revan requires owner or executive' });
  }
  const text = (req.body?.message || '').trim();
  if (!text) return res.status(400).json({ error: 'Message required' });

  try {
    const { runAgent } = await import('./aiAgent.js');
    const { attachSpoken } = await import('./revanPersonality.js');
    const history = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const messages = [...history, { role: 'user', content: text }].filter((m) => m.role && m.content);
    const { message, actions, ai_status } = await runAgent({
      user: req.user,
      messages,
      agentName: 'revan',
    });
    const spoken = attachSpoken(message, req.user);
    const { appendRevanMemoryTurn } = await import('./revanMemory.js');
    appendRevanMemoryTurn(req.user.id, text, spoken.content);
    res.json({
      message: spoken,
      content: spoken.content,
      spoken: spoken.spoken,
      actions: actions || [],
      ai_status,
    });
  } catch (err) {
    console.error('[revan chat]', err);
    res.status(500).json({ error: err.message || 'Revan failed' });
  }
});

app.get('/api/slt-marketing/dashboard', requireAuth, async (req, res) => {
  try {
    const { getMarketingDashboard } = await import('./sltMarketing.js');
    const { getAutopilotStatus } = await import('./marketingAutopilot.js');
    const { verifyAiProvider } = await import('./aiProvider.js');
    const dashboard = getMarketingDashboard(req.user);
    const ai = await verifyAiProvider();
    res.json({
      ...dashboard,
      autopilot: getAutopilotStatus(),
      ai_status: ai,
    });
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.post('/api/slt-marketing/autopilot/run', requireAuth, async (req, res) => {
  if (!['owner', 'executive', 'fleet_manager'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'SLT access required' });
  }
  try {
    const { runAutopilotTick } = await import('./marketingAutopilot.js');
    const result = await runAutopilotTick();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/slt-marketing/daily-report', requireAuth, async (req, res) => {
  if (!['owner', 'executive', 'fleet_manager'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'SLT access required' });
  }
  try {
    const { runDailyLeadReport } = await import('./sltMarketing.js');
    const force = req.body?.force === true;
    const result = await runDailyLeadReport({ force });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/slt-marketing/outbox', requireAuth, async (req, res) => {
  try {
    const { assertSltMarketingAccess } = await import('./sltMarketing.js');
    const { listMarketingOutbox } = await import('./marketingInApp.js');
    assertSltMarketingAccess(req.user);
    const status = req.query.status || 'pending';
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 50;
    res.json({ items: listMarketingOutbox({ status, limit }) });
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.post('/api/slt-marketing/outbox/:id/sent', requireAuth, async (req, res) => {
  if (!['owner', 'executive', 'fleet_manager'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'SLT access required' });
  }
  try {
    const { markOutboxSent } = await import('./marketingInApp.js');
    const item = markOutboxSent(req.params.id, req.user?.email);
    res.json({ success: true, item });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/slt-marketing/outbox/:id/dismiss', requireAuth, async (req, res) => {
  if (!['owner', 'executive', 'fleet_manager'].includes(req.user?.role)) {
    return res.status(403).json({ error: 'SLT access required' });
  }
  try {
    const { dismissOutbox } = await import('./marketingInApp.js');
    const item = dismissOutbox(req.params.id, req.user?.email);
    res.json({ success: true, item });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/slt-marketing/groq-setup-email', requireAuth, async (req, res) => {
  try {
    const { assertSltMarketingAccess } = await import('./sltMarketing.js');
    assertSltMarketingAccess(req.user);
    const { sendGroqSetupEmail } = await import('./groqSetupEmail.js');
    const to = (req.body?.to || req.user?.email || '').trim().toLowerCase();
    if (!to) return res.status(400).json({ error: 'Recipient email required' });
    const result = await sendGroqSetupEmail(to);
    if (!result.success) {
      return res.status(result.skipped ? 503 : 502).json(result);
    }
    res.json({ success: true, to, id: result.id });
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.post('/api/slt-marketing/platform-guide-email', requireAuth, async (req, res) => {
  try {
    const { assertSltMarketingAccess } = await import('./sltMarketing.js');
    assertSltMarketingAccess(req.user);
    const { sendMarketingPlatformGuideEmail } = await import('./marketingPlatformGuideEmail.js');
    const to = (req.body?.to || req.user?.email || '').trim().toLowerCase();
    if (!to) return res.status(400).json({ error: 'Recipient email required' });
    const result = await sendMarketingPlatformGuideEmail(to);
    if (!result.success) {
      return res.status(result.skipped ? 503 : 502).json(result);
    }
    res.json({ success: true, to, id: result.id });
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.get('/api/slt-billing/dashboard', requireAuth, async (req, res) => {
  try {
    const { getSltBillingDashboard } = await import('./sltBilling.js');
    res.json(getSltBillingDashboard(req.user));
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.get('/api/slt-billing/customer/:customerId', requireAuth, async (req, res) => {
  try {
    const { getSltCustomerBillingDetail } = await import('./sltBilling.js');
    const data = await getSltCustomerBillingDetail(req.user, req.params.customerId);
    res.json(data);
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.post('/api/slt-billing/customer/:customerId/portal-session', requireAuth, async (req, res) => {
  try {
    const { createSltCustomerPortalSession } = await import('./sltBilling.js');
    const result = await createSltCustomerPortalSession(req.user, req.params.customerId);
    res.json(result);
  } catch (err) {
    res.status(err.message?.includes('SLT') ? 403 : 400).json({ error: err.message });
  }
});

app.get('/api/payroll/banking', requireAuth, async (req, res) => {
  try {
    const { getPayrollBankingSummary } = await import('./payrollBanking.js');
    res.json(getPayrollBankingSummary(req.user));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/payroll/funding-account', requireAuth, async (req, res) => {
  try {
    const { saveCustomerFundingAccount } = await import('./payrollBanking.js');
    res.json({ success: true, account: saveCustomerFundingAccount(req.user, req.body) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/payroll/payee-bank', requireAuth, async (req, res) => {
  try {
    const { savePayeeBankAccount } = await import('./payrollBanking.js');
    res.json({ success: true, account: savePayeeBankAccount(req.user, req.body) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/payroll/disburse', requireAuth, async (req, res) => {
  try {
    const { initiateDirectDeposit } = await import('./payrollDisburse.js');
    const result = initiateDirectDeposit(req.user, req.body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/payroll/tax-profile', requireAuth, async (req, res) => {
  try {
    const { getEmployeeTaxProfile } = await import('./employeeTaxProfiles.js');
    res.json(getEmployeeTaxProfile(req.user, {
      user_id: req.query.user_id,
      tax_year: req.query.tax_year ? Number(req.query.tax_year) : undefined,
    }));
  } catch (err) {
    res.status(err.message?.includes('required') ? 403 : 400).json({ error: err.message });
  }
});

app.post('/api/payroll/tax-profile', requireAuth, async (req, res) => {
  try {
    const { saveEmployeeTaxProfile } = await import('./employeeTaxProfiles.js');
    res.json(saveEmployeeTaxProfile(req.user, req.body));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/payroll/tax-profiles', requireAuth, async (req, res) => {
  try {
    const { listEmployeeTaxProfiles } = await import('./employeeTaxProfiles.js');
    res.json(listEmployeeTaxProfiles(req.user, {
      tax_year: req.query.tax_year ? Number(req.query.tax_year) : undefined,
    }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/portal/search', requireAuth, async (req, res) => {
  try {
    const { runPortalSearch } = await import('./portalSearch.js');
    const requested = readCustomerContextHeader(req);
    const q = req.query.q || req.query.query || '';
    res.json(runPortalSearch(q, req.user, requested));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/billing/status', requireAuth, async (req, res) => {
  try {
    const { getCustomerBillingOverview, getStripeConfigStatus } = await import('./stripeBilling.js');
    if (req.user?.customer_id) {
      return res.json(await getCustomerBillingOverview(req.user));
    }
    res.json({ success: true, stripe: getStripeConfigStatus() });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/billing/checkout-session', requireAuth, async (req, res) => {
  try {
    const { createCheckoutWithFallback } = await import('./stripeBilling.js');
    const result = await createCheckoutWithFallback(req.body, req.user);
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.post('/api/billing/portal-session', requireAuth, async (req, res) => {
  try {
    const { createStripePortalSession } = await import('./stripeBilling.js');
    res.json(await createStripePortalSession(req.user));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/billing/sync-session', requireAuth, async (req, res) => {
  try {
    const { syncCheckoutSession } = await import('./stripeBilling.js');
    const result = await syncCheckoutSession(req.body?.sessionId, req.user);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/billing/broker-card-setup', requireAuth, async (req, res) => {
  try {
    const { createBrokerCardSetupSession } = await import('./stripeBilling.js');
    res.json(await createBrokerCardSetupSession(req.user));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ─── Entities ───────────────────────────────────────────────────────────────

app.get('/api/customer-view/options', requireAuth, (req, res) => {
  if (!isInternalRole(req.user?.role)) {
    return res.status(403).json({ error: 'Internal FleetCo access only' });
  }
  const customers = listEntities('Customer')
    .map((c) => ({
      id: c.id,
      company_name: c.company_name,
      contact_name: c.contact_name,
      subscription_status: c.subscription_status,
      fleet_size: c.fleet_size,
    }))
    .sort((a, b) => (a.company_name || '').localeCompare(b.company_name || ''));
  res.json(customers);
});

app.post('/api/customer-analytics/track', requireAuth, (req, res) => {
  const { path: visitPath, section, customer_id: bodyCustomerId } = req.body || {};
  const ctx = getEntityContext(req);
  const customerId = req.user?.customer_id || ctx.customerId || bodyCustomerId;
  if (!customerId || !visitPath) {
    return res.status(400).json({ error: 'customer_id and path required' });
  }
  if (req.user?.customer_id && req.user.customer_id !== customerId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  if (ctx.mode === 'impersonate' && ctx.customerId !== customerId) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const event = trackPortalVisit({
    user: req.user,
    customerId,
    path: visitPath,
    section,
  });
  res.status(201).json({ success: true, id: event?.id });
});

app.get('/api/customer-analytics/summary', requireAuth, (req, res) => {
  if (!isInternalRole(req.user?.role)) {
    return res.status(403).json({ error: 'FleetCo internal access only' });
  }
  const ctx = getEntityContext(req);
  if (ctx.customerId) {
    const summary = buildCustomerAnalytics(ctx.customerId);
    if (!summary) return res.status(404).json({ error: 'Customer not found' });
    return res.json({ mode: 'single', customer: summary });
  }
  res.json({ mode: 'all', customers: buildAllCustomersAnalytics() });
});

const ENTITY_NAMES = [
  'Customer', 'DriverLocation', 'DiagnosticCode', 'FuelLog', 'DeliveryRoute',
  'DeliveryStop', 'HOSLog', 'HOSDutyEvent', 'FuelStation', 'FuelCard', 'Inquiry', 'Incident', 'Inspection',
  'Invoice', 'Load', 'MaintenanceSchedule', 'Message', 'PartInventory',
  'PayrollRecord', 'PayrollRun', 'PurchaseOrder', 'ChartOfAccount', 'JournalEntry', 'PendingAccount', 'ScreeningRecord', 'ServiceTemplate',
  'DomainEmail', 'PaymentReminder', 'BarcodeScan', 'DashcamSession', 'DashcamFrame', 'DrivingSafetyEvent', 'LiveStreamSession', 'LiveStreamRecording', 'Subscription', 'UsageFeedback', 'PortalActivity', 'Vehicle', 'VehicleDocument', 'VehicleAccessory', 'DriverDocument', 'Vendor', 'TimeClockEntry', 'TrailerAssignment', 'WorkOrder', 'User', 'Yard', 'YardPlacement',
  'MarketingSocialPost', 'MarketingScheduledCall', 'MarketingActivityLog', 'MarketingReportRun',
  'MarketingConversation', 'MarketingAutopilotRun', 'MarketingOutbox', 'MarketingDailyDigest',
  'CustomerFundingAccount', 'PayeeBankAccount', 'PayrollDisbursement', 'PayrollDisbursementBatch',
  'EmployeeTaxProfile',
  'BrokerApplication', 'TrialRequest', 'LoadMessage', 'LoadMarketplaceEvent',
  'JobPosting', 'JobApplication',
  'VehicleVinEvent',
  'CustomerGeoZone',
];

const IMMUTABLE_ENTITY_TYPES = new Set(['LoadMessage', 'LoadMarketplaceEvent']);

function filterUsersForActor(actor, users) {
  if (!actor) return [];
  if (canListAllUsers(actor.role)) return users;
  if (actor.customer_id) {
    return users.filter((u) => u.customer_id === actor.customer_id);
  }
  return [];
}

function getEntityContext(req) {
  const requested = readCustomerContextHeader(req);
  const ctx = resolveCustomerContext(req.user, requested);
  if (ctx.customerId) {
    ctx.scopeIndex = buildScopeIndex(ctx.customerId);
  }
  return ctx;
}

function handleUserEntity(req, res, action) {
  if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

  const ctx = getEntityContext(req);
  const { sort, limit: limitStr } = req.query;
  const limit = limitStr ? parseInt(limitStr, 10) : undefined;

  if (action === 'list') {
    let users = filterUsersForActor(req.user, listUsers());
    users = filterUsersForContext(users, ctx);
    if (sort) {
      const desc = sort.startsWith('-');
      const field = desc ? sort.slice(1) : sort;
      users = users.sort((a, b) => {
        const av = a[field] ?? '';
        const bv = b[field] ?? '';
        return desc ? (av < bv ? 1 : av > bv ? -1 : 0) : (av > bv ? 1 : av < bv ? -1 : 0);
      });
    }
    if (limit) users = users.slice(0, limit);
    return res.json(users);
  }

  if (action === 'filter') {
    return res.json(filterUsersForContext(filterUsersForActor(req.user, filterUsers(req.body.criteria || {})), ctx));
  }

  if (action === 'get') {
    const user = findUserById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Not found' });
    let allowed = filterUsersForActor(req.user, [user]);
    allowed = filterUsersForContext(allowed, ctx);
    if (!allowed.length) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return res.json(user);
  }

  if (action === 'create') {
    if (!canMutateUsers(req.user)) return res.status(403).json({ error: 'Forbidden' });
    const { email, password, customer_id, customerId, ...rest } = req.body;
    if (!email) return res.status(400).json({ error: 'Email required' });
    if (findUserByEmail(email)) return res.status(409).json({ error: 'User exists' });
    const effectiveCustomerId = customer_id || customerId || ctx.customerId || (canManageCustomerTeam(req.user.role) ? req.user.customer_id : null);
    if (canManageCustomerTeam(req.user.role) && effectiveCustomerId && effectiveCustomerId !== req.user.customer_id) {
      return res.status(403).json({ error: 'You can only add users to your own organization' });
    }
    if (!password || String(password).length < 8) {
      return res.status(400).json({ error: 'Password required (min 8 characters)' });
    }
    const requestedRole = rest.role || 'driver';
    if (PRIVILEGED_ROLES.has(requestedRole) && req.user.role !== 'owner') {
      return res.status(403).json({ error: 'Only the owner can create privileged staff roles' });
    }
    if (canManageCustomerTeam(req.user.role) && !canListAllUsers(req.user.role)) {
      if (PRIVILEGED_ROLES.has(requestedRole) || requestedRole === 'owner') {
        return res.status(403).json({ error: 'Forbidden role' });
      }
    }
    const hash = bcrypt.hashSync(String(password), 10);
    let employeeNumber = rest.employee_number || rest.employeeNumber;
    if (isDriverCapableUser({ role: requestedRole, customer_id: effectiveCustomerId }) && !employeeNumber) {
      employeeNumber = generateNextDriverNumber();
    }
    const user = createUser({
      email,
      passwordHash: hash,
      customerId: effectiveCustomerId,
      fullName: rest.full_name || rest.fullName,
      role: requestedRole,
      employeeNumber,
    });
    return res.status(201).json(user);
  }

  if (action === 'update') {
    if (!canMutateUsers(req.user)) return res.status(403).json({ error: 'Forbidden' });
    const target = findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'Not found' });
    let allowed = filterUsersForActor(req.user, [target]);
    allowed = filterUsersForContext(allowed, ctx);
    if (!allowed.length) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const targetIsMasterOwner = isMasterOwnerUser(target) || isMasterOwnerEmail(target.email);
    const actorIsMasterOwner = isMasterOwnerEmail(req.user.email) && req.user.role === 'owner';

    // Nobody except the master owner may change the master owner account via this endpoint.
    if (targetIsMasterOwner && !actorIsMasterOwner) {
      return res.status(403).json({ error: 'The master owner account cannot be modified by staff' });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const patch = {};
    const safeFields = [
      'full_name',
      'phone',
      'license_number',
      'license_state',
      'license_expiry',
      'employee_number',
      'sidebar_modules',
      'status',
      'email',
    ];
    for (const key of safeFields) {
      if (Object.prototype.hasOwnProperty.call(body, key)) patch[key] = body[key];
    }

    // Master owner email/status/sidebar cannot be changed through entity PATCH (even by owner —
    // use dedicated profile/password routes for self-service).
    if (targetIsMasterOwner) {
      delete patch.email;
      delete patch.status;
      delete patch.sidebar_modules;
      delete patch.role;
      delete patch.customer_id;
    }

    const actorIsInternal = canListAllUsers(req.user.role) || req.user.role === 'owner';
    const actorIsCustomerAdmin = canManageCustomerTeam(req.user.role) && !actorIsInternal;

    if (Object.prototype.hasOwnProperty.call(body, 'role')) {
      const nextRole = body.role;
      if (targetIsMasterOwner) {
        return res.status(403).json({ error: 'The master owner role cannot be changed here' });
      }
      if (PRIVILEGED_ROLES.has(nextRole) || nextRole === 'owner') {
        if (req.user.role !== 'owner') {
          return res.status(403).json({ error: 'Only the owner can assign privileged roles' });
        }
        patch.role = nextRole;
      } else if (actorIsInternal) {
        patch.role = nextRole;
      } else if (actorIsCustomerAdmin) {
        if (!canAssignCustomerRole(req.user.role, nextRole) || !isCustomerTeamRole(nextRole)) {
          return res.status(403).json({ error: 'Forbidden role' });
        }
        if (target.id === req.user.id && nextRole !== target.role) {
          return res.status(403).json({ error: 'You cannot change your own role' });
        }
        patch.role = nextRole;
      } else {
        return res.status(403).json({ error: 'Forbidden' });
      }
    }

    if (Object.prototype.hasOwnProperty.call(body, 'customer_id')) {
      if (targetIsMasterOwner) {
        return res.status(403).json({ error: 'The master owner cannot be assigned to a customer' });
      }
      if (!actorIsInternal) {
        return res.status(403).json({ error: 'Cannot change organization assignment' });
      }
      patch.customer_id = body.customer_id;
    }

    // Never accept raw password_hash. Optional password field is hashed server-side.
    if (Object.prototype.hasOwnProperty.call(body, 'password_hash')) {
      return res.status(403).json({ error: 'Direct password hash updates are not allowed' });
    }
    if (body.password) {
      // Owner / master owner passwords: only the master owner (prefer /api/auth/change-password).
      if (targetIsMasterOwner) {
        return res.status(403).json({
          error: 'Use Change Password to update the master owner password — staff cannot reset it',
        });
      }
      if (target.role === 'owner' && !actorIsMasterOwner) {
        return res.status(403).json({ error: 'Only the master owner can reset an owner password' });
      }
      // Privileged staff passwords: owner-only. Prevents fleet_coordinator escalating via executive login.
      if (PRIVILEGED_ROLES.has(target.role)) {
        if (req.user.role !== 'owner') {
          return res.status(403).json({
            error: 'Only the owner can reset passwords for FleetCo staff roles — use Send Password Reset instead',
          });
        }
      } else if (!actorIsInternal && !(actorIsCustomerAdmin && target.customer_id === req.user.customer_id)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      if (String(body.password).length < 8) {
        return res.status(400).json({ error: 'Password must be at least 8 characters' });
      }
      patch.password_hash = bcrypt.hashSync(String(body.password), 10);
    }

    try {
      assertNotDemotingMasterOwner(target, patch);
    } catch (err) {
      return res.status(err.status || 403).json({ error: err.message });
    }

    const updated = updateUser(req.params.id, patch);
    if (!updated) return res.status(404).json({ error: 'Not found' });
    return res.json(updated);
  }

  if (action === 'delete') {
    const target = findUserById(req.params.id);
    if (!target) return res.status(404).json({ error: 'Not found' });
    try {
      assertNotDeletingMasterOwner(target);
      assertDeleteAllowed('User', ctx, req.user);
    } catch (err) {
      return res.status(err.status || 403).json({ error: err.message });
    }
    const customerRecord = target.customer_id ? getEntity('Customer', target.customer_id) : null;
    if (!canDeleteUser(req.user, target, customerRecord)) {
      return res.status(403).json({ error: 'You do not have permission to delete this user' });
    }
    deleteUser(req.params.id, { force: true });
    return res.json({ success: true });
  }
}

app.get('/api/entities/:type', requireAuth, (req, res) => {
  const { type } = req.params;
  if (!ENTITY_NAMES.includes(type)) return res.status(404).json({ error: 'Unknown entity' });
  if (type === 'User') return handleUserEntity(req, res, 'list');
  const access = assertGenericEntityRead(type, req.user);
  if (!access.ok) return res.status(access.status).json({ error: access.error });
  const ctx = getEntityContext(req);
  const { sort, limit } = req.query;
  let items = listEntities(type, sort, limit ? parseInt(limit, 10) : undefined);
  items = filterEntitiesForContext(type, items, ctx, ctx.scopeIndex);
  res.json(stripSensitiveList(type, items));
});

app.post('/api/entities/:type/filter', requireAuth, (req, res) => {
  const { type } = req.params;
  if (!ENTITY_NAMES.includes(type)) return res.status(404).json({ error: 'Unknown entity' });
  if (type === 'User') return handleUserEntity(req, res, 'filter');
  const access = assertGenericEntityRead(type, req.user);
  if (!access.ok) return res.status(access.status).json({ error: access.error });
  const ctx = getEntityContext(req);
  const { criteria, sort, limit } = req.body;
  let items = filterEntities(type, criteria || {}, sort, limit);
  items = filterEntitiesForContext(type, items, ctx, ctx.scopeIndex);
  res.json(stripSensitiveList(type, items));
});

app.get('/api/entities/:type/:id', requireAuth, (req, res) => {
  const { type, id } = req.params;
  if (type === 'User') return handleUserEntity(req, res, 'get');
  const access = assertGenericEntityRead(type, req.user);
  if (!access.ok) return res.status(access.status).json({ error: access.error });
  const ctx = getEntityContext(req);
  const item = getEntity(type, id);
  if (!item) return res.status(404).json({ error: 'Not found' });
  try {
    assertEntityAccess(type, item, ctx, ctx.scopeIndex);
  } catch (err) {
    return res.status(err.status || 403).json({ error: err.message });
  }
  res.json(stripSensitiveFields(type, item));
});

app.post('/api/entities/:type', requireAuth, async (req, res) => {
  const { type } = req.params;
  if (type === 'User') return handleUserEntity(req, res, 'create');
  const writeAccess = assertGenericEntityWrite(type, req.user, null, req.body);
  if (!writeAccess.ok) return res.status(writeAccess.status).json({ error: writeAccess.error });
  const ctx = getEntityContext(req);
  let body = req.body;
  if (type === 'Customer') {
    const { sanitizeCustomerWrite } = await import('./customerEntityGuard.js');
    const sanitized = sanitizeCustomerWrite(req.user, body, { isCreate: true });
    if (!sanitized.ok) return res.status(sanitized.status).json({ error: sanitized.error });
    body = sanitized.data;
  }
  let payload;
  try {
    payload = stampEntityForCreate(type, body, ctx);
  } catch (err) {
    return res.status(err.status || 403).json({ error: err.message });
  }
  if (type === 'Customer') {
    payload = stampCustomerNumber({
      driver_dual_camera_enabled: true,
      driver_safety_ai_enabled: true,
      ...payload,
    });
  }
  if (type === 'Load') {
    try {
      payload = prepareLoadForCreate(payload, req.user);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
  if (type === 'WorkOrder' && ctx.customerId && payload.vehicle_id) {
    const index = ctx.scopeIndex || buildScopeIndex(ctx.customerId);
    if (!index.vehicleIds?.has(payload.vehicle_id)) {
      return res.status(403).json({ error: 'Vehicle not in your fleet' });
    }
  }
  if (type === 'WorkOrder' && req.user?.customer_id) {
    const { isWorkOrderCommentOnlyRole } = await import('./workOrderComments.js');
    if (isWorkOrderCommentOnlyRole(req.user.role)) {
      return res.status(403).json({ error: 'Drivers and HR cannot create work orders' });
    }
  }
  if (type === 'VehicleVinEvent') {
    return res.status(403).json({ error: 'VIN audit records are created automatically by the system' });
  }
  if (type === 'Vehicle') {
    try {
      const {
        assertVehicleUnitCompliance,
        resolveVehicleCustomerIdFromPayload,
      } = await import('./vehicleUnitLimits.js');
      const customerId = resolveVehicleCustomerIdFromPayload(payload, ctx, null);
      assertVehicleUnitCompliance({
        actor: req.user,
        customerId,
        status: payload.status || 'active',
        vin: payload.vin,
        vehicleId: null,
        previousVehicle: null,
      });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
  const item = createEntity(type, payload);
  if (type === 'Load' && item.marketplace_visible !== false && req.user) {
    import('./loadMarketplaceAudit.js').then(({ logLoadMarketplaceEvent }) => {
      logLoadMarketplaceEvent({
        loadId: item.id,
        action: 'load_posted',
        user: req.user,
        summary: `${req.user.full_name || req.user.email} posted load #${item.load_number}`,
        metadata: { origin: item.origin, destination: item.destination, rate: item.rate },
      });
    }).catch(() => {});
  }
  res.status(201).json(item);
});

app.post('/api/entities/:type/bulk', requireAuth, (req, res) => {
  const { type } = req.params;
  if (!ENTITY_NAMES.includes(type)) return res.status(404).json({ error: 'Unknown entity' });
  const writeAccess = assertGenericEntityWrite(type, req.user, null, {});
  if (!writeAccess.ok) return res.status(writeAccess.status).json({ error: writeAccess.error });
  if (type === 'User' && !canMutateUsers(req.user)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  const records = req.body?.records;
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'records array required' });
  }
  if (records.length > 500) {
    return res.status(400).json({ error: 'Maximum 500 records per import' });
  }
  const result = bulkCreateEntities(type, records, req.user, getEntityContext(req));
  res.status(result.created ? 201 : 400).json(result);
});

app.patch('/api/entities/:type/:id', requireAuth, async (req, res) => {
  const { type, id } = req.params;
  if (type === 'User') { req.params.id = id; return handleUserEntity(req, res, 'update'); }
  const writeAccess = assertGenericEntityWrite(type, req.user, null, req.body);
  if (!writeAccess.ok) return res.status(writeAccess.status).json({ error: writeAccess.error });
  const ctx = getEntityContext(req);
  const existing = getEntity(type, id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  try {
    assertEntityAccess(type, existing, ctx, ctx.scopeIndex);
  } catch (err) {
    return res.status(err.status || 403).json({ error: err.message });
  }
  if (type === 'Customer') {
    const { sanitizeCustomerWrite } = await import('./customerEntityGuard.js');
    const sanitized = sanitizeCustomerWrite(req.user, req.body, { isCreate: false });
    if (!sanitized.ok) return res.status(sanitized.status).json({ error: sanitized.error });
    req.body = sanitized.data;
  }
  if (type === 'WorkOrder' && ctx.customerId) {
    const index = ctx.scopeIndex || buildScopeIndex(ctx.customerId);
    const vehicleId = req.body?.vehicle_id ?? existing.vehicle_id;
    if (vehicleId && !index.vehicleIds?.has(vehicleId)) {
      return res.status(403).json({ error: 'Vehicle not in your fleet' });
    }
  }
  if (type === 'WorkOrder' && req.user?.customer_id) {
    const { isWorkOrderCommentOnlyRole } = await import('./workOrderComments.js');
    if (isWorkOrderCommentOnlyRole(req.user.role)) {
      return res.status(403).json({
        error: 'Drivers and HR can add comments only — use POST /api/work-orders/:id/comments',
      });
    }
  }
  if (type === 'Vehicle' && req.user?.customer_id) {
    const { canEditCustomerVehicles } = await import('./customerRoles.js');
    if (!canEditCustomerVehicles(req.user.role)) {
      return res.status(403).json({ error: 'Your role cannot edit fleet units' });
    }
    if (req.body?.assigned_customer_id && req.body.assigned_customer_id !== req.user.customer_id) {
      return res.status(403).json({ error: 'Cannot reassign units to another company' });
    }
    if (req.body?.customer_id && req.body.customer_id !== req.user.customer_id) {
      return res.status(403).json({ error: 'Cannot reassign units to another company' });
    }
  }
  if (IMMUTABLE_ENTITY_TYPES.has(type)) {
    return res.status(403).json({ error: 'Marketplace communications and booking records cannot be edited' });
  }
  let patch = req.body;
  if (type === 'Load') {
    try {
      patch = validateLoadForUpdate(existing, req.body, req.user);
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
  if (type === 'VehicleVinEvent') {
    return res.status(403).json({ error: 'VIN audit records cannot be modified' });
  }
  if (type === 'Vehicle') {
    try {
      const {
        assertVehicleUnitCompliance,
        resolveVehicleCustomerIdFromPayload,
        recordVehicleStatusRemoval,
        isBillableVehicleStatus,
      } = await import('./vehicleUnitLimits.js');
      const mergedStatus = patch?.status ?? existing.status ?? 'active';
      const mergedVin = patch?.vin !== undefined ? patch.vin : existing.vin;
      const customerId = resolveVehicleCustomerIdFromPayload(patch || {}, ctx, existing);
      const wasBillable = isBillableVehicleStatus(existing.status);
      const willBillable = isBillableVehicleStatus(mergedStatus);
      if (!wasBillable && willBillable) {
        assertVehicleUnitCompliance({
          actor: req.user,
          customerId,
          status: mergedStatus,
          vin: mergedVin,
          vehicleId: id,
          previousVehicle: existing,
        });
      } else if (willBillable && (mergedVin !== existing.vin || mergedStatus !== existing.status)) {
        assertVehicleUnitCompliance({
          actor: req.user,
          customerId,
          status: mergedStatus,
          vin: mergedVin,
          vehicleId: id,
          previousVehicle: existing,
        });
      }
      if (wasBillable && !willBillable) {
        recordVehicleStatusRemoval(
          { ...existing, status: mergedStatus },
          req.user,
          existing.status,
        );
      }
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
  }
  const item = updateEntity(type, id, patch);
  if (!item) return res.status(404).json({ error: 'Not found' });
  res.json(item);
});

app.delete('/api/entities/:type/:id', requireAuth, async (req, res) => {
  const { type, id } = req.params;
  if (type === 'User') { req.params.id = id; return handleUserEntity(req, res, 'delete'); }
  const writeAccess = assertGenericEntityWrite(type, req.user, getEntity(type, id), {});
  if (!writeAccess.ok) return res.status(writeAccess.status).json({ error: writeAccess.error });
  if (type === 'WorkOrder' && req.user?.customer_id) {
    const { isWorkOrderCommentOnlyRole } = await import('./workOrderComments.js');
    if (isWorkOrderCommentOnlyRole(req.user.role)) {
      return res.status(403).json({ error: 'Drivers and HR cannot delete work orders' });
    }
  }
  const ctx = getEntityContext(req);
  try {
    assertDeleteAllowed(type, ctx, req.user);
  } catch (err) {
    return res.status(err.status || 403).json({ error: err.message });
  }
  if (IMMUTABLE_ENTITY_TYPES.has(type)) {
    return res.status(403).json({ error: 'Marketplace communications and booking records cannot be deleted' });
  }
  if (type === 'Customer' && !canProvisionCustomers(req.user.role)) {
    return res.status(403).json({ error: 'Only FleetCo staff can delete customer records' });
  }
  const existing = getEntity(type, id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  try {
    assertEntityAccess(type, existing, ctx, ctx.scopeIndex);
  } catch (err) {
    return res.status(err.status || 403).json({ error: err.message });
  }
  if (type === 'VehicleVinEvent') {
    return res.status(403).json({ error: 'VIN audit records cannot be deleted' });
  }
  if (type === 'Vehicle') {
    const { recordVehicleRemoval, isBillableVehicleStatus } = await import('./vehicleUnitLimits.js');
    if (isBillableVehicleStatus(existing.status)) {
      recordVehicleRemoval(existing, req.user);
    }
  }
  deleteEntity(type, id);
  res.json({ success: true });
});

// ─── Functions & Integrations ───────────────────────────────────────────────

app.post('/api/customers/welcome-email', requireAuth, async (req, res) => {
  if (!canProvisionCustomers(req.user.role)) {
    return res.status(403).json({ error: 'Only FleetCo staff can send customer welcome emails' });
  }
  try {
    const result = await invokeFunction('sendCustomerWelcomeEmail', req.body, req.user);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/accounting/purchase-orders/:id/email', requireAuth, async (req, res) => {
  try {
    const result = await emailPurchaseOrder({
      poId: req.params.id,
      pdfBase64: req.body?.pdfBase64,
      recipientEmail: req.body?.recipientEmail,
      user: req.user,
    });
    if (!result.success) {
      return res.status(result.skipped ? 503 : 502).json(result);
    }
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message, hint: err.hint });
  }
});

app.post('/api/functions/:name', requireAuth, async (req, res) => {
  try {
    const ctx = getEntityContext(req);
    const result = await invokeFunction(req.params.name, req.body, req.user, ctx);
    res.json(result);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post('/api/integrations/upload', requireAuth, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'Upload failed' });
    return next();
  });
}, rejectDangerousUpload, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const fileUrl = `/uploads/${req.file.filename}`;
  try {
    const { recordUploadOwnership } = await import('./uploadAccess.js');
    recordUploadOwnership(fileUrl, req.user);
  } catch (err) {
    console.warn('[upload] ownership record failed:', err.message);
  }
  try {
    await replicateToObjectStorage(req.file.path, fileUrl, req.file.mimetype);
  } catch (err) {
    console.warn('[upload] object storage mirror failed:', err.message);
  }
  res.json({ file_url: fileUrl });
});

app.post('/api/live-recordings/upload', requireAuth, liveVideoUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No video uploaded' });
  const fileUrl = `/uploads/live-recordings/${req.file.filename}`;
  try {
    const { recordUploadOwnership } = await import('./uploadAccess.js');
    recordUploadOwnership(fileUrl, req.user);
  } catch (err) {
    console.warn('[live-recordings] ownership record failed:', err.message);
  }
  try {
    await replicateToObjectStorage(req.file.path, fileUrl, req.file.mimetype || 'video/webm');
  } catch (err) {
    console.warn('[live-recordings] object storage mirror failed:', err.message);
  }
  res.json({
    file_url: fileUrl,
    file_size: req.file.size,
    filename: req.file.filename,
  });
});

app.post('/api/live-recordings/chunk', requireAuth, liveChunkUpload.single('file'), async (req, res) => {
  try {
    if (!req.file?.buffer) return res.status(400).json({ error: 'No chunk uploaded' });
    const sessionId = String(req.body?.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const seq = Number(req.body?.seq);
    const ext = String(req.body?.ext || 'webm').replace(/[^a-z0-9]/gi, '') || 'webm';
    if (!sessionId || !Number.isFinite(seq)) {
      return res.status(400).json({ error: 'sessionId and seq are required' });
    }
    const { filePath, fileUrl } = writeLiveChunkFile(sessionId, seq, ext, req.file.buffer);
    try {
      const { recordUploadOwnership } = await import('./uploadAccess.js');
      recordUploadOwnership(fileUrl, req.user);
    } catch (_) { /* non-fatal */ }
    try {
      await replicateToObjectStorage(filePath, fileUrl, req.file.mimetype || `video/${ext}`);
    } catch (err) {
      console.warn('[live-chunks] object storage mirror failed:', err.message);
    }
    res.json({
      file_url: fileUrl,
      file_size: req.file.size,
      seq,
      sessionId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Chunk upload failed' });
  }
});

app.get('/api/live-recordings/chunk/:sessionId/:seq', requireAuth, async (req, res) => {
  try {
    const { getLiveVideoChunkPath } = await import('./liveStream.js');
    const { filePath } = getLiveVideoChunkPath(
      req.params.sessionId,
      req.params.seq,
      req.user,
      getEntityContext(req),
    );
    res.type(path.extname(filePath) === '.mp4' ? 'video/mp4' : 'video/webm');
    return res.sendFile(filePath);
  } catch (err) {
    const status = err.status || (err.message?.includes('not found') ? 404 : 403);
    return res.status(status).json({ error: err.message || 'Chunk not found' });
  }
});

app.post('/api/live-recordings/preview-frame', requireAuth, livePreviewUpload.single('file'), async (req, res) => {
  try {
    if (!req.file?.buffer) return res.status(400).json({ error: 'No preview frame uploaded' });
    const sessionId = String(req.body?.sessionId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const seq = Number(req.body?.seq);
    if (!sessionId || !Number.isFinite(seq)) {
      return res.status(400).json({ error: 'sessionId and seq are required' });
    }
    const { filePath, fileUrl } = writeLivePreviewFile(sessionId, seq, req.file.buffer);
    try {
      const { recordUploadOwnership } = await import('./uploadAccess.js');
      recordUploadOwnership(fileUrl, req.user);
    } catch (_) { /* non-fatal */ }
    try {
      await replicateToObjectStorage(filePath, fileUrl, req.file.mimetype || 'image/jpeg');
    } catch (err) {
      console.warn('[live-preview] object storage mirror failed:', err.message);
    }
    res.json({
      file_url: fileUrl,
      file_size: req.file.size,
      seq,
      sessionId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Preview upload failed' });
  }
});

app.get('/api/live-recordings/preview/:sessionId/:seq', requireAuth, async (req, res) => {
  try {
    const { getLiveVideoPreviewFramePath } = await import('./liveStream.js');
    const { filePath } = getLiveVideoPreviewFramePath(
      req.params.sessionId,
      req.params.seq,
      req.user,
      getEntityContext(req),
    );
    res.type('.jpg');
    return res.sendFile(filePath);
  } catch (err) {
    const status = err.status || (err.message?.includes('not found') ? 404 : 403);
    return res.status(status).json({ error: err.message || 'Preview not found' });
  }
});

async function serveLiveRecordingFile(req, res, { attachment = false } = {}) {
  const { getLiveRecordingUrl, assertRecordingStreamAccess } = await import('./liveStream.js');
  const recording = getEntity('LiveStreamRecording', req.params.id);
  if (!recording) return res.status(404).json({ error: 'Recording not found' });
  const ctx = getEntityContext(req);
  try {
    assertRecordingStreamAccess(recording, req.user, ctx);
  } catch (err) {
    return res.status(err.status || 403).json({ error: err.message || 'Access denied' });
  }
  const which = req.query.track === 'cabin' ? 'cabin' : 'road';
  const fileUrl = getLiveRecordingUrl(recording, which);
  if (!fileUrl) return res.status(404).json({ error: 'Video file not found or expired' });
  const stream = await getReadableStream(fileUrl);
  if (!stream) return res.status(404).json({ error: 'Video file not found or expired' });
  const ext = path.extname(fileUrl) || '.webm';
  const name = `FleetCo-${recording.driver_name || 'driver'}-${recording.started_at?.slice(0, 10) || 'recording'}${ext}`;
  if (attachment) {
    res.setHeader('Content-Disposition', `attachment; filename="${name.replace(/[^\w.-]+/g, '_')}"`);
  } else {
    res.setHeader('Content-Disposition', 'inline');
  }
  res.type(ext);
  return stream.pipe(res);
}

app.get('/api/live-recordings/:id/stream', requireAuth, async (req, res) => {
  try {
    await serveLiveRecordingFile(req, res, { attachment: false });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get('/api/live-recordings/:id/download', requireAuth, async (req, res) => {
  try {
    const { canDownloadLiveVideo } = await import('./liveStream.js');
    if (!canDownloadLiveVideo(req.user)) {
      return res.status(403).json({ error: 'Only fleet managers can download recordings' });
    }
    await serveLiveRecordingFile(req, res, { attachment: true });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post('/api/integrations/llm', requireAuth, async (req, res) => {
  if (!isInternalRole(req.user?.role) && req.user?.role !== 'owner') {
    return res.status(403).json({ error: 'FleetCo staff access required for LLM integrations' });
  }
  try {
    const result = await simpleLLM({ prompt: req.body?.prompt, user: req.user });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/datastore', requireAuth, (req, res) => {
  if (!canManageDatastore(req.user.role) || !isMasterOwnerEmail(req.user.email)) {
    return res.status(403).json({ error: 'Master owner access required' });
  }
  res.json({ success: true, stats: getStoreStats() });
});

app.get('/api/admin/datastore/export', requireAuth, (req, res) => {
  if (!canManageDatastore(req.user.role) || !isMasterOwnerEmail(req.user.email)) {
    return res.status(403).json({ error: 'Master owner access required' });
  }
  const backup = buildFullBackup(req.user);
  const filename = `fleetco-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.json(backup);
});

app.get('/api/admin/datastore/credentials', requireAuth, (req, res) => {
  if (!canManageDatastore(req.user.role) || !isMasterOwnerEmail(req.user.email)) {
    return res.status(403).json({ error: 'Master owner access required' });
  }
  res.json({
    success: true,
    credentials: buildCredentialsManifest(exportStoreSnapshot()),
  });
});

app.post('/api/admin/datastore/import', requireAuth, async (req, res) => {
  if (!canManageDatastore(req.user.role) || !isMasterOwnerEmail(req.user.email)) {
    return res.status(403).json({ error: 'Master owner access required' });
  }
  if (req.body?.confirm !== true) {
    return res.status(400).json({
      error: 'Send { "confirm": true, "backup": { ... } } to replace all data with the backup file',
    });
  }
  const payload = req.body.backup || req.body;
  try {
    const result = await restoreFromBackup(payload, { preserveMasterOwner: true });
    const { repairCustomerPortalLogins } = await import('./repairCustomerLogins.js');
    const repair = repairCustomerPortalLogins();
    const { flushDatabase } = await import('./storePersist.js');
    await flushDatabase();
    res.json({ ...result, repair });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/admin/datastore/validate', requireAuth, (req, res) => {
  if (!canManageDatastore(req.user.role) || !isMasterOwnerEmail(req.user.email)) {
    return res.status(403).json({ error: 'Master owner access required' });
  }
  try {
    const payload = req.body.backup || req.body;
    res.json({ success: true, ...validateBackup(payload) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/** @deprecated use GET /api/admin/datastore/export */
app.post('/api/admin/datastore/backup', requireAuth, (req, res) => {
  if (!canManageDatastore(req.user.role) || !isMasterOwnerEmail(req.user.email)) {
    return res.status(403).json({ error: 'Master owner access required' });
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="fleetco-backup-${Date.now()}.json"`);
  res.json(exportStoreSnapshot());
});

/** Portal-only user guide PDF (not linked from public site). */
app.get('/api/portal/user-manual.pdf', requireAuth, (req, res) => {
  const file = path.join(__dirname, '..', 'public', 'marketing', 'FleetCo-User-Manual.pdf');
  if (!fs.existsSync(file)) {
    return res.status(404).json({ error: 'User guide PDF is not available yet. Run npm run marketing:manual to generate it.' });
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="FleetCo-User-Manual.pdf"');
  res.sendFile(file);
});

// Production: serve built frontend + SPA fallback
const distDir = path.join(__dirname, '..', 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const siteUrl = process.env.NODE_ENV === 'production'
  ? CANONICAL_ORIGIN
  : (process.env.APP_ORIGIN || `http://localhost:${PORT}`);

async function startServer() {
  const { beginStartupPhase, endStartupPhase } = await import('./dataIntegrity.js');
  const { initDatabase, flushDatabase } = await import('./storePersist.js');

  beginStartupPhase();
  await initDatabase();
  seedDatabase();
  const { closeAllLiveSessionsOnStartup } = await import('./liveStream.js');
  closeAllLiveSessionsOnStartup();
  endStartupPhase();
  console.log('[integrity] Startup complete — user passwords and records are protected on future deploys');

  const shutdown = async (signal) => {
    console.log(`[shutdown] ${signal} — saving database…`);
    await flushDatabase();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  app.listen(PORT, () => {
    console.log(`Fleetco Management API running on ${siteUrl}`);
    import('./sltMarketing.js').then(({ startSltMarketingScheduler }) => {
      startSltMarketingScheduler();
    }).catch((err) => console.warn('[slt-marketing] scheduler not started', err.message));
    if (process.env.MARKETING_AUTOPILOT_DISABLED === 'true') {
      console.log('[marketing-autopilot] disabled (MARKETING_AUTOPILOT_DISABLED=true)');
    } else {
      import('./marketingAutopilot.js').then(({ startMarketingAutopilotScheduler }) => {
        startMarketingAutopilotScheduler();
      }).catch((err) => console.warn('[marketing-autopilot] scheduler not started', err.message));
    }
    import('./revanScheduler.js').then(({ startRevanScheduler }) => {
      startRevanScheduler();
    }).catch((err) => console.warn('[revan] scheduler not started', err.message));
    import('./revanJarvisLoop.js').then(({ startRevanJarvisLoop }) => {
      startRevanJarvisLoop();
    }).catch((err) => console.warn('[revan] jarvis loop not started', err.message));
    if (process.env.PRODUCT_BRAND !== 'gj-rentals') {
      import('./jobApplicantAutopilot.js').then(({ startJobApplicantAutopilotScheduler }) => {
        startJobApplicantAutopilotScheduler();
      }).catch((err) => console.warn('[job-applicant-autopilot] scheduler not started', err.message));
      import('./loadCarrierPayments.js').then(({ startCarrierPaymentScheduler }) => {
        startCarrierPaymentScheduler();
      }).catch((err) => console.warn('[carrier-payments] scheduler not started', err.message));
    }
    logStorageStartup();
    import('./driverMediaAccess.js').then(({ ensureDriverMediaDefaults }) => {
      ensureDriverMediaDefaults();
    }).catch((err) => console.warn('[driver-media] defaults migration skipped:', err.message));
    import('./liveStream.js').then(({ startLiveStreamRetentionScheduler, isLiveKitConfigured }) => {
      startLiveStreamRetentionScheduler();
      if (isLiveKitConfigured()) {
        console.log('[live-stream] LiveKit configured — live video streaming enabled');
      } else {
        console.log('[live-stream] Local dashcam recording enabled — add LiveKit env vars for live office viewing');
      }
    }).catch((err) => console.warn('[live-stream] scheduler not started', err.message));
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
