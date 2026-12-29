# GG Trading customer portal: two prototype concepts

28 Dec 2026 · from the VF Tech customer portal spec pack (spec §1–§12, admin platform spec, accounts roadmap, account-kit approach)

## What the prototype covers

This is the customer side only. The admin portal, Connect onboarding, vendors and CRM connection are left for later. Everything below is a customer capability from the spec, minus the admin portal (§7), plus the parts of the vftech.io accounts roadmap that already work and can be reused.

| Customer capability | Spec | Screens |
|---|---|---|
| Sign up and sign in (emailed code by default, Google, password as a switch) | CC-1 to CC-9, CW-1 | Sign-in page, account control in the site header |
| Profile: name, email, phone, picture, per-site extra fields | CC-20 to CC-22 | Profile page |
| Security: fresh code before sensitive actions, new-device alerts, sign out everywhere | CC-30 to CC-33 | Security page |
| Current plan, price, renewal date, what it includes | CC-40, AC-2 | Membership page |
| Add, remove and default payment method (Stripe-hosted only) | CC-41, CC-42, AC-3 | Payment methods (opens Stripe's page) |
| Upgrade (now, prorated), downgrade and cancel (at period end), "keep-me" offer and a reason | CC-43, CC-48, K-6 | Change plan, Cancel |
| Payment history with receipts and invoices, one-time purchases | CC-42, CC-44 | Payment history |
| Failed-payment banner and "update card" (the staged timeline) | CC-46, roadmap 2a | Banner on every page |
| Plan history | roadmap 3b | Plan history panel |
| What this customer can open (Library, Discord, sessions) | CC-50 to CC-52 | Home, site modules |
| Notification preferences, marketing opt-in | CC-60, CC-61 | Notifications page |
| Close account, delete my information, download my data | CC-70 to CC-72 | Your data and account |
| Help route to the client | CC-80 | Contact link, set per site |

GG Trading's plans today are Basic (free), Pro ($79/month), Elite ($149/month) and Elite Plus ($399/month), sold through Stripe Checkout with Supabase Edge Functions. The Library module (members-only videos, Bar Replay recordings, session recordings, Discord invite) is the first site module and is the GG-only part.

![Sign-in: emailed code by default, Google as the social option](/home/ubuntu/ggt-portal-concept/sign-in-desktop.png)

## The four seams that keep it generic

The goal is that GG Trading is a config file and a theme, not a fork. Every screen is built so it can be swapped or moved later.

**Skin.** All colours, fonts, spacing, corner radius, logo and button style come from design tokens in one theme file per site. The components never name a brand. The GG theme takes its palette from the current ggtrading.io: near-black navy `#020515` backgrounds, violet `#8E61FC` primary, blue `#418DFA` for links and info, green `#00B47B` for "paid" and "good", orange and red reserved for warnings. Copy that mentions the business ("Questions? Message GG Trading support") comes from the same file. Switching to another client is a second theme file.

![The same membership screen in the GG Trading skin and in a neutral light skin](/home/ubuntu/ggt-portal-concept/skin-swap-membership-two-skins.png)

**Core and modules.** Core is the shell, sign-in, account, billing, security, notifications, leaving and help. It never names a module. Site modules (Library, Live sessions, Discord) each live in their own folder with a manifest that declares their pages, menu label, icon, order, the feature they need, and what closing or deleting the account means for their data. The menu, the home page and the access check read the registry, so switching Library off for a site removes it everywhere.

**Data adapter.** The screens talk to one customer-service interface (`getProfile`, `updateProfile`, `listInvoices`, `changePlan`, `cancel`, `downloadMyData`), not to a database. The first implementation has two drivers: Stripe for everything about money (cards, invoices, subscription, proration), and the site database for profile and module data. Later, a CRM driver (HubSpot is the proposed first) sits behind the same interface, so profile data moves to the client's CRM without touching a screen. As the spec requires, the portal stores IDs, not second copies: the Stripe customer ID now, the CRM contact ID later.

**Site config.** Site ID, theme, plans, sign-in methods, module flags, copy, and which vendors are on. The hostname picks the config (CA-2). One deploy serves every site.

## Concept A: account inside the site

The portal is part of the existing GG Trading website. The header gets one new control (CW-1): "Sign in" when signed out; initials with a small "PRO" chip when signed in. The menu behind the initials has Account, Manage membership, Payment methods and Sign out. Every other customer page lives under one address, `ggtrading.io/account` (or `portal.ggtrading.io`, open question 5), with a left-hand menu: Overview, Membership, Payment history, Profile, Security, Notifications, Your data.

The Overview shows the plan card first: plan name, price, next payment date, card on file, and the billing actions (Change plan, Manage payment methods, Cancel membership). Payment history is a plain table with receipt links, read from Stripe each time the page opens (AC-2). Failed payments put a banner on every page with an "Update card" button.

Change plan is a single page with Basic, Pro, Elite and Elite Plus side by side. The current plan is marked "Current plan" with a green outline. A higher plan says "Upgrade now: you'll be charged the prorated difference today". A lower plan says "Switches to Basic on Jan 28, when your paid month ends". Cancel opens a short sheet: a "Stay on Pro?" offer first, then four optional reason chips (too expensive, not using it enough, missing features, other), then confirmation. No extra screens.

![Concept A: account overview and payment history inside the GG Trading site](/home/ubuntu/ggt-portal-concept/concept-a-account-desktop.png)

![Concept A on a phone: change plan, and the cancel sheet with the keep-me offer](/home/ubuntu/ggt-portal-concept/concept-a-mobile-change-plan-cancel.png)

**Strengths.** It is the smallest change to the current site, matches the spec's sign-in control exactly, and needs the fewest new pages. The vftech.io account page already works this way, so most of the behaviour can be carried over.

**Weaknesses.** It feels like settings, not a place to come back to. Library, Discord and sessions only show up as links somewhere in the menu.

## Concept B: member hub

The portal becomes the place subscribers land after signing in: `ggtrading.io/portal` (or `members.ggtrading.io`). The header control is the same as in Concept A, so the site itself barely changes. On phones a bottom tab bar carries Home, Live, Library, Discord and Account.

Home is a dashboard built from core plus the GG modules: "Good morning, Jordan" with membership status; the next live session with a countdown; the newest library items; the private Discord invite state; and a membership card with the next renewal date and a Manage link. The Account area behind it is exactly the same set of screens as Concept A (membership, payment history, profile, security, notifications, leaving), so nothing in billing is built twice.

When a payment fails, Home and every other page show the banner, and the hub keeps only Account, Contact and Sign out open until the payment is fixed, following the staged timeline (roadmap 2a: past due, then payment required, then suspended, then closed at day 90).

![Concept B: the member hub home, with the next session, Library, Discord and membership cards](/home/ubuntu/ggt-portal-concept/concept-b-hub-desktop.png)

**Strengths.** It gives subscribers a reason to return every week, which is where the membership value is. It is also the natural home for site modules, so it shows the modular design doing real work. The access-by-feature check (CC-51, CC-52) becomes visible: Pro opens the Pro signal channels card, Elite opens the 1-on-1 booking card.

**Weaknesses.** It is a bigger build than A, and a hub is only worth having once there is content in it (the Library module and Discord state).

## Recommendation

Build Concept A's core first: sign-in, the account control, membership, change plan, cancel with the keep-me offer, payment history, profile, security, notifications and leaving. Those screens are shared by both concepts and by every future site. Then add Concept B's Home as a module-driven page once Library exists, with GG Trading as the first site to show it. That order keeps GG shipping early, proves the module registry on a real site, and leaves the skin and data seams untouched.

## What this needs from the GG Trading repo

To extract rather than rebuild, I need the GG Trading repository. The useful parts are the existing Supabase Edge Functions (Stripe Checkout, cancel, webhook, price catalog with `gg_pro_monthly` and `gg_elite_monthly`), the profile and subscription tables, the account page, and the real logo file. The account kit then wraps that code with the seams above, and the first test is that GG Trading's behaviour does not change.

## Open questions that change the prototype

These are from the spec and the roadmap; the concepts can be built either way.

- **Address:** `ggtrading.io/account` on the main domain, or a `portal.` or `members.` subdomain (spec question 5).
- **Billing screens:** the spec's default (CC-45) sends plan changes and card updates to Stripe's hosted pages. These concepts keep those actions in the portal's own screens, as vftech.io already does, with cards still entered only on Stripe's pages (question 3).
- **Sign-in default:** emailed code first with passwords as a switch, or the other way round (question 7).
- **CRM:** which CRM to wire the data adapter to first, and whether a site with no CRM uses the built-in customer list (question 13).

The mockups below use GG Trading's current palette with a text wordmark in place of the real logo. The logo file will come from the repo.
