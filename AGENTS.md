# Architecture rules

- Shop search relevance and catalog-derived suggestions live in pure functions in `src/lib/shop/search.ts`; the existing shop page owns filter state so checkout, data loading and pricing remain independent.

# Interface copy

- Use layout, field labels and action names to make the task clear. Omit taglines, repeated headings and instructions that restate a control. Keep accessible names, validation, status messages and guidance needed for a decision.
