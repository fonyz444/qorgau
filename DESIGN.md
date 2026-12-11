# Design System: QORGAU
**Project ID:** QORGAU-WEB-PROTO-26 (`my_skills/QORGAU`)

## 1. Visual Theme & Atmosphere
QORGAU blends the precision of a forensic cybersecurity tool with the restraint of an editorial publication. Every screen reads like a calm, high-trust case file: true black space frames crisp serif headlines, translucent hairlines carve out layered dark surfaces without drop shadows, and generous breathing room keeps high-stakes fraud scenarios clear and unintimidating.

The mood is **analytical, composed, and literary**—never loud, gamified, or alarmist. Investigative graphic motifs (mono uppercase case tags such as `SIMULATED SCENARIO`, `CASE / 01`, subtle hairline grids, numbered square evidence markers, and wavy underlines on suspicious links) appear sparingly to guide attention without clutter. Atmospheric depth comes from a single whisper-soft top-edge radial glow rather than solid color bands or heavy gradients.

## 2. Color Palette & Roles

### Canvas & Layered Surfaces
* **True Obsidian Canvas (`#000000`):** Default page ground across the entire application. Never near-black; creates maximum calm contrast.
* **Charcoal Case Surface (`#0a0a0c`):** Primary card elevation one step above canvas—used for simulation cards, evidence panels, smartphone mockups, and summary stat cards.
* **Elevated Slate Surface (`#101012`):** Secondary raised surface for active/hovered cards, chat bubbles, secondary ghost buttons, and boxed mono tags.
* **Recessed Vault Well (`#06060a`):** Cooler, recessed surface for simulated browser frames and embedded scenario containers.
* **Crisp Print Light (`#f1f7fe`):** Pressed state of the primary white button and rare light inset surfaces when depicting light-mode print or official notices.

### Hairlines & Structural Dividers
* **Structural Hairline (`rgba(255, 255, 255, 0.14)`):** 1px borders around cards, phones, browser frames, and inputs—completely replacing drop shadows.
* **Subtle Grid Hairline (`rgba(255, 255, 255, 0.06)`):** Faint interior dividers and decorative 64px forensic background grids.
* **Whisper Divider (`rgba(255, 255, 255, 0.04)`):** Minimal separation in footers and secondary metadata rows.

### Typography & Neutrals
* **Editorial Chalk Ink (`#fcfdff`):** Primary brand color, serif headlines, large serif scores, verified text, and the single primary action fill per view.
* **Pure Void On-Primary (`#000000`):** Text and icons placed atop solid white primary buttons or square evidence markers.
* **Readable Mist Body (`rgba(252, 253, 255, 0.86)`):** Long-form body copy, scenario descriptions, and feedback explanations.
* **Soft Graphite Caption (`rgba(252, 253, 255, 0.70)`):** Secondary descriptions and helper copy inside cards.
* **Muted Pewter Tag (`#a1a4a5`):** Uppercase monospace eyebrows, citations, inactive navigation links, and meaningful interactive control outlines.
* **Ash Metadata (`#888e90`):** Tertiary timestamps and legal/educational footer copy.
* **Redacted Stone (`#464a4d`):** Strictly reserved for disabled states, decorative browser dots, and redaction bars—never for readable text.

### Semantic Signals & Atmospheric Washes
* **Muted Threat Coral (`#e5636a`):** The threat and error accent—used for scams, incorrect choices, missed signs, suspicious domains, and risky replies, always paired with a warning/close icon and explicit word.
* **Threat Coral Wash (`rgba(229, 99, 106, 0.14)`):** Soft translucent highlight behind suspicious URLs, error banners, and risky-reply callouts.
* **Muted Editorial Sage (`#5bb98c`):** The harmonized verification accent—an understated, non-neon green tuned for dark obsidian surfaces (exceeding WCAG AAA contrast on black and cards). Used for correct answers, safe outcomes, found signs, and completed badges, always paired with a check icon and explicit word.
* **Editorial Sage Wash (`rgba(91, 185, 140, 0.14)`):** Subtle translucent wash behind correct feedback banners, safe-reply notes, and completed status pills.
* **Selected Chalk Wash (`rgba(252, 253, 255, 0.08)`):** Quiet highlight behind active navigation tabs, flagged inspection regions, and selected neutral states.
* **Top-Edge Ink Glow (`rgba(252, 253, 255, 0.10)`):** Single soft radial light anchored at the top edge of opener sections (Home, Progress).
* **Top-Edge Threat Glow (`rgba(229, 99, 106, 0.20)`):** Subtle red radial glow anchored at the top edge of active simulation/threat investigation views.

