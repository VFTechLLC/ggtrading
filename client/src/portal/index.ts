/* Customer portal kit (VF Tech, prototype 1 on GG Trading).
   Generic, site-agnostic pieces live under this folder; the site supplies a PortalConfig (see config/ggTrading.ts).
   Docs: docs/customer-portal/. */

export { PortalProvider, usePortal, useAuth, rememberTermsAccepted } from "./PortalProvider";
export type { PortalValue, AuthDialogOptions } from "./PortalProvider";
export { ggTradingPortal } from "./config/ggTrading";
export type { PortalConfig, PortalData, PortalSkin, TierSkin } from "./config/types";
export { PortalError } from "./config/types";
export { supabasePortalData } from "./core/data";
export { loadPlanState, planButtonFor, currentPlanId, planName, planPriceLabel, isPaid, rank, stepDownFrom } from "./core/planState";
export type { PlanState, PlanButtonInfo } from "./core/planState";
export { makeIntentStore } from "./core/intent";
export { default as PortalAuthDialog } from "./components/PortalAuthDialog";
export { default as PlanButton } from "./components/PlanButton";
export { default as PlanDialogs } from "./components/PlanDialogs";
export { default as AccountMenu } from "./components/AccountMenu";
export { default as TermsCheck } from "./components/TermsCheck";
export { default as AgreementChecks } from "./components/AgreementChecks";
export { default as AccountPage } from "./pages/AccountPage";
export { default as JoinPlanPage } from "./pages/JoinPlanPage";
