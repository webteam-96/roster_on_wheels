# Translation review, 7 Dec 2026

Owner decision (4 Dec): no native speakers, Claude owns the correctness of every translated string. Languages: en (source),
fr, de, it, ja, ko, pt, es. Data read from production (`row_production`, read-only session); nothing was written to it.
Fixes ship as SQL for the owner to run.

## How the text reaches the screen (checked in code and on production)

- Web and app UI text: `translation_memory` (glossary rows, `provider = 'glossary'`, built from
  `row/database/translations/ui-labels-*.json`). Production holds exactly the glossary: 4,689 labels x 7 languages,
  identical to the JSON files. There are no machine (provider) rows, so `Translation__Provider` is `none` on
  production: any web text not in the glossary shows in English.
- The app looks a text up only when the whole string is in `uiStrings` (`mobile/lib/core/i18n/ui_strings.g.dart`).
- Admin `messages/` has English only; other languages come through LiveTranslate from the same memory table.
- Server texts (emails, push): `server_strings`. Production had 56 English keys and **no translations at all**, so
  every server email went out in English.
- `i18n_strings` (catalogue overrides) and `website_translations`: empty.

## Counts per language

| Lang | Glossary rows checked | Existing rows fixed | New glossary rows | New server texts | Still open (web, approx.) |
|---|---|---|---|---|---|
| fr | 4,689 | 0 | 266 | 26 | ~4,240 short labels + ~1,900 longer texts |
| de | 4,689 | 0 | 266 | 26 | same |
| it | 4,689 | 0 | 266 | 26 | same |
| ja | 4,689 | 1 | 266 | 26 | same |
| ko | 4,689 | 4 | 266 | 26 | same |
| pt | 4,689 | 1 | 266 | 26 | same |
| es | 4,689 | 5 | 266 | 26 | same |

New glossary rows: 134 app strings (`ui-labels-36.json`: terminate member, growth card, meeting compliance, invite
prompts, engagement, profile updates, password resets, business review, rollover, mass email attachments, event
types and templates, calendar feed) and 132 web labels (`ui-labels-37.json`: side menu regroup, Modules & Features,
Super Admin navigation, header and account menus, website menu editor). Totals in the SQL: 11 corrected rows, 1,862
new rows, 182 server text rows.

## How it was checked

1. Every glossary row through `review.py` flags (empty, same as English, placeholders, script, end punctuation) plus
   two new checks: Rotary terms from `rotary_terms.py` wherever the English contains the term, and HTML tags.
   826 flags read by hand; nearly all were expected (country names, words that are the same in the language such as
   French "Communication", German "Meeting" / "Past President", Japanese button labels ending in にする).
2. Register scan per language (pronouns and imperative forms).
3. Term consistency for Meeting in Korean and Japanese, Search in Portuguese and Spanish.
4. Coverage: app strings `tool/gen_ui_strings.py` would list today vs the glossary; admin files changed since 17 Nov
   vs the glossary (`kb/tools/i18n_gap_report.py`).

## Errors found, by category

- **Missing (largest):** 148 new app strings and thousands of web labels added since 17 Nov had no translation;
  all 56 server email texts had none. 266 labels and 26 email texts added now.
- **Wrong register:** Spanish used usted in 5 rows of a tú interface (for example "Pulse Atrás" -> "Pulsa Atrás",
  "sus datos" -> "tus datos").
- **Inconsistent term:** Korean "meeting" as 회의 in 4 rows where the rest of the app says 모임; Japanese "Sign Out"
  サインアウト vs ログアウト everywhere else; Portuguese "Busca" vs "Pesquisar".
- **Rotary terminology:** the existing glossary is consistent with Rotary's terms. The check tool wrongly rejected
  Spanish "Servicio a través de la Ocupación", which is Rotary's own Spanish for Vocational Service; the tool now
  accepts it (`rotary_terms.py`).
- **Placeholders / HTML:** none broken in the glossary. All 26 new server texts keep their `{0}`, `{1}`, `{2}`
  (checked by the build script, same rule as `ServerStrings.SamePlaceholders`).
