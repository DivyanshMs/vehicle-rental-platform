# RENT&GO Design System

> **Official Brand:** **RENT&GO** (previously imported under the Stitch draft name `Strada` from project `Vehicle Rental Marketplace` / `projects/6479288718561904587`).
> **Visual Direction:** **High-Contrast Editorial Mobility** — crisp light canvas (`#F8F8F8`), pure white surfaces (`#FFFFFF`), deep charcoal typography and structural actions (`#292928`), and strategic lime highlights (`#C3F832`) reserved for active states, availability callouts, and high-priority CTAs.

---

## 1. Colour Palette

The palette is strictly anchored by four foundational colours with supporting neutrals and accessible semantic status colours (no competing brand hues, no gradients, no glassmorphism).

### 2. Primary, Secondary & Accent Colours

| Role | Token | Hex | Usage |
| --- | --- | --- | --- |
| **Primary** | `light.primary` | `#292928` | Main text, primary buttons, active nav indicators, high-contrast structural elements |
| **On Primary** | `light.on-primary` | `#FFFFFF` | Text/icons on `#292928` surfaces |
| **Primary Container** | `light.primary-container` | `#3F3F3D` | Hover/elevated charcoal containers |
| **Secondary** | `light.secondary` | `#5C5C5A` | Secondary body copy, metadata, muted labels |
| **Secondary Container** | `light.secondary-container` | `#ECECEA` | Subtle neutral fills, inactive tag backgrounds |
| **Accent** | `accent` | `#C3F832` | Strategic lime for active category/availability highlights, "Instant delivery" tags, and high-priority booking/search CTAs |
| **On Accent** | `on-accent` | `#292928` | High-contrast charcoal text/icons on `#C3F832` |
| **Tertiary** | `light.tertiary` | `#3A4D00` | Deep olive-lime text paired with lime containers |

### 3. Background & Surface Colours

| Role | Token | Hex | Usage |
| --- | --- | --- | --- |
| **Page Background / Canvas** | `light.background` / `light.surface` | `#F8F8F8` | Main page canvas separating `#FFFFFF` cards and panels |
| **Surface Bright (Cards/Inputs)** | `light.surface-bright` / `surface-container-lowest` | `#FFFFFF` | Vehicle cards, booking panels, tables, form inputs, navbar |
| **Surface Container Low** | `light.surface-container-low` | `#F3F3F1` | Subtle zebra/inset panels, image placeholders |
| **Surface Container** | `light.surface-container` | `#ECECEA` | Segmented control tracks, secondary surfaces |
| **Surface Dim / Hairline Border** | `light.surface-dim` / `light.outline-variant` | `#E4E4E2` | `1px` hairline borders, card outlines, table row dividers |
| **Outline (Strong)** | `light.outline` | `#737370` | Placeholder text, secondary borders, hover outlines |
| **Inverse Surface** | `light.inverse-surface` | `#292928` | Dark banners, selected calendar endpoints, tooltips |

### Semantic Status Colours

| Status | Foreground | Container Background | Container Text |
| --- | --- | --- | --- |
| **Success** | `#15803D` | `#DCFCE7` | `#14532D` |
| **Warning** | `#B45309` | `#FEF3C7` | `#78350F` |
| **Error / Danger** | `#BA1A1A` | `#FFDAD6` | `#93000A` |

*(Dark-mode tokens are also defined in Stitch under `colors.dark` with `#141413` background and `#F3F2F0` text, though all 32 exported screens use the light editorial palette.)*

---

## 4. Typography & Font Families

- **Primary Font Family:** `DM Sans` (used exclusively across headings, body, labels, buttons, and tabular pricing—no competing display or monospace font).
- **Tabular Numbers:** `font-variant-numeric: tabular-nums` (`tabular-nums`) is applied to daily rates, booking totals, dates/times, distances, and dashboard table columns.

## 5. Font Sizes & Weights & 6. Heading Hierarchy

| Token | Role | Font Size | Weight | Line Height | Letter Spacing |
| --- | --- | --- | --- | --- | --- |
| `display-lg` | Desktop hero display | `40px` | `700` | `46px` | `-0.8px` |
| `display-lg-mobile` | Mobile hero display | `30px` | `700` | `36px` | `-0.5px` |
| `headline-lg` | Page H1 | `32px` | `600` | `38px` | `-0.5px` |
| `headline-md` | Section H2 | `24px` | `600` | `30px` | `-0.3px` |
| `headline-sm` | Subsection / Panel H3 | `20px` | `600` | `26px` | `-0.2px` |
| `title-md` | Card / Vehicle Title | `16px` | `600` | `22px` | `0px` |
| `body-lg` | Lead paragraph | `16px` | `400` | `24px` | `0px` |
| `body-md` | Standard body & inputs | `14px` | `400` | `20px` | `0px` |
| `body-sm` | Metadata & helper text | `12px` | `400` | `16px` | `0.1px` |
| `label-lg` | Primary button labels | `14px` | `600` | `20px` | `0px` |
| `label-md` | Form labels & nav links | `13px` | `500` | `18px` | `0.1px` |
| `label-sm` | Badges, tags, micro-labels | `12px` | `500` | `16px` | `0.1px` |

