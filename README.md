# Default User Settings for Dataverse

Admins define default values for Dataverse personal settings (`usersettings`): time zone, formats, records per page, email options and about 60 more.
- Defaults are **rolled out** to existing users and **applied to new users**.
- They can be **grouped** by team and business unit, with priorities.
- They can be **locked**: when a user changes a locked setting in Personal Options, it is silently reverted.

Everything runs as C# plugins and Custom APIs, with no Power Automate.

- Design: [docs/build-plan.md](docs/build-plan.md). Sections 11 and 12 hold the current decisions.
- Decision log: [docs/decisions.md](docs/decisions.md).
- Phase 0 evidence: [docs/spike-findings.md](docs/spike-findings.md).
- Test results: [Phase 1](docs/test-results-phase1.md), [Phases 2-4](docs/test-results-phase2-4.md), [Load current values](docs/test-results-load-current.md), [code app](docs/test-results-code-app.md), [generative pages](docs/test-results-genpages.md), [admin role](docs/test-results-roles.md).
- Screenshots: [Admin pages](#admin-pages-generative-pages).

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Spikes, settings shortlist | Done |
| 1 | Tables, registry, Global row, lock enforcement, validation, log | Done, integration tested |
| 2 | Rollout Custom API, chunked jobs, profile/scope change rollout, daily reconcile | Done, integration tested |
| 3 | New users (async + wait for the `usersettings` row, reconcile fallback) | Built. Not tested on a real new user (shared dev environment) |
| 4 | Team/BU membership triggers, per-user overrides, capture of admin edits | Built. Membership tested; the admin-edit capture needs a second user to test |
| 5 | Model-driven app, security roles, managed solution export | Built (see [Install](#install)) |
| 5b | Admin code app (React + Fluent UI), standalone | Built, tested in dev on the owner's own user (see [Admin app](#admin-app-code-app)) |
| 5c | Generative pages in the model-driven app (Profiles, Users, Rollouts, Activity log) | Built, tested in dev on the owner's own user (see [Admin pages](#admin-pages-generative-pages), [test results](docs/test-results-genpages.md)) |

## How it works

### Profiles and layers

`jhrb_settingsprofile` holds one row per layer:

| Type | How many | Applies to |
|---|---|---|
| Global | exactly one | everyone in scope |
| Group | any; unique `jhrb_priority` | members of any of its scopes (`jhrb_profilescope`: a team, or a business unit optionally including child BUs) |
| User | one per user | that user (an override) |

Per setting, a row has a **value** column (`jhrb_<attribute>`) and a **mode** column (`jhrb_<attribute>_mode`):

- **Inherit:** this layer does not manage the setting. On Global, that means unmanaged.
- **Default:** apply the value; the user may change it afterwards.
- **Locked:** apply and enforce the value.

**Resolution, per setting:** User > Group (highest priority first) > Global. The first layer that is not Inherit supplies both the value and the lock. Priority is strict, so a higher layer may unlock a setting that a lower layer locks.

### Enforcement

A synchronous PreOperation plugin on `usersettings` Update is filtered to the managed attributes.
- **A user changes their own settings:** locked values are silently reverted and a `Revert` log row is written. Personal Options shows no error.
- **Someone else changes a user's settings** (an admin through the API or XrmToolBox): the change is kept and **captured into that user's override profile**, so later rollouts don't undo it. A `Manual` log row is written.
- **Rollout writes:** ignored. A write counts as a rollout write only when it runs inside a rollout job or `jhrb_ApplyDefaults` (the platform-built parent context says so). A request tag is not trusted, because any caller can set it.

### Rollout

Changes are applied by `jhrb_rolloutjob` rows. An async plugin processes users in chunks of about 90 seconds (it checks the time before each user) and continues itself until it's done, writing **only the attributes that differ**. Each write produces a log row with the old and new value.

| Trigger | Job |
|---|---|
| A value or mode changes on a profile | all users, **Full**, only the changed settings. Saved together with a structural change, both jobs are queued |
| A profile is activated, deactivated, reprioritized, created or deleted; a scope changes; the pilot team changes | all users, **Auto** |
| A team member is added or removed (Associate/Disassociate); a user's BU changes | that user, **Auto** |
| A new user | that user, **Auto**. Waits up to 60 s for `usersettings`, which can appear seconds after the user |
| Daily heartbeat (recurring bulk delete) or `jhrb_ReconcileSettings` | all users, **Auto**; also resumes stalled jobs |
| `jhrb_ApplyDefaults` | as requested |

Apply modes:
- **Full:** Default and Locked values.
- **LockedOnly:** locks only.
- **Auto:** Full for users whose layers changed or who were never initialized, LockedOnly for everyone else. A per-user fingerprint in `jhrb_userstate` makes this work. That way the reconcile catches membership changes Dataverse doesn't announce (`AddMembersTeam`, Entra group teams), without overwriting what users chose for Default settings.

### Scope, pilot and kill switch

- **Users in scope:** enabled, licensed, read-write access mode, and not application users.
- **Pilot mode:** if the Global row has a **pilot team**, only its members are enforced and rolled out.
- **Kill switch:** an **inactive** Global row turns everything off.

## Install

Prerequisites:
- PAC CLI, .NET SDK, and the Azure CLI signed in to the tenant. The scripts use `az account get-access-token`.
- A publisher with prefix `jhrb` (option value prefix 63249). To use your own publisher, change the prefix in the code and scripts.

```powershell
$env:DUS_ORG_URL = 'https://<org>.crm.dynamics.com'
pwsh scripts/Build-Schema.ps1                    # settings.json + SettingsRegistry.g.cs from schema/managed-settings.json
dotnet build src/DefaultUserSettings.Plugins -c Release
dotnet test  src/DefaultUserSettings.Plugins.Tests
pwsh scripts/Deploy-Schema.ps1                   # solution DefaultUserSettings: tables, columns, choices
pwsh scripts/Register-Plugins.ps1                # assembly, 18 steps, 5 Custom APIs
pwsh scripts/Deploy-Security.ps1                 # roles: Default User Settings Admin / Reader
pwsh scripts/Deploy-App.ps1                      # model-driven app "Default User Settings", form command web resource
pwsh scripts/Deploy-GenPages.ps1                 # admin pages in the app (needs Node 22+; see Admin pages)
pwsh scripts/Seed-GlobalProfile.ps1 -PilotMembers <your systemuserid>   # Global row + pilot team
pwsh scripts/Setup-Heartbeat.ps1                 # daily reconcile + 90-day log retention (bulk delete jobs)
pwsh scripts/Export-Solution.ps1                 # unmanaged + managed zips, unpacked source in solution/src
```

To install into another environment, import the managed solution, then run `Seed-GlobalProfile.ps1` and `Setup-Heartbeat.ps1` there.

## Use

1. Open the **Default User Settings** app, then **Profiles** > **Global**. For each setting to manage, pick a value and a mode, then **Save**. Saving rolls the changed settings out.
2. For different defaults per audience:
   - **New group profile**, with a unique priority.
   - Under **Applies to**, add teams or business units.
   - Set only the settings that should differ from Global.
3. **Per-user exceptions:** on **Users**, find the user and choose **Edit override**. That creates the user's override profile with their current values. Then set Default or Locked on the settings to keep. Alternatively, edit the user's settings directly (for example with XrmToolBox User Settings Utility), and the change is captured.
   - **Load current values** (profile editor) only fills settings on Inherit and never changes a mode, so it rolls nothing out by itself.
   - On a Global or Group profile it copies **your own** current settings, which is a quick way to start from a template user.
4. Watch **Rollouts** and the **Activity log**.
5. When ready, choose **Go live** on Profiles (or remove the pilot team on the Global profile's Details) to apply to everyone.

### Custom APIs

| API | Inputs | Outputs |
|---|---|---|
| `jhrb_ApplyDefaults` | `Scope` (All / User), `UserId`, `Setting` (comma list), `ApplyMode` (Full / LockedOnly / Auto), `DryRun`, `IgnorePilot` (dry runs only), `BatchSize` | `JobId`, `Updated`, `Unchanged`, `Failed` |
| `jhrb_ReconcileSettings` | none | `JobId` |
| `jhrb_ResolveEffectiveSettings` | `UserId` (default: the caller) | `Settings` (JSON: value, mode, winning profile), `Layers`, `InScope` |
| `jhrb_LoadCurrentSettings` | `ProfileId`, or `UserId` (that user's User profile, created if missing); `SourceUserId` (default: the profile's user, else the caller); `OverwriteManaged` (also replace values on Default / Locked) | `ProfileId`, `Loaded`, `KeptManaged` |
| `jhrb_GetSettingCatalogs` | none | `Catalogs` (JSON: time zones, locales, enabled languages, active currencies, system dashboards, unmanaged solutions): the value lists the admin UIs show |

The rollout APIs need `prvCreatejhrb_RolloutJob` and `jhrb_LoadCurrentSettings` needs `prvWritejhrb_SettingsProfile`; both come with the Admin role.

## Admin pages (generative pages)

The model-driven app has a **Settings manager** group with four generative pages, which run inside the app with its look and theme: **Profiles** (overview and profile editor), **Users**, **Rollouts** and **Activity log**. The screens are the same as in the code app below. They use the signed-in admin's own permissions. In the screenshots, the user name and business unit are placeholders.

**Profiles:** every layer in precedence order, with what each manages and the latest rollouts.

![Profiles page: the user override, group and Global profiles, headline numbers and recent rollouts](docs/images/profiles.jpg)

**Profile editor:** settings by group, each with a value picked by name and an Inherit / Default / Locked mode. The Formats group shows what users will see. Here, two unsaved changes on Global: Calendar Type Gregorian as a default, and the date format `dd-MM-yyyy` locked.

![Profile editor on Global, Formats group, with a dropdown value, a date pattern and its sample, and the "Users see" preview line](docs/images/profile-editor.jpg)

**Users:** the layers that apply to one user, the effective value and source of each managed setting, what the user has now, and their recent changes.

![Users page for one user: layers User, EMEA and Global, one locked setting from Global, recent rollout changes](docs/images/user.jpg)

Source: `src/GenPages`. A generative page is a single `.tsx` file, so `build.mjs` bundles each page in `pages/` with the modules it uses from `shared/` into `dist/<page>.tsx`, and inlines `schema/settings.json` (the pages never list settings themselves). `pages.json` gives each page its name, sitemap title and tables, and `custom-apis.json` lists the Custom APIs with their parameter types.

```powershell
cd src/GenPages; npm ci; npm run check; cd ../..   # type-check, bundle, type-check the bundles
pwsh scripts/Deploy-GenPages.ps1   # uploads the pages (pac model genpage upload), adds them to the solution, then runs Deploy-App.ps1
```

Pages find each other by name at runtime, so page ids are not stored anywhere. Deploy-App.ps1 puts the pages in the sitemap when they exist, and then leaves the table lists (profiles, scopes, rollout jobs, logs, user states) out of the navigation (decision 42). Custom APIs are called through `dataApi.executeAction`; when the page runtime has not enabled bindings (`not_bound`, seen in the dev environment), they fall back to `Xrm.WebApi.online.execute` with the same parameters.

## Admin app (code app)

`src/CodeApp` is a Power Apps code app (React, Vite, Fluent UI v9) that looks like a model-driven app and runs on its own (apps.powerapps.com). It uses only the tables and Custom APIs above, through the generated Dataverse services, so it runs with the signed-in admin's own permissions.

| Screen | What it does |
|---|---|
| Profiles | Layers in precedence order, pilot-mode banner with "Go live", headline numbers, recent rollouts, most reverted settings. New group profile, Roll out now (with dry run), Reconcile |
| Profile editor | Settings by group with an Inherit / Default / Locked switch per setting and what users get without this profile. Coded values are picked by name (time zone, language, currency, dashboard, calendar view, number formats, ...), sync intervals in minutes or hours, and the Formats group shows a sample line of what users will see. Applies to (teams, business units), Details (name, priority, active, pilot team), History. Save, Load current values, Preview rollout, Deactivate, Delete |
| Users | Find a user: layers that apply, effective value, mode and source per setting, the user's current value and whether it differs. Edit override (created with the user's current values), Apply now |
| Rollouts | Jobs with progress, polling every 10 s while one runs; job details; Cancel job |
| Activity log | Rollout writes, reverts and captured admin edits, filtered by source. Values are shown by name, not code |

The managed settings list comes from `schema/settings.json`; the app never lists settings itself.

Build and deploy (needs Node 22+):

```powershell
cd src/CodeApp
npm ci
npx --no-install pa app init -n 'Default User Settings' -e <environment id>   # once; writes power.config.json (git-ignored)
npm run build
npx --no-install pa app push -s <DefaultUserSettings solution id>   # always pass -s, also on the first push
```

The first push creates the app, and its schema name takes the prefix of the solution it lands in. Without `-s` it lands in the default solution with the wrong prefix, and the name cannot be changed afterwards.

**Embedding:** a code app can only be embedded in an iframe, and code apps send the Content Security Policy `frame-ancestors 'self' https://*.powerapps.com`, so a model-driven form or page shows it blank until an environment admin adds the org URL to the code app CSP (admin center > environment > Settings > Privacy + Security > Content security policy > App). Inside the model-driven app, use the generative pages instead. If the CSP allows it, the app's play URL plus `?embed=1&user=<systemuserid>` (or `?id=<id>&typename=systemuser`) shows only that user's effective settings and recent changes.

## Adding a setting

1. Add an entry to `schema/managed-settings.json`: `attribute`, `label` and `group`. Optional, for the UIs only: `options` (a dropdown, e.g. `[{ "value": 0, "label": "Day" }]`; with `"freeform": true` other values may be typed), `editor` (`timezone`, `locale`, `language`, `currency`, `dashboard`, `solution`, `time`, `duration` with `unit` `min` or `h`, `pattern:date`, `pattern:time`) and `help` (one sentence). `Build-Schema.ps1` stops on an unknown field or editor, an editor that does not fit the column type, a duplicate, options on a choice column, or an option value outside the column's range. The plugins do not check option values.
2. Run `Build-Schema.ps1`, `Deploy-Schema.ps1`, then `Deploy-App.ps1`.
3. Rebuild the plugins and run `Register-Plugins.ps1`, which also updates the step's filtering attributes.

## Troubleshooting

- **A setting is not reverted or not rolled out:**
  - Run `jhrb_ResolveEffectiveSettings` for the user and check `InScope`, the mode and the winning profile.
  - Check that the Global row is active and that the user is in the pilot team, if one is set.
- **A job is stuck in Pending:** long chains stop at the platform depth limit on purpose. The daily heartbeat, or `jhrb_ReconcileSettings`, resumes them.
- **A new user didn't get defaults:** if `usersettings` appeared more than 60 s after the user, the next reconcile applies them, because a user with no state row gets a Full apply.
- **Validation errors** ("Only one Global profile", "priority N", "has no value") come from the validation plugin and say what to fix.
- **Plugin trace:** enable the plugin trace log, then look for the `DefaultUserSettings.Plugins` types.

## Known limitations

- **Dataverse fires no event for `AddMembersTeam`/`RemoveMembersTeam`, `SetBusiness`, or Entra group team sync.** Locks still apply on the next edit, because the lock plugin resolves live membership. Defaults follow at the next reconcile (daily).
- **Block mode is not offered.** Personal Options shows no error and loses the whole save (SPIKE A2).
- **Some UI-only settings may behave differently on the new settings experience.** The integration tests used `paginglimit` and `advancedfindstartupmode`.

## Contributing

- Open a pull request against `main`. CI ([build.yml](.github/workflows/build.yml)) checks that the generated registry matches `schema/managed-settings.json`, builds the plugin and runs the unit tests.
- Every pull request needs a review from a code owner ([CODEOWNERS](.github/CODEOWNERS)).
- The strong-name key (`DefaultUserSettings.Plugins.snk`) is committed on purpose. Strong naming gives the plugin assembly a stable identity, which Dataverse needs to treat a new build as an update. It is not a security boundary. Do not replace it.
- Branch protection for `main` is defined in [.github/rulesets/main.json](.github/rulesets/main.json): no force pushes or deletion, pull request with one code-owner approval, CI `build` must pass, and repository admins may merge their own pull requests. Apply it with:

  ```powershell
  gh api -X POST repos/{owner}/{repo}/rulesets --input .github/rulesets/main.json
  ```

## Licence

MIT. See [LICENSE](LICENSE).
