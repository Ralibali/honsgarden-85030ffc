# Architecture rules

- Shop search relevance and catalog-derived suggestions live in pure functions in `src/lib/shop/search.ts`; the existing shop page owns filter state so checkout, data loading and pricing remain independent.

# Interface copy

- Use layout, field labels and action names to make the task clear. Omit taglines, repeated headings and instructions that restate a control. Keep accessible names, validation, status messages and guidance needed for a decision.

# Saved farm data

- The phone keeps a copy of eggs, hens and flocks (`FarmQueryProvider`). The copy is written at most once a second and can be older than the server, so the provider reads these again after start when online. Fix a stale screen there, not with `refetchOnMount` on one query. Check a reopen right after a save against a built app, not only `npm run dev`.

## Arbeta så här

- Läs öppna PR:er som rör samma sida. Har någon redan börjat, fortsätt där.
- Skriv vad medlemmen eller besökaren ska kunna göra när ändringen är klar. Kör det flödet före ändringen och samma kontroll efter.
- Syns ändringen för medlemmen eller besökaren, kontrollera den i 390 pixlars bredd och bifoga bilden i PR:en.
- Kör testerna för det du ändrat en gång och hela sviten en gång i slutet: `npm run lint`, `npm run typecheck`, `npm test` och `npm run build`. Betalning, databas och utskick kontrollerar du så mycket som behövs.
- Skriv PR:er och svar på svenska.

## Publicering

- Vercel bygger `main` direkt. Slå bara ihop det som tål att synas på en gång.
- Kontrollera på honsgarden.se att ändringen syns. Ett grönt bygge räcker inte.
- Databasändringar och funktioner under `supabase/` följer inte med. Avsluta PR:en med det som ska köras för hand, eller skriv "inget".

## Fasta regler

- Håll SEO-ändringar och stora beroendeuppdateringar i skilda PR:er. Släppen för iOS och Android kräver en stabil `main`.
- Skriv inte att apparna finns i App Store eller Google Play förrän sidorna där är kontrollerade.
- `docs/seo/LAGE.md` visar läget för sökarbetet.
