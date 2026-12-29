/* The sections of one extra agreement (a waiver), as text. Used twice: read-only on the agreement's own page, and
   inside SignAgreementDialog, where a section with `ack` gets a tick box of its own (it replaces initials on paper).
   Sections marked `emphasis` are bold and full white: release wording has to stand out to hold up, so don't tone
   them down. The text itself is site content, passed in by the caller. */

import { Checkbox } from "@/components/ui/checkbox";
import type { AgreementSectionText } from "../config/types";

export default function AgreementText({
  sections,
  acks,
  onAck,
  idPrefix = "ack",
  headingStyle,
}: {
  sections: AgreementSectionText[];
  /** Section index → ticked. Give it together with onAck to show the clause tick boxes. */
  acks?: Record<number, boolean>;
  onAck?: (index: number, ticked: boolean) => void;
  idPrefix?: string;
  headingStyle?: React.CSSProperties;
}) {
  return (
    <div className="flex flex-col gap-7">
      {sections.map((s, i) => {
        const id = `${idPrefix}-${i}`;
        return (
          <section key={s.title}>
            <h2 className={`mb-2 font-semibold ${s.emphasis ? "text-base sm:text-lg text-white" : "text-base text-white/90"}`} style={headingStyle}>
              {s.title}
            </h2>
            <p className={`leading-relaxed whitespace-pre-line ${s.emphasis ? "font-bold text-white" : "text-white/70"}`}>{s.body}</p>
            {s.ack &&
              (onAck ? (
                <label htmlFor={id} className="mt-3 flex items-start gap-2.5 rounded-md border border-white/20 bg-white/5 p-3 text-sm leading-snug cursor-pointer text-white">
                  <Checkbox id={id} checked={!!acks?.[i]} onCheckedChange={(v) => onAck(i, v === true)} className="mt-0.5 border-white/50" />
                  <span>{s.ack}</span>
                </label>
              ) : (
                <p className="mt-3 rounded-md border border-white/15 bg-white/5 p-3 text-sm leading-snug text-white/80">
                  <span className="font-semibold text-white">Tick box when you sign:</span> {s.ack}
                </p>
              ))}
          </section>
        );
      })}
    </div>
  );
}
