# Proposal: readable editors for every managed setting

Status: built 2026-12-07 (decision 41), with these differences from the proposal below:

- Catalogue lists come from one read-only Custom API, `jhrb_GetSettingCatalogs`, instead of each UI querying the tables. The code app cannot call the built-in `RetrieveProvisionedLanguages` otherwise.
- Dashboards are `systemform` types 0 and 10 (10 is the interactive dashboard; 103 does not exist).
- No sitemap picker: Default Pane offers `<Default>` or free text, Default Tab is free text, both marked as legacy web client only. The only sitemap the API can read in Unified Interface is an app's own.
- Not built: "Fill formats from this locale".
- `dateformatcode`, `longdateformatcode`, `timeformatcode` and `homepagelayout` stay managed, as plain values with help text.
- Pattern editors (`pattern:date`, `pattern:time`) take `options` as suggestions.

Applies to both UIs (`src/CodeApp` and `src/GenPages`). The shared logic is `values.ts`, one identical file in each.

## The problem

`ValueEditor` picks a control from the metadata type only. Of the 61 settings, 21 integers and 3 GUIDs stand for something else (enum codes, catalogue rows, LCIDs, milliseconds), and about a dozen strings are format patterns, times or sitemap ids. They get a number box, a GUID box or free text, and `formatValue` shows the raw value in the profile grid, the Users page (effective values) and the Log page. Only the 8 `Picklist` and 13 boolean settings already read well.

## What the XrmToolBox User Settings Utility does

