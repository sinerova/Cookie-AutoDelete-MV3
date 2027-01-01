# CLAUDE.md

Cookie AutoDelete: a Firefox/Chrome Manifest V3 WebExtension (TypeScript, React, esbuild). Run `node --run test-all` before finishing.

While iterating, run only the specs that cover your change: `node_modules/.bin/jest --coverage=false -i <spec>` (`npx` and `npm run` add 0.2 to 0.4 s to every start). Run `test-all` once at the end, not after every edit. Sessions and subagents share one machine, so never run several full suites at the same time.

## What the checks cannot catch

- **The background can be suspended at any time** (service worker in Chrome, event page in Firefox). Anything that must survive a wake-up lives in `storage.local` (the state, saved by `src/services/persistence.ts`) or `storage.session` (`src/services/session.ts`), never only in memory. `cadSessionStarted` separates a new session (`startSession()` in `src/background.ts`) from a plain wake-up, which only restores the state. Work that must happen later goes through `src/services/scheduler.ts` (timer plus alarm fallback), not a bare `setTimeout`.
- **The background owns the state.** The popup and the settings page send a `Command` (`src/types.ts`) over the port of `src/bridge.ts`. `reduce()` in `src/state.ts` does the real work: it picks the list, fills in the default options and normalizes settings. Do not move that logic into the UI.
- Turn a raw cookieStoreId into a list id with `getListId()` (`default`, `private`, `firefox-private`, `firefox-container-N`). Lists are sorted WHITE before GREY, then alphabetically; the first match wins.
- Adding a setting: give it a default in `src/settings.ts`, which also gives it its type. Side effects go in `src/services/settingsEffects.ts`, and what cannot work on a platform is switched off in `normalizeSettings()`. Dropping one: add it to `OBSOLETE_SETTINGS` in `src/ui/settings/importSettings.ts`, so that old files still import.
- **Storage and exported files keep their old form** (`{ name, value }` for settings), so people can go back to an older version. `src/savedState.ts` converts. Everything that comes from a file or from storage is checked there before it is used.
- **Keeping a cookie does not keep its site data.** A cleanup decides about the two apart (`decide()` and `siteDataToClean()` in `src/services/cleanup.ts`), and the site data of an open tab always stays. What it deletes cannot be undone: change the table in `__tests__/services/cleanup.spec.ts` first.
- Browsers list cookies, but not which sites hold other site data. `src/services/visitedSites.ts` remembers every visited origin, per cookie store and never for private windows, until its site data is cleaned. Up to 4.2.1 a cookie named `MARKER_COOKIE` did that: keep leftover ones out of anything the user sees (counts, popup, activity results).
- Classes that PurgeCSS cannot see (built at runtime) go in `CSS_SAFELIST` in `tools/build.mjs`, and attributes in `dynamicAttributes` there.
