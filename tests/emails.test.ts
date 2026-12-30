// The emails people receive (supabase/functions/_shared/email.ts): each renders, says the same thing in HTML and in
// plain text, and never lets typed text through as HTML. Also writes tests/email-previews/*.html so the designs can
// be opened in a browser: `pnpm test` then open tests/email-previews/index.html.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMAILS, esc, firstName, staffCopy } from "../supabase/functions/_shared/email.ts";

const samples = {
  "contact-received": EMAILS.contactReceived({ name: "Jordan Lee", message: "Hi, I trade ES on a 5-minute chart.\nDoes Pro include the key open levels, or is that Elite only?\n\nThanks, Jordan" }),
  "welcome-basic": EMAILS.welcomeFree({ name: "Jordan Lee", planId: "free" }),
  "welcome-pro": EMAILS.welcomePaid({ name: "Jordan Lee", planId: "pro" }),
  "welcome-elite": EMAILS.welcomePaid({ name: "Jordan Lee", planId: "elite" }),
  "welcome-elite-plus": EMAILS.welcomePaid({ name: "Jordan Lee", planId: "eliteplus" }),
  "welcome-custom-training": EMAILS.welcomePaid({ name: "", planId: "custom-training" }),
  purchase: EMAILS.purchase({ name: "Jordan Lee", itemName: "Example one-time product" }),
};
// What the team receives: a note on top, then the email exactly as the person got it.
const staff = {
  "staff-contact": staffCopy(samples["contact-received"], {
    subject: "New GG Trading contact message from Jordan Lee",
    what: "New contact form message",
    sections: [
      { title: "Form", fields: [["Name", "Jordan Lee"], ["Email", "jordan@example.com"], ["Message", "Hi, I trade ES on a 5-minute chart.\nDoes Pro include the key open levels, or is that Elite only?\n\nThanks, Jordan"], ["Sent", "Dec 29, 2026, 10:49 PM PT"]] },
      { title: "Member (signed in when they wrote)", fields: [["Name", "Jordan Lee"], ["Email", "jordan@example.com"], ["Sign-in", "Google"], ["Subscription", "Pro ($79/month)"], ["Account status", "Paid and active"], ["Renews", "Jan 28, 2027"], ["Last payment", "$86.19 on Dec 28, 2026 (paid)"], ["Payment method", "Visa •••• 1234"], ["Member since", "Dec 2, 2026 (27 days)"]] },
    ],
    tip: "Reply to this email to answer Jordan Lee.",
  }),
  "staff-elite-plus": staffCopy(samples["welcome-elite-plus"], {
    subject: "New paid GG Trading Elite Plus subscription",
    what: "New paid Elite Plus subscription",
    sections: [{ title: "Member", fields: [["Name", "Jordan Lee"], ["Email", "jordan@example.com"], ["Sign-in", "Email and password"], ["Subscription", "Elite Plus ($399/month)"], ["Account status", "Paid and active"], ["Renews", "Jan 29, 2027"], ["Last payment", "$435.31 on Dec 29, 2026 (paid)"], ["Payment method", "Mastercard •••• 1234"], ["Member since", "Dec 29, 2026 (today)"]] }, { title: "Empty sections are left out", fields: [] }],
    tip: "Elite Plus includes time with Brandon, and the email below tells them he will contact them directly.",
  }),
};

