// The emails GG Trading sends to people, in one place: one branded HTML layout (renderEmail) and the wording of each
// message (EMAILS). Every message comes back as { subject, html, text }; the plain-text part is what mail apps show
// when they don't render HTML, and it always says the same thing as the HTML.
//
// To change wording, edit EMAILS (and VOICE, Brandon's one line per plan). To change the look, edit renderEmail.
// Nothing here reads the environment or the network, so the same file is rendered by tests/emails.test.ts, which
// writes previews to tests/email-previews/.
//
// Plan emails wear the plan's pricing card: its ornament (the Elite coin, the Elite Plus diamond), icon, name, price
// and feature marks. Mail apps can't draw the card's SVG, so that art is served as images from
// ggtrading.io/email/ (client/public/email/*.png), rendered from the same drawings as
// client/src/components/PricingCard.tsx; their SVG sources are in docs/email-art/. LOOKS below mirrors that
// component's per-plan table: when a card's look changes, change both and re-render the image.
//
// Email HTML is its own dialect: tables for layout, every style inline, no web fonts, no scripts. Keep it that way;
// mail apps drop anything cleverer. Anything a person typed (a name, a contact message) goes through esc().

import { findPlan, formatAmount, priceLabel, rank, visiblePlans, type Plan } from "./catalog.ts";

const SITE = "GG Trading";
const SITE_URL = "https://ggtrading.io";
const ACCOUNT_URL = `${SITE_URL}/account`;
const PRICING_URL = `${SITE_URL}/#pricing`;
const ART = `${SITE_URL}/email`;
const CONTACT = "contact@ggtrading.io";
const DISCORD_URL = "https://discord.gg/npqsGfKNy";
const FOUNDER = { first: "Brandon", full: "Brandon Iwata", title: `Founder, ${SITE}` };

// The site's palette, as hex (mail apps don't understand oklch).
const C = {
  page: "#05060d",
  card: "#0b0a1c",
  line: "#262345",
  text: "#e9e8f4",
  muted: "#9b9ab3",
  violet: "#8e61fc",
  glow: "#a070ff",
  button: "#7c42ee",
  green: "#20c45f",
};
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "'Courier New', Courier, monospace";

/** Each plan's card look, by catalog id (mirrors PricingCard.tsx). A plan not listed gets the default. */
interface Look {
  /** Icon image beside the plan name, with its drawn size. */
  icon: { file: string; w: number; h: number };
  /** Which colour of feature marks: silver or ice (violet-white). */
  tone: "silver" | "ice";
  ornament?: { file: string; w: number; h: number; alt: string };
  /** The bright outline of the plan the site leads with. */
  glow?: boolean;
  /** The last feature gets the Discord mark instead of a check. */
  discordLast?: boolean;
}
const DEFAULT_LOOK: Look = { icon: { file: "plan-free.png", w: 34, h: 34 }, tone: "silver" };
const LOOKS: Record<string, Look> = {
  free: DEFAULT_LOOK,
  pro: { icon: { file: "plan-pro.png", w: 40, h: 34 }, tone: "ice" },
  elite: { icon: { file: "plan-elite.png", w: 34, h: 38 }, tone: "silver", ornament: { file: "ornament-coin.png", w: 132, h: 132, alt: "Elite" }, discordLast: true },
  eliteplus: { icon: { file: "plan-eliteplus.png", w: 40, h: 36 }, tone: "ice", ornament: { file: "ornament-diamond.png", w: 164, h: 133, alt: "Elite Plus" }, glow: true, discordLast: true },
};
const lookOf = (plan: Plan | undefined) => (plan && LOOKS[plan.id]) || DEFAULT_LOOK;

/** Brandon's own line about each paid plan, used where the plans are offered. A plan without one gets its feature list. */
const VOICE: Record<string, string> = {
  pro: "Real-time market data, the advanced charting tools, and watchlists and alerts you can set up around the way you trade.",
  elite: "Everything in Pro, plus a 1-on-1 with me every month. I'll contact you directly to set it up, and we'll work on your trading together.",
  eliteplus: "Everything in Elite, plus a 1-on-1 with me every week, four a month. It's the most direct time with me that we offer.",
};

/** Where staffCopy() puts its note: above everything, the logo included. Empty in the email the person receives. */
const STAFF_NOTE_SLOT = "<!--staff-note-->";

