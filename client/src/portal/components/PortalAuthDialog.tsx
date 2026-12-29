/* Sign-in / sign-up dialog (spec §12.1). Google first, email and password as the alternative.
   Creating an account needs the Terms box; closing keeps the picked plan (the provider holds the intent). */

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { findPlan, formatAmount } from "@shared/catalog";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PortalError } from "../config/types";
import { makeIntentStore } from "../core/intent";
import { usePortal, type AuthDialogOptions } from "../PortalProvider";

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.7 2.3 2.4 6.6 2.4 12s4.3 9.7 9.6 9.7c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
  </svg>
);

/** Supabase auth errors in plain words (spec §13). */
function describeAuthError(err: unknown): { message: string; unconfirmed?: string } {
  if (!(err instanceof PortalError)) return { message: err instanceof Error ? err.message : "Something went wrong. Please try again." };
  const code = String(err.data?.code ?? "");
  if (code === "invalid_credentials" || /invalid login/i.test(err.message)) return { message: "Email or password is wrong." };
  if (code === "email_not_confirmed" || /not confirmed/i.test(err.message)) return { message: "Confirm your email first. We can send the link again.", unconfirmed: "resend" };
  if (err.status === 429 || code.startsWith("over_")) return { message: "Too many attempts. Try again in a few minutes." };
  if (code === "captcha_failed") return { message: "The spam check didn't pass. Please try again." };
  return { message: err.message };
}