---

## 7. Spacing System

Built on an **8px base spacing grid**:
- `gutter-xs`: `4px`
- `gutter-sm`: `8px`
- `gutter-md`: `16px`
- `gutter-lg`: `24px`
- `gutter-xl`: `32px`
- `section`: `48px`
- `page-margin`: `24px` (desktop), `16px` (mobile)

---

## 8. Border Radius

Architectural, varied by component role rather than uniform rounded boxes:
- `sm`: `4px` — Status badges, spec tags, inner vehicle photo frames
- `DEFAULT`: `6px` — Buttons, form inputs, segmented controls
- `md`: `8px` — Vehicle cards, summary panels, modal containers
- `lg`: `10px` — Large hero/feature containers
- `full`: `9999px` — Reserved strictly for user/shop avatars and `6px` status dots (never oversized pill buttons)

---

## 9. Shadows & Elevations

RENT&GO relies on **surface contrast (`#F8F8F8` canvas vs `#FFFFFF` surface) and `1px solid #E4E4E2` hairline borders** rather than drop shadows:
- **Cards, Panels, Inputs:** Flat `#FFFFFF` with `1px solid #E4E4E2` and **zero default shadow**.
- **Hover State:** Border shifts to `#292928` or `#737370` (`120ms ease-out`); no heavy scale/lift animations.
- **Modals & Dropdowns:** `1px solid #E4E4E2` border with a restrained `0 8px 24px rgba(41, 41, 40, 0.08)` shadow; no backdrop blur or glassmorphism.

---

## 10. Button Styles

- **Accent Primary CTA (`bg-accent text-on-accent`):** `#C3F832` background with `#292928` `600`-weight text, `6px` (`DEFAULT`) radius, `hover:brightness-95`, used for high-priority search submit, final "Book Now" confirmation, and primary provider `+ Add Vehicle` action.
- **Charcoal Primary (`bg-light-primary text-light-on-primary`):** `#292928` background with `#FFFFFF` text, `6px` radius, used for standard form submissions and active category chips.
- **Secondary / Outline (`bg-light-surface-bright border border-light-outline-variant`):** `#FFFFFF` background, `1px solid #E4E4E2` border, `#292928` text, `hover:border-light-primary`.
- **Focus Ring:** `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary`.

---

## 11. Form Styles

- **Standard Inputs:** `#FFFFFF` background, `1px solid #E4E4E2` border, `6px` radius, `14px` (`body-md`) text, `#737370` placeholder, `13px` (`label-md`) labels above input.
- **Segmented Search Bar:** Unified `#FFFFFF` container with `1px solid #E4E4E2` border, internal `1px` vertical dividers between Location, Pickup/Return Date & Time, and Category fields, borderless inner inputs (`p-0 border-0 bg-transparent focus:ring-0`), and an inline `#C3F832` submit button.
- **Date & Time Selectors:** Clean tabular grid with `#292928` selected endpoints and `#C3F832/25` range highlight.

---

## 12. Card Styles

- **Vehicle Browse Cards:** `#FFFFFF` surface, `1px solid #E4E4E2` border, `8px` (`md`) outer radius, `16:10` or `16:9` photo framed with `4px` (`sm`) radius, bold `tabular-nums` daily rate, shop name, distance (`1.2 km away`), and pickup/delivery indicator. Avoids nested rounded boxes inside cards.
- **Rental Shop Cards:** Horizontal list-row or split-column layout with circular shop avatar, verified badge, fleet count, and `1px` hairline dividers—visually distinct from vehicle browse cards.
- **Booking Summary Panel:** Sticky `#FFFFFF` panel with `1px solid #E4E4E2` border, `8px` radius, itemized rate breakdown, and full-width `#C3F832` CTA.
- **Provider/Admin Tables:** `#FFFFFF` table container with `#F8F8F8` header row, `1px` horizontal row dividers, `tabular-nums` columns, and compact inline row actions.

---

## 13. Navigation Layouts

