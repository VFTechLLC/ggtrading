/* Signing an extra agreement that needs a typed name ("signature": "typed-name" in shared/catalog.json), e.g. the
   Custom Training Waiver. The member gets the whole text in one scrolling dialog with nothing else in it, ticks the
   box under each key clause, types their full legal name under the capitalised signature statement, ticks the final
   box and selects Sign. Nothing is saved here: the name goes back to the caller, and billing-checkout /
   billing-change-plan check it again and save it with the acceptance when the member pays or switches. */

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Agreement } from "@shared/catalog";
import { useState } from "react";
import { usePortal } from "../PortalProvider";
import AgreementText from "./AgreementText";

/** The typed name as the server will save it: trimmed, inner spaces collapsed. "" when it can't be a full name. */
export function cleanSignedName(raw: string): string {
  const name = raw.replace(/\s+/g, " ").trim();
  return name.length >= 3 && name.length <= 120 && /[A-Za-z\u00C0-\uFFFF]/.test(name) ? name : "";
}

export default function SignAgreementDialog({
  agreement,
  initialName = "",
  onSigned,
  onClose,
}: {
  agreement: Agreement;
  initialName?: string;
  onSigned: (name: string) => void;
  onClose: () => void;
}) {
  const { config, skin } = usePortal();
  const sections = config.agreements?.text[agreement.id] ?? [];
  const [acks, setAcks] = useState<Record<number, boolean>>({});
  const [name, setName] = useState(initialName);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");

  function sign() {
    const unticked = sections.findIndex((s, i) => s.ack && !acks[i]);
    if (unticked >= 0) return setError(`Please tick the box under "${sections[unticked].title}".`);
    const signedName = cleanSignedName(name);
    if (!signedName) return setError("Please type your full legal name.");
    if (!agree) return setError("Please tick the final box to agree.");
    onSigned(signedName);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`flex max-h-[92vh] flex-col sm:max-w-2xl ${skin.dialog}`}>
        <DialogHeader className="shrink-0">
          <DialogTitle style={skin.heading}>{agreement.title}</DialogTitle>
          <DialogDescription className={skin.muted}>
            Version {agreement.version}. Read all of it, tick each box, then sign at the end. Take as long as you need.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-2 min-h-0 flex-1 overflow-y-auto px-2 text-sm" tabIndex={0} aria-label={`${agreement.title} text`}>
          <AgreementText sections={sections} acks={acks} onAck={(i, v) => setAcks((a) => ({ ...a, [i]: v }))} idPrefix={`sign-${agreement.id}`} headingStyle={skin.heading} />
          <div className="mt-7 rounded-md border border-white/25 bg-white/5 p-4">
            <h2 className="mb-2 text-base font-semibold text-white sm:text-lg" style={skin.heading}>SIGNATURE: RELEASE AND WAIVER OF LIABILITY</h2>
            {config.agreements?.signatureStatement && <p className="font-bold leading-relaxed text-white">{config.agreements.signatureStatement}</p>}
            <label htmlFor={`sign-name-${agreement.id}`} className="mt-4 mb-1.5 block text-sm font-semibold text-white">Full legal name</label>
            <Input id={`sign-name-${agreement.id}`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} className="border-white/30 bg-black/30 text-white" />
            <label htmlFor={`sign-agree-${agreement.id}`} className="mt-4 flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white">
              <Checkbox id={`sign-agree-${agreement.id}`} checked={agree} onCheckedChange={(v) => setAgree(v === true)} className="mt-0.5 border-white/50" />
              <span>I have read this entire agreement and I agree to it. My typed name above is my signature on this release and waiver of liability.</span>
            </label>
          </div>
        </div>
        {error && <p role="alert" className="shrink-0 text-sm text-[oklch(0.72_0.2_22)]">{error}</p>}
        <DialogFooter className="shrink-0 gap-2">
          <Button variant="ghost" className="text-white/70 hover:text-white" onClick={onClose}>Not now</Button>
          <Button className={skin.primaryButton} onClick={sign}>Sign</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
