# Admin navy + gold, stage 1 (preview), 7 Dec 2026

Owner ask (7 Dec): use the RIZones admin colours, the navy and the yellow, across the whole web admin.
Stage 1 changes the tokens and the shared chrome only, plus the preview pages that need them. Nothing is
committed. Reference studied (read only): `reference/RotaryIndia_Admin_API_Claude/rotary-frontend` `globals.css`,
`tailwind.config.ts`, `AppHeader.tsx`, `DashboardModuleGrid.tsx`. Only the design was copied: no RIZones data, names
or logos. The ROW inverse logo (`public/brand/row-logo-inverse.png`) sits on the navy header.

Not copied, because they break the project rules: RIZones' `gold-sheen` / `royal-sheen` gradients, `glow-gold`
shadows, glass panels, dot grids. Everything uses solid navy and gold.

## Tokens (`row/admin/src/app/globals.css`)

Colour ramps in `@theme` (the BoardUI `accent-*` ramp reads `blue-*`, so the whole kit picks these up):

| Family | Now maps to | Key values |
|---|---|---|
| blue, indigo, violet, purple, navy | Navy ramp (RIZones go-navy) | 50 `#EEF3FB`, 600 `#1D4FA8`, 700 `#17458F`, 950 `#0B2A5E` |
| sky, cyan | Azure ramp (info / chart 3) | 500 `#2F6FD6` |
| teal | Tailwind 3 teal | 600 `#0D9488` |
| pink, fuchsia | Rose | 600 `#E11D48` |
| lime | Green (good chips were acid lime) | 200 `#BBF7D0`, 800 `#166534` |
| slate, gray, zinc, neutral, stone | Slate ink (RIZones neutrals) | 50 `#F8FAFC`, 200 `#E2E8F0`, 400 `#66768C` (kept for AA), 800 `#1E293B` |
| yellow, orange | Gold ramp | 50 `#FEF6E7`, 300 `#F9C75E`, 500 `#F7A81B`, 700 `#A96D00`, 800 `#8A5B08` |

Semantic tokens (new unlayered `:root` block at the end of globals.css, so they win over `theme.css` and the older
`@layer base` values):

| Token | Value | Use |
|---|---|---|
| `--row-navy-900` | `#0B2A5E` | header, sidebar, lead card |
| `--row-navy-700` | `#17458F` | primary buttons, links, focus ring |
| `--row-navy-50` | `#EEF3FB` | table heads, hover |
| `--row-gold-500` | `#F7A81B` | selected nav, actions on navy, gold rule |
| `--row-gold-300` | `#F9C75E` | gold text on navy (group labels, tile labels, role) |
| `--row-gold-ink` | `#8A5B08` | gold text on light surfaces |
| `--row-ground` / `--color-background-full` | `#F3F5F9` | page ground (no pure white) |
| `--row-surface` | `#FCFDFE` | cards |
| `--row-border` / `-strong` | `#E2E8F0` / `#CBD5E1` | hairlines |
| `--row-card-shadow` | `0 1px 2px / 0 1px 3px` at 4-6% | one hairline of depth; the border still separates |
| shadcn `--primary` / `--secondary` / `--ring` | navy-700 / gold / navy-700 | |
| `--chart-1..5` | navy-900, gold, azure, gold-300, navy-300 | |
| `--gradient-button-primary-*` | solid navy-700 / `#133A7A` / navy-900 | primary button had a top-to-bottom sheen |
| `--go-*` | back on the RIZones values | goal module |

Contrast checked (WCAG AA): white on `#0B2A5E` 14:1; `#F9C75E` on `#0B2A5E` 9:1; `#0B2A5E` on `#F7A81B` 7:1;
`#8FB0E0` on `#0B2A5E` 6:1; `#475569` on `#FCFDFE` 7.4:1. Gold `#F7A81B` is never used as text on light surfaces.

## Shared components changed

