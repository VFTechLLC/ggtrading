/* The page shell the legal texts share (Terms of Service, and each extra agreement): header, "Legal" eyebrow,
   title, version line, footer. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import type { ReactNode } from "react";

export const legalHeading = { fontFamily: "'Space Grotesk', sans-serif" };

export default function LegalPage({ title, version, children }: { title: string; version: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[oklch(0.07_0.03_265)] text-white">
      <Navbar />
      <main className="container max-w-3xl py-14 sm:py-20">
        <span className="text-xs font-mono tracking-widest uppercase text-[oklch(0.62_0.22_292)] mb-3 block">Legal</span>
        <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={legalHeading}>
          {title}
        </h1>
        <p className="text-xs text-white/40 font-mono mb-10">Version {version}</p>
        {children}
      </main>
      <Footer />
    </div>
  );
}
