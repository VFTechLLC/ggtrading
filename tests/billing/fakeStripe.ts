/* An in-memory stand-in for the Stripe API calls the Edge Functions make, shaped like API version 2025-03-31.basil
   (the version the functions pin): the billing period lives on the subscription item, invoice lines carry the
   proration flag under parent.subscription_item_details, and unknown request parameters are refused the way Stripe
   refuses them. It also keeps a clock, so renewals, scheduled changes and period-end cancellations can be played.
   It models only what these flows use; it is a test double, not Stripe. */

import catalog from "../../shared/catalog.json";

type Obj = Record<string, any>;
const MONTH = 30 * 24 * 3600;

export const stripeState = {
  now: 0,
  customers: new Map<string, Obj>(),
  subs: new Map<string, Obj>(),
  schedules: new Map<string, Obj>(),
  invoices: new Map<string, Obj>(),
  sessions: new Map<string, Obj>(),
  events: [] as Obj[],
  calls: [] as { method: string; path: string; params: Obj; status: number; error?: string; replayed?: boolean }[],
  declineNext: false,
  seq: 0,
};

const prices = new Map<string, Obj>();
const idempotent = new Map<string, { raw: string; status: number; body: string; at: number }>();
export function resetStripe(now: number) {
  Object.assign(stripeState, { now, declineNext: false, seq: 0 });
  for (const m of [stripeState.customers, stripeState.subs, stripeState.schedules, stripeState.invoices, stripeState.sessions]) m.clear();
  stripeState.events.length = 0;
  stripeState.calls.length = 0;
  prices.clear();
  idempotent.clear();
  for (const p of (catalog as Obj).plans.filter((x: Obj) => x.lookup_key)) {
    prices.set(`price_${p.id}`, { id: `price_${p.id}`, lookup_key: p.lookup_key, unit_amount: p.amount, currency: "usd", recurring: { interval: p.interval }, active: true });
  }
}
const id = (prefix: string) => `${prefix}_${(++stripeState.seq).toString().padStart(4, "0")}Sim`;
const emit = (type: string, object: Obj) => stripeState.events.push({ id: id("evt"), type, created: stripeState.now, data: { object: structuredClone(object) } });

class StripeError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
const unknown = (name: string) => new StripeError(400, "parameter_unknown", `Received unknown parameter: ${name}`);
function only(params: Obj, allowed: string[]) {
  for (const k of Object.keys(params)) if (!allowed.includes(k)) throw unknown(k);
}

/** a[b][0][c]=1 → {a: {b: [{c: "1"}]}} */
function parse(search: URLSearchParams): Obj {
  const out: Obj = {};
  for (const [key, value] of search) {
    const path = key.replace(/\]/g, "").split("[");
    let node = out;
    path.forEach((part, i) => {
      if (i === path.length - 1) node[part] = value;
      else node = node[part] ??= /^\d+$/.test(path[i + 1]) ? [] : {};
    });
  }
  return out;
}

const subView = (s: Obj) => structuredClone(s);
function makeInvoice(sub: Obj, lines: Obj[], reason: string) {
  const subtotal = lines.reduce((n, l) => n + l.amount, 0);
  const inv: Obj = {
    id: id("in"), object: "invoice", status: "paid", customer: sub.customer, currency: "usd", number: `GG-${stripeState.seq}`,
    billing_reason: reason, subtotal, total: subtotal, amount_paid: Math.max(0, subtotal), total_taxes: [], created: stripeState.now,
    lines: { data: lines }, metadata: {}, payments: { data: [] }, hosted_invoice_url: "https://invoice.stripe.test/x", invoice_pdf: null,
    parent: { type: "subscription_details", subscription_details: { subscription: sub.id, metadata: { ...sub.metadata } } },
    status_transitions: { paid_at: stripeState.now },
  };
  stripeState.invoices.set(inv.id, inv);
  emit("invoice.paid", inv);
  return inv;
}
const line = (amount: number, proration: boolean, start: number, end: number, description: string): Obj => ({
  amount, description, period: { start, end }, parent: { type: "subscription_item_details", subscription_item_details: { proration } },
});

