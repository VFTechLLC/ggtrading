// The emails GG Trading sends to people, in one place: one branded HTML layout (renderEmail) and the wording of each
// message (EMAILS). Every message comes back as { subject, html, text }; the plain-text part is what mail apps show
// when they don't render HTML, and it always says the same thing as the HTML.
//
// To change wording, edit EMAILS. To change the look, edit renderEmail. Nothing here reads the environment or the
// network, so the same file is rendered by tests/emails.test.ts, which writes previews to tests/email-previews/.
//
// Email HTML is its own dialect: tables for layout, every style inline, no web fonts, no scripts. Keep it that way;
// mail apps drop anything cleverer. Anything a person typed (a name, a contact message) goes through esc().

import { findPlan, priceLabel, type Plan } from "./catalog.ts";

const SITE = "GG Trading";
const SITE_URL = "https://ggtrading.io";
const ACCOUNT_URL = `${SITE_URL}/account`;
const LOGO_URL = `${SITE_URL}/email/gg-logo.png`;
const CONTACT = "contact@ggtrading.io";
const DISCORD_URL = "https://discord.gg/npqsGfKNy";

// The site's palette, as hex (mail apps don't understand oklch).
const C = {
  page: "#05060d",
  card: "#0c0d1a",
  line: "#23243a",
  text: "#e9e8f4",
  muted: "#9b9ab3",
  violet: "#8e61fc",
  button: "#7c42ee",
  green: "#20c45f",
};
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

interface Layout {
  subject: string;
  /** The grey line mail apps show after the subject in the inbox list. */
  preheader: string;
  /** Small coloured label above the heading, e.g. "Welcome". */
  eyebrow?: string;
  heading: string;
  /** Paragraphs of plain text. */
  body: string[];
  /** A two-column summary box (label, value). */
  details?: [string, string][];
  /** A ticked list, with its title. */
  list?: { title: string; items: string[] };
  /** Text the person wrote, shown back to them in a quoted box. */
  quote?: { title: string; text: string };
  button?: { label: string; url: string };
  /** A text link under the button, e.g. the Discord invite. */
  link?: { label: string; url: string };
  /** Paragraphs after the button. */
  after?: string[];
  /** Why they got this email. */
  reason: string;
}

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** "Kevin Van Flandern" -> "Kevin"; "" when there is no name. */
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
const hello = (name: string | null | undefined) => (firstName(name) ? `Hi ${firstName(name)},` : "Hi,");

const p = (text: string, color = C.text) =>
  `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;color:${color};">${esc(text)}</p>`;

