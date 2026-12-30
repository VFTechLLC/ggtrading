/* GG Trading — staff page (/staff/emails): one button that sends a sample of every email type to the team
   addresses, so the wording and look can be checked in a real inbox. The server decides who may use it (the
   email-test function); this page only shows the button and what came back. Not linked from anywhere, and search
   engines are asked not to list it. */

import Footer from "@/components/Footer";
import Navbar from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { callFunction } from "@/lib/supabase";
import { usePortal } from "@/portal";
import { useNoIndex } from "@/portal/pages/JoinPlanPage";
import { Loader2 } from "lucide-react";
import { useState } from "react";

export default function StaffEmails() {
  useNoIndex();
  const { user, skin, openAuth } = usePortal();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; sent?: string[] } | null>(null);

  async function send() {
    setBusy(true);
    setResult(null);
    try {
      const res = await callFunction<{ sent: string[]; to: string[] }>("email-test", {});
      setResult({ ok: true, text: `Sent ${res.sent.length} test emails to ${res.to.join(" and ")}. They can take a minute to arrive.`, sent: res.sent });
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : "Something went wrong. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Navbar />
      <main className="min-h-[60vh] bg-[oklch(0.09_0.03_265)] text-white">
        <div className="container max-w-xl py-14 sm:py-20">
          <p className={`text-xs font-mono tracking-widest uppercase mb-3 ${skin.muted}`}>Staff</p>
          <h1 className="text-3xl font-bold mb-3" style={skin.heading}>Test emails</h1>
          <p className={`mb-8 ${skin.muted}`}>
            Sends one sample of every email (contact form, a welcome for each plan, a one-time purchase) to the team addresses only. Each one
            shows the administration section on top and the member's email underneath. No account, plan or payment is touched.
          </p>
          {!user ? (
            <Button className={skin.primaryButton} onClick={() => openAuth({ mode: "signin", next: "/staff/emails" })}>Log in to continue</Button>
          ) : (
            <Button className={skin.primaryButton} disabled={busy} onClick={() => void send()}>
              {busy ? <Loader2 className="animate-spin" size={16} /> : null} Send test emails to the team
            </Button>
          )}
          {result && (
            <div role={result.ok ? "status" : "alert"} className="mt-6">
              <p className={result.ok ? "text-[#4ade80]" : "text-[oklch(0.72_0.2_22)]"}>{result.text}</p>
              {result.sent && <p className={`mt-2 text-sm ${skin.muted}`}>{result.sent.join(" · ")}</p>}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
