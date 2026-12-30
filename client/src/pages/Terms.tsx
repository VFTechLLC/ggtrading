/* GG Trading — Terms of Service (/terms). The text and its version are in client/src/lib/terms.ts. This page is
   the copy to read, save or print. Members agree where they create an account, on a plan's private page and in
   the upgrade dialog (TermsCheck): a tick box and their typed full legal name. */

import LegalPage, { legalHeading } from "@/components/LegalPage";
import { TERMS_SECTIONS, TERMS_SIGNATURE_STATEMENT, TERMS_VERSION } from "@/lib/terms";
import AgreementText from "@/portal/components/AgreementText";

export default function Terms() {
  return (
    <LegalPage title="Terms of Service" version={TERMS_VERSION}>
      <AgreementText sections={TERMS_SECTIONS} headingStyle={legalHeading} />
      <section className="mt-8 rounded-md border border-white/25 bg-white/5 p-4">
        <h2 className="mb-2 text-base font-semibold text-white sm:text-lg" style={legalHeading}>
          HOW YOU AGREE AND SIGN
        </h2>
        <p className="font-bold leading-relaxed text-white">{TERMS_SIGNATURE_STATEMENT}</p>
        <p className="mt-3 text-sm text-white/70">
          You do this when you create your account, and again when you subscribe on a plan's page or upgrade. Your name, the version above and the
          date and time are saved with your account.
        </p>
      </section>
    </LegalPage>
  );
}
