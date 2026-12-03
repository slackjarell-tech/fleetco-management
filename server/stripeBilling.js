import Stripe from 'stripe';
import {
  createEntity,
  filterEntities,
  getEntity,
  listEntities,
  nowIso,
  updateEntity,
} from './db.js';
import { computeNextDueDate } from './billing.js';
import {
  subscriptionAmount as calcSubscriptionAmount,
  subscriptionAmountForCustomer,
  SUBSCRIPTION_PLANS,
  DEFAULT_SUBSCRIPTION_PLAN,
  unitCountFromCustomer,
  normalizeUnitCount,
  STARTER_UNIT_COUNT,
  PRICE_PER_UNIT_MONTHLY,
  YEARLY_DISCOUNT_PERCENT,
  yearlyTotal,
} from './roles.js';
import { isBrokerAccount } from './brokerAccounts.js';

let stripeClient = null;

export function getStripe() {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  if (!key) return null;
  if (!stripeClient) stripeClient = new Stripe(key);
  return stripeClient;
}

export function getStripeConfigStatus() {
  const configured = !!getStripe();
  return {
    configured,
    publishableKey: (process.env.STRIPE_PUBLISHABLE_KEY || process.env.VITE_STRIPE_PUBLISHABLE_KEY || '').trim() || null,
    webhookConfigured: !!(process.env.STRIPE_WEBHOOK_SECRET || '').trim(),
  };
}

/** Resolve Stripe Price ID — per-unit prices; quantity set at checkout. */
export function resolveStripePriceId(planName, billingTerm = 'monthly') {
  const term = billingTerm === 'yearly' ? 'yearly' : 'monthly';
  const perUnitEnv = `STRIPE_PRICE_PERUNIT_${term.toUpperCase()}`;
  const fromPerUnit = (process.env[perUnitEnv] || '').trim();
  if (fromPerUnit) return fromPerUnit;

  const plan = (planName || DEFAULT_SUBSCRIPTION_PLAN).replace(/\s+/g, '');
  const legacyEnv = `STRIPE_PRICE_${plan.toUpperCase()}_${term.toUpperCase()}`;
  const fromEnv = (process.env[legacyEnv] || '').trim();
  if (fromEnv) return fromEnv;

  const defaults = {
    'PerUnit-monthly': 'price_1TeONARdSUUW62RaxuR5Q5RA',
    'Starter-monthly': 'price_1TeONARdSUUW62RaxuR5Q5RA',
    'Growth-monthly': 'price_1TeONARdSUUW62RaCIqcHhVB',
  };
  const key = (plan === 'PerUnit' || plan === 'Per' || planName === 'Per Unit') ? `PerUnit-${term}` : `${plan}-${term}`;
  return defaults[key] || defaults[`PerUnit-${term}`] || defaults['Starter-monthly'] || null;
}

function appOrigin() {
  return (process.env.APP_ORIGIN || process.env.PUBLIC_APP_URL || 'https://fleetcomanagement.org').replace(/\/$/, '');
}

export async function ensureStripeCustomer(customerRecord) {
  const stripe = getStripe();
  if (!stripe || !customerRecord) return null;

  if (customerRecord.stripe_customer_id) {
    return customerRecord.stripe_customer_id;
  }

  const sc = await stripe.customers.create({
    email: customerRecord.email || undefined,
    name: customerRecord.company_name || customerRecord.contact_name,
    metadata: { fleetco_customer_id: customerRecord.id },
  });

  updateEntity('Customer', customerRecord.id, { stripe_customer_id: sc.id });
  return sc.id;
}

function perUnitStripeAmountCents(term = 'monthly') {
  if (term === 'yearly') {
    const perUnitYearly = yearlyTotal(PRICE_PER_UNIT_MONTHLY);
    return Math.round(perUnitYearly * 100);
  }
  return Math.round(PRICE_PER_UNIT_MONTHLY * 100);
}

