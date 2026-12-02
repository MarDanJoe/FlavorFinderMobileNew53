# Beta quota update — October 27, 2026

The owner approved increasing the hosted shared daily Places request limit from 100 to 300. Supabase `GOOGLE_DAILY_REQUEST_LIMIT=300` was saved successfully at 17:16 UTC; the returned secret digest was verified against SHA-256 of `300`.

This overrides the conservative source fallback of 100. No app rebuild or function deployment was required. Existing daily usage is not reset. Per-user rate limits and Google-side method quotas were not changed; previously recorded Google caps of 100 per method may still block individual methods before the shared backend reaches 300. Budget alerts are notifications, not spending cutoffs. Review actual usage and charges during beta before another increase.

## Live launch capacity — December 2, 2026

Owner requested a substantial increase, initially selected $50/month, then explicitly raised the Google budget to **$100/month**. Applied the targeted `202612020001_places_budget.sql` migration and deployed only the Places index change. Existing deployed source matched Git before editing; original and reloaded deployed source are backed up in ignored `verification/deployments/places-capacity-20261202/`.

- Shared backend daily allowance is now **3,000** (10× the old300). Secret digest for `3000` verified; Supabase update timestamp16:19:07UTC. Existing daily counter32 was preserved; it is not a billable-call total.
- Monthly guard reserves undiscounted current Google list prices before every upstream request, with an atomic **$90 estimated usage cutoff per UTC calendar month**, leaving $10 against the owner's budget. This is a backend cost model, NOT a Google Billing hard cap or an invoice guarantee. Other apps/keys, tax, currency conversion, pricing changes and billing-period differences are outside this guard.
- Rates in integer micro-USD/call: search35,000; city lookup32,000; basic details20,000; full details25,000; photo7,000. Mask changes must be reviewed for SKU changes. No free allowances or volume discounts are assumed because those aggregate across a billing account.
- December starts with a conservative **$24 reserve**: two elapsed UTC days × old300/day × highest possible$0.04/call. This is deliberately pessimistic, not a claim of $24 already billed. About$66 of modelled headroom remained immediately after installation. Future month rows initialize at zero.
- No provider refunds are assumed for upstream errors. Invalid/unauthenticated requests do not reserve cost. Rate-, daily- and budget-denied requests do not reserve cost or advance the admitted daily count. The pre-existing daily counter includes attempts from the earlier implementation.
- Existing per-user60/minute protection stays. SQL also clamps daily admissions at3,000 even if a secret is raised further. Budget ledger has RLS with no anon/authenticated access; only the server can execute admission. The legacy two-argument quota RPC delegates to the guard at the highest$0.04/call rate, protecting in-flight/rollback versions.
- Monthly exhaustion returns503 (existing clients show unavailable), avoiding an incorrect next-day-reset promise. A clearer monthly-limit message in the native app would require a future app update; capacity itself is live without an app rebuild.

Validation:116 tests passed, including PostgreSQL budget-boundary, rejected-cost, daily-ceiling, rate, legacy compatibility and role-access cases. Live rollback-only SQL checked admission, cost delta, budget denial and permissions, then restored all test changes; counter remained32. Reloaded function source exactly matched reviewed source. Hosted health200; unauthenticated restaurant request401; no Google calls made for those checks.

**Remaining:** Google Cloud console requires fresh sign-in. Older per-method Google quotas may still constrain capacity; do not claim those were raised or checked in this deployment. Opened the Places API quota page for sign-in. Verify the correct Flavor Finder Google project, its effective per-method/day quotas and current billing; then align those quotas with the protected backend ceiling. Do not change other apps' projects/keys.

Rollback: restore secret300 and the backed-up index.ts if necessary; retain the guarded legacy RPC and monthly ledger so rollback does not remove spending protection. The migration was applied directly through the dashboard; do not blindly replay migrations or seed the reserve again.

Pricing evidence (checked December2): https://developers.google.com/maps/billing-and-pricing/pricing .
