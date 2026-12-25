# CLAUDE.md

Cookie AutoDelete: a Firefox/Chrome Manifest V3 WebExtension (TypeScript, React, Redux, esbuild). Run `npm run test-all` before finishing.

While iterating, run only the specs that cover your change: `npx jest --coverage=false -i <spec>`. Run `test-all` once at the end, not after every edit. Sessions and subagents share one machine, so never run several full suites at the same time.

## What the checks cannot catch

- **The background can be suspended at any time** (service worker in Chrome, event page in Firefox). Anything that must survive a wake-up lives in `storage.local` (the Redux state, saved by a debounced subscriber) or `storage.session` (`src/services/SessionState.ts`), never only in memory. `cadSessionStarted` separates a new session (dispatch `ON_STARTUP`, rebuild icon, titles and menus) from a plain wake-up (only restore state). Work that must happen later goes through `CleanupScheduler` (timer plus alarm fallback), not a bare `setTimeout`.
- **The background owns the store.** UI code dispatches the plain `*UI` actions; the background thunk of the same type does the real work (sanitizing `storeId`, container defaults, `checkIfProtected`). Do not move that logic into the UI.
- Sanitize any raw cookieStoreId with `getStoreId()` (`default`, `private`, `firefox-container-N`). Lists are sorted WHITE before GREY, then alphabetically; the first match wins.
- Adding or dropping a setting: side effects go in `SettingService.onSettingsChange`; a dropped id goes in `OBSOLETE_SETTINGS` (`src/redux/Migrate.ts`) so stored state and imports lose it. Settings that cannot work on a platform are forced off in `validateSettings()`.
- Browsers list cookies, but not which sites hold other site data. `src/services/VisitedSites.ts` remembers every visited origin, per cookie store and never for private windows, until its site data is cleaned. A cleanup decides about them like cookies named `CADCOOKIENAME`. Up to 4.2.1 that was a real cookie: keep leftover ones out of anything the user sees (counts, popup, activity results).
- Classes that PurgeCSS cannot see (built at runtime) go in `CSS_SAFELIST` in `tools/build.mjs`.
- Two TypeScript versions are installed on purpose: `typescript-7` (the native compiler) only runs the typecheck, about 10 times faster. `typescript` stays on 6 for typescript-eslint and ts-jest, which do not support 7 yet. Once both do, keep only `typescript`.
