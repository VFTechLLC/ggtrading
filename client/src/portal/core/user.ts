import type { PortalUser } from "../config/types";

/** The member's name as the sign-in record has it (email sign-up saves full_name, Google saves name), or null. */
export const displayName = (user: PortalUser | null | undefined): string | null =>
  (user?.metadata?.full_name as string | undefined) ?? (user?.metadata?.name as string | undefined) ?? null;