- **Broken source text (code, not translation):** two server keys are stored with a replacement character instead of
  the em dash: `ROW � Welcome to {0}` and `Your Club Website is Live � {0}` (source `api/Services/EmailService.cs:327`
  and `:560` use "—"). The lookup key never matches, so these subjects can never be translated. Not translated here.

## Decisions

- **Register (one per language, the one most rows already used):** fr vous, de Sie, it tu, es tú, pt você (pt-BR),
  ja です/ます (buttons as plain verb labels), ko 합니다 for statements and 하세요 for instructions.
- **Terms kept:** member = membre / Mitglied / socio / 会員 / 회원 / associado / socio; meeting = réunion / Meeting /
  riunione / 例会 / 모임 / reunião / reunión; terminate (membership) = radier / ausscheiden / cessare / 退会 / 탈퇴 /
  desligar / dar de baja; RCC stays "RCC" in every language; Paul Harris Fellow in Latin script for European languages
  (pt "Companheiro Paul Harris", es "Socio Paul Harris"), ポール・ハリス・フェロー, 폴 해리스 펠로우.
- **Left out on purpose:** pieces of sentences the app builds at run time (", no target set", "member was",
  "the new year", "The prospect"), date formats, and the server email "benefits" list (see below).
- Emails use the same register as the UI of the language.

## Files

- `row/database/maintenance/2026-12-07-translation-fixes.sql`: only the rows that differ from production
  (idempotent upsert; hand corrections with `provider = 'correction'` are kept), the server texts, version bump.
- `row/database/maintenance/2026-12-07-translation-fixes-down.sql`: puts back the exact production values read on
  7 Dec (11 updates), deletes the new rows, bumps the version.
- Generator: `row/database/translations/build_fixes_2026_12_07.py <live_tm.json> <live_ss.json>` (snapshots kept
  outside the repo). Sources: `ui-labels-36.json`, `ui-labels-37.json`, `server-strings-2026-12-07.json`,
  `review/corrections/39..41-*.json`. The full glossary file `2026-11-12-ui-label-glossary.sql` is rebuilt too
  (4,955 labels, 34,685 rows).
- Tool: `kb/tools/i18n_gap_report.py <out_dir>` lists what is still missing.
- Run on production: the up file, then recycle the API app pool and restart the workers.

## Still open

1. **Web text without translation on production (largest gap):** about 4,240 one-to-four-word labels and 1,900 longer
   texts in admin pages changed since 17 Nov (clubs, settings, club and district dashboards, events, pay pages).
   Options: (a) set a DeepL key (`Translation__Provider = deepl`), with the known data-to-DeepL caveat, and correct
   short labels in the glossary; or (b) more glossary batches (about 4,240 x 7 rows for the short ones alone).
   Owner decision needed.
