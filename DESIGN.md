---
name: Natal Matrix
description: Night Folio. A natal chart set as an illuminated astronomical manuscript on ink-dark vellum.
colors:
  oak-gall-ground: "#15100c"
  raised-vellum-shadow: "#1b1510"
  chart-ink-ground: "#120e0a"
  folio-hairline: "#3a2e22"
  chart-hairline: "#4d3d2c"
  vellum: "#e9dcc0"
  faded-vellum: "#c4b594"
  gloss-brown: "#a8987c"
  gilded-glyph: "#e2cd96"
  gold-leaf: "#c9a14a"
  vermilion: "#a83a28"
  vermilion-deep: "#8f2f1f"
  rubric: "#e0745c"
  lapis: "#2c4a7a"
  lapis-night: "#1d3256"
  lapis-day: "#5d7fae"
  ink-conjunction: "#8f8068"
typography:
  display:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "clamp(34px, 3.4vw, 48px)"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.012em"
    fontVariation: "'opsz' auto"
  headline:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "30px"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.005em"
  title:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "24px"
    fontWeight: 500
    lineHeight: 1
  lede:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "21px"
    fontWeight: 400
    lineHeight: 1.6
  body:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.7
  control:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "20px"
    fontWeight: 400
    lineHeight: 1
  gloss:
    fontFamily: "Newsreader, Georgia, 'Songti SC', serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  numeral:
    fontFamily: "IBM Plex Mono, ui-monospace, 'PingFang SC', monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "'tnum' 1"
rounded:
  none: "0px"
spacing:
  unit: "4px"
  gutter-narrow: "16px"
  folio-gap: "44px"
  gutter: "40px"
  section-end: "72px"
components:
  button-primary:
    backgroundColor: "{colors.vermilion}"
    textColor: "{colors.vellum}"
    typography: "{typography.control}"
    rounded: "{rounded.none}"
    padding: "13px 26px"
  button-primary-hover:
    backgroundColor: "{colors.vermilion-deep}"
    textColor: "{colors.vellum}"
  button-primary-disabled:
    textColor: "{colors.rubric}"
    rounded: "{rounded.none}"
    padding: "13px 26px"
  link-quiet:
    textColor: "{colors.faded-vellum}"
    padding: "4px 0"
  link-quiet-hover:
    textColor: "{colors.vellum}"
  interpret:
    textColor: "{colors.rubric}"
    padding: "2px 4px"
  input-fill:
    textColor: "{colors.vellum}"
    rounded: "{rounded.none}"
    padding: "2px 2px 4px"
  tab-chapter:
    textColor: "{colors.faded-vellum}"
    padding: "10px 2px 9px"
  tab-chapter-active:
    textColor: "{colors.rubric}"
---

# Design System: Natal Matrix

## Overview

**Creative North Star: "The Night Folio"**

A chart is an illuminated folio. The birth sky is the painted frieze at the head of the page, framed in double gold rules, and every astrological system is a chapter on one ruled page beneath it. The page is oak-gall ink on dark-dyed vellum: one warm near-black ground, vellum-coloured text, gold leaf for ruling, vermilion for rubrics and the single primary action, and lapis that exists only inside the sky. The look is a manuscript, not a dashboard. Sections are ruled off with hairlines rather than boxed, and figures sit in a marginal gloss.

Density is generous and literary. Headings, prose and every control speak in one serif voice, Newsreader, with its optical-size axis following the size. Exact figures are content, so every numeral is set in IBM Plex Mono with tabular figures, and the words beside a number fall to italic serif. Charts are drawn in one confident ink weight: gold rules, vellum points, vermilion for the hard aspects. There are no gradients outside the sky, no glow, no cards, no emoji and no sparkle.

System states are written into the page as sentences. A form that cannot submit yet says what is still needed. An interpretation that fails says so plainly and reassures the reader that the chart is unaffected. Nothing spins, toasts or prints a raw error.

**Key Characteristics:**
- One warm ink ground for the whole app; day and night live only inside the sky frieze.
- Double gold rules frame every illuminated element; single hairlines divide sections.
- Square corners everywhere (0px).
- Newsreader for words and controls in sentence case; IBM Plex Mono for numerals only.
- One vermilion fill per surface: the primary action.
- Collision-free chart labels drawn on halos over a separate leader plane.