function buildInlineUnitPrice(term = 'monthly') {
  const billingTerm = term === 'yearly' ? 'yearly' : 'monthly';
  return {
    currency: 'usd',
    unit_amount: perUnitStripeAmountCents(billingTerm),
    recurring: {
      interval: billingTerm === 'yearly' ? 'year' : 'month',
    },
    product_data: {
      name: 'FleetCo licensed fleet unit',
      metadata: {
        fleetco_price_per_unit_monthly: String(PRICE_PER_UNIT_MONTHLY),
        fleetco_starter_units: String(STARTER_UNIT_COUNT),
        fleetco_yearly_discount_percent: String(YEARLY_DISCOUNT_PERCENT),
      },
    },
  };
}

export function activateCustomerSubscription(customerId, {
  plan,
  term,
  stripeSubscriptionId,
  stripeCustomerId,
  amount,
  unitCount,
}) {
  const customer = getEntity('Customer', customerId);
  if (!customer) return null;
  if (isBrokerAccount(customer)) return customer;

  const ts = nowIso();
  const subscriptionPlan = plan || customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN;
  const subscriptionTerm = term || customer.subscription_term || 'monthly';
  const licensedUnits = normalizeUnitCount(
    unitCount ?? customer.fleet_size ?? STARTER_UNIT_COUNT,
  );
  const subscriptionAmountValue =
    amount ??
    calcSubscriptionAmount(subscriptionPlan, subscriptionTerm, licensedUnits) ??
    subscriptionAmountForCustomer(
      { ...customer, fleet_size: licensedUnits, subscription_plan: subscriptionPlan, subscription_term: subscriptionTerm },
      subscriptionTerm,
    ) ??
    customer.subscription_amount ??
    SUBSCRIPTION_PLANS[subscriptionPlan]?.perUnitMonthly;

  const nextDue = computeNextDueDate(ts, subscriptionTerm);
  const nextFleetSize = Math.max(unitCountFromCustomer(customer), licensedUnits);

  const updated = updateEntity('Customer', customerId, {
    fleet_size: nextFleetSize,
    subscription_plan: subscriptionPlan,
    subscription_term: subscriptionTerm,
    subscription_amount: typeof subscriptionAmountValue === 'number' ? subscriptionAmountValue : customer.subscription_amount,
    subscription_status: 'active',
    payment_status: 'current',
    system_paused: false,
    paused_at: '',
    paused_by: '',
    pause_reason: '',
    payment_collected_at: ts,
    last_payment_at: ts,
    next_payment_due_at: nextDue,
    stripe_customer_id: stripeCustomerId || customer.stripe_customer_id || '',
    stripe_subscription_id: stripeSubscriptionId || customer.stripe_subscription_id || '',
  });

  createEntity('Subscription', {
    customer_id: customerId,
    plan: subscriptionPlan,
    term: subscriptionTerm,
    amount: subscriptionAmountValue,
    unit_count: nextFleetSize,
    status: 'active',
    started_at: ts,
    collected_by: 'stripe',
    type: 'stripe_checkout',
  });

  return updated;
}

function findCustomerIdFromMetadata(meta = {}) {
  if (meta.customer_id) return meta.customer_id;
  if (meta.fleetco_customer_id) return meta.fleetco_customer_id;
  return '';
}

async function resolveCustomerFromStripeObject(obj) {
  const meta = obj.metadata || {};
  let customerId = findCustomerIdFromMetadata(meta);
  if (customerId) return getEntity('Customer', customerId);

  const stripeCustomerId = typeof obj.customer === 'string' ? obj.customer : obj.customer?.id;
  if (stripeCustomerId) {
    const match = listEntities('Customer').find((c) => c.stripe_customer_id === stripeCustomerId);
    if (match) return match;
  }

  const email = obj.customer_email || obj.customer_details?.email || meta.email;
  if (email) {
    const byEmail = filterEntities('Customer', { email: email.trim().toLowerCase() }, null, 1)[0];
    if (byEmail) return byEmail;
  }

  return null;
}

