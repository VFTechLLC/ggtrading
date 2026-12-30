/* The "I agree to the Terms of Service" tick box, used wherever a member agrees to the Terms: creating an account,
   upgrading, and a plan's private page. `children` is the rest of the sentence after the link. */

import { Checkbox } from "@/components/ui/checkbox";
import type { ReactNode } from "react";
import { usePortal } from "../PortalProvider";

export default function TermsCheck({
  id,
  checked,
  onChange,
  children,
  className = "",
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  const { config } = usePortal();
  return (
    <label htmlFor={id} className={`flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75 ${className}`.trim()}>
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5 border-white/30" />
      <span>
        I agree to the{" "}
        <a href={config.site.termsPath} target="_blank" rel="noopener" className={config.skin.link}>Terms of Service</a>
        {children}
      </span>
    </label>
  );
}
