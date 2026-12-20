# Brew lab style guide

Canonical rules for the look, layout, wording and data ownership of the Brew lab app. Every pull request is checked against this document. Changes to this document need the owner's approval.

Guiding principle: utility first. Each rule exists to reduce confusion on a phone held in one hand on brew day, or on a desktop during planning.

## 1. Scope: two sets of pages

| Set | Pages | Purpose |
|---|---|---|
| Plan | Recipe, Water, Yeast, Shopping list, Brew sheet | Inputs and derived plans, worked left to right along the tab bar |
| Do | Brew day, Fermentation, Review | Execution, measurements and comparison with the plan |
| Brewery | Batches, Equipment, Malt library, Method, Settings | Shared data and configuration, not tied to one batch |

Yeast is partly both: the plan (cells, starter) lives on Yeast; the record (pitch, activity) lives in Brew day and Fermentation.

## 2. Page patterns

### Input pages (Recipe, Water, Yeast)

In this order, top to bottom:

1. **Title**: the page name only ("Water").
2. **Subtitle**: batch name in bold, a middle dot, then one line on what the page does.
3. **Next bar**: directly under the subtitle. States the next missing input, or "✓ … complete" when done.
4. **Cards in working order**. Numbered with a step badge and ✓ only where order matters (Water). Otherwise unnumbered.
5. **Advanced settings folded** in a `details` element, closed by default.
6. **Next button** at bottom right: "Next: ‹page› →".

### Output pages (Shopping list, Brew sheet)

Title, subtitle, content, Next button. No Next bar.

### Brew day (deliberate exception)

Step-based: one step per screen, number pills for direct access, Back at bottom left and Next at bottom right. Larger type for reading at arm's length (section 3).

### Brewery pages

Title and subtitle (no batch name). No Next bar or Next button.

## 3. Type

Fonts: Barlow for text, Barlow Condensed (700) for headings and numbers.

### Scale

| Token | Size | Font | Use |
|---|---|---|---|
| Title | clamp(32px, 4vw, 46px) | Condensed 700 | Page title (h1) |
| Heading | 26px | Condensed 700 | Card heading (h2) |
| Sub-heading | 20px | Condensed 700 | Section inside a card (h3) |
| Body | 16px | Barlow 400 | Text, inputs |
| Small | 14px | Barlow 400–600 | Labels, units, captions, table headers, tags, notes |
| Number | 30px | Condensed 700 | Result tile value |
| Headline number | 40px | Condensed 700 | The single most important output of a page (e.g. acid dose). At most one per card. |

Buttons use Small or Body weight 600, never their own size.

### Brew day set

| Element | Size |
|---|---|
| Step text | 18px |
| Step title | 30px |
| Number inputs | 20px |
| Navigation buttons | 17px |

## 4. Color

Named CSS custom properties in `site/app/index.html`. Light and dark values switch with `prefers-color-scheme`, overridable by `data-theme`.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | #ffffff | #130b07 | Page background, tile background |
| `--panel` | #f7f1ec | #1e130d | Card background |
| `--ink` | #1d130e | #f3e9e0 | Text |
| `--soft` | #6b5a50 | #b8a597 | Secondary text, captions |
| `--line` | #e6dbd2 | #3a2a20 | Borders, table rules |
| `--field` | #ffffff | #170e09 | Input background |
| `--malt` / `--malt2` | #3a1a0e / #5b2c17 | same | Brand: header, hero card, toast |
| `--onmalt` / `--onmalt2` | #f6e7d8 / #d8bba5 | same | Text on malt; primary button in dark mode |
| `--hop` / `--hopbg` | #4f7d16 / #eaf3dc | #9ccc4a / #22301a | Good, done, selected, links |
| `--warn` / `--warnbg` | #a33d12 / #fbe9df | #ff9a6b / #3a1c10 | Warnings, Next bar while incomplete |

No hard-coded colors outside these tokens (print styles excepted).

