# SplitSpace design bible: The House Khata
Concept: a shopkeeper's udhaar notebook for people who share a home. Riso-printed, typographic, built entirely from CSS and SVG primitives. No illustrations, photos, stock art, or emoji.

## Hard bans
Purple/indigo/violet, gradients (except halftone dots), glassmorphism, blur panels, card grids, default shadcn look, border-radius above 2px, drop shadows (except popovers), pure #000/#fff, "Welcome back 👋" copy, generic fintech green/blue dashboards.

## Palette (light only. Dark mode deliberately skipped: riso on cream is the identity. Log in decisions.md)
paper #F2EAD8, paper-2 #E9DFC6, ink #1B1A17 (warm black), cobalt #1B4DB8, sindoor #E5452B, haldi #F4B323 (highlights only), rule rgba(27,26,23,.18), margin-red #E5452B at 60%.
Cobalt = money you're owed or neutral data. Sindoor = money you owe and the primary action per screen. Direction is also shown by sign, arrow and wording, never by color alone.

## Type (self-host via @fontsource)
Display: Archivo variable (wdth axis, heavy, expanded or condensed for big numerals and headings). UI: Instrument Sans. Data: IBM Plex Mono for amounts and dates. Stamps: Special Elite. Optional tiny Devanagari accents (e.g. हिसाब) in Tiro Devanagari Hindi, used sparingly.
Amounts are shown ₹ with Indian digit grouping (1,23,456.00) via Intl en-IN.

## Visual system
- Ruled-paper backgrounds: repeating-linear-gradient lines with a vertical red margin line on list surfaces.
- Riso misregistration on display headings: text duplicated in sindoor, offset 2px, mix-blend-mode multiply.
- Halftone dot fields (CSS radial-gradient) for section emphasis and the balance header.
- Rubber stamps in SVG with feTurbulence + feDisplacementMap roughness, rotated randomly within ±4° but deterministically per entry id. Used for PAID, VOID, SETTLED, HISAAB BARABAR.
- Tally marks (SVG) for counts. Perforated edge via CSS mask on the statement.
- Avatars: deterministic geometric stamp glyph per member from a hash of their name (shape, ink, rotation). Same name, same glyph everywhere.
- Subtle SVG-noise paper grain at ~5%.

## Screens
1. Sign-in: huge condensed headline, the tagline "Hisaab, but make it honest.", a stamp, underline-only inputs, quiet "Enter the demo house".
2. Houses: a ledger list of houses with balance-at-a-glance, "New house" and "Join with code".
3. The Khata (house home): a halftone balance header (who owes whom, huge numerals), the entry list as ruled ledger lines (payer glyph, description, split summary, amount), filter by member, category and month. Voided entries struck through with a VOID stamp.
4. Add entry: a single focused page. Amount first. Split mode switcher (equal, exact, percent, shares). Live per-person preview that is paise-exact and shows the remainder rule in plain words. Inline validation.
5. Settle up: suggested transfers drawn as a short chain of stamps; record a settlement with a satisfying PAID stamp animation.
6. Recurring: cadence list with next-due dates and a month-end note.
7. Statement: printable monthly page (print stylesheet, perforated edge) with category breakdown as hand-built SVG bars (no chart library defaults) and per-member totals.
8. Passbook: activity feed. Plus a 404 and error pages in the same voice.

## Interaction and motion
Cmd/Ctrl-K palette (cmdk, fully restyled): add entry, settle, switch house. Keyboard: n new entry, / search, j/k move. One easing token cubic-bezier(.22,1,.36,1). Stamp lands with a short scale-and-settle; numerals count up once; list rows reveal with an 40ms stagger (max 12). Respect prefers-reduced-motion everywhere.

## Quality
WCAG AA contrast, visible focus rings, Radix primitives fully restyled, loading skeletons, written empty states, error states on every view, responsive to 360px. Microcopy lives in one file (copy.ts), never scattered.
Voice samples: empty house "Nothing owed. Suspicious."; settled "Hisaab barabar. Chai is on whoever's turn it is."; voided "Struck out, not erased. The khata remembers."