## 3. Typography Rules
All three typefaces load via Google Fonts with full Cyrillic and Kazakh glyph support:
* **Display & Wordmark — Source Serif 4 (weight 400 only, never bold):** Carries the uppercase `QORGAU` wordmark (`0.02em` tracking), all page titles, scenario headings, and hero numbers/scores (`30 / 30`, `90 / 90`). Set tight with `line-height: 1.0–1.08` and slight negative tracking (`-0.01em` to `-0.02em`). Emphasis comes from switching to the editorial serif rather than heavy font weights.
* **Interface & Body — Inter (weights 400 and 500):** Carries all readable paragraphs, buttons, navigation, chat messages, and explanations. Base readable size stays generous (`16px–18px`, `line-height: 1.5–1.6`) for effortless scanning on both mobile and desktop.
* **Forensic Metadata — IBM Plex Mono (weight 400):** Carries uppercase eyebrows (`SIMULATED SCENARIO`, `CASE / 01`, `EVIDENCE`), status chips, URLs, fictional phone numbers, timestamps, scores, and footer citations (`letter-spacing: 0.04em`).

## 4. Component Stylings
* **Buttons:**
  * *Primary:* Crisp white fill (`#fcfdff`) with pure black text (`#000000`), subtly rounded corners (`8px`), minimum 44–48px touch target, `Inter 500`. Strictly limited to one primary solid white call-to-action per view; shifts to Crisp Print Light (`#f1f7fe`) on hover/press.
  * *Secondary / Ghost:* Elevated Slate fill (`#101012`) with Editorial Chalk text (`#fcfdff`) and a `1px` Structural Hairline border (`rgba(255, 255, 255, 0.14)`), brightening its border to Muted Pewter (`#a1a4a5`) on hover.
  * *Danger:* Translucent Threat Coral Wash (`rgba(229, 99, 106, 0.14)`) with Muted Threat Coral border and text (`#e5636a`).
  * *Focus State:* High-visibility `2px solid #fcfdff` outline with `2px` offset on every interactive element.
* **Cards & Containers:**
  * Gently rounded corners (`12px`) on Charcoal Case (`#0a0a0c`) or Recessed Vault (`#06060a`) surfaces with `1px` Structural Hairline borders and **zero drop shadows**.
  * Featured or hovered cards step up in luminance to Elevated Slate (`#101012`) rather than adding shadows or colored glows.
  * Disabled ("Coming soon") cards use a transparent/recessed ground with a `1px` dashed Redacted Stone (`#464a4d`) border.
* **Status Pills & Forensic Indicators:**
  * Pill-shaped (`9999px`) uppercase `IBM Plex Mono` chips with `1px` borders, always pairing an icon with a clear label: Sage wash + `#5bb98c` for Verified/Completed/Found, Coral wash + `#e5636a` for Suspicious/Threat/Missed, and Elevated Slate + `#a1a4a5` for neutral metadata (`SIMULATED SCENARIO`, `COMING SOON`).
  * Suspicious phrases or URLs use Threat Coral Wash (`rgba(229, 99, 106, 0.14)`) with a wavy `#e5636a` underline.
  * Numbered evidence markers use crisp square corners (`0px`), white fill (`#fcfdff`), and black monospace numerals (`01`, `02`, `03`).
* **Scenario Mockups:**
  * *Phishing SMS:* Styled inside a Charcoal Case smartphone frame with generous device-rounded corners (`32px`), hairline header, and Elevated Slate incoming message bubble.
  * *Fake Website:* Styled inside a Recessed Vault browser frame (`12px` corners) with three stone window dots, mono URL bar, and hairline-bounded inspectable zones.
  * *Scam Call:* Styled as a dark case-file call log with mono caller metadata, left-aligned Elevated Slate caller bubbles, right-aligned high-contrast user reply bubbles, and inline Sage/Coral turn explanations.

## 5. Layout Principles
* **Whitespace & Rhythm:** Generous vertical breathing room on the true black canvas (`max-w-5xl` centered container with `16px–24px` horizontal padding on mobile/desktop). Never crowd cards or shrink typography to cram content.
* **Responsive Discipline:** Mobile-first single-column stacking at `375px` with zero horizontal overflow, expanding cleanly to 2-column grids (`/simulations`, `/progress` summary) and 3-column grids (Home simulation cards) on larger screens.
* **Hierarchy:** Every screen follows a consistent top-to-bottom case-file cadence: uppercase mono eyebrow tag → large Source Serif 4 headline (weight 400) → concise Inter lead sentence → structured hairline-bordered content zone → minimal mono-accented footer.
