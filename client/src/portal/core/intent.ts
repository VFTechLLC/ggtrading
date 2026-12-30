/* The plan a visitor picked while signed out (spec §4 step 1). Kept in localStorage under a per-site prefix, and
   also on the account's metadata at sign-up so it survives a closed tab or an email confirmed on another device. */

export interface PortalIntent {
  plan?: string;
  next?: string;
  /** Ticked Terms version, saved to the profile after sign-in (also after Google's redirect). */
  terms?: string;
  at?: number;
}

export interface IntentStore {
  read(): PortalIntent | null;
  write(intent: PortalIntent | null): void;
  /** Read and clear in one step. */
  take(): PortalIntent | null;
  terms(): string | null;
  takeTerms(): string | null;
  /** Called by the dialog when the Terms box is ticked, so it survives Google's redirect. `signedName` is the
      typed signature, when the Terms are signed with one. */
  rememberTerms(version: string, signedName?: string): void;
  /** The typed signature remembered with the Terms; read and cleared in one step. */
  takeTermsName(): string | null;
}

export function makeIntentStore(prefix: string): IntentStore {
  const key = `${prefix}auth`;
  const termsKey = `${prefix}pending-terms`;
  const termsNameKey = `${prefix}pending-terms-name`;
  const read = (): PortalIntent | null => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as PortalIntent) : null;
    } catch {
      return null;
    }
  };
  const write = (intent: PortalIntent | null) => {
    try {
      if (intent) localStorage.setItem(key, JSON.stringify(intent));
      else localStorage.removeItem(key);
    } catch {
      // private browsing: the plan just isn't remembered here (metadata still carries it at sign-up)
    }
  };
  return {
    read,
    write,
    take() {
      const i = read();
      write(null);
      return i;
    },
    terms() {
      try {
        return localStorage.getItem(termsKey);
      } catch {
        return null;
      }
    },
    takeTerms() {
      let v: string | null = null;
      try {
        v = localStorage.getItem(termsKey);
      } catch {
        // ignore
      }
      try {
        localStorage.removeItem(termsKey);
      } catch {
        // ignore
      }
      return v;
    },
    rememberTerms(version: string, signedName?: string) {
      try {
        localStorage.setItem(termsKey, version);
        if (signedName) localStorage.setItem(termsNameKey, signedName);
        else localStorage.removeItem(termsNameKey);
      } catch {
        // ignore
      }
    },
    takeTermsName() {
      try {
        const v = localStorage.getItem(termsNameKey);
        localStorage.removeItem(termsNameKey);
        return v;
      } catch {
        return null;
      }
    },
  };
}
