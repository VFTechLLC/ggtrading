/* The portal kit's two boundaries.
   SKIN: everything visual a site changes (brand, routes, CSS classes, tier colours) lives in a PortalConfig's
   `site` + `skin`. Kit components never hard-code colours; they only use skin class names.
   DATA: kit components never touch Supabase or Stripe directly. They call PortalData, so a site can plug in a CRM,
   another backend, or a mock for tests by supplying another PortalData implementation. */

import type { ComponentType, ReactNode } from "react";

export interface PortalUser {
  id: string;
  email: string | null;
  metadata: Record<string, unknown>;
}

export interface PortalSession {
  user: PortalUser;
}

export type AuthEvent = "SIGNED_IN" | "SIGNED_OUT" | "PASSWORD_RECOVERY" | "TOKEN_REFRESHED" | "INITIAL";

export interface Profile {
  plan: string | null;
  terms_version: string | null;
  full_name: string | null;
  email: string | null;
  created_at: string | null;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan: string;
  price_lookup_key: string;
  status: string;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
}

export interface PlanChange {
  subscription_id: string;
  from_plan: string;
  to_plan: string;
  effective_at: string;
  status: "pending" | "released" | "applied";
}

export interface Invoice {
  id: string;
  number: string | null;
  description: string;
  status: string;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  payment_method: string | null;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  created_at: string;
}

/** Logical function names; a site maps them to its own backend endpoints. */
export type PortalFunction = "checkout" | "changePlan" | "resume" | "cancel" | "billingPortal" | "membership";

export class PortalError extends Error {
  constructor(message: string, readonly status: number, readonly data: Record<string, unknown> = {}) {
    super(message);
  }
}

export interface PortalData {
  getSession(): Promise<PortalSession | null>;
  onAuthChange(cb: (event: AuthEvent, session: PortalSession | null) => void): () => void;
  profile(userId: string): Promise<Profile | null>;
  /** Saves the accepted Terms version and time, and the typed name when the Terms are signed with one. */
  saveTerms(userId: string, version: string, signedName?: string): Promise<void>;
  /** Changes the member's display name (what the account page and menu show). */
  updateName(userId: string, name: string): Promise<void>;
  liveSubscriptions(userId: string): Promise<Subscription[]>;
  pendingChange(subscriptionId: string): Promise<PlanChange | null>;
  invoices(userId: string): Promise<Invoice[]>;
  call<T>(fn: PortalFunction, body: Record<string, unknown>): Promise<T>;
  signOut(): Promise<void>;
  /** The text of the extra agreements, by catalog agreement id. Needed for an agreement with "signature":
      "typed-name": its signing dialog shows this text. Without it that agreement falls back to a plain tick box,
      which the server refuses. */
  agreements?: {
    text: Record<string, AgreementSectionText[]>;
    /** Shown in bold directly above the typed name. */
    signatureStatement?: string;
  };
  auth: {
    signIn(p: { email: string; password: string; captcha?: string }): Promise<void>;
    signUp(p: { email: string; password: string; captcha?: string; termsVersion: string; termsSignedName?: string; pendingPlan?: string; redirectTo: string }): Promise<{ needsConfirmation: boolean; emailExists: boolean }>;
    signInWithGoogle(redirectTo: string): Promise<void>;
    resetPassword(p: { email: string; redirectTo: string; captcha?: string }): Promise<void>;
    resendConfirmation(email: string): Promise<void>;
    setPendingPlan(plan: string | null): Promise<void>;
  };
}

export interface TierSkin {
  /** Button class for this tier's call to action. */
  cta: string;
  /** Checkmark colour on the feature list. */
  check: string;
  /** Plan chip in the header, e.g. "PRO". */
  chip: string;
  panel?: string;
}

export interface PortalSkin {
  /** Dialog surface. */
  dialog: string;
  heading: { fontFamily?: string };
  primaryButton: string;
  ghostButton: string;
  outlineButton: string;
  googleButton: string;
  link: string;
  muted: string;
  input?: string;
  /** Account-page panels. */
  panel: string;
  panelFeatured: string;
  successPanel: string;
  warningPanel: string;
  badge: string;
  /** Tier accents keyed by catalog plan id; `default` for any plan not listed. */
  tier: Record<string, TierSkin> & { default: TierSkin };
}

/** One section of an extra agreement's text (a waiver). */
export interface AgreementSectionText {
  title: string;
  body: string;
  /** Bold and full white: release wording that has to stand out. */
  emphasis?: boolean;
  /** A tick box of its own under the section when the member signs (replaces initials on paper). */
  ack?: string;
}

export interface PortalConfig {
  site: {
    name: string;
    /** Short brand for dialog titles ("Join {name} {plan}"). */
    shortName: string;
    accountPath: string;
    pricingPath: string;
    termsPath: string;
    /** Private plan links: `${joinPath}/<plan id>` shows one plan's sign-up page (used for hidden plans). */
    joinPath?: string;
    /** Extra agreements (a waiver): `${agreementsPath}/<agreement id>` shows its text. */
    agreementsPath?: string;
    supportEmail?: string;
    /** localStorage prefix so two sites on one domain never share an intent. */
    storagePrefix: string;
  };
  /** The text of the extra agreements, by catalog agreement id. Needed for an agreement with "signature":
      "typed-name": its signing dialog shows this text. Without it that agreement falls back to a plain tick box,
      which the server refuses. */
  agreements?: {
    text: Record<string, AgreementSectionText[]>;
    /** Shown in bold directly above the typed name. */
    signatureStatement?: string;
  };
  auth: {
    password: boolean;
    google: boolean;
    /** Spam check; render it with `captcha`. */
    turnstile: boolean;
  };
  terms: {
    version: string;
    /** Ends "I agree to the Terms of Service, …" on every Terms tick box. Default: "including that all sales are final". */
    including?: string;
    /** "typed-name": a "Full legal name" field under every Terms tick box; the name is saved as the signature. */
    signature?: "typed-name";
  };
  skin: PortalSkin;
  /** The spam-check widget (Cloudflare Turnstile for GG Trading). */
  Captcha?: ComponentType<{ onToken: (token: string) => void; resetKey?: number }>;
  data: PortalData;
  /** Extra content shown after a successful purchase ("what you can do next"). */
  welcomeSteps?: { label: string; href: string; external?: boolean }[];
  children?: ReactNode;
}