/** The proration lines for moving `sub` to `price` today with the billing date reset to today. */
function upgradeLines(sub: Obj, price: Obj): Obj[] {
  const item = sub.items.data[0];
  const unused = Math.max(0, item.current_period_end - stripeState.now) / (item.current_period_end - item.current_period_start);
  return [
    line(-Math.round(item.price.unit_amount * unused), true, stripeState.now, item.current_period_end, "Unused time"),
    line(price.unit_amount, false, stripeState.now, stripeState.now + MONTH, "1 month"),
  ];
}

function route(method: string, path: string, p: Obj): Obj {
  const seg = path.split("/");
  if (path === "prices" && method === "GET") {
    const keys: string[] = p.lookup_keys ?? [];
    return { data: [...prices.values()].filter((x) => keys.includes(x.lookup_key) && x.active) };
  }
  if (path === "customers" && method === "POST") {
    const c = { id: id("cus"), email: p.email, name: p.name ?? null, metadata: p.metadata ?? {} };
    stripeState.customers.set(c.id, c);
    return c;
  }
  if (path === "checkout/sessions" && method === "POST") {
    only(p, ["customer", "client_reference_id", "line_items", "success_url", "cancel_url", "billing_address_collection", "customer_update", "metadata", "allow_promotion_codes", "mode", "subscription_data", "invoice_creation"]);
    const s = { id: id("cs"), url: `https://checkout.stripe.test/${stripeState.seq}`, ...p };
    stripeState.sessions.set(s.id, s);
    return s;
  }
  if (path === "billing_portal/sessions") return { url: "https://billing.stripe.test/session" };
  if (path === "events") return { data: [] };
  if (path === "subscriptions" && method === "GET") {
    return { data: [...stripeState.subs.values()].filter((s) => s.customer === p.customer).map(subView) };
  }
  if (seg[0] === "subscriptions" && seg[1]) {
    const sub = stripeState.subs.get(seg[1]);
    if (!sub) throw new StripeError(404, "resource_missing", `No such subscription: ${seg[1]}`);
    if (method === "GET") return subView(sub);
    only(p, ["items", "proration_behavior", "billing_cycle_anchor", "payment_behavior", "cancel_at_period_end", "metadata"]);
    if (sub.status === "canceled") throw new StripeError(400, "resource_missing", "A canceled subscription can only update its cancellation_details and metadata.");
    if (p.cancel_at_period_end !== undefined && sub.schedule) {
      throw new StripeError(400, "invalid_request_error", `The subscription is managed by the subscription schedule \`${sub.schedule}\`, and updating any cancelation behavior directly is not allowed. Please update the schedule instead.`);
    }
    if (p.items) {
      const price = prices.get(p.items[0].price);
      if (!price) throw new StripeError(400, "resource_missing", `No such price: ${p.items[0].price}`);
      if (stripeState.declineNext) {
        stripeState.declineNext = false;
        throw new StripeError(402, "card_declined", "Your card was declined.");
      }
      const lines = upgradeLines(sub, price);
      const item = sub.items.data[0];
      item.price = price;
      if (p.billing_cycle_anchor === "now") Object.assign(item, { current_period_start: stripeState.now, current_period_end: stripeState.now + MONTH });
      makeInvoice(sub, p.proration_behavior === "always_invoice" ? lines : [], "subscription_update");
    }
    if (p.cancel_at_period_end !== undefined) sub.cancel_at_period_end = p.cancel_at_period_end === "true";
    if (p.metadata) for (const [k, v] of Object.entries(p.metadata)) v === "" ? delete sub.metadata[k] : (sub.metadata[k] = v);
    emit("customer.subscription.updated", sub);
    return subView(sub);
  }
  if (path === "subscription_schedules" && method === "POST") {
    only(p, ["from_subscription"]);
    const sub = stripeState.subs.get(p.from_subscription);
    if (!sub) throw new StripeError(404, "resource_missing", "No such subscription");
    if (sub.schedule) throw new StripeError(400, "invalid_request_error", "You cannot migrate a subscription that is already attached to a schedule.");
    const item = sub.items.data[0];
    const sched: Obj = {
      id: id("sub_sched"), object: "subscription_schedule", status: "active", subscription: sub.id, end_behavior: "release", metadata: {},
      phases: [{ start_date: item.current_period_start, end_date: item.current_period_end, items: [{ price: item.price.id, quantity: 1 }] }],
    };
    stripeState.schedules.set(sched.id, sched);
    sub.schedule = sched.id;
    emit("subscription_schedule.created", sched);
    emit("customer.subscription.updated", sub);
    return structuredClone(sched);
  }
  if (seg[0] === "subscription_schedules" && seg[1]) {
    const sched = stripeState.schedules.get(seg[1]);
    if (!sched) throw new StripeError(404, "resource_missing", "No such schedule");
    if (method === "GET") return structuredClone(sched);
    const sub = stripeState.subs.get(sched.subscription)!;
    if (seg[2] === "release") {
      if (sched.status !== "active") throw new StripeError(400, "invalid_request_error", "You cannot release a subscription schedule that is not active or not started.");
      sched.status = "released";
      sub.schedule = null;
      emit("subscription_schedule.released", sched);
      emit("customer.subscription.updated", sub);
      return structuredClone(sched);
    }
    only(p, ["end_behavior", "phases", "metadata"]);
    if (p.phases) {
      if (Number(p.phases[0].start_date) !== sched.phases[0].start_date) throw new StripeError(400, "invalid_request_error", "You can not modify the start date of the current phase.");
      sched.phases = p.phases.map((ph: Obj) => ({
        start_date: ph.start_date !== undefined ? Number(ph.start_date) : undefined,
        end_date: ph.end_date !== undefined ? Number(ph.end_date) : undefined,
        items: ph.items.map((i: Obj) => ({ price: i.price, quantity: 1 })),
      }));
      for (const ph of sched.phases) if (!prices.get(ph.items[0].price)) throw new StripeError(400, "resource_missing", "No such price");
    }
    if (p.end_behavior) sched.end_behavior = p.end_behavior;
    if (p.metadata) Object.assign(sched.metadata, p.metadata);
    emit("subscription_schedule.updated", sched);
    return structuredClone(sched);
  }
  if (path === "invoices/create_preview" && method === "POST") {
    only(p, ["automatic_tax", "currency", "customer", "customer_account", "customer_details", "discounts", "invoice_items", "issuer", "on_behalf_of", "preview_mode", "schedule", "schedule_details", "subscription", "subscription_details"]);
    const d = p.subscription_details ?? {};
    only(d, ["billing_cycle_anchor", "billing_mode", "cancel_at", "cancel_at_period_end", "cancel_now", "default_tax_rates", "items", "proration_behavior", "proration_date", "resume_at", "start_date", "trial_end"]);
    const sub = stripeState.subs.get(p.subscription);
    if (!sub) throw new StripeError(404, "resource_missing", "No such subscription");
    const price = prices.get(d.items?.[0]?.price);
    if (!price) throw new StripeError(400, "resource_missing", "No such price");
    const lines = upgradeLines(sub, price);
    const subtotal = lines.reduce((n, l) => n + l.amount, 0);
    return { id: "upcoming_in_Sim", object: "invoice", status: "draft", subtotal, total: subtotal, total_taxes: [], lines: { data: lines } };
  }
  if (seg[0] === "invoices" && seg[1] && method === "GET") {
    const inv = stripeState.invoices.get(seg[1]);
    if (!inv) throw new StripeError(404, "resource_missing", "No such invoice");
    return structuredClone(inv);
  }
  throw new StripeError(404, "unknown_route", `fake Stripe has no ${method} ${path}`);
}

