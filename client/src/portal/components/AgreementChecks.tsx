/* One row per extra agreement a plan needs (a waiver), from the plan's `agreements` in shared/catalog.json.
   A plain agreement is one tick box with a link to its text. An agreement with "signature": "typed-name" is a
   "Read and sign" button instead: it opens SignAgreementDialog (whole text, clause tick boxes, typed full legal
   name), and the row then shows who signed. Renders nothing for a plan without any, so every dialog can include it.
   The server checks the same list again (billing-checkout, billing-change-plan) and keeps the record; this only
   collects the ticks and the typed name. */

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { agreementsFor, type Agreement } from "@shared/catalog";
import { Check } from "lucide-react";
import { useState } from "react";
import { usePortal } from "../PortalProvider";
import SignAgreementDialog from "./SignAgreementDialog";

/** Per agreement id: true once ticked, or the typed full legal name once signed. */
export type AgreementsSigned = Record<string, boolean | string>;

/** The first agreement of `planId` not ticked or signed yet, or undefined when all are. */
export const missingAgreement = (planId: string, value: AgreementsSigned): Agreement | undefined =>
  agreementsFor(planId).find((a) => (a.signature === "typed-name" ? typeof value[a.id] !== "string" || !value[a.id] : !value[a.id]));

/** What to tell the member about an agreement that is still missing. */
export const agreementPrompt = (a: Agreement) =>
  a.signature === "typed-name" ? `Please read and sign the ${a.title} first.` : `Please agree to the ${a.title} first.`;

/** {agreementId: version} for the request body, once every agreement is ticked or signed. */
export const acceptedAgreements = (planId: string): Record<string, string> =>
  Object.fromEntries(agreementsFor(planId).map((a) => [a.id, a.version]));

/** {agreementId: typed name} for the request body (`agreementSignatures`): the agreements signed with a typed name. */
export const acceptedSignatures = (planId: string, value: AgreementsSigned): Record<string, string> =>
  Object.fromEntries(agreementsFor(planId).flatMap((a) => (typeof value[a.id] === "string" && value[a.id] ? [[a.id, value[a.id] as string]] : [])));

export default function AgreementChecks({
  planId,
  value,
  onChange,
  idPrefix = "agree",
  className = "",
}: {
  planId: string;
  value: AgreementsSigned;
  onChange: (next: AgreementsSigned) => void;
  idPrefix?: string;
  className?: string;
}) {
  const { config, skin } = usePortal();
  const [signing, setSigning] = useState<Agreement | null>(null);
  const agreements = agreementsFor(planId);
  if (!agreements.length) return null;
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {agreements.map((a) => {
        const id = `${idPrefix}-${a.id}`;
        const href = config.site.agreementsPath ? `${config.site.agreementsPath}/${a.id}` : undefined;
        if (a.signature === "typed-name" && config.agreements?.text[a.id]) {
          const name = typeof value[a.id] === "string" ? (value[a.id] as string) : "";
          return name ? (
            <p key={a.id} className="flex items-start gap-2.5 text-sm leading-snug text-white/75">
              <Check size={16} className="mt-0.5 shrink-0 text-[oklch(0.75_0.17_150)]" aria-hidden />
              <span>
                {a.title} signed as <strong className="text-white">{name}</strong>.{" "}
                <button type="button" className={skin.link} onClick={() => setSigning(a)}>Read or sign again</button>
              </span>
            </p>
          ) : (
            <Button key={a.id} id={id} type="button" variant="outline" className={`w-full whitespace-normal h-auto py-2.5 ${skin.outlineButton}`} onClick={() => setSigning(a)}>
              Read and sign the {a.title}
            </Button>
          );
        }
        return (
          <label key={a.id} htmlFor={id} className="flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75">
            <Checkbox id={id} checked={!!value[a.id]} onCheckedChange={(v) => onChange({ ...value, [a.id]: v === true })} className="mt-0.5 border-white/30" />
            <span>
              I have read and agree to the{" "}
              {href ? <a href={href} target="_blank" rel="noopener" className={skin.link}>{a.title}</a> : a.title}.
            </span>
          </label>
        );
      })}
      {signing && (
        <SignAgreementDialog
          agreement={signing}
          initialName={typeof value[signing.id] === "string" ? (value[signing.id] as string) : ""}
          onSigned={(name) => {
            onChange({ ...value, [signing.id]: name });
            setSigning(null);
          }}
          onClose={() => setSigning(null)}
        />
      )}
    </div>
  );
}