export async function createStripeCheckoutSession({
  planName,
  billingTerm = 'monthly',
  priceId,
  user,
  customerId,
  email,
  loadBoardFeeAcknowledged,
  unitCount,
  fleetSize,
}) {
  const stripe = getStripe();
  if (!stripe) return null;

  const term = billingTerm === 'yearly' ? 'yearly' : 'monthly';
  const plan = planName || DEFAULT_SUBSCRIPTION_PLAN;
  // Optional override: set STRIPE_PRICE_PERUNIT_* (or pass priceId) only when that Stripe Price is $50/unit.
  const forceEnvPrice = String(process.env.STRIPE_FORCE_ENV_UNIT_PRICE || '').toLowerCase() === 'true';
  const price = priceId || resolveStripePriceId(plan, term);
  const useEnvPrice = forceEnvPrice && !!price;

  const origin = appOrigin();
  let stripeCustomerId = null;
  let fleetCustomerId = customerId || user?.customer_id || '';
  let units = normalizeUnitCount(unitCount || fleetSize || STARTER_UNIT_COUNT);

  if (fleetCustomerId) {
    const record = getEntity('Customer', fleetCustomerId);
    if (record) {
      stripeCustomerId = await ensureStripeCustomer(record);
      if (!unitCount && !fleetSize) units = unitCountFromCustomer(record);
    }
  }

  // Default: bill exactly PRICE_PER_UNIT_MONTHLY ($50) from code so checkout matches product pricing.
  const lineItem = useEnvPrice
    ? { price, quantity: units }
    : { price_data: buildInlineUnitPrice(term), quantity: units };

  const sessionParams = {
    mode: 'subscription',
    line_items: [lineItem],
    success_url: `${origin}/portal/billing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/portal/billing?checkout=cancelled`,
    allow_promotion_codes: true,
    billing_address_collection: 'auto',
    metadata: {
      customer_id: fleetCustomerId,
      plan_name: plan,
      billing_term: term,
      unit_count: String(units),
      user_id: user?.id || '',
      load_board_fee_acknowledged: loadBoardFeeAcknowledged ? 'true' : '',
    },
    subscription_data: {
      metadata: {
        customer_id: fleetCustomerId,
        plan_name: plan,
        billing_term: term,
        unit_count: String(units),
        load_board_fee_acknowledged: loadBoardFeeAcknowledged ? 'true' : '',
      },
    },
  };

  if (stripeCustomerId) {
    sessionParams.customer = stripeCustomerId;
  } else {
    sessionParams.customer_email = (email || user?.email || '').trim() || undefined;
  }

  const session = await stripe.checkout.sessions.create(sessionParams);
  return { url: session.url, sessionId: session.id, provider: 'stripe' };
}

export async function createStripePortalSession(user) {
  const stripe = getStripe();
  if (!stripe) throw new Error('Stripe is not configured on the server (STRIPE_SECRET_KEY)');

  if (!user?.customer_id) {
    throw new Error('Only customer portal accounts can manage subscription billing');
  }

  const customer = getEntity('Customer', user.customer_id);
  if (!customer) throw new Error('Customer organization not found');

  const stripeCustomerId = await ensureStripeCustomer(customer);
  const portal = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: `${appOrigin()}/portal/billing`,
  });

  return { url: portal.url, provider: 'stripe' };
}

/** SLT support — open Stripe Customer Portal for a FleetCo customer record */
export async function createStripePortalSessionForCustomerId(fleetCoCustomerId, options = {}) {
  const stripe = getStripe();
  if (!stripe) throw new Error('Stripe is not configured on the server (STRIPE_SECRET_KEY)');

  const customer = getEntity('Customer', fleetCoCustomerId);
  if (!customer) throw new Error('Customer not found');

  const stripeCustomerId = await ensureStripeCustomer(customer);
  const returnUrl = options.returnUrl || `${appOrigin()}/portal/slt-billing`;
  const portal = await stripe.billingPortal.sessions.create({
    customer: stripeCustomerId,
    return_url: returnUrl,
  });

  return { url: portal.url, provider: 'stripe' };
}