2. **App (row/mobile, other agent's lane):** re-run `tool/gen_ui_strings.py` after the current work, or the 134 new
   app keys are not looked up (50 of them are not in the current `ui_strings.g.dart` yet). Sentences built at run
   time cannot be translated and need one template string with a placeholder each:
   `growth_card.dart:115` (", no target set" / " of a $target member target"),
   `mass_emails_screen.dart:838` ("member was" / "members were"), `rollover_screen.dart:63` and `:187`,
   `invite_prompts_screen.dart:114` ("$d day(s) before"), `potential_members_screen.dart:107` ("is now a member").
   About 1,330 older app strings remain outside the glossary as decided on 13 Nov (code fragments, keys, demo data).
3. **API (row/api, other agent's lane):**
   - `EmailService.cs:327` and `:560`: em dash in English subjects (copy rule) and stored as U+FFFD in
     `server_strings`, so the key never matches. Use a colon, and check the connection that registers server texts
     uses `CharSet=utf8mb4`. Then delete the two broken `server_strings` rows.
   - `EmailService.cs:351-356` and nearby: the welcome email "benefits" list is RIZones / India content ("Gateway to
     CSR Funds & Global Grants", "Assured data privacy per R.I. norms", "R.I. Official Licensee", "Free login for
     spouse & children", "Revenue via advertisement banners"). It should be rewritten for ROW before it is
     translated; 28 such texts were left untranslated on purpose.
4. Legal pages (terms, privacy) remain English by the 13 Nov decision (need a reviewed legal translation).

# 7 Dec batch 2

`row/database/translations/ui-labels-40.json`: **168 labels x 7 = 1,176 rows** (fr 168, de 168, it 168, ja 168, ko 168,
pt 168, es 168). 163 app strings new since HEAD in `ui_strings.g.dart` (6,455 strings) from app parity round 5 (accounts,
email settings, donation campaigns, goal reports, youth programs, district admins, Rotary.org sync, speaker bureau,
participation points, duplicate contacts, foundation recognition, project contributions, monthly report emails, RI
transfer in) and the bug-fix templates (`{year} (Current)`, `Total: {count}`, `{label}: {count}`, `Event: {date}`, the
three file messages), plus `Budget` (accounts report filter, older string) and 4 web texts from today's uncommitted admin
changes (`Delete profile field`, `Member's Remark`, `TRF total`, the website builder home page note).
Left out: file extensions, route / data keys, filter values (`PHF`, `MAJOR_DONOR`, `BEQUEST_SOCIETY`), `MMM yyyy`, single
placeholders, lower-case run-time pieces, and the pieces of sentences Dart joins at compile time (the joined sentence is
already in the glossary). Checks: 7 values each, placeholders equal, no duplicates with files 1-39, no em dashes, valid
JSON. Helper re-run at the end: no further new strings.

Term choices:
- Accounting: Asset / Liability / Equity / Income / Expense = fr Actif / Passif / Capitaux propres / Produits / Charges;
  de Aktiva / Verbindlichkeiten / Eigenkapital / Erträge / Aufwand; it Attività / Passività / Patrimonio netto / Ricavi /
  Costi; ja 資産 / 負債 / 純資産 / 収益 / 費用; ko 자산 / 부채 / 자본 / 수익 / 비용; pt Ativo / Passivo / Patrimônio líquido /
  Receitas / Despesas; es Activo / Pasivo / Patrimonio neto / Ingresos / Gastos. Balance sheet = Bilan / Bilanz / Stato
  patrimoniale / 貸借対照表 / 재무상태표 / Balanço patrimonial / Balance general. Chart of accounts = Plan comptable /
  Kontenplan / Piano dei conti / 勘定科目表 / 계정과목표 / Plano de contas / Plan de cuentas. "Money owed" (aged report) =
  Sommes dues / Offene Posten / Somme dovute / 未決済の金額 / 미결제 금액 / Valores devidos / Importes adeudados. Vendor =
  fournisseur / Lieferant / fornitore / 取引先 / 거래처 / fornecedor / proveedor.
- Email: DKIM selector = Sélecteur DKIM / DKIM-Selektor / Selettore DKIM / DKIMセレクター / DKIM 선택기 / Seletor DKIM /
  Selector DKIM; sender domain = domaine d'expédition / Absenderdomain / dominio mittente / 送信ドメイン / 발신 도메인 /
  domínio de envio / dominio de envío; opt-outs = désinscriptions / Abmeldungen / disiscrizioni / 配信停止 / 수신 거부 /
  descadastros / bajas.
- District Governor in German stays "Governor" (as the existing glossary). Major Donors as the existing glossary.
  Bequest Society: English name kept in fr / de / it; ja 遺贈友の会; ko 유산 기부 소사이어티; pt / es "Sociedade de Legados" /
  "Sociedad de Legados" (not checked against Rotary's own pt / es / ko pages).
- Clearances (youth protection) = habilitations / Unbedenklichkeitsnachweise / idoneità / 適格認定 / 적격 확인 /
  habilitações / habilitaciones.

SQL: `build_fixes_2026_12_07.py` already read every `ui-labels-*.json` (`review.load`), so only its header comment changed.
Regenerated: translation_memory 11 corrected + **4,844 new** rows (was 1,862; 692 per language = 36: 134, 37: 132,
38: 57, 39: 201, 40: 168), server_strings 210 (unchanged). Down file: 11 updates + 4,844 deletes. Not run anywhere.
The full glossary file `2026-11-12-ui-label-glossary.sql` was not rebuilt this time (`build_sql.py`).

Still open: about 1,220 older app strings (present at HEAD) outside the glossary start with a capital letter; many are
real texts ("Could not load ...", "Budget"-style labels), mixed with demo names, data keys and date samples. They need a
filtered batch of their own.

# 7 Dec batch 3

`row/database/translations/ui-labels-41.json`: **89 labels x 7 = 623 rows** (89 per language). App strings new since
HEAD in `ui_strings.g.dart` (now 6,577 strings) from app parity rounds 6-7: district committee reorder and re-adding
people removed with a non-sync club, district set goals (section locks, monthly figures), RCC points, next-year planning
(governor-elect team, appoint district secretary / treasurer, cut-over, onboarding kit), the report builder (steps,
filter conditions, messages), the `Name, 2 letters or more` search hint and the `{time} your time` template.
Left out: file extensions, code keys (`eq`, `gte`, `op`, `run`, `save`), role codes (`DGE`, `PE`, `SE`, `DS`, `DT`),
`CSV`, single placeholders, lower-case run-time pieces (`(club rule)`, `, inactive`, `no limit`, `a member`), and the
pieces of five sentences joined at compile time (the joined sentences are already in the glossary). Checks: 7 values
each, placeholders equal, no duplicates with files 1-40, no em dashes, valid JSON, every key present in the app. Helper
re-run: no further new capitalised screen strings.

Term choices:
- Filter conditions as one short set: is / is not / contains / is more than / is at least / is less than / is at most /
  is empty / is not empty = fr est / n'est pas / contient / est supérieur à / est au moins / est inférieur à / est au plus /
  est vide / n'est pas vide; de ist / ist nicht / enthält / ist größer als / ist mindestens / ist kleiner als / ist
  höchstens / ist leer / ist nicht leer; it è / non è / contiene / è maggiore di / è almeno / è minore di / è al massimo /
  è vuoto / non è vuoto; ja 等しい / 等しくない / 含む / より大きい / 以上 / 未満 / 以下 / 空である / 空でない; ko 같음 / 같지 않음 /
  포함 / 초과 / 이상 / 미만 / 이하 / 비어 있음 / 비어 있지 않음; pt é / não é / contém / é maior que / é pelo menos / é menor
  que / é no máximo / está vazio / não está vazio; es es / no es / contiene / es mayor que / es al menos / es menor que /
  es como máximo / está vacío / no está vacío.
- Cut-over (switch to the new Rotary year's officers): fr passation de pouvoirs, de Amtsübergabe, it passaggio delle
  consegne, ja 新年度役員への切り替え, ko 새 연도 임원으로 전환, pt transmissão de cargos, es traspaso de cargos.
- Onboarding kit: kit d'accueil / Einarbeitungspaket / kit di benvenuto / 新任役員向け資料 / 신임 임원 안내 자료 / kit de
  boas-vindas / kit de bienvenida. Office-bearers: responsables / Amtsträger / dirigenti / 役員 / 임원 / dirigentes / cargos.
- President-elect as the existing `President Elect`; secretary-elect = secrétaire élu / designierter Sekretär /
  segretario eletto / 次期幹事 / 차기 총무 / secretário eleito / secretario electo. Report in Italian stays "report" (as
  `Generatore di report`). Non-sync as the existing `Non-sync`.

SQL regenerated (`build_fixes_2026_12_07.py`, header comment now 36 to 41): translation_memory 11 corrected + **5,467
new** rows (was 4,844; 781 per language), server_strings 210 (unchanged). Down file: 11 updates + 5,467 deletes. Not run
anywhere.
