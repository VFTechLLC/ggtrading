/* Header account menu (spec §12.2): avatar initials, plan chip, and the dropdown. Replaces Log in / Join Now once
   someone is signed in. Works for any number of plans: the chip uses the plan's tier skin. */

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { findPlan } from "@shared/catalog";
import { Link } from "wouter";
import { usePortal } from "../PortalProvider";

const initials = (name: string | null | undefined, email: string | null | undefined) => {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (email ?? "?").slice(0, 1).toUpperCase();
};

export default function AccountMenu({ className = "" }: { className?: string }) {
  const { user, state, config, signOut, openBillingPortal } = usePortal();
  const { skin, site } = config;
  const name = (user?.metadata?.full_name as string | undefined) ?? (user?.metadata?.name as string | undefined) ?? null;
  const current = state.kind === "active" || state.kind === "past_due" || state.kind === "on_plan" || state.kind === "pending" ? state.plan : null;
  const plan = findPlan(current);
  const tier = current ? skin.tier[current] ?? skin.tier.default : null;
  const chip = state.kind === "pending" ? "SETUP" : state.kind === "past_due" ? "PAYMENT" : plan && plan.amount > 0 ? plan.name.toUpperCase() : state.kind === "on_plan" ? (plan?.name.toUpperCase() ?? null) : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={`flex items-center gap-2 rounded-full pl-1 pr-3 py-1 border border-white/15 hover:border-white/30 transition-colors ${className}`}>
        <span className={`h-7 w-7 rounded-full grid place-items-center text-xs font-bold ${tier?.chip ?? "bg-white/10 text-white"}`}>
          {initials(name, user?.email)}
        </span>
        {chip && (
          <span className={`text-[10px] font-mono font-bold tracking-wider ${tier?.check ?? ""}`}>
            {state.kind === "past_due" && <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500 mr-1 align-middle" />}
            {chip}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={`w-56 ${skin.dialog}`}>
        <div className={`px-2 py-1.5 text-xs truncate ${skin.muted}`}>{user?.email}</div>
        <DropdownMenuSeparator />
        {state.kind === "pending" ? (
          <DropdownMenuItem asChild><Link href={site.accountPath}>Finish sign-up</Link></DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem asChild><Link href={site.accountPath}>My account</Link></DropdownMenuItem>
            {state.kind === "active" && <DropdownMenuItem asChild><Link href={site.accountPath}>Manage membership</Link></DropdownMenuItem>}
            {(state.kind === "none" || state.kind === "on_plan" || state.kind === "anon") && <DropdownMenuItem asChild><Link href={site.pricingPath}>Upgrade</Link></DropdownMenuItem>}
            {state.kind === "past_due" && <DropdownMenuItem onSelect={() => void openBillingPortal(site.accountPath)}>Fix payment</DropdownMenuItem>}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>Log out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