- **Public & Customer Top Bar:** Flat `64px` height on `#FFFFFF` with `1px solid #E4E4E2` bottom border, `500`-weight links, `#292928` active underline or `#C3F832` active indicator dot—no floating pills.
- **Provider & Admin Portals:** Desktop left sidebar + compact top bar with notifications/quick actions; collapses cleanly to a mobile drawer on `<768px`.

---

## 14. Iconography

- **Icon Set:** **Material Symbols Outlined** at `400` weight.
- **Sizes:** `20px` for navigation and buttons, `16px` for inline metadata and badges, `24px` for empty states.

---

## 15. Image Treatment

- **Aspect Ratio:** `16:10` or `16:9` for vehicle cards and galleries; `h-32` (`128px`) cover thumbnails in compact provider fleet cards.
- **Framing:** `object-cover` inside `4px` (`rounded-sm`) containers on `#F3F3F1` (`surface-container-low`) fallback background.
- **Gallery:** Main hero photo paired with thumbnail buttons (`border-2 border-light-primary` on active thumbnail, `border border-light-outline-variant` on inactive).

---

## 16. Desktop & Mobile Responsive Behaviour

- **Desktop (`>=1024px` / `1280px` reference):** 12-column grid, `max-width: 1280px`, `24px` page margins, `24px` gutters. Split-pane search (list + map), 2-column vehicle detail (gallery/specs + sticky booking panel), sidebar + table layouts for Provider/Admin.
- **Tablet (`>=768px`):** 8-column grid, `16px` gutters.
- **Mobile (`<768px` / `390px` reference):** 4-column fluid grid, `16px` margins, stacked search fields, List/Map view toggle, stacked single-column cards, mobile drawer navigation, and compact `30px` (`display-lg-mobile`) hero headings.

---

## Motion & Voice Guidelines

- **Motion:** `120ms ease-out` for interactive state changes (buttons, borders, toggles); `220ms cubic-bezier(0.2, 0, 0, 1)` for drawers/modals entering; `150ms` exit. Respects `prefers-reduced-motion`.
- **Voice:** Sentence case for headings, nav items, labels, and buttons (`Reserve vehicle`, `Shop pickup`, `Manage fleet`). Use **Vehicle**, **Shop**, **Daily rate**, **Pickup**, and **Delivery**.

---

## Permanent Anti-AI-Slop & Design Craft Rules

1. **Brand consistency:** Use **RENT&GO** everywhere in UI copy, metadata, and docs (never `Strada` or `RentLocal`).
2. **Design tokens only:** Use semantic CSS tokens (`bg-danger-container`, `text-on-danger-container`, `bg-warning-container`, `text-on-warning-container`, `bg-success-container`, `text-on-success-container`) instead of raw Tailwind palette classes (`bg-red-50`, `bg-amber-50`, `bg-emerald-50`).
3. **No nested interactive elements:** Use `buttonVariants()` from `src/components/ui/button.tsx` to style `<Link>` elements directly instead of wrapping `<Button>` inside `<Link>`.
4. **Typography floor & technical IDs:** Minimum readable UI text size is `12px` (`text-xs`). Use `font-mono` with `.tabular-slashed` (`font-variant-numeric: tabular-nums slashed-zero`) for booking references, OTP codes, and gateway/entity IDs.
5. **Focus & motion hygiene:** Never remove focus outlines without a visible `focus-visible:ring-2 focus-visible:ring-primary` replacement. Prefer targeted transitions (`transition-colors` / `transition-[background-color,border-color,color,filter]`) over `transition-all`. Use `min-h-dvh` instead of `min-h-screen` on layout shells.
6. **Intentional decoration only:** Avoid decorative arrows, orphaned middle dots, redundant uppercase eyebrow text repeating a heading, promotional pills above headings, pulsing status dots, blurry hero glows, italic display accents, and generic marketing buzzwords (`seamless`, `effortless`, `elevated`, `reimagined`, `revolutionary`, `quiet`).
7. **Flat hierarchy:** Default cards and panels stay flat with `1px solid #E4E4E2` borders and no drop shadow; reserve `0 8px 24px rgba(41,41,40,0.08)` for modals, drawers, and dropdowns.
8. **Data-dense operational portals:** Keep Provider and Super Admin portals compact, scannable, and backed by live database data—never fabricated statistics or oversized decorative cards.
9. **SEO hygiene:** Public indexable routes live in `src/app/sitemap.ts`; protected portals, auth pages, checkout, and API routes are disallowed in `src/app/robots.ts` and carry `robots: { index: false, follow: false }`.
