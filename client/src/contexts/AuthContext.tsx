/* Site wrapper around the customer portal kit (client/src/portal).
   The kit owns sign-in, the held plan, Checkout resume and the plan dialogs; this file only gives it GG Trading's
   config and the "set a new password" dialog. Site components keep importing useAuth from here. */

import ResetPasswordDialog from "@/components/ResetPasswordDialog";
import { TERMS_VERSION } from "@/lib/terms";
import { supabase } from "@/lib/supabase";
import { ggTradingPortal, PortalProvider, rememberTermsAccepted as remember, useAuth } from "@/portal";
import { useEffect, useState, type ReactNode } from "react";

export { useAuth };

/** Called by the dialog when someone ticks the Terms box, so it survives Google's redirect. */
export const rememberTermsAccepted = () => remember(TERMS_VERSION, ggTradingPortal.site.storagePrefix);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      // The link in a "reset your password" email signs the person in for this one purpose: ask for the new password.
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <PortalProvider config={ggTradingPortal}>
      {children}
      <ResetPasswordDialog open={recovering} onClose={() => setRecovering(false)} />
    </PortalProvider>
  );
}