export function renderEmail(l: Layout): Rendered {
  const details = l.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border:1px solid ${C.line};border-radius:10px;">` +
      l.details
        .map(
          ([label, value], i) =>
            `<tr><td style="padding:12px 16px;font-family:${FONT};font-size:13px;line-height:18px;color:${C.muted};${i ? `border-top:1px solid ${C.line};` : ""}">${esc(label)}</td>` +
            `<td align="right" style="padding:12px 16px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${C.text};${i ? `border-top:1px solid ${C.line};` : ""}">${esc(value)}</td></tr>`,
        )
        .join("") +
      `</table>`
    : "";
  const list = l.list?.items.length
    ? `<p style="margin:8px 0 10px;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:1px;text-transform:uppercase;color:${C.muted};">${esc(l.list.title)}</p>` +
      `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">` +
      l.list.items
        .map(
          (item) =>
            `<tr><td valign="top" style="padding:0 10px 8px 0;font-family:${FONT};font-size:16px;line-height:22px;color:${C.green};">&#10003;</td>` +
            `<td style="padding:0 0 8px;font-family:${FONT};font-size:16px;line-height:22px;color:${C.text};">${esc(item)}</td></tr>`,
        )
        .join("") +
      `</table>`
    : "";
  const quote = l.quote
    ? `<p style="margin:8px 0 10px;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:1px;text-transform:uppercase;color:${C.muted};">${esc(l.quote.title)}</p>` +
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr>` +
      `<td style="padding:14px 16px;border-left:3px solid ${C.violet};background-color:${C.page};font-family:${FONT};font-size:15px;line-height:22px;color:${C.text};white-space:pre-wrap;">${esc(l.quote.text)}</td>` +
      `</tr></table>`
    : "";
  const button = l.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr>` +
      `<td align="center" bgcolor="${C.button}" style="border-radius:8px;">` +
      `<a href="${esc(l.button.url)}" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:14px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;text-decoration:none;">${esc(l.button.label)}</a>` +
      `</td></tr></table>`
    : "";
  const link = l.link
    ? `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;"><a href="${esc(l.link.url)}" style="color:${C.violet};font-weight:600;">${esc(l.link.label)} &rarr;</a></p>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(l.subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};">${esc(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 4px 20px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:12px;"><a href="${SITE_URL}"><img src="${LOGO_URL}" width="44" height="45" alt="${SITE}" style="display:block;border:0;border-radius:8px;"></a></td>
<td><div style="font-family:${FONT};font-size:19px;line-height:22px;font-weight:700;color:#ffffff;">${SITE}</div>
<div style="font-family:'Courier New',Courier,monospace;font-size:11px;line-height:16px;letter-spacing:2px;color:${C.green};">GROWTH &amp; GAINS</div></td>
</tr></table>
</td></tr>
<tr><td bgcolor="${C.card}" style="background-color:${C.card};border:1px solid ${C.line};border-top:3px solid ${C.violet};border-radius:14px;padding:32px 28px 12px;">
${l.eyebrow ? `<p style="margin:0 0 10px;font-family:'Courier New',Courier,monospace;font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:${C.violet};">${esc(l.eyebrow)}</p>` : ""}
<h1 style="margin:0 0 20px;font-family:${FONT};font-size:26px;line-height:32px;font-weight:700;color:#ffffff;">${esc(l.heading)}</h1>
${l.body.map((t) => p(t)).join("\n")}
${details}${list}${quote}${button}
${(l.after ?? []).map((t) => p(t)).join("\n")}
${link}
</td></tr>
<tr><td style="padding:22px 8px 0;">
<p style="margin:0 0 10px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};">${esc(l.reason)} Questions? Reply to this email or write to <a href="mailto:${CONTACT}" style="color:${C.violet};">${CONTACT}</a>.</p>
<p style="margin:0 0 10px;font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted};"><a href="${SITE_URL}" style="color:${C.muted};">ggtrading.io</a> &nbsp;&middot;&nbsp; <a href="${ACCOUNT_URL}" style="color:${C.muted};">My account</a> &nbsp;&middot;&nbsp; <a href="${SITE_URL}/terms" style="color:${C.muted};">Terms</a></p>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:18px;color:#6f6e86;">Futures and options trading involves substantial risk of loss and is not suitable for all investors. Past performance is not indicative of future results.</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    l.heading,
    "",
    ...l.body.flatMap((t) => [t, ""]),
    ...(l.details?.length ? [...l.details.map(([label, value]) => `${label}: ${value}`), ""] : []),
    ...(l.list?.items.length ? [`${l.list.title}:`, ...l.list.items.map((i) => `- ${i}`), ""] : []),
    ...(l.quote ? [`${l.quote.title}:`, l.quote.text, ""] : []),
    ...(l.button ? [`${l.button.label}: ${l.button.url}`, ""] : []),
    ...(l.after ?? []).flatMap((t) => [t, ""]),
    ...(l.link ? [`${l.link.label}: ${l.link.url}`, ""] : []),
    "--",
    `${l.reason} Questions? Reply to this email or write to ${CONTACT}.`,
    `${SITE} · ${SITE_URL}`,
    "Futures and options trading involves substantial risk of loss and is not suitable for all investors. Past performance is not indicative of future results.",
  ].join("\n");

  return { subject: l.subject, html, text };
}

const included = (plan: Plan | undefined) => (plan?.features.length ? { title: `What ${plan.name} includes`, items: plan.features } : undefined);
const DISCORD = { label: "Join the community on Discord", url: DISCORD_URL };
const ACCOUNT_REASON = `You're getting this because you have a ${SITE} account.`;

/** The wording of every email a person receives. Each takes plain values and returns { subject, html, text }. */
export const EMAILS = {
  /** Autoresponse to the contact form. */
  contactReceived: ({ name, message }: { name: string; message: string }): Rendered =>
    renderEmail({
      subject: `We got your message`,
      preheader: `Thanks for writing to ${SITE}. A person will read this and reply to you here.`,
      eyebrow: "Message received",
      heading: firstName(name) ? `Thanks, ${firstName(name)}. We've got it.` : "Thanks. We've got it.",
      body: [
        `Your message reached the ${SITE} team. A person will read it and reply to this email address.`,
        `If you need to add anything in the meantime, just reply to this email.`,
      ],
      quote: { title: "What you sent", text: message },
      button: { label: "Visit GG Trading", url: SITE_URL },
      reason: `You're getting this because you sent a message from the contact form on ggtrading.io.`,
    }),

  /** A member joined a free plan. */
  welcomeFree: ({ name, planId }: { name: string | null | undefined; planId: string }): Rendered => {
    const plan = findPlan(planId);
    const planName = plan?.name ?? "free";
    return renderEmail({
      subject: `Welcome to ${SITE}`,
      preheader: `Your ${planName} membership is active. Here's what you can do with it.`,
      eyebrow: "Welcome",
      heading: `You're in.`,
      body: [hello(name), `Thanks for joining ${SITE}. Your ${planName} membership is active.`],
      list: included(plan),
      button: { label: "Open my account", url: ACCOUNT_URL },
      after: [`When you want more, you can move to a paid plan from your account page at any time.`],
      link: DISCORD,
      reason: ACCOUNT_REASON,
    });
  },

  /** A member's first paid subscription started (their Checkout payment went through). */
  welcomePaid: ({ name, planId }: { name: string | null | undefined; planId: string | null | undefined }): Rendered => {
    const plan = findPlan(planId);
    const planName = plan?.name ?? "your plan";
    return renderEmail({
      subject: plan ? `Welcome to ${SITE} ${plan.name}` : `Your ${SITE} plan is active`,
      preheader: `Your payment went through and ${planName} is active now.`,
      eyebrow: "Payment received",
      heading: plan ? `Welcome to ${plan.name}.` : "Your plan is active.",
      body: [hello(name), `Thanks for subscribing. Your payment went through and ${planName} is active now.`],
      details: plan ? [["Plan", plan.name], ["Price", `${priceLabel(plan)}, plus tax where it applies`], ["Renews", "Automatically, until you cancel"]] : undefined,
      list: included(plan),
      button: { label: "Open my account", url: ACCOUNT_URL },
      after: [`Your account page has your invoices and receipts, and it's where you change or cancel your plan.`],
      link: DISCORD,
      reason: ACCOUNT_REASON,
    });
  },

  /** A one-time product was bought. */
  purchase: ({ name, itemName }: { name: string | null | undefined; itemName: string }): Rendered =>
    renderEmail({
      subject: `Your ${SITE} purchase: ${itemName}`,
      preheader: `Your payment went through. ${itemName} is on your account.`,
      eyebrow: "Payment received",
      heading: "Thanks for your purchase.",
      body: [hello(name), `Your payment went through and ${itemName} is on your account now.`],
      details: [["Purchase", itemName]],
      button: { label: "Open my account", url: ACCOUNT_URL },
      after: [`Your receipt is on your account page.`],
      reason: ACCOUNT_REASON,
    }),
};