export function stripeDashboardPathPrefix() {
  const key = (process.env.STRIPE_SECRET_KEY || '').trim();
  return key.startsWith('sk_live') ? '' : '/test';
}

export function stripeDashboardUrls() {
  const base = 'https://dashboard.stripe.com';
  const prefix = stripeDashboardPathPrefix();
  return {
    home: `${base}${prefix}`,
    payments: `${base}${prefix}/payments`,
    subscriptions: `${base}${prefix}/subscriptions`,
    customers: `${base}${prefix}/customers`,
    balance: `${base}${prefix}/balance/overview`,
    payouts: `${base}${prefix}/payouts`,
  };
}

export function stripeResourceUrl(kind, stripeId) {
  if (!stripeId) return null;
  const base = 'https://dashboard.stripe.com';
  const prefix = stripeDashboardPathPrefix();
  const paths = {
    customer: `/customers/${stripeId}`,
    subscription: `/subscriptions/${stripeId}`,
    payment: `/payments/${stripeId}`,
  };
  const path = paths[kind];
  if (!path) return null;
  return `${base}${prefix}${path}`;
}

export async function fetchStripePaymentsForCustomer(customerRecord, { limit = 12 } = {}) {
  const stripe = getStripe();
  if (!stripe || !customerRecord?.stripe_customer_id) {
    return { invoices: [], charges: [], subscription: null };
  }

  const customerId = customerRecord.stripe_customer_id;
  const [invoices, charges] = await Promise.all([
    stripe.invoices.list({ customer: customerId, limit }),
    stripe.charges.list({ customer: customerId, limit }),
  ]);

  let subscription = null;
  if (customerRecord.stripe_subscription_id) {
    try {
      subscription = await stripe.subscriptions.retrieve(customerRecord.stripe_subscription_id);
    } catch {
      subscription = null;
    }
  }

  return {
    invoices: invoices.data.map((inv) => ({
      id: inv.id,
      number: inv.number,
      status: inv.status,
      amount_paid: inv.amount_paid,
      currency: inv.currency,
      created: inv.created ? new Date(inv.created * 1000).toISOString() : null,
      hosted_invoice_url: inv.hosted_invoice_url,
      invoice_pdf: inv.invoice_pdf,
    })),
    charges: charges.data.map((ch) => ({
      id: ch.id,
      amount: ch.amount,
      currency: ch.currency,
      status: ch.status,
      paid: ch.paid,
      created: ch.created ? new Date(ch.created * 1000).toISOString() : null,
      receipt_url: ch.receipt_url,
    })),
    subscription: subscription
      ? {
          id: subscription.id,
          status: subscription.status,
          current_period_end: subscription.current_period_end
            ? new Date(subscription.current_period_end * 1000).toISOString()
            : null,
          cancel_at_period_end: subscription.cancel_at_period_end,
        }
      : null,
  };
}

export async function getCustomerBillingOverview(user) {
  if (!user?.customer_id) {
    throw new Error('Customer account required');
  }
  const customer = getEntity('Customer', user.customer_id);
  if (!customer) throw new Error('Customer not found');

  const { getVehicleUnitUsage } = await import('./vehicleUnitLimits.js');
  const stripe = getStripeConfigStatus();
  return {
    success: true,
    customer: {
      company_name: customer.company_name,
      subscription_plan: customer.subscription_plan,
      subscription_term: customer.subscription_term,
      subscription_amount: customer.subscription_amount,
      subscription_status: customer.subscription_status,
      payment_status: customer.payment_status,
      system_paused: customer.system_paused,
      next_payment_due_at: customer.next_payment_due_at,
      last_payment_at: customer.last_payment_at,
      stripe_customer_id: customer.stripe_customer_id ? 'connected' : null,
      stripe_subscription_id: customer.stripe_subscription_id ? 'active' : null,
      is_broker_account: isBrokerAccount(customer),
      billing_model: customer.billing_model || null,
      fleet_size: customer.fleet_size,
    },
    vehicle_units: getVehicleUnitUsage(customer.id),
    stripe,
  };
}

