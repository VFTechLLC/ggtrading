// The GG Trading Terms of Service: the version members agree to and the text shown at /terms.
// Bump TERMS_VERSION whenever the text changes; profiles.terms_version records which version each member accepted.
//
// Sections marked `emphasis` render bold and full white (risk disclosure, release, disclaimers, liability limits,
// auto-renewal, jury and class waiver). Washington courts enforce such clauses only when they are conspicuous, and
// 17 CFR 4.41 asks for its performance statement to be prominent, so keep that styling.
//
// This text is a draft written for GGTrading LLC under Washington law (King County venue). It has not been
// reviewed by a lawyer. Open questions for the attorney are in docs/customer-portal/TERMS-OF-SERVICE-PROTOTYPE.md.
// The statement quoted in section 5 is the one prescribed by 17 CFR 4.41(b)(1)(i): check it word for word against
// the eCFR before relying on it, and do not reword it.

import type { AgreementSection } from "./agreements";

export const TERMS_VERSION = "2026-12-29";

/** What the tick boxes say the member is agreeing to, after "I agree to the Terms of Service". */
export const TERMS_INCLUDING = "including the trading risk disclosure, the limits on GG Trading's liability, and that all sales are final";

/** Shown in bold at the end of /terms: how a member agrees and signs. */
export const TERMS_SIGNATURE_STATEMENT =
  "BY TICKING THE BOX TO AGREE AND TYPING MY FULL LEGAL NAME, I AM SIGNING THESE TERMS OF SERVICE ELECTRONICALLY. MY TYPED NAME IS MY SIGNATURE AND HAS THE SAME EFFECT AS A HANDWRITTEN ONE.";