/** The fetch() the functions call for api.stripe.com. */
export async function stripeFetch(input: URL | string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input));
  const method = init.method ?? "GET";
  const path = url.pathname.replace(/^\/v1\//, "");
  const raw = method === "GET" ? url.search : String(init.body ?? "");
  const params = parse(method === "GET" ? url.searchParams : new URLSearchParams(raw));
  // Idempotency as Stripe documents it for API v1: the first result for a key is saved for 24 hours once the endpoint
  // has started running (a declined card included, a validation error not), a repeat returns that saved result
  // without doing anything, and the same key with other parameters is an error.
  const key = method === "POST" ? new Headers(init.headers).get("Idempotency-Key") : null;
  const saved = key ? idempotent.get(key) : undefined;
  if (key && saved && stripeState.now - saved.at < 24 * 3600) {
    if (saved.raw !== `${path}?${raw}`) {
      const message = "Keys for idempotent requests can only be used with the same parameters they were first used with.";
      stripeState.calls.push({ method, path, params, status: 400, error: `idempotency_error: ${message}` });
      return new Response(JSON.stringify({ error: { type: "idempotency_error", message } }), { status: 400 });
    }
    stripeState.calls.push({ method, path, params, status: saved.status, replayed: true, ...(saved.status >= 400 ? { error: "replayed saved error" } : {}) });
    return new Response(saved.body, { status: saved.status });
  }
  const save = (status: number, body: string) => {
    if (key) idempotent.set(key, { raw: `${path}?${raw}`, status, body, at: stripeState.now });
  };
  try {
    const body = JSON.stringify(route(method, path, params));
    stripeState.calls.push({ method, path, params, status: 200 });
    save(200, body);
    return new Response(body, { status: 200 });
  } catch (err) {
    if (!(err instanceof StripeError)) throw err;
    stripeState.calls.push({ method, path, params, status: err.status, error: `${err.code}: ${err.message}` });
    const body = JSON.stringify({ error: { type: err.status === 402 ? "card_error" : "invalid_request_error", code: err.code, message: err.message } });
    if (err.status === 402) save(402, body);
    return new Response(body, { status: err.status });
  }
}