export async function syncCheckoutSession(sessionId, user) {
  const stripe = getStripe();
  if (!stripe || !sessionId) return { success: false, skipped: true };

  const session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription', 'setup_intent'] });

  if (session.mode === 'setup' && session.metadata?.setup_type === 'broker_load_board') {
    const { syncBrokerCardFromSetupSession } = await import('./stripeCarrierPayouts.js');
    return syncBrokerCardFromSetupSession(session);
  }

  if (session.payment_status !== 'paid' && session.status !== 'complete') {
    return { success: false, error: 'Checkout not completed yet' };
  }

  let customer = await resolveCustomerFromStripeObject(session);
  if (!customer && user?.customer_id) {
    customer = getEntity('Customer', user.customer_id);
  }

  if (!customer) {
    return { success: false, error: 'No customer record linked to this payment yet. Contact FleetCo support with your receipt email.' };
  }

  const plan = session.metadata?.plan_name || customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN;
  const term = session.metadata?.billing_term || customer.subscription_term || 'monthly';
  const units = normalizeUnitCount(session.metadata?.unit_count || unitCountFromCustomer(customer));
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;

  activateCustomerSubscription(customer.id, {
    plan,
    term,
    stripeSubscriptionId: subId,
    stripeCustomerId: typeof session.customer === 'string' ? session.customer : session.customer?.id,
    amount: calcSubscriptionAmount(plan, term, units),
    unitCount: units,
  });

  if (session.metadata?.load_board_fee_acknowledged === 'true') {
    const { recordLoadBoardFeeAcknowledgmentOnCustomer } = await import('./loadBoardFeeAcknowledgment.js');
    recordLoadBoardFeeAcknowledgmentOnCustomer(customer.id, { source: 'stripe_checkout' });
  }

  return { success: true, customerId: customer.id };
}