export interface Rendered {
  subject: string;
  html: string;
  text: string;
}

interface Layout {
  subject: string;
  /** The grey line mail apps show after the subject in the inbox list. */
  preheader: string;
  /** Wear this plan's pricing card: ornament, icon, name and price at the top, its marks on the feature list. */
  plan?: Plan;
  /** Small coloured label above the heading, e.g. "Message received". */
  eyebrow?: string;
  heading?: string;
  /** Paragraphs of plain text. */
  body: string[];
  /** A two-column summary box (label, value). */
  details?: [string, string][];
  /** A marked list, with its title. With `plan` set the marks are that card's. */
  list?: { title: string; items: string[] };
  /** Paragraphs after the list. */
  more?: string[];
  /** Text the person wrote, shown back to them in a quoted box. */
  quote?: { title: string; text: string };
  /** Other plans, each with its icon, price and a line about it. */
  options?: { title: string; intro: string; plans: Plan[] };
  /** Closing paragraphs, after the options. */
  after?: string[];
  /** Signed by Brandon, in the first person. Leave out for a message from the team. */
  signed?: boolean;
  button?: { label: string; url: string };
  /** Small print under the button (where invoices are, how billing works). */
  note?: string[];
  /** A text link at the end, e.g. the Discord invite. */
  link?: { label: string; url: string };
  /** Why they got this email. */
  reason: string;
}

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
/** "Kevin Van Flandern" -> "Kevin"; "" when there is no name. */
export const firstName = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";
const hello = (name: string | null | undefined) => (firstName(name) ? `Hi ${firstName(name)},` : "Hi,");

const p = (text: string, color = C.text) =>
  `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:25px;color:${color};">${esc(text)}</p>`;
const label = (text: string) =>
  `<p style="margin:8px 0 12px;font-family:${FONT};font-size:13px;line-height:18px;letter-spacing:1px;text-transform:uppercase;color:${C.muted};">${esc(text)}</p>`;
const img = (file: string, w: number, h: number, alt = "") =>
  `<img src="${ART}/${file}" width="${w}" height="${h}" alt="${esc(alt)}" style="display:block;border:0;">`;
const rule = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid ${C.line};font-size:0;line-height:0;">&nbsp;</td></tr></table>`;

/** The top of a pricing card: icon and name, a rule, the big price, a rule. */
function planHeader(plan: Plan): string {
  const lk = lookOf(plan);
  return (
    `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto 18px;"><tr>` +
    `<td style="padding-right:14px;">${img(lk.icon.file, lk.icon.w, lk.icon.h)}</td>` +
    `<td style="font-family:${FONT};font-size:23px;line-height:28px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#ffffff;">${esc(plan.name)}</td>` +
    `</tr></table>${rule}` +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 16px 4px;"><tr>` +
    `<td style="font-family:${FONT};font-size:46px;line-height:48px;font-weight:800;color:#ffffff;">${esc(plan.amount > 0 ? formatAmount(plan.amount) : "Free")}</td>` +
    (plan.amount > 0 ? `<td valign="bottom" style="padding:0 0 7px 8px;font-family:${FONT};font-size:16px;line-height:20px;color:${C.muted};">/${plan.interval}</td>` : "") +
    `</tr></table>${rule}<div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>`
  );
}

/** A feature list. With a plan it uses that card's marks (coin for the headline perk, Discord for the last line). */
function featureList(items: string[], plan?: Plan): string {
  const lk = plan ? lookOf(plan) : undefined;
  const mark = (i: number) => {
    if (!lk) return `<span style="font-family:${FONT};font-size:16px;line-height:22px;color:${C.green};">&#10003;</span>`;
    if (plan?.spotlight && i === 0) return img(`dot-coin-${lk.tone}.png`, 22, 22);
    if (lk.discordLast && i === items.length - 1) return img(`dot-discord-${lk.tone}.png`, 20, 20);
    return img(`dot-check-${lk.tone}.png`, 20, 20);
  };
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 24px;">` +
    items
      .map(
        (item, i) =>
          `<tr><td valign="middle" width="34" style="padding:0 0 12px;">${mark(i)}</td>` +
          `<td valign="middle" style="padding:0 0 12px;font-family:${FONT};font-size:16px;line-height:22px;color:${C.text};${plan?.spotlight && i === 0 ? "font-weight:600;color:#ffffff;" : ""}">${esc(item)}</td></tr>`,
      )
      .join("") +
    `</table>`
  );
}

