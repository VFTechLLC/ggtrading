/* GG Trading — an extra agreement some plans need (/agreements/<id>), e.g. the Custom Training Waiver.
   Title and version come from shared/catalog.json; the text from client/src/lib/agreements.ts. This page is the
   copy to read, save or print. Signing happens on the plan's private page and in the upgrade and switch dialogs
   (SignAgreementDialog), which show the same text. Search engines are asked not to list it. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { AGREEMENT_TEXT, SIGNATURE_STATEMENT } from "@/lib/agreements";
import AgreementText from "@/portal/components/AgreementText";
import { useNoIndex } from "@/portal/pages/JoinPlanPage";
import { findAgreement } from "@shared/catalog";
import NotFound from "./NotFound";

export default function Agreement({ params }: { params: { id: string } }) {
  useNoIndex();
  const agreement = findAgreement(params.id);
  const sections = agreement ? AGREEMENT_TEXT[agreement.id] : undefined;
  if (!agreement || !sections) return <NotFound />;
  return (
    <div className="min-h-screen bg-[oklch(0.07_0.03_265)] text-white">
      <Navbar />
      <main className="container max-w-3xl py-14 sm:py-20">
        <span className="text-xs font-mono tracking-widest uppercase text-[oklch(0.62_0.22_292)] mb-3 block">Legal</span>
        <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          {agreement.title}
        </h1>
        <p className="text-xs text-white/40 font-mono mb-10">Version {agreement.version}</p>
        <AgreementText sections={sections} headingStyle={{ fontFamily: "'Space Grotesk', sans-serif" }} />
        {agreement.signature === "typed-name" && (
          <section className="mt-8 rounded-md border border-white/25 bg-white/5 p-4">
            <h2 className="mb-2 text-base font-semibold text-white sm:text-lg" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
              SIGNATURE: RELEASE AND WAIVER OF LIABILITY
            </h2>
            <p className="font-bold leading-relaxed text-white">{SIGNATURE_STATEMENT}</p>
            <p className="mt-3 text-sm text-white/70">
              You sign this agreement when you join or switch to the plan: you tick the boxes shown above, type your full legal name and select Sign.
              Your name, the version above and the date and time are saved with your account.
            </p>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