## 5. Components

| Component | Standard |
|---|---|
| Card | `--panel` background, 14px radius, 18px padding, heading in Heading size. Key result in the card, near its heading. |
| Hero card (exception) | Recipe only: malt background, pint graphic, batch name input. |
| Step card (exception) | Water only: step badge, ✓ when done, 4px left edge that turns `--hop` when done. |
| Step badge | 32px circle, Condensed 700 18px; filled `--hop` when done. |
| Result tile | `--bg` background, 10px radius; value in Number size, caption in Small `--soft`. Tiles sit in one row of 2 to 4. |
| Next bar | Sticky, under the subtitle. `--warnbg` while incomplete with "Next: ‹item›. Then: ‹items›."; `--hopbg` with "✓ … complete." when done. A prerequisite on another page reads "First: set ‹item› on ‹page›." plus a link. |
| Primary button | Cream (`button.pri`): only the page's one main action (Solve salts, Record, Connect Google Drive, New batch, timer Start, Pitched now) plus the Next button. |
| Secondary button | Outlined: every other action. |
| Toggle | Outlined; selected state `button.sel` (green outline) with `aria-pressed`. Never cream. |
| Link vs button | A link navigates to another page or site. A button performs an action. The Next button is the one navigation button. |
| Row remove (×) | Muted, 44px target, at the end of the row. Removal shows the undo bar. |
| Undo bar | Toast at bottom center for 10 s, naming the item and amount, with an Undo button. Deletions that reach Google Drive wait for the window to close. |
| Confirm | Only for deleting a whole batch (plus undo). |
| Touch targets | 44px minimum height for every control. |

## 6. Data ownership

One owner per input. Elsewhere the value is shown read-only with a link to its owner. Showing a value or a prompt in several places is fine; editing it in more than one place is not.

| Value | Owner | Shown read-only on |
|---|---|---|
| Style, grain bill, hops, batch size | Recipe | Water, Yeast, Shopping list, Brew sheet |
| Yeast strain, laboratory, form, type | Recipe | Yeast ("Pack in hand"), Brew sheet |
| OG (planned) | Recipe | Yeast |
| Lot, manufacture date, harvest date | Yeast (Pack in hand, slurry card) | Viability and cell counts on Yeast |
| Pitch temperature (actual) | Brew day, Pitch step | Fermentation (with target) |
| Pitch temperature (target) | Derived from the strain range | Brew day Chill and Pitch steps, Fermentation |
| Equipment values | Equipment | Volumes and temperatures on Recipe, Water and Brew day |

## 7. Wording

- Impersonal technical style. No "you" or "your"; e.g. "Equipment profile with default values".
- American spelling (color, flavor, fiber).
- Units always shown next to a value or in the column header.
- Labels are nouns ("Pitch temperature (actual)"); buttons are verbs ("Record reading").
- One-line subtitles; detail goes in folded sections or the Method page.

## 8. Process

- Every pull request is checked against this guide; a deviation is either fixed or listed under Known gaps.
- A new component or exception is added here in the same pull request that introduces it.
- Changes to this guide need the owner's approval.

## Known gaps (pass 2)

Places where the app does not yet match this guide:

- **In-between font sizes**: 13px (table headers, tile captions, tags, gauge ticks), 15px (warnings, ion-bar rows, equation nomenclature, button text), 17px and 19px (equation symbols, welcome button), 18px (check-box rows, status line). To map onto the scale.
- **Recipe batch name** in the hero card uses its own size (about 30 to 44px).
- **Result tiles**: Recipe shows its tiles at the bottom of the Brew-day numbers card instead of near the heading.
- **List rows**: hops and starter steps are stacked forms with the × below the row; the grain bill uses compact rows.
- **Batch status** can be set in three places (Recipe, Brew day, Fermentation), contrary to the one-owner rule.
- **Enforcement**: no automated check yet for the type scale, color tokens or primary-button count.
