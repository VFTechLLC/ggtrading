/* GG Trading — an extra agreement some plans need (/agreements/<id>), e.g. the Custom Training Waiver.
   Title and version come from shared/catalog.json; the text from client/src/lib/agreements.ts. The tick boxes on
   the plan's private page and in the upgrade dialog link here. Search engines are asked not to list it. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { AGREEMENT_TEXT } from "@/lib/agreements";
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
        <div className="flex flex-col gap-8">
          {sections.map((s) => (
            <section key={s.title}>
              <h2 className="text-lg font-semibold mb-2" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{s.title}</h2>
              <p className="text-white/65 leading-relaxed whitespace-pre-line">{s.body}</p>
            </section>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
