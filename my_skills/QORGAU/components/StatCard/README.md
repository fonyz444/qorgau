# StatCard

A large serif statistic with a short caption, source and reporting period: the hero of a data slide.

- Provide: the number, a caption of at most two lines, a mono tag above (`FINDING / 01`), and a source line with year.
- `surface-card` with a 1px `hairline-strong` border and `radius-lg`. Number in `stat-hero` (Source Serif 4, 400, `ink`); `.q-stat--threat` turns it `signal` for harm figures. Caption in `support`, `body`.
- `.q-stat--target` (transparent, dashed `mute` outline, `TARGET` tag) is for pilot goals and success metrics: anything not yet measured.
- One StatCard dominates a slide. For two or three, use EvidenceCard.
- Don't: round or restate numbers beyond the source; drop the period; bold the number.