export async function handleStripeWebhook(rawBody, signature) {
  const stripe = getStripe();
  const secret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!stripe || !secret) {
    throw new Error('Stripe webhook not configured');
  }

  const event = stripe.webhooks.constructEvent(rawBody, signature, secret);

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;

    const { handleCarrierPayoutStripeEvent } = await import('./stripeCarrierPayouts.js');
    const payoutHandled = await handleCarrierPayoutStripeEvent(event);
    if (payoutHandled.handled && session.mode === 'setup') {
      return { received: true, type: event.type, payout: payoutHandled };
    }
    if (payoutHandled.handled && session.metadata?.fee_type === 'load_platform_fee') {
      return { received: true, type: event.type, payout: payoutHandled };
    }

    const customer = await resolveCustomerFromStripeObject(session);
    if (customer) {
      const plan = session.metadata?.plan_name || customer.subscription_plan;
      const term = session.metadata?.billing_term || customer.subscription_term;
      const units = normalizeUnitCount(session.metadata?.unit_count || unitCountFromCustomer(customer));
      activateCustomerSubscription(customer.id, {
        plan,
        term,
        stripeSubscriptionId: session.subscription,
        stripeCustomerId: session.customer,
        amount: calcSubscriptionAmount(plan, term, units),
        unitCount: units,
      });
      if (session.metadata?.load_board_fee_acknowledged === 'true') {
        const { recordLoadBoardFeeAcknowledgmentOnCustomer } = await import('./loadBoardFeeAcknowledgment.js');
        recordLoadBoardFeeAcknowledgmentOnCustomer(customer.id, { source: 'stripe_webhook' });
      }
    }
  }

  if (event.type === 'customer.subscription.updated') {
    const sub = event.data.object;
    const customer = await resolveCustomerFromStripeObject(sub);
    if (customer) {
      const qty = Number(sub.items?.data?.[0]?.quantity);
      const units = normalizeUnitCount(qty || sub.metadata?.unit_count || unitCountFromCustomer(customer));
      const term = sub.metadata?.billing_term || customer.subscription_term || 'monthly';
      const plan = sub.metadata?.plan_name || customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN;
      updateEntity('Customer', customer.id, {
        fleet_size: Math.max(unitCountFromCustomer(customer), units),
        subscription_amount: calcSubscriptionAmount(plan, term, units),
        subscription_status: sub.status === 'active' ? 'active' : customer.subscription_status,
        stripe_subscription_id: sub.id || customer.stripe_subscription_id,
      });
    }
  }

  if (event.type === 'invoice.paid') {
    const invoice = event.data.object;
    const customer = await resolveCustomerFromStripeObject(invoice);
    if (customer) {
      const ts = nowIso();
      const term = customer.subscription_term || 'monthly';
      updateEntity('Customer', customer.id, {
        last_payment_at: ts,
        payment_collected_at: ts,
        next_payment_due_at: computeNextDueDate(ts, term),
        subscription_status: 'active',
        payment_status: 'current',
        system_paused: false,
      });
      createEntity('Subscription', {
        customer_id: customer.id,
        plan: customer.subscription_plan,
        term,
        amount: customer.subscription_amount,
        status: 'active',
        started_at: ts,
        collected_by: 'stripe_invoice',
        type: 'renewal',
      });
    }
  }

  if (event.type === 'customer.subscription.deleted') {
    const sub = event.data.object;
    const customer = await resolveCustomerFromStripeObject(sub);
    if (customer) {
      updateEntity('Customer', customer.id, {
        subscription_status: 'cancelled',
        payment_status: 'cancelled',
      });
    }
  }

  if (event.type === 'payment_intent.succeeded' || event.type === 'payment_intent.payment_failed') {
    const { handleCarrierPayoutStripeEvent } = await import('./stripeCarrierPayouts.js');
    const payoutHandled = await handleCarrierPayoutStripeEvent(event);
    if (payoutHandled.handled) {
      return { received: true, type: event.type, payout: payoutHandled };
    }
  }

  return { received: true, type: event.type };
}

/**
 * Increase licensed fleet units for a paying customer.
 * Updates Stripe subscription quantity when a subscription already exists;
 * otherwise starts Checkout for the target unit count.
 */
export async function upgradeCustomerLicensedUnits(body, user) {
  if (!user?.customer_id) {
    throw Object.assign(new Error('Customer account required'), { status: 403 });
  }

  const customer = getEntity('Customer', user.customer_id);
  if (!customer) throw Object.assign(new Error('Customer not found'), { status: 404 });
  if (isBrokerAccount(customer)) {
    throw Object.assign(new Error('Broker accounts do not use per-unit fleet licensing'), { status: 400 });
  }

  const currentUnits = unitCountFromCustomer(customer);
  const desiredUnits = normalizeUnitCount(body.unitCount || body.units || body.fleet_size);
  if (desiredUnits <= currentUnits) {
    throw Object.assign(
      new Error(`Choose more than your current ${currentUnits} licensed units to upgrade.`),
      { status: 400 },
    );
  }

  const billingTerm = body.billingTerm === 'yearly'
    ? 'yearly'
    : (customer.subscription_term === 'yearly' ? 'yearly' : 'monthly');
  const stripe = getStripe();

  if (stripe && customer.stripe_subscription_id) {
    const sub = await stripe.subscriptions.retrieve(customer.stripe_subscription_id);
    const item = sub.items?.data?.[0];
    if (!item?.id) {
      throw new Error('Stripe subscription has no billable item to update');
    }
    await stripe.subscriptions.update(customer.stripe_subscription_id, {
      items: [{ id: item.id, quantity: desiredUnits }],
      proration_behavior: 'create_prorations',
      metadata: {
        ...(sub.metadata || {}),
        customer_id: customer.id,
        unit_count: String(desiredUnits),
        plan_name: customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN,
        billing_term: billingTerm,
      },
    });

    const amount = calcSubscriptionAmount(
      customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN,
      billingTerm,
      desiredUnits,
    );
    updateEntity('Customer', customer.id, {
      fleet_size: desiredUnits,
      subscription_amount: amount,
      subscription_term: billingTerm,
      subscription_status: 'active',
      payment_status: 'current',
      system_paused: false,
    });

    createEntity('Subscription', {
      customer_id: customer.id,
      plan: customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN,
      term: billingTerm,
      amount,
      unit_count: desiredUnits,
      status: 'active',
      started_at: nowIso(),
      collected_by: 'stripe',
      type: 'unit_upgrade',
    });

    return {
      success: true,
      upgraded: true,
      unitCount: desiredUnits,
      amount,
      message: `Licensed units increased to ${desiredUnits}. Stripe will prorate the difference.`,
    };
  }

  return createCheckoutWithFallback({
    ...body,
    planName: customer.subscription_plan || DEFAULT_SUBSCRIPTION_PLAN,
    billingTerm,
    unitCount: desiredUnits,
    load_board_fee_acknowledged: true,
  }, user);
}

