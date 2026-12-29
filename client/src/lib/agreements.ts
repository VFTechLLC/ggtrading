// The text of the extra agreements some plans need on top of the Terms of Service (a waiver).
// Which plan needs which agreement, its title and its version are in shared/catalog.json ("agreements").
// To put the real waiver in: replace the sections below, then change that agreement's "version" in
// shared/catalog.json (for example "2027-01-05") and run `pnpm sync:catalog`. The version is saved with every
// acceptance, so each member's record says which text they agreed to.

export interface AgreementSection {
  title: string;
  body: string;
}

export const AGREEMENT_TEXT: Record<string, AgreementSection[]> = {
  // PLACEHOLDER: the waiver for Custom Training with Brandon will be supplied separately.
  "custom-training-waiver": [
    {
      title: "Placeholder",
      body: "This waiver is a placeholder while the final document is prepared. The final waiver will replace this page before Custom Training with Brandon is offered.",
    },
  ],
};
