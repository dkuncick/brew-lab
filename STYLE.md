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

Every font size is a CSS custom property in `site/app/index.html`; `tests/style.test.js` fails on any literal size.

| Name | Token | Size | Font | Use |
|---|---|---|---|---|
| Title | `--fs-title` | clamp(32px, 4vw, 46px) | Condensed 700 | Page title (h1), Recipe batch name |
| Heading | `--fs-h2` | 26px | Condensed 700 | Card heading (h2), brand, done ✓ |
| Sub-heading | `--fs-h3` | 20px | Condensed 700 | Section inside a card (h3), step badge number, batch card name, equations |
| Body | `--fs-body` | 16px | Barlow 400 | Text, inputs, buttons (600), warnings |
| Small | `--fs-small` | 14px | Barlow 400–600 | Labels, units, captions, table headers, tags, notes |
| Number | `--fs-num` | 30px | Condensed 700 | Result tile value |
| Headline number | `--fs-headline` | 40px | Condensed 700 | The single most important output of a page (e.g. acid dose). At most one per card. |

### Large set (deliberate exception)

For reading at arm's length or with busy hands: Brew day, check-box lists (shopping list, hop additions), the splash and the welcome screen.

| Token | Size | Use |
|---|---|---|
| `--fs-l-text` | 18px | Step text, check-box rows, splash and welcome text |
| `--fs-l-title` | 30px | Brew day step title |
| `--fs-l-control` | 20px | Brew day number inputs, welcome install button |
| `--fs-l-nav` | 17px | Brew day Back and Next buttons |
| `--fs-l-clock` | clamp(48px, 12vw, 84px) | Timer clock |

Print uses `--fs-print` (12pt).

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
| `--hint` | #96877c | #86766a | Default values and examples inside empty boxes (placeholders) |
| `--malt` / `--malt2` | #3a1a0e / #5b2c17 | same | Brand: header, hero card, toast |
| `--onmalt` / `--onmalt2` | #f6e7d8 / #d8bba5 | same | Text on malt; primary button in dark mode |
| `--hop` / `--hopbg` | #4f7d16 / #eaf3dc | #9ccc4a / #22301a | Good, done, selected, links |
| `--warn` / `--warnbg` | #a33d12 / #fbe9df | #ff9a6b / #3a1c10 | Warnings, Next bar while incomplete |

Signal colors on the malt header and in gauges (fixed, not theme-dependent):

| Token | Value | Use |
|---|---|---|
| `--sig-off` | #8a7a70 | Sync status: not linked |
| `--sig-ok` | #9ccc4a | Sync status: synced; gauge in range |
| `--sig-amber` | #e3a23a | Sync status: device only; gauge edge |
| `--sig-risk` / `--sig-risk-text` | #ff6b3d / #ffb08f | Sync status: data at risk |
| `--amber` | #c27c12 | Device-only status on page background |
| `--ph-low` / `--ph-high` | #e05a2a / #6e7fd0 | pH gauge ends |
| `--shadow` | #0004 | Toast shadow |
| `--print-line` | #ccc | Card border in print |

No hard-coded colors in CSS or inline styles; `tests/style.test.js` enforces this. SVG artwork (pint, beer color) is exempt.

## 5. Components

