/* Agreeing to the Terms of Service, used wherever a member agrees to them: creating an account, a plan's private
   page, and upgrading. It is a tick box and, when the site sets `terms.signature: "typed-name"`, a "Full legal
   name" field under it: the typed name is the member's signature and is saved with the Terms version and the time
   (profiles.terms_signed_name). `scope` goes after the link (" for Elite"), `note` after the sentence. */

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { PortalConfig } from "../config/types";
import { usePortal } from "../PortalProvider";
import { cleanSignedName } from "./SignAgreementDialog";

/** What still stops the member from agreeing, as a message to show, or null when the box (and name) are done. */
export function termsProblem(config: PortalConfig, checked: boolean, name: string): string | null {
  if (!checked) return "Please agree to the Terms of Service first.";
  if (config.terms.signature === "typed-name" && !cleanSignedName(name)) return "Please type your full legal name to sign the Terms of Service.";
  return null;
}

/** The name to save with the acceptance: cleaned, or undefined when the site asks for no signature. */
export const termsSignedName = (config: PortalConfig, name: string): string | undefined =>
  config.terms.signature === "typed-name" ? cleanSignedName(name) || undefined : undefined;

export default function TermsCheck({
  id,
  checked,
  onChange,
  name,
  onName,
  scope = "",
  note = "",
  className = "",
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  name: string;
  onName: (name: string) => void;
  scope?: string;
  note?: string;
  className?: string;
}) {
  const { config } = usePortal();
  const sign = config.terms.signature === "typed-name";
  return (
    <div className={`flex flex-col gap-2.5 ${className}`.trim()}>
      <label htmlFor={id} className="flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75">
        <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5 border-white/30" />
        <span>
          I have read and agree to the{" "}
          <a href={config.site.termsPath} target="_blank" rel="noopener" className={config.skin.link}>Terms of Service</a>
          {scope}, {config.terms.including ?? "including that all sales are final"}.{note ? ` ${note}` : ""}
        </span>
      </label>
      {sign && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-sm font-medium text-white/90">Full legal name (your signature)</label>
          <Input id={`${id}-name`} value={name} onChange={(e) => onName(e.target.value)} autoComplete="name" maxLength={120} placeholder="Type your full legal name" className="border-white/25 bg-black/30 text-white placeholder:text-white/35" />
          <p className="text-xs leading-snug text-white/55">Typing your name signs the Terms of Service electronically. It has the same effect as a handwritten signature.</p>
        </div>
      )}
    </div>
  );
}