/** Other plans as rows: icon, name and price, and a line about each. */
function planOptions(o: NonNullable<Layout["options"]>): string {
  return (
    `<div style="height:8px;line-height:8px;font-size:0;">&nbsp;</div>${rule}<div style="height:22px;line-height:22px;font-size:0;">&nbsp;</div>` +
    label(o.title) +
    p(o.intro) +
    o.plans
      .map((plan) => {
        const lk = lookOf(plan);
        return (
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:1px solid ${lk.glow ? C.glow : C.line};border-radius:10px;"><tr>` +
          `<td valign="top" width="56" style="padding:16px 0 14px 16px;">${img(lk.icon.file, lk.icon.w, lk.icon.h)}</td>` +
          `<td style="padding:14px 16px 14px 8px;">` +
          `<div style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:700;color:#ffffff;">${esc(plan.name)} <span style="font-weight:400;color:${C.muted};">&nbsp;${esc(priceLabel(plan))}</span></div>` +
          `<div style="font-family:${FONT};font-size:15px;line-height:22px;color:${C.text};padding-top:4px;">${esc(VOICE[plan.id] ?? plan.features.join(", "))}</div>` +
          `</td></tr></table>`
        );
      })
      .join("") +
    `<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>`
  );
}

export function renderEmail(l: Layout): Rendered {
  const lk = l.plan ? lookOf(l.plan) : undefined;
  const details = l.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;border:1px solid ${C.line};border-radius:10px;">` +
      l.details
        .map(
          ([name, value], i) =>
            `<tr><td style="padding:12px 16px;font-family:${FONT};font-size:13px;line-height:18px;color:${C.muted};${i ? `border-top:1px solid ${C.line};` : ""}">${esc(name)}</td>` +
            `<td align="right" style="padding:12px 16px;font-family:${FONT};font-size:15px;line-height:20px;font-weight:600;color:${C.text};${i ? `border-top:1px solid ${C.line};` : ""}">${esc(value)}</td></tr>`,
        )
        .join("") +
      `</table>`
    : "";
  const list = l.list?.items.length ? label(l.list.title) + featureList(l.list.items, l.plan) : "";
  const quote = l.quote
    ? label(l.quote.title) +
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
  const signature = l.signed
    ? `<p style="margin:4px 0 2px;font-family:${FONT};font-size:17px;line-height:24px;font-weight:700;color:#ffffff;">${FOUNDER.first}</p>` +
      `<p style="margin:0 0 20px;font-family:${FONT};font-size:13px;line-height:18px;color:${C.muted};">${FOUNDER.full} &middot; ${esc(FOUNDER.title)}</p>`
    : "";
  const link = l.link
    ? `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:24px;"><a href="${esc(l.link.url)}" style="color:${C.violet};font-weight:600;">${esc(l.link.label)} &rarr;</a></p>`
    : "";
  // The ornament sits on the card's top edge, as on the pricing card: centred above it, the card starting just below.
  const ornament = lk?.ornament
    ? `<tr><td align="center" style="padding:0;font-size:0;line-height:0;">${img(lk.ornament.file, lk.ornament.w, lk.ornament.h, lk.ornament.alt).replace("display:block;", "display:block;margin:0 auto -34px;")}</td></tr>`
    : "";
  const cardBorder = lk?.glow ? `border:2px solid ${C.glow};` : `border:1px solid ${C.line};${l.plan ? "" : `border-top:3px solid ${C.violet};`}`;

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
${STAFF_NOTE_SLOT}
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};">${esc(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.page}" style="background-color:${C.page};">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td style="padding:0 4px ${lk?.ornament ? "6px" : "20px"};">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:12px;"><a href="${SITE_URL}"><img src="${ART}/gg-logo.png" width="44" height="45" alt="${SITE}" style="display:block;border:0;border-radius:8px;"></a></td>
<td><div style="font-family:${FONT};font-size:19px;line-height:22px;font-weight:700;color:#ffffff;">${SITE}</div>
<div style="font-family:${MONO};font-size:11px;line-height:16px;letter-spacing:2px;color:${C.green};">GROWTH &amp; GAINS</div></td>
</tr></table>
</td></tr>
${ornament}
<tr><td bgcolor="${C.card}" style="background-color:${C.card};${cardBorder}border-radius:14px;padding:${lk?.ornament ? "48px" : "32px"} 28px 12px;">
${l.plan ? planHeader(l.plan) : ""}
${l.eyebrow ? `<p style="margin:0 0 10px;font-family:${MONO};font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:${C.violet};">${esc(l.eyebrow)}</p>` : ""}
${l.heading ? `<h1 style="margin:0 0 20px;font-family:${FONT};font-size:26px;line-height:32px;font-weight:700;color:#ffffff;">${esc(l.heading)}</h1>` : ""}
${l.body.map((t) => p(t)).join("\n")}
${details}${list}
${(l.more ?? []).map((t) => p(t)).join("\n")}
${quote}${l.options?.plans.length ? planOptions(l.options) : ""}
${(l.after ?? []).map((t) => p(t)).join("\n")}
${signature}${button}
${(l.note ?? []).map((t) => `<p style="margin:0 0 16px;font-family:${FONT};font-size:14px;line-height:21px;color:${C.muted};">${esc(t)}</p>`).join("\n")}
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
    ...(l.plan ? [`${SITE} ${l.plan.name}${l.plan.amount > 0 ? ` (${priceLabel(l.plan)})` : ""}`, ""] : []),
    ...(l.heading ? [l.heading, ""] : []),
    ...l.body.flatMap((t) => [t, ""]),
    ...(l.details?.length ? [...l.details.map(([name, value]) => `${name}: ${value}`), ""] : []),
    ...(l.list?.items.length ? [`${l.list.title}:`, ...l.list.items.map((i) => `- ${i}`), ""] : []),
    ...(l.more ?? []).flatMap((t) => [t, ""]),
    ...(l.quote ? [`${l.quote.title}:`, l.quote.text, ""] : []),
    ...(l.options?.plans.length
      ? [`${l.options.title}:`, l.options.intro, "", ...l.options.plans.flatMap((o) => [`${o.name} (${priceLabel(o)})`, VOICE[o.id] ?? o.features.join(", "), ""])]
      : []),
    ...(l.after ?? []).flatMap((t) => [t, ""]),
    ...(l.signed ? [FOUNDER.first, `${FOUNDER.full}, ${FOUNDER.title}`, ""] : []),
    ...(l.button ? [`${l.button.label}: ${l.button.url}`, ""] : []),
    ...(l.note ?? []).flatMap((t) => [t, ""]),
    ...(l.link ? [`${l.link.label}: ${l.link.url}`, ""] : []),
    "--",
    `${l.reason} Questions? Reply to this email or write to ${CONTACT}.`,
    `${SITE} · ${SITE_URL}`,
    "Futures and options trading involves substantial risk of loss and is not suitable for all investors. Past performance is not indicative of future results.",
  ].join("\n");

  return { subject: l.subject, html, text };
}