describe("emails", () => {
  it("render a subject, HTML and matching plain text", () => {
    for (const [name, mail] of Object.entries(samples)) {
      expect(mail.subject, name).toBeTruthy();
      expect(mail.html, name).toContain("<!DOCTYPE html>");
      expect(mail.html, name).not.toMatch(/undefined|\[object Object\]|NaN/);
      expect(mail.text, name).not.toMatch(/undefined|\[object Object\]|NaN|<[a-z]/);
      expect(mail.text, name).toContain("substantial risk of loss");
    }
    expect(samples["welcome-pro"].text).toContain("$79/month");
    expect(samples["welcome-elite-plus"].text).toContain("Weekly 1-on-1 with Brandon");
    expect(samples["welcome-custom-training"].text).toMatch(/^GG Trading Custom Training with Brandon \(\$250\/month\)\n\nHi,\n/);
    // The free welcome lays out every visible paid plan, cheapest first, and never the hidden one.
    const basic = samples["welcome-basic"].text;
    expect(basic.indexOf("Pro ($79/month)")).toBeGreaterThan(0);
    expect(basic.indexOf("Elite ($149/month)")).toBeGreaterThan(basic.indexOf("Pro ($79/month)"));
    expect(basic.indexOf("Elite Plus ($399/month)")).toBeGreaterThan(basic.indexOf("Elite ($149/month)"));
    expect(basic).not.toContain("Custom Training");
    // Plan emails wear the plan's card art.
    expect(samples["welcome-elite"].html).toContain("ornament-coin.png");
    expect(samples["welcome-elite-plus"].html).toContain("ornament-diamond.png");
    expect(samples["welcome-pro"].html).not.toContain("ornament-");
  });

  it("never lets typed text through as HTML", () => {
    const mail = EMAILS.contactReceived({ name: `<b>Mallory</b>`, message: `<img src=x onerror=alert(1)> "quoted" & more` });
    expect(mail.html).not.toContain("<img src=x");
    expect(mail.html).not.toContain("<b>Mallory</b>");
    expect(mail.html).toContain("&lt;img src=x onerror=alert(1)&gt; &quot;quoted&quot; &amp; more");
    expect(esc(`'"<>&`)).toBe("&#39;&quot;&lt;&gt;&amp;");
    expect(firstName("  Kevin Van Flandern ")).toBe("Kevin");
    expect(firstName(null)).toBe("");
  });

  it("gives staff a note on top of exactly what the person received", () => {
    const sent = samples["welcome-elite-plus"];
    const copy = staff["staff-elite-plus"];
    expect(sent.html).toContain("<!--staff-note-->");
    expect(sent.html).not.toContain("For the GG Trading team");
    expect(copy.subject).toBe("New paid GG Trading Elite Plus subscription");
    expect(copy.html.indexOf("New paid Elite Plus subscription")).toBeLessThan(copy.html.indexOf("gg-logo.png"));
    expect(copy.html.replace(/<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f2ff".*?<\/table><\/td><\/tr><\/table>/s, "<!--staff-note-->")).toBe(sent.html);
    expect(copy.text.endsWith(sent.text)).toBe(true);
    expect(copy.text.startsWith("New paid Elite Plus subscription\n\nMEMBER\nName: Jordan Lee\nEmail: jordan@example.com\n")).toBe(true);
    expect(copy.html).not.toContain("Empty sections are left out");
    // Every form box is there with its label, exactly as typed, and typed text can't become HTML.
    const form = staff["staff-contact"];
    expect(form.text).toContain("FORM\nName: Jordan Lee\nEmail: jordan@example.com\nMessage: Hi, I trade ES on a 5-minute chart.");
    const typed = staffCopy(samples["contact-received"], { subject: "s", what: "New contact form message", sections: [{ title: "Form", fields: [["Name", `<b>x</b>`], ["Email", "a@b.co"]] }] });
    expect(typed.html).toContain("Name:</td>");
    expect(typed.html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("writes previews", () => {
    const dir = new URL("./email-previews/", import.meta.url);
    mkdirSync(dir, { recursive: true });
    // The real emails load their images from ggtrading.io/email/; previews embed them so they work offline.
    const embed = (html: string) =>
      html.replace(/https:\/\/ggtrading\.io\/email\/([a-z-]+\.png)/g, (_, file) => `data:image/png;base64,${readFileSync(new URL(`../client/public/email/${file}`, import.meta.url)).toString("base64")}`);
    for (const [name, mail] of Object.entries({ ...samples, ...staff })) {
      writeFileSync(new URL(`${name}.html`, dir), embed(mail.html));
      writeFileSync(new URL(`${name}.txt`, dir), `Subject: ${mail.subject}\n\n${mail.text}\n`);
    }
    writeFileSync(
      new URL("index.html", dir),
      `<!DOCTYPE html><meta charset="utf-8"><title>GG Trading email previews</title><body style="font-family:sans-serif;background:#111;color:#eee;margin:24px">` +
        `<h1>GG Trading email previews</h1>` +
        Object.entries(samples).map(([name, mail]) => `<p><a style="color:#b7a3ff" href="${name}.html">${name}</a> &mdash; ${esc(mail.subject)}</p>`).join("") +
        `</body>`,
    );
    expect(Object.keys(samples).length).toBeGreaterThan(0);
  });
});