export async function createCheckoutWithFallback(body, user) {
  const planName = body.planName || body.plan || DEFAULT_SUBSCRIPTION_PLAN;
  const billingTerm = body.billingTerm === 'yearly' ? 'yearly' : 'monthly';
  const unitCount = normalizeUnitCount(body.unitCount || body.fleet_size || body.units || STARTER_UNIT_COUNT);

  const { requireLoadBoardFeeAcknowledgment } = await import('./loadBoardFeeAcknowledgment.js');
  requireLoadBoardFeeAcknowledgment(body);

  // Never let a portal tenant bind Stripe checkout to another org.
  const { isInternalRole } = await import('./entityScope.js');
  const staff = isInternalRole(user?.role) || user?.role === 'owner';
  let customerId = user?.customer_id || null;
  if (staff && body.customerId) {
    customerId = body.customerId;
  } else if (!staff && body.customerId && body.customerId !== user?.customer_id) {
    throw Object.assign(new Error('Forbidden customer for checkout'), { status: 403 });
  }

  try {
    const stripeResult = await createStripeCheckoutSession({
      planName,
      billingTerm,
      priceId: body.priceId,
      user,
      customerId,
      email: staff ? body.email : (user?.email || body.email),
      loadBoardFeeAcknowledged: !!body.load_board_fee_acknowledged,
      unitCount,
      fleetSize: body.fleet_size,
    });
    if (stripeResult?.url) {
      return { ...stripeResult, message: 'Redirecting to secure Stripe checkout' };
    }
  } catch (err) {
    if (getStripe()) throw err;
  }

  const origin = appOrigin();
  return {
    url: `${origin}/register?plan=${encodeURIComponent(planName)}&term=${billingTerm}`,
    message: 'Stripe not configured — complete registration; FleetCo will activate billing manually',
    provider: 'register_fallback',
  };
}

export async function createBrokerCardSetupSession(user) {
  if (!user?.customer_id || user.role !== 'freight_broker') {
    throw new Error('Freight broker account required');
  }
  const stripe = getStripe();
  if (!stripe) throw new Error('Stripe is not configured on the server');

  const customer = getEntity('Customer', user.customer_id);
  if (!customer) throw new Error('Customer not found');

  const stripeCustomerId = await ensureStripeCustomer(customer);
  const origin = appOrigin();

  const session = await stripe.checkout.sessions.create({
    mode: 'setup',
    customer: stripeCustomerId,
    payment_method_types: ['card'],
    success_url: `${origin}/portal/billing?card=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/portal/billing?card=cancel`,
    metadata: {
      customer_id: customer.id,
      setup_type: 'broker_load_board',
    },
  });

  updateEntity('Customer', customer.id, {
    broker_card_setup_session_id: session.id,
  });

  return { success: true, url: session.url, sessionId: session.id };
}
