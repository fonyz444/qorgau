**Decode the Threat. Protect the Human.** QORGAU is an interactive web platform that teaches people in Almaty to recognize online scams through realistic simulations, quizzes and immediate feedback. Tagline: **Train to Spot the Scam.**

This system styles the QORGAU Pecha Kucha deck (20 slides × 20 seconds, 1920 × 1080) and the product mockups shown in it. The look: a security tool set with the typography of an editorial. True black canvas, an editorial serif carrying every headline, translucent-white hairlines instead of shadows, and white as the only brand colour. One muted red marks threats; nothing else is coloured.

## Brand personality

- Intelligent and analytical, never showy.
- Trustworthy and professional, credible in front of a PhD examiner.
- Protective and empowering: the human is the hero, not the attacker.
- Serious without being intimidating: no fear tactics.
- Confident and considered, slightly literary: quality over novelty.

Every slide is a case file. Use investigative metaphors: clues, evidence, signals, verification, detection, digital traces.

## Voice and copy

- One message per slide. A slide must be understood in 20 seconds.
- Headlines are short claims, not topics: "Scams now arrive by SMS", not "Scam channels".
- Sentence case for headlines and statements. UPPERCASE only for mono tags (`EVIDENCE / 001`, `SIMULATED SCENARIO`, `PRODUCT CONCEPT`, source footers).
- Speak to the audience as "you"; the team is "we".
- No emoji. No exclamation marks. No paragraphs on slides: max two sentences of `statement`.
- Numbers carry their source and period, always. Future targets say "target"; never write a goal as a result.
- Product copy may appear in English, Kazakh and Russian. Every chosen face covers Cyrillic; check Kazakh letters (ә ғ қ ң ө ұ ү һ і) render before presenting.

## Color

- Ground every slide in `canvas` (true black, `#000000`), never near-black.
- Step up with `surface-card`, then `surface-elevated`; recess with `surface-deep` for product wells. Each surface gets a 1px `hairline-strong` border.
- Text: `ink` for headlines and numbers, `body` for statements and paragraphs, `charcoal` for captions, `mute` for tags and citations, `ash` for tertiary copy. `stone` is for disabled marks and redaction only, never readable text.
- `primary` (white) is the brand. Use it for at most one solid surface per slide: the primary button, an evidence marker, a key bar. Text on it is `primary-on`.
- `signal` (muted red) is the only colour. Use it for scams, threats, fake links and threat figures, always with a word ("SUSPICIOUS") or a warning icon. Keep it to a third of slides or fewer.
- Safe, verified and correct states are `ink` plus a check mark and a word ("VERIFIED"). There is no green.
- Washes: `signal-tint` behind suspicious phrases, `ink-tint` behind selected or verified items.
- Atmosphere: one soft radial glow per slide, anchored at the top edge, `glow-ink` for openers and closers, `glow-signal` for threat sections. Never a solid colour band or full gradient.

## Typography

- Display: **Source Serif 4** (`display`), weight 400 only, line-height 1.0, slightly negative tracking. It carries every headline, title and statistic. Never bold.
- Text: **Inter** (`sans`) for statements, labels, card titles and all product UI. Body weight stays 400; emphasis comes from switching to the serif, not from bolding.
- Data: **IBM Plex Mono** (`mono`) for eyebrows, IDs, metadata, URLs, timestamps and citations.
- All three load from Google Fonts and cover Cyrillic.
- Slide scale: `stat-hero` 160, `headline-hero` 120, `slide-title` 76 (serif) · `statement` 44, `card-title` 36, `support` 32, `label` 26 (sans) · `mono-tag` 24, `citation` 20 (mono). Pixels on the 1920 canvas.
- Product UI: `ui-display` 56 serif, `ui-heading` 24, `ui-body` 16, `ui-small` 14, `ui-button` 14/500, `ui-code` 13 mono.
- One huge serif element per slide; everything else clearly smaller.

## Layout

- Canvas 1920 × 1080, 16:9. Outer margin `space-section` (96px) on all sides; `space-band` (128px) above cover and closing headlines.
- 12 columns, `grid-gutter` 32px, 4px base. Space with `space-xl`, `space-2xl`, `space-3xl`, `space-4xl`.
- Cards pad `space-2xl` in UI and `space-3xl` on slides.
- Fixed zones: mono tag top-left, serif title below it, content zone, source footer bottom (`footer-height`).
- One dominant element per slide, at most three supporting elements. Leave black space; never shrink type to fit.

