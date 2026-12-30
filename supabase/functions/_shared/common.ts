// Shared by every function: CORS, the service-role client, the member-endpoint shell (serveMember) and Resend email.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "https://ggtrading.io,https://www.ggtrading.io,http://localhost:3000")
  .split(",")
  .map((s) => s.trim());

export const SITE_NAME = Deno.env.get("SITE_NAME") ?? "GG Trading";
// Where contact messages and signup notices go (comma-separated): VF Tech and GG's own mailbox, which VF Tech still
// runs (boss, 2026-11-10). Set ADMIN_EMAIL to change it.
export const ADMIN_EMAIL = Deno.env.get("ADMIN_EMAIL") ?? "admin@vftech.io,contact@ggtrading.io";
const addresses = (list: string) => list.split(",").map((a) => a.trim()).filter(Boolean);

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]!,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

/** The site origin for links back from Stripe: the calling page's origin when it is one of ours, else ggtrading.io. */
export const siteOrigin = (req: Request) => {
  const origin = req.headers.get("Origin") ?? "";
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]!;
};

export const preflight = (req: Request) => new Response(null, { status: 204, headers: corsHeaders(req) });

export const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(req), "Content-Type": "application/json" } });

export const serviceClient = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** The signed-in user behind the request's bearer token, or null for visitors. */
export async function requestUser(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || token.startsWith("sb_")) return null; // the publishable key, not a user session
  const { data } = await serviceClient().auth.getUser(token);
  return data.user ?? null;
}

/** An error with the HTTP status and the message the member should see. */
export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export type Member = NonNullable<Awaited<ReturnType<typeof requestUser>>>;

/**
 * The shell every signed-in member endpoint shares: CORS preflight, POST only, the signed-in member (401 without
 * one), the JSON body ({} when there is none), and one error mapping: an HttpError becomes its status and message,
 * anything else is logged under `name` and answered with a plain 500.
 */
export function serveMember(name: string, handle: (r: { req: Request; user: Member; body: Record<string, unknown> }) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return preflight(req);
    if (req.method !== "POST") return json(req, 405, { error: "Use POST" });
    try {
      const user = await requestUser(req);
      if (!user) return json(req, 401, { error: "Please sign in first." });
      let body: Record<string, unknown> = {};
      try {
        const parsed = await req.json();
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
      } catch {
        // no body, or not JSON: handlers see {}
      }
      return await handle({ req, user, body });
    } catch (err) {
      if (err instanceof HttpError) return json(req, err.status, { error: err.message });
      console.error(`${name} failed:`, err);
      return json(req, 500, { error: "Something went wrong. Please try again." });
    }
  });
}

export interface Email {
  to: string;
  toName?: string;
  subject: string;
  /** The plain-text body. Always sent; mail apps show it when they don't render HTML. */
  message: string;
  /** The branded HTML body (from _shared/email.ts). Notices to staff leave it out and go as plain text. */
  html?: string;
  replyTo?: string;
}

/** A rendered message from _shared/email.ts, as the fields sendEmails takes. */
export const branded = (r: { subject: string; html: string; text: string }) => ({ subject: r.subject, message: r.text, html: r.html });

/**
 * Sends emails through Resend (https://resend.com) in one batch call.
 * RESEND_API_KEY is a server-side secret: set it with `supabase secrets set`, never in the repo or the site.
 * RESEND_FROM must be an address on a domain verified in Resend, e.g. "GG Trading <noreply@ggtrading.io>".
 * `template` is kept so callers don't change; both kinds go out as plain-text emails.
 * Returns false if Resend isn't set up yet or the send failed; the data is saved either way.
 */
export async function sendEmails(emails: { template: "user" | "admin"; email: Email }[]): Promise<boolean> {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM") ?? `${SITE_NAME} <noreply@ggtrading.io>`;
  if (!apiKey) {
    console.warn("RESEND_API_KEY isn't set yet; not sending emails.");
    return false;
  }
  if (emails.length === 0) return true;

  const res = await fetch("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(
      emails.map(({ email }) => ({
        from,
        to: email.toName ? [`${email.toName.replace(/[<>"]/g, "")} <${email.to}>`] : addresses(email.to),
        subject: email.subject,
        text: email.message,
        ...(email.html ? { html: email.html } : {}),
        reply_to: addresses(email.replyTo ?? ADMIN_EMAIL),
      })),
    ),
  });
  if (!res.ok) {
    console.error(`Resend send failed: ${res.status} ${await res.text()}`);
    return false;
  }
  return true;
}
