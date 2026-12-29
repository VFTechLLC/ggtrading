/* One tick box per extra agreement a plan needs (a waiver), from the plan's `agreements` in shared/catalog.json.
   Renders nothing for a plan without any, so every dialog can include it. The server checks the same list again
   (billing-checkout, billing-change-plan) and keeps the record; these boxes only collect the tick. */

import { Checkbox } from "@/components/ui/checkbox";
import { agreementsFor, type Agreement } from "@shared/catalog";
import { usePortal } from "../PortalProvider";

/** The first agreement of `planId` not ticked yet, or undefined when all are. */
export const missingAgreement = (planId: string, value: Record<string, boolean>): Agreement | undefined =>
  agreementsFor(planId).find((a) => !value[a.id]);

/** {agreementId: version} for the request body, once every box is ticked. */
export const acceptedAgreements = (planId: string): Record<string, string> =>
  Object.fromEntries(agreementsFor(planId).map((a) => [a.id, a.version]));

export default function AgreementChecks({
  planId,
  value,
  onChange,
  idPrefix = "agree",
  className = "",
}: {
  planId: string;
  value: Record<string, boolean>;
  onChange: (next: Record<string, boolean>) => void;
  idPrefix?: string;
  className?: string;
}) {
  const { config } = usePortal();
  const agreements = agreementsFor(planId);
  if (!agreements.length) return null;
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      {agreements.map((a) => {
        const id = `${idPrefix}-${a.id}`;
        const href = config.site.agreementsPath ? `${config.site.agreementsPath}/${a.id}` : undefined;
        return (
          <label key={a.id} htmlFor={id} className="flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75">
            <Checkbox id={id} checked={!!value[a.id]} onCheckedChange={(v) => onChange({ ...value, [a.id]: v === true })} className="mt-0.5 border-white/30" />
            <span>
              I have read and agree to the{" "}
              {href ? <a href={href} target="_blank" rel="noopener" className={config.skin.link}>{a.title}</a> : a.title}.
            </span>
          </label>
        );
      })}
    </div>
  );
}
