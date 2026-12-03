import {
  maybeQueueApiFetch,
  maybeQueueUpload,
  isDriverOfflineEnabled,
} from '@/lib/offline/offlineSync';

const TOKEN_KEY = 'fleet_pulse_access_token';
export const CUSTOMER_CONTEXT_KEY = 'fleetco_view_customer_id';

export function getViewAsCustomerId() {
  try {
    return sessionStorage.getItem(CUSTOMER_CONTEXT_KEY) || null;
  } catch {
    return null;
  }
}

export function setViewAsCustomerId(customerId) {
  try {
    sessionStorage.setItem(CUSTOMER_CONTEXT_KEY, customerId);
  } catch {
    /* ignore */
  }
}

export function clearViewAsCustomerId() {
  try {
    sessionStorage.removeItem(CUSTOMER_CONTEXT_KEY);
  } catch {
    /* ignore */
  }
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function apiFetch(path, options = {}) {
  const doFetch = async (fetchPath = path, fetchOpts = options) => {
    const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
    const url = `${API_ROOT}/api${fetchPath.startsWith('/') ? fetchPath : `/${fetchPath}`}`;
    const headers = { 'Content-Type': 'application/json', ...fetchOpts.headers };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    if (!fetchOpts.skipCustomerContext) {
      const customerContext = getViewAsCustomerId();
      if (customerContext) headers['X-Customer-Context'] = customerContext;
    }

    const res = await fetch(url, { ...fetchOpts, headers });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      const err = new Error(data.error || res.statusText || 'Request failed');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  };

  if (!options.skipOfflineQueue && isDriverOfflineEnabled()) {
    return maybeQueueApiFetch(path, options, () => doFetch());
  }

  return doFetch();
}

function createEntityApi(entityName) {
  const subscribers = new Set();

  const notify = (event) => {
    subscribers.forEach((cb) => {
      try { cb(event); } catch (_) { /* ignore */ }
    });
  };

  return {
    async list(sort, limit) {
      const params = new URLSearchParams();
      if (sort) params.set('sort', sort);
      if (limit) params.set('limit', String(limit));
      const qs = params.toString();
      return apiFetch(`/entities/${entityName}${qs ? `?${qs}` : ''}`);
    },

    async filter(criteria = {}, sort, limit) {
      return apiFetch(`/entities/${entityName}/filter`, {
        method: 'POST',
        body: JSON.stringify({ criteria, sort, limit }),
      });
    },

    async create(data) {
      const result = await apiFetch(`/entities/${entityName}`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
      notify({ type: 'create', data: result });
      return result;
    },

    async bulkCreate(records) {
      const result = await apiFetch(`/entities/${entityName}/bulk`, {
        method: 'POST',
        body: JSON.stringify({ records }),
      });
      notify({ type: 'bulkCreate', data: result });
      return result;
    },

    async update(id, data) {
      const result = await apiFetch(`/entities/${entityName}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
      notify({ type: 'update', data: result });
      return result;
    },

    async delete(id, options = {}) {
      await apiFetch(`/entities/${entityName}/${id}`, { method: 'DELETE', ...options });
      notify({ type: 'delete', data: { id } });
    },

    subscribe(callback) {
      subscribers.add(callback);
      const interval = setInterval(() => {
        callback({ type: 'poll', data: null });
      }, 3000);
      return () => {
        subscribers.delete(callback);
        clearInterval(interval);
      };
    },
  };
}

const ENTITY_NAMES = [
  'Customer', 'DriverLocation', 'DiagnosticCode', 'FuelLog', 'DeliveryRoute',
  'DeliveryStop', 'HOSLog', 'HOSDutyEvent', 'FuelStation', 'FuelCard', 'Inquiry', 'Incident', 'Inspection',
  'Invoice', 'Load', 'MaintenanceSchedule', 'Message', 'PartInventory',
  'PayrollRecord', 'PayrollRun', 'PurchaseOrder', 'ChartOfAccount', 'JournalEntry', 'PendingAccount', 'ScreeningRecord', 'ServiceTemplate',
  'DomainEmail', 'PaymentReminder', 'BarcodeScan', 'DashcamSession', 'DashcamFrame', 'DrivingSafetyEvent', 'LiveStreamSession', 'LiveStreamRecording', 'Subscription', 'UsageFeedback', 'PortalActivity', 'Vehicle', 'VehicleDocument', 'VehicleAccessory', 'DriverDocument', 'Vendor', 'TimeClockEntry', 'WorkOrder', 'User', 'Yard', 'YardPlacement',
  'JobPosting', 'JobApplication',
  'CustomerGeoZone',
];

const entities = {};
for (const name of ENTITY_NAMES) {
  entities[name] = createEntityApi(name);
}

const auth = {
  async me() {
    const token = getToken();
    if (!token) {
      const err = new Error('Not authenticated');
      err.status = 401;
      throw err;
    }
    return apiFetch('/auth/me');
  },

  async loginViaEmailPassword(email, password) {
    const result = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
    });
    setToken(result.access_token);
    return result;
  },

  /** GJ Rentals sandbox only — server uses generated/gitignored demo secret; client sends role only. */
  async sandboxEnter(role) {
    const result = await apiFetch('/auth/sandbox-enter', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    if (result.access_token) setToken(result.access_token);
    return result;
  },

  async register({ email, password }) {
    return apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  },

  async registerBroker(payload) {
    const result = await apiFetch('/auth/register-broker', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (result.access_token) setToken(result.access_token);
    return result;
  },

  async verifyOtp({ email, otpCode }) {
    const result = await apiFetch('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otpCode }),
    });
    if (result.access_token) setToken(result.access_token);
    return result;
  },

  async resendOtp(email) {
    return apiFetch('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  setToken(token) {
    setToken(token);
  },

  logout(redirectUrl) {
    setToken(null);
    if (redirectUrl && typeof redirectUrl === 'string' && redirectUrl.startsWith('/')) {
      window.location.href = redirectUrl;
    } else if (redirectUrl && typeof redirectUrl === 'string') {
      window.location.href = '/login';
    }
  },

  redirectToLogin(returnUrl) {
    const url = `/login${returnUrl ? `?return=${encodeURIComponent(returnUrl)}` : ''}`;
    window.location.href = url;
  },

  async changePassword({ currentPassword, newPassword }) {
    return apiFetch('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async resetPasswordRequest(email) {
    return apiFetch('/auth/reset-password-request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  /** FleetCo staff — detailed send result (uses portal login email when customerId is passed). */
  async sendPasswordReset(payload) {
    return apiFetch('/auth/send-password-reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async resetPassword({ resetToken, newPassword }) {
    return apiFetch('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ resetToken, newPassword }),
    });
  },

  async updateMe(data) {
    return apiFetch('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },
};

const functions = {
  async invoke(name, payload = {}) {
    return apiFetch(`/functions/${name}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

const integrations = {
  Core: {
    async UploadFile({ file }) {
      const doUpload = async () => {
        const form = new FormData();
        form.append('file', file);
        const token = getToken();
        const headers = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
        const res = await fetch(`${API_ROOT}/api/integrations/upload`, { method: 'POST', headers, body: form });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        return data;
      };

      if (isDriverOfflineEnabled()) {
        return maybeQueueUpload(file, doUpload);
      }
      return doUpload();
    },

    async InvokeLLM(params) {
      return apiFetch('/integrations/llm', {
        method: 'POST',
        body: JSON.stringify(params),
      });
    },
  },
};

const revan = {
  getBriefing(slot) {
    const params = slot ? `?slot=${encodeURIComponent(slot)}` : '';
    return apiFetch(`/revan/briefing${params}`);
  },
  sendBriefing(slot = 'morning') {
    return apiFetch('/revan/briefing/send', {
      method: 'POST',
      body: JSON.stringify({ slot }),
    });
  },
  getStatus() {
    return apiFetch('/revan/status');
  },
  callMe(slot = 'manual') {
    return apiFetch('/revan/call-me', {
      method: 'POST',
      body: JSON.stringify({ slot }),
    });
  },
  smsBrief(slot = 'manual') {
    return apiFetch('/revan/sms-brief', {
      method: 'POST',
      body: JSON.stringify({ slot }),
    });
  },
  chat(message, messages = []) {
    return apiFetch('/revan/chat', {
      method: 'POST',
      body: JSON.stringify({ message, messages }),
    });
  },
};

const agents = {
  async getStatus() {
    return apiFetch('/agents/status');
  },

  async createConversation({ agent_name, metadata }) {
    return apiFetch('/agents/conversations', {
      method: 'POST',
      body: JSON.stringify({ agent_name, metadata }),
    });
  },

  subscribeToConversation(_conversationId, callback) {
    return () => {};
  },

  async addMessage(conversation, { role, content }) {
    const updated = await apiFetch(`/agents/conversations/${conversation.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ role, content }),
    });
    return updated;
  },
};

const MARKETING_GUEST_KEY = 'fleetco_marketing_guest_id';

function getMarketingGuestId() {
  try {
    let id = localStorage.getItem(MARKETING_GUEST_KEY);
    if (!id) {
      id = `g_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
      localStorage.setItem(MARKETING_GUEST_KEY, id);
    }
    return id;
  } catch {
    return `g_${Date.now()}`;
  }
}

async function publicMarketingFetch(path, options = {}) {
  const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
  const url = `${API_ROOT}/api${path.startsWith('/') ? path : `/${path}`}`;
  const headers = {
    'Content-Type': 'application/json',
    'X-Marketing-Guest': getMarketingGuestId(),
    ...options.headers,
  };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || res.statusText || 'Request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

const marketingAi = {
  getStatus() {
    return publicMarketingFetch('/marketing-ai/status');
  },
  createConversation() {
    return publicMarketingFetch('/marketing-ai/conversations', { method: 'POST', body: '{}' });
  },
  addMessage(conversation, { role, content }) {
    return publicMarketingFetch(`/marketing-ai/conversations/${conversation.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ role, content }),
    });
  },
};

const billing = {
  getStatus() {
    return apiFetch('/billing/status');
  },
  createCheckoutSession(body) {
    return apiFetch('/billing/checkout-session', { method: 'POST', body: JSON.stringify(body) });
  },
  createPortalSession() {
    return apiFetch('/billing/portal-session', { method: 'POST', body: JSON.stringify({}) });
  },
  syncSession(sessionId) {
    return apiFetch('/billing/sync-session', { method: 'POST', body: JSON.stringify({ sessionId }) });
  },
  createBrokerCardSetup() {
    return apiFetch('/billing/broker-card-setup', { method: 'POST', body: JSON.stringify({}) });
  },
};

const payroll = {
  getBanking() {
    return apiFetch('/payroll/banking');
  },
  saveFunding(body) {
    return apiFetch('/payroll/funding-account', { method: 'POST', body: JSON.stringify(body) });
  },
  savePayeeBank(body) {
    return apiFetch('/payroll/payee-bank', { method: 'POST', body: JSON.stringify(body) });
  },
  disburse(body) {
    return apiFetch('/payroll/disburse', { method: 'POST', body: JSON.stringify(body) });
  },
  getTaxProfile({ user_id, tax_year }) {
    const params = new URLSearchParams({ user_id, tax_year: String(tax_year || new Date().getFullYear()) });
    return apiFetch(`/payroll/tax-profile?${params}`);
  },
  saveTaxProfile(body) {
    return apiFetch('/payroll/tax-profile', { method: 'POST', body: JSON.stringify(body) });
  },
  listTaxProfiles(tax_year) {
    const params = new URLSearchParams({ tax_year: String(tax_year || new Date().getFullYear()) });
    return apiFetch(`/payroll/tax-profiles?${params}`);
  },
};

const sltMarketing = {
  async getDashboard() {
    return apiFetch('/slt-marketing/dashboard');
  },
  async sendDailyReport(force = true) {
    return apiFetch('/slt-marketing/daily-report', {
      method: 'POST',
      body: JSON.stringify({ force }),
    });
  },
  runAutopilot() {
    return apiFetch('/slt-marketing/autopilot/run', { method: 'POST', body: JSON.stringify({}) });
  },
  emailPlatformGuide(to) {
    return apiFetch('/slt-marketing/platform-guide-email', {
      method: 'POST',
      body: JSON.stringify(to ? { to } : {}),
    });
  },
  getOutbox(status = 'pending', limit = 50) {
    const params = new URLSearchParams({ status, limit: String(limit) });
    return apiFetch(`/slt-marketing/outbox?${params}`);
  },
  markOutboxSent(id) {
    return apiFetch(`/slt-marketing/outbox/${encodeURIComponent(id)}/sent`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  dismissOutbox(id) {
    return apiFetch(`/slt-marketing/outbox/${encodeURIComponent(id)}/dismiss`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
  async downloadIcpProspectSpreadsheet() {
    const token = getToken();
    const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '') || '';
    const base = API_ROOT || '';
    const res = await fetch(`${base}/api/slt-marketing/target-companies/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Export failed');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'FleetCo-ICP-Prospect-Outreach.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  },
};

const sltBilling = {
  getDashboard() {
    return apiFetch('/slt-billing/dashboard');
  },
  getCustomerDetail(customerId) {
    return apiFetch(`/slt-billing/customer/${encodeURIComponent(customerId)}`);
  },
  openCustomerPortal(customerId) {
    return apiFetch(`/slt-billing/customer/${encodeURIComponent(customerId)}/portal-session`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },
};

async function publicFetch(path, options = {}) {
  const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
  const url = `${API_ROOT}/api${path.startsWith('/') ? path : `/${path}`}`;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || res.statusText || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const jobBoard = {
  getMeta() {
    return publicFetch('/public/jobs/meta');
  },
  listPublic(params = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.company) qs.set('company', params.company);
    const query = qs.toString();
    return publicFetch(`/public/jobs${query ? `?${query}` : ''}`);
  },
  getPublic(slug) {
    return publicFetch(`/public/jobs/${encodeURIComponent(slug)}`);
  },
  apply(slug, payload) {
    return publicFetch(`/public/jobs/${encodeURIComponent(slug)}/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getDashboard() {
    return apiFetch('/job-board/dashboard');
  },
  listPostings() {
    return apiFetch('/job-board/postings');
  },
  createPosting(data) {
    return apiFetch('/job-board/postings', { method: 'POST', body: JSON.stringify(data) });
  },
  updatePosting(id, data) {
    return apiFetch(`/job-board/postings/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
  },
  listApplications(jobPostingId) {
    const qs = jobPostingId ? `?job_posting_id=${encodeURIComponent(jobPostingId)}` : '';
    return apiFetch(`/job-board/applications${qs}`);
  },
  updateApplication(id, data) {
    return apiFetch(`/job-board/applications/${id}`, { method: 'PATCH', body: JSON.stringify(data) });
  },
  hireApplicant(id, data = {}) {
    return apiFetch(`/job-board/applications/${id}/hire`, { method: 'POST', body: JSON.stringify(data) });
  },
};

const workOrders = {
  addComment(workOrderId, commentText) {
    return apiFetch(`/work-orders/${encodeURIComponent(workOrderId)}/comments`, {
      method: 'POST',
      body: JSON.stringify({ comment_text: commentText }),
    });
  },
};

export const api = { auth, entities, functions, integrations, agents, revan, marketingAi, billing, payroll, sltMarketing, sltBilling, jobBoard, workOrders, reports: {
  listEntity(entityName, sort, limit) {
    const params = new URLSearchParams();
    if (sort) params.set('sort', sort);
    if (limit) params.set('limit', String(limit));
    const qs = params.toString();
    return apiFetch(`/entities/${entityName}${qs ? `?${qs}` : ''}`, { skipCustomerContext: true });
  },
}, admin: {
  async getDatastoreStats() {
    return apiFetch('/admin/datastore');
  },
  async exportFullBackup() {
    const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
    const token = getToken();
    const res = await fetch(`${API_ROOT}/api/admin/datastore/export`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Export failed');
    }
    return res.json();
  },
  async getCredentials() {
    return apiFetch('/admin/datastore/credentials');
  },
  async validateBackup(backup) {
    return apiFetch('/admin/datastore/validate', {
      method: 'POST',
      body: JSON.stringify({ backup }),
    });
  },
  async importBackup(backup) {
    return apiFetch('/admin/datastore/import', {
      method: 'POST',
      body: JSON.stringify({ confirm: true, backup }),
    });
  },
  async sendCustomerWelcomeEmail(payload) {
    return apiFetch('/customers/welcome-email', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
}, customerView: {
  async options() {
    return apiFetch('/customer-view/options', { skipCustomerContext: true });
  },
}, customerAnalytics: {
  async track(payload) {
    return apiFetch('/customer-analytics/track', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  async summary() {
    return apiFetch('/customer-analytics/summary');
  },
},
portal: {
  search(q) {
    const params = new URLSearchParams({ q: String(q || '').trim() });
    return apiFetch(`/portal/search?${params}`);
  },
},
accounting: {
  async emailPurchaseOrder(poId, { pdfBase64, recipientEmail } = {}) {
    return apiFetch(`/accounting/purchase-orders/${poId}/email`, {
      method: 'POST',
      body: JSON.stringify({ pdfBase64, recipientEmail }),
    });
  },
},
};

export { getToken, setToken };

/** Replay queued driver writes (used by OfflineSyncProvider). */
export async function syncDriverOfflineQueue() {
  const API_ROOT = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');
  const { processOfflineQueue } = await import('@/lib/offline/offlineSync');
  return processOfflineQueue(
    (path, opts) => apiFetch(path, { ...opts, skipOfflineQueue: true }),
    { getToken, apiRoot: API_ROOT }
  );
}
