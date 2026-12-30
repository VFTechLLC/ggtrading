/* An in-memory stand-in for the Supabase service client the Edge Functions use (supabase-js query builder subset:
   select / eq / neq / in / order / limit / maybeSingle / single / insert / upsert / update, and auth.getUser).
   It also enforces the constraints the billing tables have that matter to the flows (unique refs, the
   plan_events event list, foreign keys), so a write Postgres would refuse is refused here too. */

type Row = Record<string, unknown>;
export const db: Record<string, Row[]> = {};
export const users = new Map<string, { id: string; email: string; user_metadata: Record<string, unknown> }>();

const PK: Record<string, string> = {
  profiles: "id", subscriptions: "id", invoices: "id", billing_customers: "user_id", stripe_events: "id",
  subscription_changes: "subscription_id",
};
const PLAN_EVENTS = ["subscribed", "upgraded", "downgraded", "cancelled", "resumed", "undo_downgrade", "downgrade_completed", "payment_failed", "payment_recovered", "purchased"];

export function resetDb() {
  for (const t of ["profiles", "subscriptions", "invoices", "billing_customers", "stripe_events", "plan_events", "subscription_changes", "billing_runs", "agreement_acceptances"]) db[t] = [];
  users.clear();
}

function check(table: string, row: Row): string | null {
  if (table === "plan_events") {
    if (!PLAN_EVENTS.includes(row.event as string)) return `plan_events_event_check: ${row.event}`;
    if (!row.user_id) return "plan_events.user_id is null";
    if (row.ref && db.plan_events.some((r) => r.ref === row.ref && r !== row)) return "duplicate key plan_events_ref_key";
  }
  if (table === "subscription_changes" && !db.subscriptions.some((s) => s.id === row.subscription_id)) return "subscription_changes_subscription_id_fkey";
  if (table === "invoices" && row.subscription_id && !db.subscriptions.some((s) => s.id === row.subscription_id)) return "invoices_subscription_id_fkey";
  return null;
}

class Query implements PromiseLike<{ data: unknown; error: { message: string } | null }> {
  private filters: ((r: Row) => boolean)[] = [];
  private op: "select" | "insert" | "upsert" | "update" = "select";
  private payload: Row[] = [];
  private opts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private sort: { col: string; asc: boolean } | null = null;
  private max: number | null = null;
  private one: "maybe" | "single" | null = null;
  constructor(private table: string) {
    if (!db[table]) throw new Error(`fake db: unknown table ${table}`);
  }
  select(_cols?: string) { return this; }
  insert(rows: Row | Row[]) { this.op = "insert"; this.payload = Array.isArray(rows) ? rows : [rows]; return this; }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) { this.op = "upsert"; this.payload = Array.isArray(rows) ? rows : [rows]; this.opts = opts; return this; }
  update(vals: Row) { this.op = "update"; this.payload = [vals]; return this; }
  eq(col: string, v: unknown) { this.filters.push((r) => r[col] === v); return this; }
  neq(col: string, v: unknown) { this.filters.push((r) => r[col] !== v); return this; }
  in(col: string, vs: unknown[]) { this.filters.push((r) => vs.includes(r[col])); return this; }
  order(col: string, o: { ascending?: boolean } = {}) { this.sort = { col, asc: o.ascending !== false }; return this; }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.one = "maybe"; return this; }
  single() { this.one = "single"; return this; }

  private run(): { data: unknown; error: { message: string } | null } {
    const rows = db[this.table];
    if (this.op === "insert" || this.op === "upsert") {
      const key = this.opts.onConflict ?? PK[this.table];
      for (const input of this.payload) {
        const row: Row = { created_at: new Date().toISOString(), ...input };
        const existing = key && row[key] !== undefined && row[key] !== null ? rows.find((r) => r[key] === row[key]) : undefined;
        if (existing) {
          if (this.op === "insert") return { data: null, error: { message: `duplicate key ${this.table}.${key}` } };
          if (this.opts.ignoreDuplicates) continue;
          const merged = { ...existing, ...input };
          const bad = check(this.table, merged);
          if (bad) return { data: null, error: { message: bad } };
          Object.assign(existing, input);
          continue;
        }
        const bad = check(this.table, row);
        if (bad) return { data: null, error: { message: bad } };
        if (this.table === "plan_events" || this.table === "billing_runs" || this.table === "agreement_acceptances") row.id = rows.length + 1;
        rows.push(row);
      }
      return { data: null, error: null };
    }
    let hit = rows.filter((r) => this.filters.every((f) => f(r)));
    if (this.op === "update") {
      for (const r of hit) Object.assign(r, this.payload[0]);
      return { data: null, error: null };
    }
    if (this.sort) {
      const { col, asc } = this.sort;
      hit = [...hit].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : String(a[col]) > String(b[col]) ? 1 : 0) * (asc ? 1 : -1));
    }
    if (this.max !== null) hit = hit.slice(0, this.max);
    if (this.one) {
      if (hit.length > 1) return { data: null, error: { message: "multiple rows" } };
      if (!hit.length) return { data: null, error: this.one === "single" ? { message: "no rows" } : null };
      return { data: { ...hit[0] }, error: null };
    }
    return { data: hit.map((r) => ({ ...r })), error: null };
  }
  then<A, B>(ok?: ((v: { data: unknown; error: { message: string } | null }) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null): PromiseLike<A | B> {
    return Promise.resolve().then(() => this.run()).then(ok, bad);
  }
}

export function createClient() {
  return {
    from: (table: string) => new Query(table),
    auth: {
      getUser: async (token: string) => ({ data: { user: users.get(token) ?? null } }),
      admin: { getUserById: async (id: string) => ({ data: { user: [...users.values()].find((u) => u.id === id) ?? null }, error: null }) },
    },
  };
}