## Elevation

| Level | Treatment | Use |
| --- | --- | --- |
| 0 | `canvas`, no border | Slide ground, full-bleed zones |
| 1 | `surface-card` + 1px `hairline-strong` | Stat, evidence and persona cards, phones |
| 2 | `surface-elevated` + 1px `hairline-strong` | The featured card, bubbles, ghost buttons |
| Well | `surface-deep` + 1px `hairline-strong` | Product browser frames, data wells |
| Glow | One radial `glow-ink` or `glow-signal` at the top edge | Section openers |

No drop shadows anywhere. A featured item is lifted by surface luminance, not by colour or a badge.

## Shapes

- `radius-md` (8px) for buttons, inputs and quiz options; `radius-lg` (12px) for cards, wells, bubbles and browser frames; `radius-full` for pills, chips, dots and progress bars; `radius-device` (32px) for phones.
- Full-bleed zones, chart bars, redaction bars and evidence markers stay square (`radius-none`).

## Components in brief

- Primary button: `primary` fill, `primary-on` label, `ui-button`, 36px tall, `radius-md`. One per view.
- Ghost button: `surface-elevated`, `ink` label, 1px `hairline-strong`.
- Tags: mono uppercase in `mute`, optionally boxed as a `surface-elevated` pill with a hairline.

## Graphic language

Use sparingly, one or two motifs per slide, in hairlines and white:

- Numbered evidence markers: white squares with black mono numerals, linked to annotations by dashed `hairline-strong` or `mute` lines.
- Faint `hairline` grids and corner crosshairs.
- Redacted text bars in `stone`.
- Mono metadata: case IDs, timestamps, URLs.
- Suspicious phrases: `signal-tint` wash plus a `signal` underline.
- Minimal check and warning icons, 2px strokes.

Never: Matrix-style green code, hooded hackers, skulls, padlocks on circuit boards, glitch effects, police tape or badges, neon.

## Imagery

- Type and interface come first; photography is rare. When used: cinematic, black-graded, neutral highlights, natural expressions; full-bleed or in a `radius-lg` panel.
- A white light inset (`surface-light` with `on-light` text) may show a real-looking message as a print pull-quote. Use it once per deck at most.
- Every fictional interface carries `SIMULATED SCENARIO`; every unbuilt QORGAU screen carries `PRODUCT CONCEPT`.

## Data visualization

- Allowed forms: large serif numerals, minimal bars, comparisons, timelines, process diagrams.
- Key series `ink`; threat emphasis `signal`; context series `stone`.
- Every chart has a descriptive title, labelled axes where they exist, units, a source footer with the period, and a legend when more than one series appears. Values sit on the bars in the serif.
- Never fabricate data. Targets get dashed `mute` outlines and a "TARGET" tag.

## Accessibility

- Every text token states its contrast in its usage note; all readable pairs pass WCAG AA on black and the card surfaces.
- Meaning is never colour-only: every status has a word and an icon.
- Focus rings in product mockups: 2px solid `ink`, offset 2px.
- `citation` is never below 18px on the slide canvas.

## Motion

- Subtle fades (200–400ms), gentle masked reveals, short directional slides of 24–48px.
- Progressive highlighting: evidence markers appear one by one.
- Total build per slide ≤ 3 seconds so the 20-second auto-advance is never crowded. Every slide works fully static.
- Never: zooms, flashes, glitch transitions.

## Logo

No logo file has been supplied. Set the wordmark as **QORGAU** in Source Serif 4 400, uppercase, letter-spacing 0.02em, `ink` on black. Never coloured. Replace with the real mark when one exists.

## Dos and don'ts

| Do | Don't |
| --- | --- |
| True black canvas with hairline-bordered cards | Near-black backgrounds or drop shadows |
| Serif 400 for every headline and number | Bold or sans headlines |
| One white solid surface per slide | Several white buttons or blocks competing |
| `signal` + icon + word for threats | Red/green pairs or colour-only status |
| One soft glow at a section's top edge | Full gradients or coloured bands |
| Cite source and period on every number | Show a target as an achieved result |
| Label simulations and concepts | Show a fake bank UI without a label |