/** A titled group of labelled lines in the staff section, e.g. "Form" with Name, Email, Message. */
export interface StaffSection {
  title: string;
  fields: [label: string, value: string][];
}

/**
 * The copy staff get of an email a person was sent. On top, above the logo, is the administration section: what
 * happened, then the vital details as labelled lines (each form box exactly as it was filled in, and what we know
 * about the member). Under it is the email exactly as that person received it.
 */
export function staffCopy(sent: Rendered, note: { subject: string; what: string; sections: StaffSection[]; tip?: string }): Rendered {
  const ink = "#14122b";
  const soft = "#55536e";
  const sections = note.sections.filter((sec) => sec.fields.length);
  const html =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f2ff" style="background-color:#f4f2ff;border-bottom:3px solid ${C.violet};"><tr><td align="center" style="padding:20px 12px 18px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;"><tr><td style="padding:0 4px;">` +
    `<p style="margin:0 0 8px;font-family:${MONO};font-size:12px;line-height:16px;letter-spacing:2px;text-transform:uppercase;color:#5b34c9;">For the ${SITE} team</p>` +
    `<p style="margin:0 0 14px;font-family:${FONT};font-size:20px;line-height:26px;font-weight:700;color:${ink};">${esc(note.what)}</p>` +
    sections
      .map(
        (sec) =>
          `<p style="margin:0 0 6px;font-family:${FONT};font-size:12px;line-height:16px;letter-spacing:1px;text-transform:uppercase;font-weight:700;color:${soft};">${esc(sec.title)}</p>` +
          `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="margin:0 0 14px;background-color:#ffffff;border:1px solid #dcd6f5;border-radius:8px;">` +
          sec.fields
            .map(
              ([name, value], i) =>
                `<tr><td valign="top" width="118" style="padding:9px 8px 9px 14px;font-family:${FONT};font-size:13px;line-height:20px;color:${soft};${i ? "border-top:1px solid #ece8fb;" : ""}">${esc(name)}:</td>` +
                `<td valign="top" style="padding:9px 14px 9px 4px;font-family:${FONT};font-size:15px;line-height:20px;color:${ink};white-space:pre-wrap;word-break:break-word;${i ? "border-top:1px solid #ece8fb;" : ""}">${esc(value)}</td></tr>`,
            )
            .join("") +
          `</table>`,
      )
      .join("") +
    (note.tip ? `<p style="margin:0 0 6px;font-family:${FONT};font-size:14px;line-height:20px;color:${soft};">${esc(note.tip)}</p>` : "") +
    `<p style="margin:0;font-family:${FONT};font-size:14px;line-height:20px;color:${soft};">Below is the email they were sent.</p>` +
    `</td></tr></table></td></tr></table>`;
  return {
    subject: note.subject,
    html: sent.html.replace(STAFF_NOTE_SLOT, html),
    text: [
      note.what,
      "",
      ...sections.flatMap((sec) => [`${sec.title.toUpperCase()}`, ...sec.fields.map(([name, value]) => `${name}: ${value}`), ""]),
      ...(note.tip ? [note.tip] : []),
      "Below is the email they were sent.",
      `Subject: ${sent.subject}`,
      "----------------------------------------",
      "",
      sent.text,
    ].join("\n"),
  };
}

