# ThreatIndicator

Status pills and inline highlights for suspicious, verified and clue states.

- `.q-chip--threat` (`signal` text and border on `signal-tint`, warning triangle), `.q-chip--verified` (`ink` on `ink-tint`, check), `.q-chip--evidence` (`mute` on `surface-elevated`, magnifier). Every chip carries an icon AND a word.
- `.q-sus` wraps the suspicious phrase inside a message: `signal-tint` wash plus a wavy `signal` underline.
- Provide: a two-or-three-word uppercase label.
- Don't: use chips as decoration, or stack more than three on a slide.
