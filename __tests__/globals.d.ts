/** The browser of the current test, see fakeBrowser.ts. */
declare const world: import('./fakeBrowser').World;
/** The errors that were logged. Those that no test takes make it fail. */
declare const takeErrors: () => string[];
