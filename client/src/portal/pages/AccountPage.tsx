/* /account (spec §10). One page, one PlanState: sign-in panel, no plan, pending, Free, active (with scheduled
   change or cancellation banners), past due, plus account details and the billing history.
   It renders its own container only; the site supplies the header and footer around it. */

import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatAmount, visiblePlans, findPlan } from "@shared/catalog";
import { Loader2, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { toast } from "sonner";
import type { Invoice } from "../config/types";
import { planName, planPriceLabel, rank, stepDownFrom } from "../core/planState";
import { usePortal } from "../PortalProvider";

const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";

export default function AccountPage({ className = "container py-10 sm:py-16 max-w-4xl" }: { className?: string }) {
  const portal = usePortal();
  const { config, skin, state, user, welcome, confirmingPayment } = portal;
  const { site } = config;
  const h = skin.heading;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  if (state.kind === "loading") {
    return (
      <div className={`${className} flex items-center gap-2`}>
        <Loader2 className="animate-spin" size={18} /> <span className="text-sm opacity-70">Loading your account…</span>
      </div>
    );
  }

  if (state.kind === "anon") {
    return (
      <div className={className}>
        <h1 className="text-3xl font-bold mb-3" style={h}>My account</h1>
        <p className={`mb-6 ${skin.muted}`}>Log in to see your plan, cancel and see your billing history.</p>
        <Button className={skin.primaryButton} onClick={() => portal.openAuth({ mode: "signin", next: site.accountPath })}>Log in</Button>
      </div>
    );
  }

  const panel = (children: React.ReactNode) => <div className={`rounded-xl p-5 sm:p-6 ${skin.panel}`}>{children}</div>;

  return (
    <div className={`${className} flex flex-col gap-6`}>
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold" style={h}>My account</h1>
        <p className={skin.muted}>{user?.email}</p>
      </div>

      {confirmingPayment && (
        <div className={`rounded-lg px-4 py-3 text-sm flex items-center gap-2 ${skin.panel}`}>
          <Loader2 className="animate-spin" size={16} /> Payment received. Setting up your plan…
        </div>
      )}

      {welcome && state.kind === "active" && (
        <div className={`rounded-xl p-5 ${skin.successPanel}`}>
          <p className="font-semibold text-lg" style={h}>You're on {planName(state.plan)}. Here's what you can do next.</p>
          <ul className="mt-3 flex flex-wrap gap-3 text-sm">
            {(config.welcomeSteps ?? []).map((s) => (
              <li key={s.label}>
                {s.external ? <a className="underline" href={s.href} target="_blank" rel="noopener">{s.label} →</a> : <Link className="underline" href={s.href}>{s.label} →</Link>}
              </li>
            ))}
            <li><button className="underline" onClick={() => void portal.openBillingPortal(site.accountPath)}>Manage billing</button></li>
          </ul>
        </div>
      )}

      {state.kind === "none" && (
        <>
          {panel(
            <>
              <p className="font-semibold text-lg" style={h}>You don't have a plan yet.</p>
              {state.removedPlan && <p className={`text-sm mt-1 ${skin.muted}`}>Your old plan is no longer offered. Choose a new one.</p>}
              <div className="mt-4 flex gap-3">
                <Button className={skin.primaryButton} asChild><Link href={site.pricingPath}>See plans</Link></Button>
                {visiblePlans().find((p) => p.amount === 0) && (
                  <Button variant="outline" className={skin.outlineButton} onClick={() => void portal.joinFree(visiblePlans().find((p) => p.amount === 0)!.id)}>
                    Join {visiblePlans().find((p) => p.amount === 0)!.name}
                  </Button>
                )}
              </div>
            </>,
          )}
        </>
      )}

      {state.kind === "pending" && (
        <div className={skin.panelFeatured}>
          <p className="font-semibold text-lg" style={h}>Finish your {planName(state.plan)} sign-up</p>
          <p className={`text-sm mt-1 ${skin.muted}`}>
            Your account is ready. One more step to start: {planName(state.plan)}, {planPriceLabel(state.plan)}.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button className={skin.primaryButton} onClick={() => void portal.startCheckout(state.plan, site.accountPath)}>Continue to payment</Button>
            <Button variant="outline" className={skin.outlineButton} asChild><Link href={site.pricingPath}>Choose a different plan</Link></Button>
            {visiblePlans().find((p) => p.amount === 0) && (
              <Button variant="ghost" className="text-white/70 hover:text-white" onClick={() => void portal.joinFree(visiblePlans().find((p) => p.amount === 0)!.id)}>
                I'll decide later (stay on {visiblePlans().find((p) => p.amount === 0)!.name})
              </Button>
            )}
          </div>
        </div>
      )}

      {state.kind === "on_plan" && (
        <div className={skin.panel}>
          <p className="font-semibold text-lg" style={h}>You're on {planName(state.plan)}</p>
          <p className={`text-sm mt-1 ${skin.muted}`}>Upgrade any time to unlock more.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {visiblePlans().filter((p) => p.amount > 0).map((p) => (
              <Button key={p.id} className={skin.primaryButton} onClick={() => void portal.startCheckout(p.id, site.accountPath)}>
                Upgrade to {p.name} · {planPriceLabel(p.id)}
              </Button>
            ))}
          </div>
        </div>
      )}

      {state.kind === "past_due" && (
        <div className={`rounded-lg px-4 py-3 text-sm flex flex-wrap items-center gap-3 ${skin.warningPanel}`}>
          <span className="flex-1">Your last payment didn't go through. Update your card to keep {planName(state.plan)}.</span>
          <Button size="sm" className={skin.primaryButton} onClick={() => void portal.openBillingPortal(site.accountPath)}>Update payment method</Button>
        </div>
      )}

      {state.kind === "active" && (
        <>
          {state.cancelAtPeriodEnd && (
            <div className={`rounded-lg px-4 py-3 text-sm flex flex-wrap items-center gap-3 ${skin.warningPanel}`}>
              <span className="flex-1">Your {planName(state.plan)} plan ends on {fmtDate(state.renewsAt)}.</span>
              <Button size="sm" className={skin.primaryButton} onClick={() => void resume(state.subscription.id)}>Keep my plan</Button>
            </div>
          )}
          {state.change && (
            <div className={`rounded-lg px-4 py-3 text-sm flex flex-wrap items-center gap-3 ${skin.panelFeatured}`}>
              <span className="flex-1">Your {planName(state.plan)} plan changes to {planName(state.change.to_plan)} on {fmtDate(state.change.effective_at)}.</span>
              <Button size="sm" variant="outline" className={skin.outlineButton} onClick={() => void resume(state.subscription.id)}>Undo</Button>
            </div>
          )}

          <div className={skin.panel}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className={`text-xs uppercase tracking-wider ${skin.muted}`}>Your plan</p>
                <p className="text-2xl font-bold mt-1" style={h}>{planName(state.plan)}</p>
                <p className={`text-sm mt-1 ${skin.muted}`}>
                  {planPriceLabel(state.plan)} · {state.cancelAtPeriodEnd ? "Ends" : "Renews"} {fmtDate(state.renewsAt)}
                  {state.change ? ` · Changes to ${planName(state.change.to_plan)} ${fmtDate(state.change.effective_at)}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {visiblePlans().filter((p) => p.id !== state.plan && rank(p.id) > rank(state.plan)).map((p) => (
                  <Button key={p.id} size="sm" className={skin.primaryButton} onClick={() => portal.openPlanDialog("upgrade", p.id)}>Upgrade to {p.name}</Button>
                ))}
                {visiblePlans().filter((p) => p.amount > 0 && p.id !== state.plan && rank(p.id) < rank(state.plan)).map((p) => (
                  <Button key={p.id} size="sm" variant="outline" className={skin.outlineButton} disabled={!!state.change} onClick={() => portal.openPlanDialog("downgrade", p.id)}>
                    Switch to {p.name} on {fmtDate(state.renewsAt)}
                  </Button>
                ))}
                <Button size="sm" variant="outline" className={skin.outlineButton} onClick={() => void portal.openBillingPortal(site.accountPath)}>Update payment method</Button>
                {!state.cancelAtPeriodEnd && !state.change && (
                  <Button size="sm" variant="ghost" className="text-white/60 hover:text-white" onClick={() => portal.openPlanDialog("cancel", stepDownFrom(state.plan)?.id ?? "")}>Cancel</Button>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {(state.kind === "active" || state.kind === "past_due") && <BillingHistory />}

      <AccountDetails />
    </div>
  );

  async function resume(subscription: string) {
    try {
      await config.data.call("resume", { subscription });
      await portal.refresh();
      const s = findPlan(state.kind === "active" || state.kind === "past_due" ? state.plan : null);
      toast.success(s ? `Welcome back. Your ${s.name} plan continues.` : "Your plan continues.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong.");
    }
  }
}

function BillingHistory() {
  const { config, skin, user } = usePortal();
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!user) return;
    let live = true;
    config.data.invoices(user.id).then((rows) => live && setInvoices(rows)).catch(() => live && setInvoices([]));
    return () => {
      live = false;
    };
  }, [config.data, user, reload]);

  return (
    <div className={skin.panel}>
      <div className="flex items-center justify-between mb-3">
        <p className="font-semibold" style={skin.heading}>Payment history</p>
        <Button size="sm" variant="ghost" className="text-white/60 hover:text-white" onClick={() => setReload((n) => n + 1)}>
          <RefreshCw size={14} className="mr-1" /> Refresh
        </Button>
      </div>
      {invoices === null ? (
        <p className={`text-sm ${skin.muted}`}>Loading…</p>
      ) : invoices.length === 0 ? (
        <p className={`text-sm ${skin.muted}`}>No payments yet.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Description</TableHead>
              <TableHead>Card</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((inv) => (
              <TableRow key={inv.id}>
                <TableCell className="whitespace-nowrap">{fmtDate(inv.created_at)}</TableCell>
                <TableCell className="min-w-[140px]">{inv.description}{inv.number ? ` · ${inv.number}` : ""}</TableCell>
                <TableCell className="text-xs opacity-70">{inv.payment_method ?? "—"}</TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  {formatAmount(inv.total, inv.currency)}
                  {inv.tax > 0 && <span className="block text-[10px] opacity-60">incl. {formatAmount(inv.tax, inv.currency)} tax</span>}
                </TableCell>
                <TableCell className="capitalize">{inv.status}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {inv.hosted_invoice_url && <a className="underline text-xs mr-3" href={inv.hosted_invoice_url} target="_blank" rel="noopener">Receipt</a>}
                  {inv.invoice_pdf && <a className="underline text-xs" href={inv.invoice_pdf} target="_blank" rel="noopener">PDF</a>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function AccountDetails() {
  const { skin, user, config } = usePortal();
  const profileName = (user?.metadata?.full_name as string | undefined) ?? (user?.metadata?.name as string | undefined) ?? "";
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profileName);
  const [saving, setSaving] = useState(false);

  async function save() {
    const next = name.trim().replace(/\s+/g, " ");
    if (!user || !next) return toast.error("Please enter your name.");
    if (next.length > 80) return toast.error("That name is too long.");
    try {
      setSaving(true);
      await config.data.updateName(user.id, next);
      setEditing(false);
      toast.success("Name updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save your name. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={skin.panel}>
      <div className="flex items-center justify-between mb-3">
        <p className="font-semibold" style={skin.heading}>Account details</p>
        {!editing && (
          <Button size="sm" variant="outline" className={skin.outlineButton} onClick={() => { setName(profileName); setEditing(true); }}>
            Edit
          </Button>
        )}
      </div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <div>
          <dt className={skin.muted}>{editing ? <label htmlFor="account-name">Name</label> : "Name"}</dt>
          <dd>
            {editing ? (
              <form className="mt-1 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
                <input
                  id="account-name"
                  autoFocus
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9 min-w-0 flex-1 rounded-md border border-white/20 bg-black/40 px-3 text-sm text-white outline-none focus:border-[oklch(0.62_0.22_292)]"
                />
                <Button type="submit" size="sm" className={skin.primaryButton} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
                <Button type="button" size="sm" variant="ghost" className="text-white/60 hover:text-white" disabled={saving} onClick={() => setEditing(false)}>Cancel</Button>
              </form>
            ) : (
              profileName || "—"
            )}
          </dd>
        </div>
        <div><dt className={skin.muted}>Email</dt><dd>{user?.email}</dd></div>
        <div><dt className={skin.muted}>Sign-in</dt><dd>Google or email and password</dd></div>
        {config.site.supportEmail && <div><dt className={skin.muted}>Questions</dt><dd><a className="underline" href={`mailto:${config.site.supportEmail}`}>{config.site.supportEmail}</a></dd></div>}
      </dl>
    </div>
  );
}