| File | Change |
|---|---|
| `components/ag/AgShell.tsx` (every role's shell) | Header is navy with a 3px gold bottom rule and the inverse ROW logo; account name white, role in gold. Sidebar group labels are gold tracked microlabels. |
| `components/application/dashboard/dashboard-sidebar.tsx` (`NavItem`) | Selected row is solid gold with navy text and icon (was pale blue); rest text lighter. |
| `app/ag-dashboard/membership/agPageParts.tsx` (`AgHero`, `HeroChip`, `HeroTile`) | Gold hairline over the hero title; chips are hairline pills on navy; tile labels in gold; hero actions are gold buttons with navy text (`.row-hero-actions`). |
| `components/ag/AgUi.tsx` | `AG` hex constants on the new palette; light cards get the hairline shadow; table heads navy-50 with navy semibold text; section titles navy. |
| `components/application/dashboard/stat-cards.tsx` | Stat cards are surface cards with border + hairline shadow (were grey fills); icon tiles solid (navy, gold with navy icon, azure, green, rose), no gradient. |
| `components/dashboard/ScopePicker.tsx` | Club / district picker drawn for the navy header (white name, gold label). |
| `components/form/SectionCard.tsx` | Step number: navy disc with gold figure. |
| globals.css `@layer components` | `.row-card`/`.row-tile` border + shadow, `.row-table` and `.row-matrix` navy-50 heads, `.row-btn-secondary` navy outline, new `.row-btn-gold`, `.row-rule-gold`, `.row-h1` navy. |
| `lib/designTokens.test.ts` | Expectations moved to the new palette (blue-like families now split by role). |

Preview-page edits: `app/ag-dashboard/clubs/page.tsx` lead card now uses the shared `AgHero` (it had its own pale
blue chips); the announcement v2 add and edit pages' local section cards get the navy step disc, navy title and shadow.

## Screenshots

Scratch: `C:\Users\USER\AppData\Local\Temp\claude\s\008774572493\scratchpad\design\` (`before\` on the untouched
code, `after\` final). Each page has `-1440.png` and `-375.png`, full page, live test API via local proxy.

| Page | Route | File stem |
|---|---|---|
| Super Admin home (Zones) | `/admin` | `sa-home` |
| Districts | `/districts` | `sa-districts` |
| Clubs | `/clubs` | `sa-clubs` |
| Modules | `/admin/modules` | `sa-modules` |
| Features | `/settings/features` | `sa-features` |
| District Admin overview | `/district-admin-dashboard/overview` | `da-overview` |
| Club Admin dashboard | `/club-admin-dashboard/dashboard` | `ca-dashboard` |
| Club announcements list | `/club-admin-dashboard/communication?tab=announcements` | `ca-announcements` |
| Add announcement form | `/clubs/{club}/announcements/v2/add` | `ca-announcement-add` |
| AG My Clubs | `/ag-dashboard/clubs` | `ag-clubs` |
| AG District View | `/ag-dashboard/district` | `ag-district` |

Iterations: (1) tokens + shell + hero; found the club name in the header dark on navy and AG My Clubs with its own
pale chips. (2) Fixed the scope picker, moved AG My Clubs onto `AgHero`, stat cards to surface cards, form step discs.

## Left for stage 2 (rollout, after owner approval)

- Pages that hard-code their own lead cards, chips or tile colours (like AG My Clubs did) still look the old way:
  sweep for `AgCard dark` heroes not built with `AgHero` and move them over.
- Page headings outside `AgSectionHead` (for example "Your clubs") are still ink, not navy.
- Search and filter buttons that use `bg-blue-500/600` directly render a brighter navy than the primary button; move
  them to the BoardUI primary button.
- Designed empty states: only `components/pages/projects/shared.tsx` has an `EmptyState`; most lists show a plain line.
- Club Admin topbar chips (Email credits, Visit Website) keep their light pills on the navy header; restyle as
  on-navy chips.
- Charts: per-page Recharts colours still pass raw hex; move them to `--chart-*`.
- Mobile header: three rows on 375 (logo, controls, search); consider folding language and year into the account menu.

## Checks (7 Dec)

- `npx next typegen`: exit 0
- `npx tsc --noEmit`: exit 0
- `npm test`: 62 files, 290 tests; 2 failed in `designTokens.test.ts` on the old palette, test updated, file now 8/8
  passed (full suite not re-run after the test edit)
- `npm run lint`: 0 errors, 3565 warnings (warnings existed before)