| Component | Standard |
|---|---|
| Card | `--panel` background, 14px radius, 18px padding, heading in Heading size. Key results in a tile row directly under the heading. |
| Hero card (exception) | Recipe only: malt background, pint graphic, batch name input. |
| Step card (exception) | Water only: step badge, ✓ when done, 4px left edge that turns `--hop` when done. |
| Step badge | 32px circle, Condensed 700 18px; filled `--hop` when done. |
| Result tile | `--bg` background, 10px radius; value in Number size, caption in Small `--soft`. A card's key results sit in one row of 2 to 3 tiles under its heading (Grain bill: OG, color, grain weight; Hops: IBU, BU:GU). Cards that summarize many values (Brew-day numbers) use a tile grid. |
| List rows | Editable lists (grain bill, hops, starter steps) use compact rows: a table on desktop; on phones a 2 to 4 line grid per item with a small column header, read-only values captioned inline, and the × at the end of the first line. |
| Next bar | Sticky, under the subtitle. `--warnbg` while incomplete with "Next: ‹item›. Then: ‹items›."; `--hopbg` with "✓ … complete." when done. A prerequisite on another page reads "First: set ‹item› on ‹page›." plus a link. |
| Primary button | Cream (`button.pri`): only the page's one main action (Record, Connect Google Drive, New batch, timer Start, Pitched now) plus the Next button. |
| Secondary button | Outlined: every other action. |
| Disabled button | Faded to 45 %, with a link beside it to what is missing (e.g. Send to fridge without a fridge link: “Set up fridge link”). |
| Toggle | Outlined; selected state `button.sel` (green outline) with `aria-pressed`. Never cream. |
| Link vs button | A link navigates to another page or site. A button performs an action. The Next button is the one navigation button. |
| Search list | For lists too long for a select (yeast strains, malt products): a text field with the result list under it. The list opens on focus with every entry, narrows while typing, and ignores accents and word order. Rows are 44px or taller: name, then key values in Small `--soft`. The manual-entry choice stays first. |
| Default in a box | Placeholder in `--hint`, italic. Entered numbers are Barlow 600 in `--ink`, so a default never looks like an entry. |
| Log mark | `.tag` after the value in a log row, for a reading that reaches a set point (e.g. “rest value reached”). States a fact about the reading, not an instruction. |
| Row remove (×) | Muted, 44px target, at the end of the row. Removal shows the undo bar. |
| Undo bar | Toast at bottom center for 10 s, naming the item and amount, with an Undo button. Deletions that reach Google Drive wait for the window to close. |
| Substitutes | Malt library: a search list for one product, then the closest product of each other maltster in the table below. Under each malt on Recipe: folded `details` in a row of its own (`tr.subrow`), a table of product (link to the maltster's sheet), Δ color, sheet color and extract. On the Shopping list: folded `details` under the item with the closest product of each maltster. |
| Update note | `.news`: `--hopbg` bar at the top of every page after an update, with the version and one line on what changed. Stays until Close; shown once per version and device. |
| Damaged record | `.warn` card at the top of All batches and Settings: names each record that cannot be opened and the faulty field, with Download and Remove (undo bar). A page that fails to draw shows “Page not shown” with Export backup and links, never an endless “Loading…”. |
| Confirm | Only for deleting a whole batch (plus undo) and for Send to fridge, which replaces numbers outside the app. Send uses `dialog.ask`: one question, Cancel (focused) and a button named after the action. |
| Schedule chart | `.sched`, under the schedule table on Yeast and Fermentation: target beer temperature against time in `--hop`, segments named Pitch, Ramp, Ferment, Ramp, Rest, Crash. Ramps to scale; holds that end on a reading are dashed over an axis break labeled with what ends them. The temperature axis fits pitch, hold and rest; the crash sits below an axis break. No assumed durations. |
| Table | Numeric columns (values, ranges) right-aligned in both header and cells (`th.n`, `td.n`), tabular figures; text columns left-aligned. Units in the column header in square brackets, e.g. `[mg L⁻¹]`. Wide tables scroll sideways on phones. |
| Touch targets | 44px minimum height for every control. |

## 6. Data ownership

One owner per input. Elsewhere the value is shown read-only with a link to its owner. Showing a value or a prompt in several places is fine; editing it in more than one place is not.

| Value | Owner | Shown read-only on |
|---|---|---|
| Style, grain bill, hops, batch size | Recipe | Water, Yeast, Shopping list, Brew sheet |
| Yeast strain, laboratory, form, type | Recipe | Yeast ("Pack in hand"), Brew sheet |
| OG (planned) | Recipe | Yeast |
| Lot, pack date, harvest date | Yeast (Pack in hand, slurry card) | Viability and cell counts on Yeast |
| Pitch temperature (actual) | Brew day, Pitch step | Fermentation (with target) |
| Fermentation schedule (pitch, hold, diacetyl rest, cold crash) | Yeast | Brew day Pitch step, Fermentation; copied to Home Assistant by Send to fridge, where a manual change holds until the next send |
| Pitch temperature (target) | Yeast, schedule card; default derived from the fermentation temperature and the strain range | Brew day Chill and Pitch steps, Fermentation |
| Fridge link (home and Tailscale address, webhook ID) | Settings; synced through Drive, not in the backup file. The choice of address is per device | Address in use, next to Send to fridge |
| Equipment values | Equipment; a batch that has left Planning keeps its own copy | Volumes and temperatures on Recipe, Water and Brew day |

## 7. Wording

- Impersonal technical style. No "you" or "your"; e.g. "Equipment profile with default values".
- American spelling (color, flavor, fiber).
- Units always shown next to a value or in the column header.
- Labels are nouns ("Pitch temperature (actual)"); buttons are verbs ("Record reading").
- One-line subtitles; detail goes in folded sections or the Method page.
- Every decision asked of the user states what it controls and offers a default: one line naming what the input changes, its default and when to change it. Where the app can decide sensibly, it decides and shows its choice (e.g. water targets follow the style family until edited).

## 8. Equations and references

The Method page is the canonical technical reference, written to ACS style (ACS Style Guide). Folded sections on other pages are titled "Method and equations" and repeat only the equations they use, with the same numbers.

- **Numbering.** Every equation is defined once in `EQ_LIST` (app.js) and rendered with `eqn(key)`; its number comes from list order and is right-aligned in parentheses. Text and tables refer to equations by number through `eqNo(key)`, never a typed number.
- **Typography.** Variables in italics, units, chemical symbols, function names and numerals upright (pH, SG, mg L⁻¹, Ca²⁺). Descriptive subscripts upright (V<sub>m</sub>), index subscripts italic (m<sub><i>i</i></sub>). Equations wrap on narrow screens; the number stays visible.
- **Nomenclature.** One table on the Method page: symbol, definition, unit. Every symbol in an equation appears there. Units in SI or the unit the app stores; display conversions are noted.
- **Assumptions.** A numbered list on the Method page. A correlation whose primary source could not be traced says so.
- **References.** Numbered in order of first citation, cited as superscripts, listed in ACS format with DOI or URL and access date for web sources. Practitioner sources (books, articles, websites) are cited as what they are; primary literature is cited where it exists. Constants in the code are checked against the cited source; any difference is stated.
- **Input labels.** A field that enters an equation carries its symbol after the name, exactly as in the nomenclature ("Brewhouse efficiency, <i>η</i>"). The unit stays beside the input in the display unit (US or metric, % for fractions). Fields used only for warnings say so in the label ("Kettle capacity (boil-over check)"); descriptive fields carry no symbol and sit in a separate description card.
- **This batch.** Each per-page section ends with a "This batch" table: quantity, equation number, value with unit. With missing inputs it states what is required and where it is entered, instead of an empty table.
- **Math changes.** Changing an equation changes the code, its tests and this listing in the same pull request.

## 9. Process

- Every pull request is checked against this guide; a deviation is either fixed or listed under Known gaps.
- A new component or exception is added here in the same pull request that introduces it.
- Changes to this guide need the owner's approval.

## Known gaps (pass 2)

Places where the app does not yet match this guide:

- **Batch status** can be set in three places (Recipe, Brew day, Fermentation), contrary to the one-owner rule.
- **Enforcement**: no automated check yet for the primary-button count per page.