const DISCORD = { label: "Join the community on Discord", url: DISCORD_URL };
const ACCOUNT_REASON = `You're getting this because you have a ${SITE} account.`;
const ACCOUNT_NOTE = "Your account page has your invoices and receipts, and it's where you change or cancel your plan.";
/** The visible paid plans above `plan`, cheapest first: what a member could move up to. */
const plansAbove = (plan: Plan | undefined) => visiblePlans().filter((o) => o.amount > 0 && o.amount > rank(plan?.id)).sort((a, b) => a.amount - b.amount);

/** What Brandon says in a paid plan's welcome, by plan id. A plan not listed gets `paidDefault`. */
const PAID_WELCOME: Record<string, { opening: (plan: Plan) => string[]; closing: string[] }> = {
  pro: {
    opening: (plan) => [
      `${FOUNDER.first} here. Thanks for subscribing to ${plan.name}. Your payment went through and everything in ${plan.name} is open to you now.`,
      `${plan.name} is where the real-time side of ${SITE} starts. Here's what you have:`,
    ],
    closing: [
      `If you ever want to work with me one on one, that's what Elite and Elite Plus add. You can move up from your account page whenever it makes sense for you, and I'll contact you directly to set up our sessions.`,
      `Glad you're here.`,
    ],
  },
  elite: {
    opening: (plan) => [
      `${FOUNDER.first} here. Thanks for joining ${plan.name}. Your payment went through and your plan is active.`,
      `The part of ${plan.name} I care most about is our monthly 1-on-1. I'll contact you directly at this email address to set up the first one. Before we talk, think about what you most want to work on, so we can spend the time there.`,
      `Here's everything you have:`,
    ],
    closing: [`I'm looking forward to working with you.`],
  },
  eliteplus: {
    opening: (plan) => [
      `${FOUNDER.first} here. Thanks for joining ${plan.name}. Your payment went through and your plan is active.`,
      `${plan.name} means you and I meet every week, four sessions a month. I'll contact you directly at this email address to get the first one on the calendar and to settle on a regular time that works for you. Before we talk, think about what you most want to work on, so we can start there.`,
      `Here's everything you have:`,
    ],
    closing: [`I'm looking forward to working with you.`],
  },
  "custom-training": {
    opening: (plan) => [
      `${FOUNDER.first} here. Thanks for signing up for ${plan.name}. Your payment went through, and your signed waiver is on file.`,
      `I'll contact you directly at this email address to plan your training around what you want to work on. Before we talk, think about where you are now and where you want to get to, so we can build from that.`,
    ],
    closing: [`I'm looking forward to working with you.`],
  },
};
const paidDefault = {
  opening: (plan: Plan) => [`${FOUNDER.first} here. Thanks for subscribing to ${plan.name}. Your payment went through and your plan is active.`, `Here's what you have:`],
  closing: [`Glad you're here.`],
};