[MscrmTools/MsCrmTools.UserSettingsUtility](https://github.com/MscrmTools/MsCrmTools.UserSettingsUtility) covers about 30 settings. Useful parts:

- **Catalogues from the server:** time zones (`GetAllTimeZonesWithDisplayName`), UI/help languages (`RetrieveProvisionedLanguages`, named through `CultureInfo`), currencies (`transactioncurrency` by name), dashboards (`systemform` type 0, 10, 103 by name), home page area and sub area from the sitemap XML (a cascading pair, per app).
- **Hard-coded enums** (they confirm the codes): calendar view 0 Day / 1 Week / 2 Month; Advanced Find 1 Simple / 2 Detailed; auto-create on promote 0 No / 1 Contacts / 2 Leads; records per page 25, 50, 75, 100, 250; work hours as `HH:mm` in 30-minute steps.
- **Locale with preview:** you pick a culture and it shows sample number, currency, time, short and long date. It does *not* write the individual format fields; it only sets `localeid`.

It has nothing for the individual number, currency and date format fields, name format, sync intervals, release channel or preferred solution.

## Encodings confirmed from live data

Read-only check of `usersettings` in the dev environment:

- `outlooksyncinterval`, `offlinesyncinterval`, `addressbooksyncinterval` are **milliseconds** (900000 = 15 min, 86400000 = 24 h).
- `currencyformatcode` and `negativecurrencyformatcode` follow .NET `CurrencyPositivePattern` / `CurrencyNegativePattern`. A Danish-format user has 3 (`n $`) and 8 (`-n $`), the en-US users 0 and 0.
- `negativeformatcode` = 1 (`-n`) for everyone, which matches .NET `NumberNegativePattern`.
- `numbergroupformat` = `"3"`, `calendartype` = 0, `homepagearea` = `<Default>`, `workdaystarttime` = `08:00`.
- `dateformatcode` / `longdateformatcode` / `timeformatcode` do **not** follow an obvious rule (M/d/yyyy = 2, dd/MM/yyyy = 1, and `timeformatcode` is 0 for both `h:mm tt` and `HH:mm`). They look like bookkeeping for the old Personal Options dialog.

Codes marked *verify* below should be checked once: set them in Personal Options for your own user and read `usersettings` back.

## Per-setting suggestions

Legend for **editor**: *catalogue* = a searchable dropdown filled from Dataverse at runtime, *enum* = a fixed dropdown whose options come from `schema/managed-settings.json`, *preview* = shows a live sample next to the value.

### Regional

| Setting | Stored as | Editor | Display |
|---|---|---|---|
| Time Zone `timezonecode` | int (e.g. 92) | catalogue: `timezonedefinitions?$select=timezonecode,userinterfacename`, sorted by bias | `(GMT-08:00) Pacific Time (US & Canada)` |
| Locale `localeid` | LCID (1033) | catalogue: `languagelocale` (`localeid`, `name`, `code`) | `Danish (Denmark) · 1030` plus a format preview (see Formats). Also add a **Fill formats from this locale** button |
| UI Language `uilanguageid` | LCID, 0 = not set | catalogue: `RetrieveProvisionedLanguages()`, names from `languagelocale` or `Intl.DisplayNames` | `English`; 0 shows as `Organization default` |
| Help Language `helplanguageid` | LCID | same as UI language | same |
| Default Country Code `defaultcountrycode` | string (`+45`) | combobox of calling codes with free text, validate `^\+\d{1,4}$` | `+45 (Denmark)` |
| Enable Default Country Code | bool | switch, label "Prefix phone numbers with the country code" | Yes/No |

### Formats

Treat these 22 settings as **one block with one live preview**: a sample row such as `Mon 7 Dec 2026 · 14:05 · -1.234.567,89 · -1.234,57 kr.`, built from the effective values of the layer being edited (inherited values filled in). Editing any field updates the preview. That single preview explains most format changes better than per-field help.

| Setting | Stored as | Editor | Display |
|---|---|---|---|
| Calendar Type `calendartype` | int, 0 = Gregorian | enum (verify the full list; Personal Options offers Gregorian, Hijri, Hebrew, etc.) | `Gregorian` |
| Date Format `dateformatstring` | .NET pattern | combobox with common patterns (`M/d/yyyy`, `d/M/yyyy`, `dd-MM-yyyy`, `yyyy-MM-dd`, ...) plus free text | pattern + sample: `dd-MM-yyyy → 07-12-2026` |
| Date Format Code `dateformatcode` | opaque int | **hide**: set together with `dateformatstring` (verify the mapping), or drop from the managed list | read-only, derived |
| Long Date Format Code `longdateformatcode` | opaque int | same: hide or derive | derived |
| Date Separator `dateseparator` | string ≤5 | segmented choice `/` `-` `.` + other | `- (07-12-2026)` |
| Time Format `timeformatstring` | .NET pattern | enum: `h:mm tt` (12-hour), `HH:mm` (24-hour), `H:mm`, `hh:mm tt` | `HH:mm → 14:05` |
| Time Format Code `timeformatcode` | opaque int | hide or drop (0 for both 12h and 24h in live data) | derived |
| Time Separator `timeseparator` | string | segmented `:` `.` | sample |
| AM / PM Designator | string | text, enabled only when the time format contains `tt` | `AM` / `PM` |
| Show Week Numbers | bool | switch | Yes/No |
| Decimal Symbol `decimalsymbol` | string | segmented `.` `,` | sample `1.5` / `1,5` |
| Digit Grouping Symbol `numberseparator` | string | segmented `,` `.` space, non-breaking space, none | sample `1,234,567` |
| Digit Grouping `numbergroupformat` | string (`3`) | enum `3` → `123,456,789`, `3;2` → `12,34,56,789`, `0` → `123456789` (verify `0`) | the sample |
| Negative Number Format `negativeformatcode` | 0-4 | enum: 0 `(1.1)`, 1 `-1.1`, 2 `- 1.1`, 3 `1.1-`, 4 `1.1 -` | the sample |
| Currency Format `currencyformatcode` | 0-3 | enum: 0 `$1.1`, 1 `1.1$`, 2 `$ 1.1`, 3 `1.1 $` (rendered with the chosen symbol) | `1.1 kr.` |
| Currency Symbol `currencysymbol` | string ≤13 | combobox with symbols from active currencies, free text | `kr.` |
| Currency Decimal Precision | int | enum 0-4 with samples `1`, `1.2`, `1.23`, ... | `2 (1.23)` |
| Negative Currency Format `negativecurrencyformatcode` | 0-15 | enum of all 16 .NET patterns, each rendered with the chosen symbol: 0 `($1.1)`, 1 `-$1.1`, 2 `$-1.1`, 3 `$1.1-`, 4 `(1.1$)`, 5 `-1.1$`, 6 `1.1-$`, 7 `1.1$-`, 8 `-1.1 $`, 9 `-$ 1.1`, 10 `1.1 $-`, 11 `$ 1.1-`, 12 `$ -1.1`, 13 `1.1- $`, 14 `($ 1.1)`, 15 `(1.1 $)` | `-1.1 kr.` |
| Pricing Decimal Precision | int | enum 0-4 with samples | `2 (1.23)` |
| Full Name Format `fullnameconventioncode` | 0-7 | enum, same codes as `organization.fullnameconventioncode`: 0 Last, First; 1 First Last; 2 Last, First M.; 3 First M. Last; 4 Last, First Middle; 5 First Middle Last; 6 Last First; 7 LastFirst | rendered with a sample name: `Jensen, Anna` |
| Default Currency `transactioncurrencyid` | lookup | catalogue: active `transactioncurrency` (name, ISO code, symbol); replaces today's GUID box | `Danish Krone (DKK, kr.)` |

**Fill formats from this locale.** Personal Options sets all format fields when the user picks a locale; our profile does not. A button next to Locale could fill the format fields of the same layer from `Intl.NumberFormat` / `Intl.DateTimeFormat` for the locale's BCP 47 code (`languagelocale.code`), mode Default, for the admin to review. Best effort: Intl patterns differ in places from .NET (Windows) ones, so the admin should check the preview.

### Calendar

| Setting | Stored as | Editor | Display |
|---|---|---|---|
| Work Day Start / End Time | `HH:mm` string | time dropdown in 30-minute steps (as XrmToolBox) shown in the profile's time format; validate start < end across layers | `08:00` / `8:00 AM` |
| Default Calendar View `defaultcalendarview` | int | enum 0 Day, 1 Week, 2 Month | `Week` |

### General

| Setting | Stored as | Editor | Display |
|---|---|---|---|
| Records Per Page `paginglimit` | int | enum 25, 50, 75, 100, 250 (the only values Personal Options allows) | `50` |
| Default Dashboard `defaultdashboardid` | GUID | catalogue: `systemforms` with `type` 0 (dashboard) and 10 (interactive), by name; personal dashboards are per user and cannot be a shared default | `Customer Service Manager Dashboard` |
| Default Pane / Default Tab `homepagearea` / `homepagesubarea` | sitemap ids (`<Default>`) | cascading pair from the default sitemap XML (area, then its sub areas), titles resolved from the sitemap; tag **legacy web client**, since apps in Unified Interface open their own landing page | `Sales › Dashboards` |
| Home Page Layout `homepagelayout` | opaque layout XML | no useful editor. Drop it from the managed list, or offer only "copy from user…" | `(custom layout)` |
| Advanced Find Mode `advancedfindstartupmode` | int | enum 1 Simple, 2 Detailed | `Simple` |
| Preferred Solution `preferredsolution` | GUID text | catalogue: visible unmanaged `solutions` (`friendlyname`, publisher); replaces today's GUID box | `Default User Settings (jhrb)` |
| Default Search Experience, Form Mode, Display Density, Visualization Pane Layout, Excel Export Data Validation, Model App Release Channel | Picklist | already readable; add one-line help text | as now |
| Report Script Errors | Picklist | already a dropdown; shorten the labels to Ask / Always send / Never send | `Never send` |
| Guided Help | bool | switch | Yes/No |

### Email

| Setting | Stored as | Editor | Display |
|---|---|---|---|
| Incoming Email Filtering | Picklist | already readable | as now |
| Auto-create Contact on Promote `autocreatecontactonpromote` | int | enum 0 No, 1 Contacts, 2 Leads | `Contacts` |
| Ignore Unsolicited Email, Conversation View, Send As, Auto Data Capture | bool | switches with a sentence label, e.g. "Allow other users to send email on my behalf" | Yes/No |

### Sync (Dynamics 365 for Outlook, deprecated)

| Setting | Stored as | Editor | Display |
|---|---|---|---|
| Outlook / Offline Sync Interval | ms | number in **minutes** (or enum 15, 30, 60, 120, 240), stored ×60000 | `15 min` |
| Address Book Sync Interval | ms | number in **hours** or enum 1, 4, 12, 24 | `24 h` |
| Use Dynamics Form for Appointment / Contact / Email / Task, Sync Contact Company, Resource Booking Exchange Sync | bool | switches | Yes/No |

Tag the whole group "legacy Outlook client only" so admins know these rarely matter.

## How to build it within the rules

1. **Replace `schema/managed-settings.csv` with `schema/managed-settings.json`**: one array, one entry per setting, in display order. It stays the single source of truth; only the format changes.
   - **Why:** the CSV has three columns (attribute, label, group), all but the attribute for display. The editor details are display data too, with nested option lists and sentences, which don't fit in CSV cells. Keeping the CSV and adding a second file would need a merge and a cross-check for no gain. Adding settings is rare anyway: the list is already all user-editable attributes (decision 5).
   - **Cost:** only `scripts/Build-Schema.ps1` reads the CSV. It switches from `Import-Csv` to `ConvertFrom-Json` and passes the new fields on to `settings.json`. Its outputs keep their shape, so `Deploy-Schema.ps1`, the plugins and `SettingsRegistry.g.cs` don't change. The apps still never read the source at runtime; they bundle the generated `settings.json` at build time.
   - **Entry shape.** `attribute`, `label` and `group` are required; the rest is optional:
     ```json
     [
       { "attribute": "timezonecode", "label": "Time Zone", "group": "Regional", "editor": "timezone" },
       { "attribute": "defaultcalendarview", "label": "Default Calendar View", "group": "Calendar",
         "options": [ { "value": 0, "label": "Day" }, { "value": 1, "label": "Week" }, { "value": 2, "label": "Month" } ],
         "help": "The view the calendar opens in." },
       { "attribute": "outlooksyncinterval", "label": "Outlook Sync Interval", "group": "Sync",
         "editor": "duration", "unit": "min", "help": "Dynamics 365 for Outlook only." }
     ]
     ```
     `editor` is one of `timezone`, `locale`, `language`, `currency`, `dashboard`, `solution`, `time`, `duration`, `pattern:date`, `pattern:time`. When it is missing, the editor is chosen by type.
   - **Build-Schema checks** (fail the build): unknown `editor`, duplicate attribute, `options` on a Picklist (those come from metadata), and an option value outside the attribute's metadata min/max.
   - **Rule wording:** `CLAUDE.md` ("Adding a setting = one CSV line"), the layout section, `README.md`, `docs/build-plan.md` and the comments in both `settings.ts` files change to "one entry in `schema/managed-settings.json`; everything else is generated from it". Add a decision to `docs/decisions.md`.
2. **Keep `kind` from metadata.** An `Integer` with `options` still writes an int; only `Picklist` becomes `OptionSetValue` in `SettingValue.cs`. The UIs show a dropdown whenever `options` is present, so plugins don't change.
3. **Options are enforced in the UI only (owner, 2026-12-07).** `editor`, `unit`, `options` and `help` are not written to `SettingsRegistry.g.cs`, so changing them needs only a page and code app rebuild. The generated profile form and direct API writes can still store a value outside the options; the UIs show it as `Unknown (…)`. Server-side validation can be added later by passing `options` into the registry and checking them in `ProfileValidator`.
4. **Deployment is unchanged.** The source JSON is read only at build time: `build.mjs` inlines `settings.json` into each page, Vite into the code app, and the solution carries both. Catalogues are read at runtime from the environment the page runs in, so nothing environment-specific is baked in.
5. **One catalogue module per UI** (`catalogs.ts`), loading each catalogue once per page session (lazy, on first use), used by both `ValueEditor` and `formatValue`.
6. **`formatValue(def, value, catalogs)`** returns the label everywhere: profile grid, effective values on the Users page, Log page (old → new). An unknown value falls back to `Unknown (123)`, never a bare number.
7. **Format preview** as a shared component in the Formats group header, fed by the resolved values of the layer being edited.
8. Pages already share structure, so the work is the same in `src/CodeApp/src/components/SettingControls.tsx` and `src/GenPages/shared/ui.tsx`.

## Open questions for the owner

- Drop `dateformatcode`, `longdateformatcode`, `timeformatcode` and `homepagelayout` from the managed list, or keep them hidden and derived?
- Keep the Outlook sync settings at all?
- Should "Fill formats from this locale" exist, given that Intl and .NET patterns don't always match?