export default function PortalAuthDialog({
  open,
  options,
  onOpenChange,
}: {
  open: boolean;
  options: AuthDialogOptions;
  onOpenChange: (open: boolean) => void;
}) {
  const { config } = usePortal();
  const { site, skin, auth: authOpts } = config;
  const target = findPlan(options.plan);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);
  const [error, setError] = useState<{ message: string; unconfirmed?: string } | null>(null);
  const initialTab = (): "signup" | "login" => (options.mode === "signin" ? "login" : options.mode === "signup" ? "signup" : target ? "signup" : "login");
  const [tab, setTab] = useState<"signup" | "login">(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab());
      setError(null);
      setCheckEmail(false);
    }
  }, [open, options.mode, target]);

  const signup = tab === "signup";
  const next = options.next || site.accountPath;
  const redirectTo = `${window.location.origin}${site.accountPath}?welcome=1&next=${encodeURIComponent(next)}`;
  const paid = target && target.amount > 0;

  const title = signup ? (target ? `Join ${site.shortName} ${target.name}` : `Create your ${site.shortName} account`) : "Welcome back";
  const subtitle = signup
    ? paid
      ? `Sign up to continue with ${target!.name} — ${formatAmount(target!.amount)}/${target!.interval === "year" ? "year" : "month"}.`
      : "Free account. You can pick a plan now or later."
    : `Log in to your ${site.shortName} account.`;

  const needTerms = () => {
    if (agreed) return false;
    setError({ message: "Please agree to the Terms of Service first." });
    return true;
  };

  async function google() {
    if (signup && needTerms()) return;
    if (signup) makeIntentStore(site.storagePrefix).rememberTerms(config.terms.version);
    setBusy(true);
    setError(null);
    try {
      await config.data.auth.signInWithGoogle(options.plan ? redirectTo : window.location.origin + window.location.pathname);
    } catch (err) {
      setBusy(false);
      setError(describeAuthError(err));
    }
  }

  async function withEmail(e: FormEvent, mode: "signup" | "login") {
    e.preventDefault();
    setError(null);
    if (mode === "signup" && needTerms()) return;
    if (authOpts.turnstile && !captchaToken) return setError({ message: "Please wait for the spam check to finish." });
    const captcha = captchaToken || undefined;
    setBusy(true);
    try {
      if (mode === "signup") {
        makeIntentStore(site.storagePrefix).rememberTerms(config.terms.version);
        const res = await config.data.auth.signUp({ email, password, captcha, termsVersion: config.terms.version, pendingPlan: options.plan, redirectTo });
        if (res.emailExists) {
          setTab("login");
          toast.info("This email already has an account. Log in instead, or use Continue with Google if you signed up that way.");
        } else if (res.needsConfirmation) {
          setCheckEmail(true);
        }
      } else {
        await config.data.auth.signIn({ email, password, captcha });
      }
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setBusy(false);
      setCaptchaReset((n) => n + 1);
    }
  }

  async function forgotPassword() {
    if (!email) return setError({ message: "Enter your email above first." });
    if (authOpts.turnstile && !captchaToken) return setError({ message: "Please wait for the spam check to finish." });
    setBusy(true);
    try {
      await config.data.auth.resetPassword({ email, redirectTo: window.location.origin + window.location.pathname, captcha: captchaToken || undefined });
      toast.success("If that email has an account, a link to set a new password is on its way.");
      setError(null);
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setBusy(false);
      setCaptchaReset((n) => n + 1);
    }
  }

  async function resend() {
    try {
      await config.data.auth.resendConfirmation(email);
      toast.success(`Confirmation link sent again to ${email}.`);
    } catch (err) {
      setError(describeAuthError(err));
    }
  }

  const emailForm = (mode: "signup" | "login") => (
    <form className="flex flex-col gap-3" onSubmit={(e) => void withEmail(e, mode)}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${mode}-email`}>Email</Label>
        <Input id={`${mode}-email`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={skin.input} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${mode}-password`}>Password</Label>
        <Input
          id={`${mode}-password`}
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          minLength={8}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={skin.input}
        />
      </div>
      {mode === "login" && (
        <button type="button" onClick={() => void forgotPassword()} disabled={busy} className={`self-start text-xs ${skin.link}`}>
          Forgot password?
        </button>
      )}
      {config.Captcha && authOpts.turnstile ? <config.Captcha onToken={setCaptchaToken} resetKey={captchaReset} /> : null}
      <Button type="submit" disabled={busy} className={skin.primaryButton}>
        {mode === "signup" ? "Create account" : "Log in"}
      </Button>
    </form>
  );

  const switchTo = (to: "signup" | "login") => (
    <button type="button" className={`self-center text-xs ${skin.link}`} onClick={() => { setTab(to); setError(null); }}>
      {to === "login" ? "Already have an account? Log in" : "New here? Create an account"}
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setCheckEmail(false); }}>
      <DialogContent className={`sm:max-w-md ${skin.dialog}`}>
        <DialogHeader>
          <DialogTitle style={skin.heading}>{title}</DialogTitle>
          <DialogDescription className={skin.muted}>{subtitle}</DialogDescription>
        </DialogHeader>

        {checkEmail ? (
          <div className={`text-sm leading-relaxed ${skin.muted}`}>
            <p>
              Check your inbox at <strong>{email}</strong> and click the link to confirm.
              {paid && ` We'll finish your ${target!.name} sign-up when you're back.`}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="outline" size="sm" className={skin.outlineButton} onClick={() => void resend()}>Resend email</Button>
              <Button variant="ghost" size="sm" className="text-white/70 hover:text-white" onClick={() => setCheckEmail(false)}>Use a different email</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <Tabs value={tab} onValueChange={(v) => { setTab(v as "signup" | "login"); setError(null); }}>
              <TabsList className="w-full">
                <TabsTrigger value="signup">Sign up</TabsTrigger>
                <TabsTrigger value="login">Log in</TabsTrigger>
              </TabsList>

              <TabsContent value="signup" className="pt-4 flex flex-col gap-4">
                <label htmlFor="agree-terms" className="flex items-start gap-2.5 text-sm leading-snug cursor-pointer text-white/75">
                  <Checkbox id="agree-terms" checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5 border-white/30" />
                  <span>
                    I agree to the{" "}
                    <a href={site.termsPath} target="_blank" rel="noopener" className={skin.link}>Terms of Service</a>
                    , {config.terms.including ?? "including that all sales are final"}. Needed to create an account.
                  </span>
                </label>
                {authOpts.google && (
                  <>
                    <Button onClick={() => void google()} disabled={busy} className={skin.googleButton}>
                      <GoogleIcon /> Continue with Google
                    </Button>
                    <div className={`flex items-center gap-3 text-xs ${skin.muted}`}>
                      <div className="h-px flex-1 bg-current opacity-20" /> or use email <div className="h-px flex-1 bg-current opacity-20" />
                    </div>
                  </>
                )}
                {authOpts.password ? emailForm("signup") : null}
                {switchTo("login")}
              </TabsContent>

              <TabsContent value="login" className="pt-4 flex flex-col gap-4">
                {authOpts.google && (
                  <>
                    <Button onClick={() => void google()} disabled={busy} className={skin.googleButton}>
                      <GoogleIcon /> Continue with Google
                    </Button>
                    <div className={`flex items-center gap-3 text-xs ${skin.muted}`}>
                      <div className="h-px flex-1 bg-current opacity-20" /> or use email <div className="h-px flex-1 bg-current opacity-20" />
                    </div>
                  </>
                )}
                {authOpts.password ? emailForm("login") : null}
                {switchTo("signup")}
              </TabsContent>
            </Tabs>

            {error && (
              <p role="alert" className="text-sm text-[oklch(0.72_0.2_22)]">
                {error.message}
                {error.unconfirmed && (
                  <button type="button" onClick={() => void resend()} className={`ml-2 underline ${skin.link}`}>Resend email</button>
                )}
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
