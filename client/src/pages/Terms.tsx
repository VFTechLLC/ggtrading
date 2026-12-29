/* GG Trading — Terms of Service (/terms). The text and its version are in client/src/lib/terms.ts; the tick boxes
   at sign-up, on a plan's private page and in the upgrade dialog link here. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { TERMS_SECTIONS, TERMS_VERSION } from "@/lib/terms";
import AgreementText from "@/portal/components/AgreementText";

export default function Terms() {
  return (
    <div className="min-h-screen bg-[oklch(0.07_0.03_265)] text-white">
      <Navbar />
      <main className="container max-w-3xl py-14 sm:py-20">
        <span className="text-xs font-mono tracking-widest uppercase text-[oklch(0.62_0.22_292)] mb-3 block">Legal</span>
        <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
          Terms of Service
        </h1>
        <p className="text-xs text-white/40 font-mono mb-10">Version {TERMS_VERSION}</p>
        <AgreementText sections={TERMS_SECTIONS} headingStyle={{ fontFamily: "'Space Grotesk', sans-serif" }} />
      </main>
      <Footer />
    </div>
  );
}