## Colors

A night manuscript palette: warm ink neutrals carry almost everything, and three pigments each keep to one strictly bounded job.

### Primary
- **Vermilion** (`vermilion`): the one filled primary action per surface ("Cast the chart"), the selection highlight, and the native accent colour. Its hover deepens to **Vermilion Deep** (`vermilion-deep`).
- **Rubric** (`rubric`): vermilion lifted for legible text on ink, at 4.5:1 or better. Used for rubricated words: the illuminated initial, gloss heads ("Reckoned by", "Traditions"), the open chapter tab, the Interpret invitation, disclosure labels, inline state sentences, the disabled primary label, opposition and square aspect lines, and the text caret.

### Secondary
- **Gold Leaf** (`gold-leaf`): rules and frames only. The double rule round the sky frieze, the underline of a fill-in input, the hairline round the primary button and the initial, sign divisions and ticks on the ecliptic, wheel rings, the focus outline, quincunx aspect lines.

### Tertiary
- **Lapis** (`lapis`), with **Lapis Night** (`lapis-night`) and **Lapis Day** (`lapis-day`): the painted sky of the frieze and sky band, and nothing else. Lapis Night deepens the top of the frieze and is the night sky; Lapis Day is the daylight sky gradient and its caption halo.

### Neutral
- **Oak-Gall Ground** (`oak-gall-ground`): the page, html, body, the theme colour, and the halo ring inside the illuminated initial.
- **Raised Vellum Shadow** (`raised-vellum-shadow`): floating listboxes (place suggestions, menus) and alternate sign sectors in the wheel.
- **Chart Ink Ground** (`chart-ink-ground`): the ground below the ecliptic in the frieze and the wheel's interior.
- **Folio Hairline** (`folio-hairline`): section dividers, gloss-column rules, table and list separators.
- **Chart Hairline** (`chart-hairline`): inner wheel rings, the resting underline of a quiet link, scrollbar thumb.
- **Vellum** (`vellum`): primary text, planet points, trine and sextile aspect lines.
- **Faded Vellum** (`faded-vellum`): secondary text, ledes, resting tabs and quiet links, the retrograde state.
- **Gloss Brown** (`gloss-brown`): italic gloss, captions, placeholders, sign names under the frieze. It holds 5:1 or better on the raised ground.
- **Gilded Glyph** (`gilded-glyph`): zodiac and planet glyphs and frieze degree figures.
- **Ink Conjunction** (`ink-conjunction`): conjunction aspect lines, the neutral aspect ink.

### Named Rules
**The Lapis Stays in the Sky Rule.** Lapis appears only inside the sky frieze and sky band. No button, link, chart outside the frieze, or background uses it.

**The One Vermilion Fill Rule.** Vermilion is a fill only on the single primary action of a surface. A disabled primary is an outline: transparent ground, vermilion hairline, rubric label. Every other use of the hue is rubric text or a thin aspect line.

**The Gold Is Ruling Rule.** Gold leaf draws lines and frames. It never fills a surface or sets running text.

## Typography

**Display Font:** Newsreader, variable with the optical-size axis (`font-optical-sizing: auto`), roman and italic (fallback Georgia, Songti SC)
**Body Font:** Newsreader
**Label/Mono Font:** IBM Plex Mono 400/500/600 (fallback ui-monospace, PingFang SC), for numerals only

**Character:** A bookish, slightly condensed text serif carries the whole interface in sentence case, and a plain engineering mono marks every figure as exact. The pairing reads as a scholar's manuscript with measurements written in.

### Hierarchy
- **Display** (400, clamp 34px to 48px, line-height 1.12, -0.012em, balanced wrap): the landing promise, opened by the illuminated initial. 30px on narrow screens.
- **Headline** (400, 30px, 1.15): chapter headings for each system, with an italic gloss set right on the same rule.
- **Title** (500, 24px, 1): sign and planet names heading the information panels.
- **Lede** (400, 21px, 1.6, max 34em): the paragraph under the promise. On narrow screens it is replaced by a 17px version.
- **Body** (400, 17px, 1.7, max 680px): chapter prose, disclosures and panel text. The base size on body is 17px.
- **Control** (400, 16px to 22px): the primary action at 20px, fill-in inputs at 22px (17px for secondary fields), chapter tabs at 18px, quiet links and Interpret at 16px.
- **Gloss** (italic, 15px, 1.5): marginal gloss, captions, field hints, words beside numbers ("in house", "from the Sun").
- **Numeral** (Plex Mono 400, 13px to 14px, tabular): degrees, minutes, times, house numbers, ayanamsa. Inline beside 15px italic serif.

