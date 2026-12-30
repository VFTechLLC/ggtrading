// The emails people receive (supabase/functions/_shared/email.ts): each renders, says the same thing in HTML and in
// plain text, and never lets typed text through as HTML. Also writes tests/email-previews/*.html so the designs can
// be opened in a browser: `pnpm test` then open tests/email-previews/index.html.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMAILS, esc, firstName } from "../supabase/functions/_shared/email.ts";

const samples = {
  "contact-received": EMAILS.contactReceived({ name: "Jordan Lee", message: "Hi, I trade ES on a 5-minute chart.\nDoes Pro include the key open levels, or is that Elite only?\n\nThanks, Jordan" }),
  "welcome-basic": EMAILS.welcomeFree({ name: "Jordan Lee", planId: "free" }),
  "welcome-pro": EMAILS.welcomePaid({ name: "Jordan Lee", planId: "pro" }),
  "welcome-elite": EMAILS.welcomePaid({ name: "Jordan Lee", planId: "elite" }),
  "welcome-elite-plus": EMAILS.welcomePaid({ name: "Jordan Lee", planId: "eliteplus" }),
  "welcome-custom-training": EMAILS.welcomePaid({ name: "", planId: "custom-training" }),
  purchase: EMAILS.purchase({ name: "Jordan Lee", itemName: "Example one-time product" }),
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

  it("writes previews", () => {
    const dir = new URL("./email-previews/", import.meta.url);
    mkdirSync(dir, { recursive: true });
    // The real emails load their images from ggtrading.io/email/; previews embed them so they work offline.
    const embed = (html: string) =>
      html.replace(/https:\/\/ggtrading\.io\/email\/([a-z-]+\.png)/g, (_, file) => `data:image/png;base64,${readFileSync(new URL(`../client/public/email/${file}`, import.meta.url)).toString("base64")}`);
    for (const [name, mail] of Object.entries(samples)) {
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