/** The wording of every email a person receives. Each takes plain values and returns { subject, html, text }. */
export const EMAILS = {
  /** Autoresponse to the contact form. From the team. */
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

  /** A member joined a free plan. From Brandon, with the paid plans laid out for when they want more. */
  welcomeFree: ({ name, planId }: { name: string | null | undefined; planId: string }): Rendered => {
    const plan = findPlan(planId);
    const planName = plan?.name ?? "free";
    return renderEmail({
      subject: `Welcome to ${SITE}`,
      preheader: `${FOUNDER.first} here. Your ${planName} membership is active, and here's what's in it.`,
      plan,
      body: [
        hello(name),
        `I'm ${FOUNDER.first}, the founder of ${SITE}. Thanks for creating an account. You're on the ${planName} plan, which is free, and here's what it gives you:`,
      ],
      list: plan?.features.length ? { title: `What ${planName} includes`, items: plan.features } : undefined,
      more: [`Have a look around and get a feel for how we work.`],
      options: {
        title: "When you want more",
        intro: `These are the paid plans. There's no pressure either way; pick one if and when it fits how you trade. If you'd like one-on-one time with me, Elite and Elite Plus are how that happens: I'll contact you directly, we'll set up our meetings, and I'll work with you on your trading.`,
        plans: plansAbove(plan),
      },
      after: [`You can move up from your account page at any time. Glad you're here.`],
      signed: true,
      button: { label: "Compare the plans", url: PRICING_URL },
      link: DISCORD,
      reason: ACCOUNT_REASON,
    });
  },

  /** A member's first paid subscription started (their Checkout payment went through). From Brandon, wearing the plan's card. */
  welcomePaid: ({ name, planId }: { name: string | null | undefined; planId: string | null | undefined }): Rendered => {
    const plan = findPlan(planId);
    if (!plan) {
      return renderEmail({
        subject: `Your ${SITE} plan is active`,
        preheader: `Your payment went through and your plan is active now.`,
        eyebrow: "Payment received",
        heading: "Your plan is active.",
        body: [hello(name), `Thanks for subscribing. Your payment went through and your plan is active now.`],
        button: { label: "Open my account", url: ACCOUNT_URL },
        note: [ACCOUNT_NOTE],
        reason: ACCOUNT_REASON,
      });
    }
    const words = PAID_WELCOME[plan.id] ?? paidDefault;
    return renderEmail({
      subject: `Welcome to ${SITE} ${plan.name}`,
      preheader: `${FOUNDER.first} here. Your payment went through and ${plan.name} is active now.`,
      plan,
      body: [hello(name), ...words.opening(plan)],
      list: { title: `What ${plan.name} includes`, items: plan.features },
      more: words.closing,
      signed: true,
      button: { label: "Open my account", url: ACCOUNT_URL },
      note: [`${ACCOUNT_NOTE} You're billed ${priceLabel(plan)}, plus tax where it applies, until you cancel.`],
      link: DISCORD,
      reason: ACCOUNT_REASON,
    });
  },

  /** A one-time product was bought. From the team. */
  purchase: ({ name, itemName }: { name: string | null | undefined; itemName: string }): Rendered =>
    renderEmail({
      subject: `Your ${SITE} purchase: ${itemName}`,
      preheader: `Your payment went through. ${itemName} is on your account.`,
      eyebrow: "Payment received",
      heading: "Thanks for your purchase.",
      body: [hello(name), `Your payment went through and ${itemName} is on your account now.`],
      details: [["Purchase", itemName]],
      button: { label: "Open my account", url: ACCOUNT_URL },
      note: [`Your receipt is on your account page.`],
      reason: ACCOUNT_REASON,
    }),
};