### Named Rules
**The Mono Is for Numbers Rule.** IBM Plex Mono sets numerals, degrees and their symbols only. A word next to a number is italic Newsreader, never mono.

**The Sentence Case Rule.** No tracked uppercase labels, no kickers, no eyebrows above headings. A gloss head, where one is needed, is a rubricated word in sentence case at reading size inside the margin.

**The Fifteen Pixel Floor Rule.** Words set in HTML are 15px or larger. Plex Mono numerals may run at 13px to 14px inline because they sit beside a 15px serif word and carry their own large x-height.

## Layout

A single centred page, max 1240px wide, with 40px side gutters (16px at 720px and below) and 36px top, 72px bottom padding on the main section. The page is a stack of full-width bands, each ending on a hairline: the masthead (wordmark left, a quiet "Sign in to save charts" link right), the sky frieze in its double gold frame, the birth line with "Edit birth details", the chapter tabs on a rule, then chapters.

The landing folio is a three-column grid: a 170px gloss margin, the promise column, and the written form at 340px to 420px, with 44px gaps and folio hairlines between the columns. At 1080px the gloss drops beneath as a row; at 720px everything stacks to one column with the gloss last. The primary action stays above the fold at 1440 by 900 and at 390 by 844.

Spacing sits on a 4px grid. Prose measures cap at 680px for body and 34em for the lede.

## Elevation & Depth

The folio is flat. Depth comes from ruling and from the sky: the double gold rule frames, a slightly lifted ground (Raised Vellum Shadow) for anything floating, and the painted lapis frieze set against the ink. The double rule and the initial's double frame are drawn with inset shadows, which are line work rather than elevation.

### Shadow Vocabulary
- **Popover lift** (`box-shadow: 0 12px 28px rgba(0,0,0,0.45)`): floating listboxes only, such as place suggestions and dropdown menus, together with a gold hairline border.
- **Double rule** (`box-shadow: inset 0 4px 0 -3px gold-leaf, inset 0 -4px 0 -3px gold-leaf` plus 1px gold top and bottom borders): the frame of every illuminated element.
- **Initial frame** (`box-shadow: inset 0 0 0 3px oak-gall-ground, inset 0 0 0 4px gold-leaf` plus a 1px gold border): the boxed initial.

### Named Rules
**The Hairline Not Card Rule.** Sections sit directly on the ground between hairline rules. No card, tile, panel fill or rounded box encloses content.

**The No Glow Rule.** Nothing glows. The only drop shadow lifts a floating listbox off the page.

## Shapes

Every corner is square (0px). Form is made from lines: double gold rules, single hairlines, underlines on fill-in inputs and quiet links, the outlined initial. Chart drawings share one ink weight, about 1px, with finer 0.5px to 0.8px secondary rings. Interface marks come from one authored stroke set at 1.25 weight with round caps and joins (chevron, caret, arrow).

## Components

### Buttons
Rubricated and few.
- **Shape:** square (0px).
- **Primary:** vermilion fill, vellum label in 20px Newsreader, a 1px gold hairline border, 13px by 26px padding. One per surface.
- **Hover / Focus:** fill deepens to vermilion deep over 200ms on `cubic-bezier(.16,1,.3,1)`. Focus is a 1px gold outline offset 3px.
- **Disabled:** transparent ground, vermilion hairline, rubric label, with an italic gloss below saying what is still needed.
- **Quiet link:** for Edit, Save, Export, Sign in. 16px faded vellum, underlined in chart hairline; hover turns the text vellum and the underline gold.
- **Interpret:** a rubricated italic word with a soft rubric underline. It reads as an invitation, never a badge.

### Inputs / Fields
- **Style:** the form is a sentence ("Born on __ at __ in __"). Each field is a fill-in line: transparent, no box, a 1px gold underline, 22px vellum text, italic gloss-brown hints.
- **Focus:** the underline turns rubric, with a 1px rubric shadow line for keyboard focus.
- **Native pickers:** date and time indicators are tinted gold to match.
- **Error:** a rubric sentence under the form, `role="alert"`.

