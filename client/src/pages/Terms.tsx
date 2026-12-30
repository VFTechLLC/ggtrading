/* GG Trading — Terms of Service (placeholder)
   Placeholder until the real agreement is written; the signup checkbox links here. */

import LegalPage, { legalHeading } from "@/components/LegalPage";
import { TERMS_VERSION } from "@/lib/terms";

const sections = [
  {
    title: "Placeholder",
    body: "These Terms are a placeholder while the full agreement is prepared. The final Terms will replace this page, and members will be asked to accept them.",
  },
  {
    title: "Membership and billing",
    body: "Paid plans renew every month until you cancel. Prices are shown on the pricing section and at checkout, and sales tax is added where it applies.",
  },
  {
    title: "No refunds",
    body: "All sales are final. Subscription payments and single-item purchases are not refunded, in full or in part.",
  },
  {
    title: "Cancelling",
    body: "You can cancel any time from your account page. Your plan stays active until the end of the period you've paid for, and you won't be charged again.",
  },
  {
    title: "Not financial advice",
    body: "GG Trading provides education and trade ideas, not financial advice. Futures and options trading involves substantial risk of loss and is not suitable for all investors. Past performance is not indicative of future results.",
  },
];

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" version={TERMS_VERSION}>
      <div className="flex flex-col gap-8">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-lg font-semibold mb-2" style={legalHeading}>{s.title}</h2>
            <p className="text-white/65 leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>
    </LegalPage>
  );
}