/** The member pays on the hosted Checkout page: the subscription starts and Stripe sends its events. */
export function completeCheckout(sessionId: string) {
  const s = stripeState.sessions.get(sessionId)!;
  const price = prices.get(s.line_items[0].price)!;
  const sub: Obj = {
    id: id("sub"), object: "subscription", customer: s.customer, status: "active", cancel_at_period_end: false, canceled_at: null,
    schedule: null, metadata: { ...(s.subscription_data?.metadata ?? {}) },
    items: { data: [{ id: id("si"), price, current_period_start: stripeState.now, current_period_end: stripeState.now + MONTH }] },
  };
  stripeState.subs.set(sub.id, sub);
  emit("customer.subscription.created", sub);
  makeInvoice(sub, [line(price.unit_amount, false, stripeState.now, stripeState.now + MONTH, "1 month")], "subscription_create");
  emit("checkout.session.completed", { id: s.id, mode: "subscription", subscription: sub.id, customer: s.customer, metadata: s.metadata });
  return sub.id;
}

/** Moves the clock; subscriptions whose period ended renew, switch to their next scheduled phase, or end. */
export function advanceTo(t: number) {
  stripeState.now = t;
  for (const sub of stripeState.subs.values()) {
    const item = sub.items.data[0];
    while (sub.status === "active" && item.current_period_end <= t) {
      const at = item.current_period_end;
      if (sub.cancel_at_period_end) {
        Object.assign(sub, { status: "canceled", canceled_at: at });
        emit("customer.subscription.deleted", sub);
        break;
      }
      const sched = sub.schedule ? stripeState.schedules.get(sub.schedule) : null;
      if (sched) {
        const i = sched.phases.findIndex((ph: Obj) => ph.end_date === at);
        const next = sched.phases[i + 1];
        if (next) {
          Object.assign(next, { start_date: at, end_date: at + MONTH });
          item.price = prices.get(next.items[0].price);
          emit("subscription_schedule.updated", sched);
        } else if (i >= 0) {
          if (sched.end_behavior === "cancel") {
            Object.assign(sub, { status: "canceled", canceled_at: at, schedule: null });
            sched.status = "canceled";
            emit("customer.subscription.deleted", sub);
            break;
          }
          sched.status = "released";
          sub.schedule = null;
          emit("subscription_schedule.released", sched);
        }
      }
      Object.assign(item, { current_period_start: at, current_period_end: at + MONTH });
      emit("customer.subscription.updated", sub);
      makeInvoice(sub, [line(item.price.unit_amount, false, at, at + MONTH, "1 month")], "subscription_cycle");
    }
  }
}