### Navigation
- **Chapter tabs:** 18px serif words on a rule, faded vellum at rest, vellum on hover. The open chapter is rubric with a rubric underline.
- **Masthead:** the wordmark in Newsreader at left, a quiet link at right. Sign-in is never a primary action.

### Disclosure
A 17px rubric italic label led by the 1.25-weight chevron, which rotates 90 degrees when open. The panel expands by animating grid rows over 220ms and sets 17px faded-vellum prose to 680px. Transitions are removed under reduced motion.

### Sky Frieze (signature)
The zodiac belt as an illuminated frieze, inside a double gold rule. A lapis gradient sky (lapis night to lapis) above a gold ecliptic, an ink ground below with sign divisions, 5-degree ticks, gilded sign glyphs and italic sign names. Each body is a vellum point on the ecliptic, a faint leader, and a label (glyph above a Plex Mono degree) stacked into rows so nothing collides. Leaders and points are drawn first and labels after, each on a 6px halo of sky, so a leader rising to a higher row passes behind lower labels. The dashboard sky band follows the same plane order, with a horizon line and halo-captioned horizon labels.

### Western Wheel
Drawn in one hand with the frieze. Gold outer rings, alternate sign sectors in two ink tones (no rainbow), vellum, vermilion, gold and dim-ink aspect lines from the shared aspect inks, Plex Mono house numbers.

### Gloss Margin
A narrow column of italic gloss-brown provenance, each entry under a rubricated sentence-case head, separated from the main column by a folio hairline.

### Illuminated Initial
The first letter of the promise, set in rubric at 2.45em weight 500 inside a gold double frame, floated into the display line.

## Do's and Don'ts

### Do:
- **Do** keep one ink ground (`oak-gall-ground`) for the whole app and let day or night appear only in the sky frieze.
- **Do** separate sections with hairlines and frame illuminated elements with the double gold rule.
- **Do** keep every corner at 0px.
- **Do** set numerals in IBM Plex Mono with tabular figures and the words beside them in italic Newsreader.
- **Do** draw every interface mark from the one 1.25-weight stroke set in `components/ui/Icon.tsx`, and add new marks to it in the same weight.
- **Do** draw chart leaders and points first, then labels on a halo of their ground colour, so labels never collide or get struck through.
- **Do** write every system state as a plain sentence: what happened, what is unaffected, what to do. Raw provider detail goes to the console only.
- **Do** set words at 15px or larger.
- **Do** use rubric for rubricated words and vermilion only as the one primary fill.

### Don't:
- **Don't** use lapis anywhere outside the sky frieze and sky band.
- **Don't** fill anything with vermilion except the primary action, and don't fill a disabled primary.
- **Don't** use gold for fills or running text; it is for rules and frames.
- **Don't** wrap content in cards, tiles or rounded panels.
- **Don't** put kickers, eyebrows or small tracked uppercase labels above headings.
- **Don't** use glow, gradients outside the sky, emoji or sparkle.
- **Don't** use icon fonts, emoji or glyph characters as interface icons.
- **Don't** show spinners, toasts or raw error strings.
- **Don't** treat the global neutralizer in `app/globals.css` (the rules that strip inline uppercase labels and 2px to 4px radii) as a pattern. It is known debt for peripheral components not yet migrated; new work is written to this system directly and the neutralizer shrinks as components move over.

## Known Debt and Open Ceiling

- **Global neutralizer** (`app/globals.css`, the attribute-selector overrides for inline `text-transform: uppercase` and 2px to 4px `border-radius`): a stopgap for unmigrated peripheral components. Not a pattern.
- **Authored SVG planet-glyph set:** planet and sign glyphs are still Unicode characters from the font stack. They are owed an authored set at the chart ink weight.
- **Rubricated chapter openings:** chapter headings do not yet open with a rubricated initial or line the way the landing promise does.
- **Drawn moon icon:** the dashboard moon-phase readout uses a raster image; it is owed a drawn mark in the house stroke.
- **Provenance gloss on the dashboard frieze:** the landing folio carries its gloss margin, but the dashboard frieze does not yet cite its reckoning.
- **Auth page:** `app/auth/page.tsx` is still in the previous visual style.
