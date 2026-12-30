// Staff tool: sends one sample of every email type to the team addresses (ADMIN_EMAIL), so the wording and look
// can be checked in a real inbox without signing anyone up or charging a card. Each sample is the staff copy: the
// administration section on top, then the email as a member would receive it. Subjects start with "[TEST]".
// Nothing is sent to anyone else, and no account, plan or payment is touched.
//
// Who may run it: a signed-in member with a confirmed email address that is one of the team addresses, is listed
// in the STAFF_EMAILS secret (comma-separated), or is on the vftech.io domain. The site's page for it is
// /staff/emails.

import { ADMIN_EMAIL, branded, json, sendEmails, serveMember } from "../_shared/common.ts";
import { PLANS } from "../_shared/catalog.ts";
import { EMAILS, staffCopy, type Rendered, type StaffSection } from "../_shared/email.ts";
import { memberFields, staffDateTime } from "../_shared/member.ts";

const list = (value: string | undefined) => (value ?? "").split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);

function isStaff(email: string | undefined, confirmed: boolean): boolean {
  if (!email || !confirmed) return false;
  const address = email.toLowerCase();
  return list(ADMIN_EMAIL).includes(address) || list(Deno.env.get("STAFF_EMAILS")).includes(address) || address.endsWith("@vftech.io");
}

serveMember("email-test", async ({ req, user }) => {
  if (!isStaff(user.email, Boolean(user.email_confirmed_at))) return json(req, 403, { error: "This page is for GG Trading staff." });

  const name = (user.user_metadata?.full_name as string | undefined) ?? (user.user_metadata?.name as string | undefined) ?? "Sample Member";
  // The member card shown in every sample is the real card of whoever pressed the button.
  const card: StaffSection = { title: "Member (sample: your own account)", fields: await memberFields(user.id).catch(() => []) };
  const message = "This is a sample contact message, sent from the staff test page.\nIt has two lines so you can see how line breaks come through.";

  const samples: { label: string; sent: Rendered; what: string; sections: StaffSection[]; tip?: string }[] = [
    {
      label: "Contact form",
      sent: EMAILS.contactReceived({ name, message }),
      what: "New contact form message",
      sections: [{ title: "Form", fields: [["Name", name], ["Email", user.email!], ["Message", message], ["Sent", staffDateTime()]] }, card],
      tip: `Reply to this email to answer ${name}.`,
    },
    // One welcome per plan in the catalog, free and paid, hidden ones included.
    ...PLANS.map((plan) => ({
      label: plan.name,
      sent: plan.amount > 0 ? EMAILS.welcomePaid({ name, planId: plan.id }) : EMAILS.welcomeFree({ name, planId: plan.id }),
      what: plan.amount > 0 ? `New paid ${plan.name} subscription` : `New ${plan.name} sign-up`,
      sections: [card],
      tip: plan.spotlight || plan.agreements?.length ? `${plan.name} includes time with Brandon, and the email below tells them he will contact them directly.` : undefined,
    })),
    {
      label: "One-time purchase",
      sent: EMAILS.purchase({ name, itemName: "Sample one-time product" }),
      what: "New purchase: Sample one-time product",
      sections: [{ title: "Purchase", fields: [["Item", "Sample one-time product"], ["Amount", "$25"], ["Paid", staffDateTime()]] }, card],
    },
  ];

  const ok = await sendEmails(
    samples.map((s) => ({
      template: "admin" as const,
      email: {
        to: ADMIN_EMAIL,
        ...branded(staffCopy(s.sent, { subject: `[TEST] ${s.label}: ${s.sent.subject}`, what: `TEST. ${s.what}`, sections: s.sections, tip: s.tip })),
        replyTo: user.email,
      },
    })),
  );
  if (!ok) {
    return json(req, 502, { error: "The emails were not sent. Either the RESEND_API_KEY secret isn't set in Supabase, or Resend refused them; the email-test function log says which." });
  }
  return json(req, 200, { ok: true, sent: samples.map((s) => s.label), to: list(ADMIN_EMAIL) });
});
