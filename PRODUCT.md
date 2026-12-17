# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, served by one layered surface:

- **Curious enthusiasts** who know their Sun, Moon and Rising and want depth and clear explanations without being professional astrologers.
- **Serious practitioners and students** who want exact degrees, full tables, both traditions, and figures they can check against Astro.com.

The first layer must read clearly to the enthusiast. Research-grade detail sits one level down: in tables, drawers and "learn more" disclosures, not hidden or removed.

## Product Purpose

Natal Matrix (natalmatrix.com) turns birth date, time and place into an accurate natal chart. It shows several astrological and adjacent systems for the same moment, and the user can ask for an AI interpretation of any specific element. It succeeds when a visitor gets a chart they trust, understands what they're looking at, and can go as deep as they want.

## Positioning

- **Breadth of systems in one place.** Western tropical, Vedic sidereal (including dashas), Human Design, vibrational/numerology, IPSE, transits, progressions and synastry, all from one birth record.
- **Western and Vedic side by side.** The two traditions are complementary views of the same moment. They are never presented as rivals or as a toggle where one hides the other.

## Operating Context

- One birth record (date, time, geocoded place, historical timezone) drives every panel.
- Typical flow: enter birth data, read the chart wheel and the introduction, explore the tabs or panels for each system, open drawers for transits, progressions, dashas, synastry and Human Design, and click Interpret on a planet, house or aspect when wanted.
- Also: Today's Sky, On This Day, PDF/print report, interpretation ratings, shareable OG images.

## Capabilities and Constraints

- Calculations use the Swiss Ephemeris (`sweph`) and must match Astro.com within rounding. Accuracy is non-negotiable (SPEC.md §1).
- AI interpretation is per-section and on demand only. The AI never writes interpretations nobody asked for. It is streamed through a server proxy, with a shared daily usage cap.
- **Sign-in is optional.** The site works fully without an account. Signing in (Supabase) only adds saved charts. Design must never gate core use behind sign-in or push it as a primary action.
- Stack: Next.js (App Router, a version with breaking changes; see AGENTS.md), TypeScript, Tailwind v4 with CSS variables, hand-rolled SVG charts, pnpm, deployed on Vercel.
- Charts (Western wheel, North Indian diamond, Human Design bodygraph, sky band) are hand-built SVG so exact degrees stay under full control.
- SPEC.md is the original source of truth. It still names the project "Amy's Chart" and describes it as loginless. On those two points, the live product (Natal Matrix, optional sign-in) supersedes it.

## Brand Commitments

- Name: **Natal Matrix**.
- From SPEC.md, as the owner's stated principles: no glitter and no emoji. Exact degrees and clean typography are core content, not decoration.
- Tone of copy: informative and professional, with historical and technical grounding (recent work rewrote the Western intro in this direction).

## Evidence on Hand

- Planet, moon and earth imagery: `public/assets/planets`, `public/assets/moon`, `public/assets/earth`; `~/Desktop/CODE/Assets/natal-moon-base.png`.
- An earlier design handoff: `~/Desktop/CODE/NatalChart-codebase/design_handoff_sky_band_redesign`.
- No testimonials, user counts, press or accuracy benchmarks exist in the repo. Do not invent them.

## Product Principles

1. **Accuracy is visible.** Precise figures are shown, not rounded away for looks.
2. **Layered depth.** Clear to a newcomer on first read, complete for a practitioner one level down.
3. **Many systems, one moment.** Every system is a view of the same birth record, and the design should make that connection obvious.
4. **The user asks, the AI answers.** Interpretation is always invited, specific and attributable to one chart element.
5. **Open by default.** Everything works without an account. Saving charts is a convenience.
