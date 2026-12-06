# Architecture rules

- Shop search relevance and catalog-derived suggestions live in pure functions in `src/lib/shop/search.ts`; the existing shop page owns filter state so checkout, data loading and pricing remain independent.

# Interface copy

- Use layout, field labels and action names to make the task clear. Omit taglines, repeated headings and instructions that restate a control. Keep accessible names, validation, status messages and guidance needed for a decision.

# Saved farm data

- The phone keeps a copy of eggs, hens and flocks (`FarmQueryProvider`). The copy is written at most once a second and can be older than the server, so the provider reads these again after start when online. Fix a stale screen there, not with `refetchOnMount` on one query. Check a reopen right after a save against a built app, not only `npm run dev`.