export const TERMS_SECTIONS: AgreementSection[] = [
  {
    title: "Agreement",
    body: `These Terms of Service ("Terms") are a contract between you and GGTrading LLC, doing business as GG Trading ("GG Trading", "we", "us", "our"), a company based in King County, Washington. They cover ggtrading.io, our member areas, Discord server, live streams, videos, indicators, tools, alerts, newsletters and one-on-one sessions (together, the "Service").

By ticking the box to agree and typing your full legal name, creating an account, subscribing, or using the Service, you agree to these Terms. If you do not agree, do not use the Service.`,
  },
  {
    title: "IMPORTANT: PLEASE READ CAREFULLY",
    emphasis: true,
    body: `THESE TERMS INCLUDE A TRADING RISK DISCLOSURE (SECTION 4), AN ASSUMPTION OF RISK AND RELEASE (SECTION 6), AUTOMATIC RENEWAL OF PAID PLANS (SECTION 9), A NO-REFUND POLICY (SECTION 11), DISCLAIMERS AND LIMITS ON OUR LIABILITY (SECTIONS 17 AND 18), AND A WAIVER OF JURY TRIAL AND CLASS ACTIONS (SECTION 21). THEY AFFECT YOUR LEGAL RIGHTS.`,
  },
  {
    title: "1. Who the Service is for",
    body: `1.1 You must be at least 18 years old and able to enter a binding contract.

1.2 You must not be barred from trading futures or options under the laws that apply to you, or barred from using any platform we use.

1.3 The Service is offered from the United States to residents of the United States. It is not directed to anyone in a place where it would be unlawful.

1.4 The Service is for your personal, non-commercial use.`,
  },
  {
    title: "2. Education and opinion, not advice",
    body: `2.1 GG Trading publishes trading education, market commentary, trade ideas and community discussion. Everything in the Service is general information and opinion, given to all members alike. It is not investment, trading, financial, legal or tax advice.

2.2 GG Trading, Brandon Iwata and our staff are not registered or licensed as a broker-dealer, investment adviser, commodity trading advisor, commodity pool operator, introducing broker or futures commission merchant with the U.S. Securities and Exchange Commission, the Commodity Futures Trading Commission, the National Futures Association, the Washington State Department of Financial Institutions, or any other regulator.

2.3 Nothing in the Service is a recommendation or solicitation to buy, sell or hold any futures contract, option, security or other instrument, or advice tailored to you. We do not know and do not consider your finances, objectives, experience or tolerance for risk.

2.4 We do not manage money, hold or accept funds for trading, open or handle accounts, or place trades for anyone. We do not copy trades into your account.

2.5 One-on-one sessions and any direct messages with Brandon or our staff are education and coaching about our methods, tools and general trading concepts. They are not advice about what to do in your own account, and nothing said in them is a recommendation to take or avoid any trade.

2.6 We do not act as your fiduciary, adviser or agent, and no such relationship is created by your membership.

2.7 Before trading, talk to a licensed financial professional who knows your situation.`,
  },
  {
    title: "3. About Brandon Iwata and our methods",
    body: `3.1 GG Trading was founded by Brandon Iwata, who creates or directs most of our content. Brandon is an independent trader who learned through his own study and experience. He is not a licensed or registered financial professional, holds no professional certification in finance, investing or trading, and has no formal education in those fields. What he shares is his personal opinion, based on his own experience.

3.2 Our methods, indicators and strategies are GG Trading's own combination and adaptation of trading concepts and strategies that are publicly available, including online. They have not been reviewed, tested or approved by any regulator, exchange, broker or independent expert.

3.3 Our methods can be wrong, can stop working without warning, and will produce losing trades. There is no guarantee of any kind that using them will make money or avoid losses.

3.4 Brandon, GG Trading and our staff may trade for their own accounts, may hold positions in the markets we discuss, and may trade differently from, or before or after, anything shown in the Service. We have no duty to update or correct anything after it is published.`,
  },
  {
    title: "4. RISK DISCLOSURE",
    emphasis: true,
    body: `4.1 TRADING FUTURES AND OPTIONS INVOLVES A SUBSTANTIAL RISK OF LOSS AND IS NOT SUITABLE FOR EVERY PERSON. FUTURES ARE LEVERAGED, AND LEVERAGE WORKS AGAINST YOU AS WELL AS FOR YOU. YOU CAN LOSE ALL OF THE MONEY YOU PUT IN, AND YOU CAN LOSE MORE THAN YOU PUT IN. ONLY TRADE WITH MONEY YOU CAN AFFORD TO LOSE.

4.2 MOST PEOPLE WHO DAY TRADE LOSE MONEY. YOU SHOULD EXPECT LOSING TRADES, LOSING DAYS AND LOSING STRETCHES, INCLUDING WHEN YOU FOLLOW OUR METHODS EXACTLY.

4.3 MARKETS MOVE FAST. A PRICE IN AN ALERT, STREAM OR POST MAY BE GONE BY THE TIME YOU SEE IT. YOUR FILLS, COSTS, TIMING AND RESULTS WILL DIFFER FROM OURS AND FROM OTHER MEMBERS' BECAUSE OF SLIPPAGE, GAPS, THIN MARKETS, FEES, PLATFORM OR INTERNET FAILURES, AND YOUR OWN DECISIONS.

4.4 MICRO CONTRACTS REDUCE THE DOLLAR SIZE OF THE RISK. THEY DO NOT REMOVE IT.

4.5 PROP FIRM EVALUATIONS AND FUNDED ACCOUNTS HAVE THEIR OWN RULES, FEES AND RISK OF FAILURE. WE ARE NOT A PROP FIRM AND DO NOT ISSUE ACCOUNTS OR EVALUATIONS.

4.6 CONSIDER PRACTISING IN A SIMULATED ACCOUNT BEFORE USING REAL MONEY.`,
  },
  {
    title: "5. PERFORMANCE, RESULTS AND TESTIMONIALS",
    emphasis: true,
    body: `5.1 PAST PERFORMANCE IS NOT INDICATIVE OF FUTURE RESULTS. NO FIGURE, CHART, EXAMPLE OR STATEMENT IN THE SERVICE IS A PROMISE OR GUARANTEE THAT YOU WILL MAKE MONEY OR AVOID LOSSES.

5.2 UNLESS WE STATE THAT A RESULT COMES FROM A REAL, FUNDED ACCOUNT, TREAT EVERY RESULT, WIN RATE, RETURN, BACK-TEST AND TRADE EXAMPLE IN THE SERVICE AS SIMULATED OR HYPOTHETICAL. FOR THOSE RESULTS:

THESE RESULTS ARE BASED ON SIMULATED OR HYPOTHETICAL PERFORMANCE RESULTS THAT HAVE CERTAIN INHERENT LIMITATIONS. UNLIKE THE RESULTS SHOWN IN AN ACTUAL PERFORMANCE RECORD, THESE RESULTS DO NOT REPRESENT ACTUAL TRADING. ALSO, BECAUSE THESE TRADES HAVE NOT ACTUALLY BEEN EXECUTED, THESE RESULTS MAY HAVE UNDER-OR OVER-COMPENSATED FOR THE IMPACT, IF ANY, OF CERTAIN MARKET FACTORS, SUCH AS LACK OF LIQUIDITY. SIMULATED OR HYPOTHETICAL TRADING PROGRAMS IN GENERAL ARE ALSO SUBJECT TO THE FACT THAT THEY ARE DESIGNED WITH THE BENEFIT OF HINDSIGHT. NO REPRESENTATION IS BEING MADE THAT ANY ACCOUNT WILL OR IS LIKELY TO ACHIEVE PROFITS OR LOSSES SIMILAR TO THESE BEING SHOWN.

5.3 EXAMPLES MAY BE SHORTENED, EDITED OR CHOSEN FROM MANY TRADES, AND LOSING TRADES MAY NOT APPEAR BESIDE EVERY WINNING ONE. DO NOT TREAT ANY EXAMPLE AS TYPICAL.

5.4 TESTIMONIALS AND MEMBER RESULTS MAY NOT BE REPRESENTATIVE OF THE EXPERIENCE OF OTHER MEMBERS AND ARE NO GUARANTEE OF FUTURE PERFORMANCE OR SUCCESS.`,
  },
  {
    title: "6. YOUR DECISIONS, ASSUMPTION OF RISK AND RELEASE",
    emphasis: true,
    body: `6.1 EVERY TRADING DECISION IS YOURS ALONE. YOU DECIDE WHETHER TO TRADE, WHAT TO TRADE, WHEN, HOW MUCH AND WITH WHICH BROKER, AND YOU ARE SOLELY RESPONSIBLE FOR THE RESULT.

6.2 YOU USE THE SERVICE, AND ANY METHOD, INDICATOR, ALERT, TRADE IDEA OR OPINION IN IT, ENTIRELY AT YOUR OWN RISK. YOU ASSUME ALL RISK OF TRADING LOSSES AND OTHER FINANCIAL LOSSES.

6.3 TO THE FULLEST EXTENT PERMITTED BY LAW, YOU RELEASE GGTRADING LLC, BRANDON IWATA, AND GGTRADING LLC'S OWNERS, MEMBERS, MANAGERS, EMPLOYEES, CONTRACTORS, MODERATORS AND AGENTS (THE "GG TRADING PARTIES") FROM ALL CLAIMS FOR TRADING LOSSES, LOST PROFITS AND OTHER FINANCIAL LOSSES ARISING FROM YOUR USE OF THE SERVICE OR YOUR RELIANCE ON ANYTHING IN IT, INCLUDING CLAIMS BASED ON THE NEGLIGENCE OF THE GG TRADING PARTIES.

6.4 THIS RELEASE DOES NOT COVER CLAIMS THAT THE LAW DOES NOT ALLOW TO BE RELEASED IN ADVANCE, SUCH AS CLAIMS FOR FRAUD, GROSS NEGLIGENCE OR INTENTIONAL MISCONDUCT.`,
  },
  {
    title: "7. Tools, indicators, alerts and automated features",
    body: `7.1 Indicators, scripts, scanners, alerts, analytics and any automated or "AI" features are aids for study. Their output is generated by rules or software, not by a person reviewing your situation, and it can be late, incomplete or wrong.

7.2 Market data and prices shown in the Service may be delayed or inaccurate and are not for trade execution. Use your broker's data when you trade.

7.3 We may change, pause or remove any tool or feature. We do not promise that any alert will be sent, received or on time.`,
  },
  {
    title: "8. Plans and prices",
    body: `8.1 We offer a free plan, paid membership plans and, at times, one-time products. Plans, features and prices are listed on our Pricing page and shown again before you pay.

8.2 Prices are in US dollars. Sales tax is added where Stripe, our payment processor, calculates that it applies.

8.3 The free plan costs nothing and does not renew. We may change what it includes at any time.

8.4 We may change prices or plan features. We will email you at least 30 days before any price increase applies to your subscription, and you may cancel before it does.`,
  },
  {
    title: "9. AUTOMATIC RENEWAL",
    emphasis: true,
    body: `9.1 PAID PLANS RENEW AUTOMATICALLY. YOUR MEMBERSHIP RENEWS EACH MONTH AT THE THEN-CURRENT PRICE, AND YOUR PAYMENT METHOD IS CHARGED EACH MONTH ON YOUR BILLING DATE, UNTIL YOU CANCEL.

9.2 BEFORE YOU ARE CHARGED WE SHOW YOU THE PLAN, THE PRICE, THE BILLING FREQUENCY AND HOW TO CANCEL.

9.3 YOU CAN CANCEL ONLINE AT ANY TIME FROM YOUR ACCOUNT PAGE, WITHOUT CONTACTING US.`,
  },
  {
    title: "10. Upgrades, downgrades and cancelling",
    body: `10.1 Upgrades to a higher-priced plan take effect at once. You get a credit for the unused part of your current plan's month and pay the new plan's price for a new month, less that credit. The amount is shown before you confirm. Your billing date moves to the upgrade date.

10.2 Downgrades to a lower-priced plan take effect at the end of the period you have paid for. Until then you keep your current plan. You can undo a scheduled downgrade before it takes effect.

10.3 Cancellation takes effect at the end of the period you have paid for. You keep access until then and are not charged again. You can reverse a cancellation before the period ends.

10.4 We may offer you a different plan when you cancel. Such offers are optional and never prevent you from cancelling in the same step.`,
  },
  {
    title: "11. Refunds",
    body: `11.1 All sales are final. Except as stated below or required by law, subscription payments, upgrade charges and one-time purchases are not refunded, in whole or in part, including if you stop using the Service or lose money trading.

11.2 If we cannot provide the paid part of the Service and offer no reasonable equivalent, we will, at your choice, refund the unused part of the period you paid for or give you an equal credit.

11.3 If you believe you were charged in error, contact us within 60 days of the charge and we will look into it.

11.4 Nothing in this section limits a right the law gives you that cannot be waived.`,
  },
  {
    title: "12. Payments",
    body: `12.1 Payments are processed by Stripe. We do not store your full card or bank details.

12.2 You authorise us, through Stripe, to charge your payment method for each renewal, upgrade and purchase you confirm.

12.3 If a payment fails, we may retry it and email you, and we may pause or cancel your plan until a valid payment method is added.`,
  },
  {
    title: "13. Third-party platforms",
    body: `13.1 Discord, YouTube, Kick, TradingView, Stripe, your broker and any prop firm are independent companies with their own terms. We do not control them and are not responsible for their availability, actions, data, fees or content.

13.2 If one of them suspends our channels or your account, parts of the Service may be interrupted. Section 11 applies.

13.3 Mentioning or linking to a broker, prop firm, platform or product is not an endorsement or a recommendation to use it. If we are paid for a referral, we will say so.`,
  },
  {
    title: "14. Community rules",
    body: `14.1 Be respectful. No harassment, hate, spam, scams, selling of signals or services, or promotion of competing services.

14.2 Do not use our community to coordinate market manipulation or to evade any broker's or prop firm's rules.

14.3 Other members' posts are their own opinions. We do not check or endorse them, and they are not advice.

14.4 We may remove content or members that break these rules. No refund is due if we remove you for breaking them.`,
  },
  {
    title: "15. Our content and yours",
    body: `15.1 We own or license everything we publish in the Service, including alerts, videos, recordings, charts, indicators, scripts and documents.

15.2 While you are a member, you have a personal, non-exclusive, non-transferable licence to use that content for your own learning. You may not share, republish, forward, stream, record for redistribution, resell or reverse engineer it, or use it to build a competing service or to train AI systems.

15.3 What you post stays yours. By posting, you allow us to display it in our community and to use it to run and improve the Service.`,
  },
  {
    title: "16. Your account, and suspending or ending the Service",
    body: `16.1 You are responsible for everything done through your account. Keep your login to yourself. One membership is for one person.

16.2 We may suspend or end a membership if you break these Terms or if the law requires it.

16.3 We may stop offering a plan, a product or the whole Service. If we do, paid members are moved to a plan that is at least equivalent or are refunded under section 11.2.`,
  },
  {
    title: "17. DISCLAIMERS",
    emphasis: true,
    body: `17.1 THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE". TO THE FULLEST EXTENT PERMITTED BY LAW, WE DISCLAIM ALL WARRANTIES, EXPRESS OR IMPLIED, INCLUDING ANY WARRANTY OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY AND NON-INFRINGEMENT.

17.2 WE DO NOT PROMISE THAT THE SERVICE WILL BE ACCURATE, COMPLETE, CURRENT, UNINTERRUPTED OR ERROR-FREE, THAT ANY METHOD OR TRADE IDEA WILL BE PROFITABLE, OR THAT YOU WILL MAKE MONEY OR AVOID LOSSES.

17.3 NO STATEMENT BY BRANDON IWATA, OUR STAFF, OUR MODERATORS OR ANY MEMBER, IN ANY CHANNEL, CREATES A WARRANTY OR GUARANTEE.`,
  },
  {
    title: "18. LIMITATION OF LIABILITY",
    emphasis: true,
    body: `18.1 TO THE FULLEST EXTENT PERMITTED BY LAW, THE GG TRADING PARTIES ARE NOT LIABLE FOR ANY TRADING LOSSES, LOST PROFITS, LOST OPPORTUNITIES, LOSS OF DATA, OR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY OR PUNITIVE DAMAGES ARISING FROM OR RELATED TO THE SERVICE OR THESE TERMS, WHATEVER THE LEGAL THEORY, INCLUDING NEGLIGENCE, AND EVEN IF WE WERE TOLD SUCH DAMAGES WERE POSSIBLE.

18.2 TO THE FULLEST EXTENT PERMITTED BY LAW, THE TOTAL LIABILITY OF THE GG TRADING PARTIES FOR ALL CLAIMS ARISING FROM OR RELATED TO THE SERVICE OR THESE TERMS IS LIMITED TO THE GREATER OF (A) THE AMOUNT YOU PAID US IN THE 12 MONTHS BEFORE THE CLAIM AROSE AND (B) US$100.

18.3 THESE LIMITS ARE PART OF THE BARGAIN BETWEEN US AND ARE REFLECTED IN OUR PRICES. THEY DO NOT APPLY TO LIABILITY THAT CANNOT BE LIMITED UNDER THE LAW, INCLUDING LIABILITY FOR FRAUD, GROSS NEGLIGENCE OR INTENTIONAL MISCONDUCT, AND THEY DO NOT TAKE AWAY ANY RIGHT YOU HAVE UNDER THE WASHINGTON CONSUMER PROTECTION ACT OR ANOTHER CONSUMER LAW THAT CANNOT BE WAIVED.`,
  },
  {
    title: "19. You agree to protect us",
    body: `You will defend, indemnify and hold harmless the GG Trading Parties from claims, losses and costs, including reasonable attorney fees, brought by anyone else that arise from your trading, your breach of these Terms, your content, or your violation of any law or third-party right.`,
  },
  {
    title: "20. Governing law, venue and time limit",
    body: `20.1 Talk to us first. Email contact@ggtrading.io and give us 30 days to resolve the issue before starting any legal action.

20.2 Washington law governs these Terms and any dispute related to the Service, without regard to conflict-of-law rules.

20.3 Any lawsuit related to these Terms or the Service must be filed in the state or federal courts located in King County, Washington, and you and GG Trading consent to the jurisdiction of those courts. Either of us may instead bring a qualifying claim in a small claims court in King County or where you live.

20.4 To the extent permitted by law, any claim related to these Terms or the Service must be filed within one year after it arises, or it is barred.`,
  },
  {
    title: "21. JURY TRIAL AND CLASS ACTION WAIVER",
    emphasis: true,
    body: `TO THE FULLEST EXTENT PERMITTED BY LAW, YOU AND GG TRADING EACH WAIVE THE RIGHT TO A JURY TRIAL, AND EACH AGREE TO BRING CLAIMS ONLY ON AN INDIVIDUAL BASIS AND NOT AS A PLAINTIFF OR CLASS MEMBER IN ANY CLASS, COLLECTIVE OR REPRESENTATIVE ACTION.`,
  },
  {
    title: "22. Custom Training with Brandon",
    body: `Custom Training with Brandon is a separate physical training and nutrition coaching service. It requires its own signed Custom Training Waiver in addition to these Terms. That waiver, not sections 2 to 7 of these Terms, covers the risks of physical training and nutrition coaching. Members of other plans are not asked to sign it.`,
  },
  {
    title: "23. Changes to these Terms",
    body: `23.1 We may update these Terms. Each version has a version date, and we record which version you accepted.

23.2 We will email members at least 14 days before a change that materially affects their rights or obligations. If you do not agree, cancel before the change takes effect. Continuing to use the Service after it takes effect means you accept the new version.`,
  },
  {
    title: "24. General",
    body: `24.1 You agree to receive these Terms, notices and records from us electronically, including by email and on the site, and that ticking a box, typing your name or selecting a button to agree has the same effect as a handwritten signature.

24.2 These Terms, together with any plan-specific agreement you accept, are the complete agreement between you and GG Trading about the Service and replace any earlier statements about it.

24.3 If a court finds part of these Terms unenforceable, that part is limited or removed only as far as necessary and the rest stays in effect.

24.4 If we do not enforce a term, that is not a waiver of it. You may not transfer your rights under these Terms. We may transfer ours to a successor of the business.

24.5 Sections 2 to 7, 11, 15 and 17 to 24 continue to apply after your membership ends.`,
  },
  {
    title: "25. Contact",
    body: `GGTrading LLC, doing business as GG Trading
King County, Washington
contact@ggtrading.io`,
  },
];
