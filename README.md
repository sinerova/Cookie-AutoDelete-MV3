<div align="center">

# Cookie AutoDelete

**Delete cookies and site data the moment you close a tab, and keep only the sites you trust.**

A Manifest V3 version of [Cookie AutoDelete](https://github.com/Cookie-AutoDelete/Cookie-AutoDelete) for Chrome and Firefox, with automatic light and dark mode.

[![Release](https://img.shields.io/github/v/release/sinerova/Cookie-AutoDelete-MV3?label=release)](https://github.com/sinerova/Cookie-AutoDelete-MV3/releases/latest)
[![CI](https://github.com/sinerova/Cookie-AutoDelete-MV3/actions/workflows/continuous-integration-workflow.yml/badge.svg)](https://github.com/sinerova/Cookie-AutoDelete-MV3/actions/workflows/continuous-integration-workflow.yml)
[![Coverage](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2Fsinerova%2FCookie-AutoDelete-MV3%2Fbadges%2Fcoverage.json)](https://github.com/sinerova/Cookie-AutoDelete-MV3/actions/workflows/continuous-integration-workflow.yml)
![Manifest V3](https://img.shields.io/badge/manifest-V3-4285F4?logo=googlechrome&logoColor=white)
![Chrome 130+](https://img.shields.io/badge/Chrome-130%2B-4285F4?logo=googlechrome&logoColor=white)
![Firefox 140+](https://img.shields.io/badge/Firefox-140%2B-FF7139?logo=firefoxbrowser&logoColor=white)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Install](#install) · [Usage](#usage) · [Expressions](#expressions) · [Settings](#settings) · [Development](#development) · [License](#license)

<img src="docs/popup-light.png" alt="The popup in light mode, with the cleaning options open" width="300">
<img src="docs/popup-dark.png" alt="The popup in dark mode, with the cleaning options open" width="300">

</div>

---

Websites leave cookies, local storage and other data behind long after you close them. Cookie AutoDelete removes that data when the tab closes, unless the site is on your whitelist or greylist. This fork moves the extension to Manifest V3, the extension format that Chrome now requires, and keeps it working when the browser suspends the background.

## Features

- **Automatic cleaning** of cookies from closed tabs, after a delay you choose. It also runs when a tab changes domain, when a tab is discarded, and at browser startup.
- **Whitelist and greylist**: keep a site's data for good (whitelist), or only until the browser restarts (greylist).
- **Flexible expressions**: wildcards (`*.example.com`), raw regular expressions, and IP addresses or CIDR ranges.
- **More than cookies**: also cleans localStorage, IndexedDB, cache and service workers, per expression.
- **Manual cleaning** from the popup, for the whole browser or for one domain.
- **Firefox container tabs**: separate lists for each container.
- **Cleanup log** that shows what each cleanup removed or kept, and why.
- **Cookie count** for the current site in the popup and over the toolbar icon.
- **Import and export** of settings and expressions as JSON.
- **Light and dark mode**: follows your system by default, with a manual switch in Settings.
- **Survives suspension**: the cleanup timer and your settings persist when Chrome or Firefox stops the background and wakes it again.

## Install

This fork is not on the Chrome Web Store or Firefox Add-ons. The store listings belong to the original extension.

1. Download the build for your browser from the [latest release](https://github.com/sinerova/Cookie-AutoDelete-MV3/releases/latest):
   - `Cookie-AutoDelete_v<version>_<commit>_Chrome.zip` for Chrome, Edge and other Chromium browsers
   - `Cookie-AutoDelete_v<version>_<commit>_Firefox.xpi` for Firefox
2. **Chrome:** unzip it, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and select the folder.
3. **Firefox:** open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on** and select the `.xpi`.

Firefox release builds only keep a temporary add-on until the browser closes, because this build is not signed by Mozilla. Firefox Developer Edition, Nightly and ESR can install it permanently with `xpinstall.signatures.required` set to `false`.

Requires Chrome 130 or newer, or Firefox 140 or newer. Chromium browsers other than Chrome are not tested.

## Usage

1. Open the popup on a site you want to keep and add it to the **Whitelist** (kept permanently) or the **Greylist** (kept until the browser restarts).
2. Turn on **Auto-clean** in the popup, or **Enable Automatic Cleaning** in Settings.
3. Close tabs. Cookies and site data of sites that are not open and not on a list are removed after the delay.

The **Clean** button in the popup runs a cleanup now, and its dropdown can also clean while ignoring open tabs, or clear one kind of data for the current domain.

## Expressions

Each list entry is an expression. A cookie is kept if its domain has an open tab, or if it matches a whitelist expression, or a greylist one outside of startup.

| Expression               | Matches                              |
| ------------------------ | ------------------------------------ |
| `example.com`            | Only `example.com`                   |
| `*.example.com`          | `example.com` and every subdomain    |
| `/(^\|\.)example\.com$/` | A regular expression between slashes |
| `192.168.0.0/16`         | An IP address range                  |

Upper case, a leading `www.`, and a scheme, port or path make no difference: `https://www.Example.com/shop` is the same as `example.com`.

Every expression has its own options: which site data to keep, whether to keep all cookies, and optional cookie names. When two expressions match, the whitelist wins over the greylist, then the first alphabetically. The original project's [wiki](https://github.com/Cookie-AutoDelete/Cookie-AutoDelete/wiki/Documentation) explains expressions and settings in more depth.

## Settings

Open **Settings** from the popup. Settings are saved in the browser, and can be exported and imported as JSON.

| Setting                                | What it does                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Automatic cleaning, delay              | Turns cleaning on and sets how many seconds to wait after a tab closes.               |
| Discarded tabs, domain change, startup | Extra events that trigger a cleanup.                                                  |
| Other browsing data                    | Cleans localStorage, IndexedDB, cache and service workers too.                        |
| Container tabs                         | Separate lists per Firefox container. Firefox only.                                   |
| Cleanup log                            | Records what each cleanup removed. Not recorded in private windows.                   |
| Theme                                  | **Automatic**, **Light** or **Dark**. Automatic follows your system and changes live. |
| Size of popup and settings             | Font size of the interface.                                                           |

## Development

Needs Node.js 22.13 or newer (see `.nvmrc`).

```sh
npm install
npm run dev        # build both browsers into dist/ and rebuild on change
npm run compile    # one-off production build
npm run test-all   # typecheck, format check, lint and tests, in parallel (what CI runs)
npm run build      # typecheck, production build, and the zips and .xpi in builds/
```

To try a build, load `dist/chrome` as an unpacked extension in Chrome, or `dist/firefox/manifest.json` at `about:debugging` in Firefox.

The source is TypeScript, React 19 and Redux 5, bundled with esbuild (`tools/build.mjs`). The background keeps its Redux store in `storage.local` and shares it with the popup and settings pages over a port. Details for contributors, including the background lifecycle and how to add a setting, are in [`CLAUDE.md`](CLAUDE.md).

Edit only `extension/_locales/en/messages.json` for text. The other languages are synced from [Crowdin](https://crowdin.com/project/cookie-autodelete).

## License

[MIT](LICENSE). Copyright (c) 2017-2022 Kenny Do and the CAD Team.

## Credits

- [Cookie AutoDelete](https://github.com/Cookie-AutoDelete/Cookie-AutoDelete) by Kenny Do and the CAD Team, the extension this fork is based on. This fork is not affiliated with them. Support the original project through [Liberapay](https://liberapay.com/CAD_Developers/).
- Inspired by [Self-Destructing Cookies](https://addons.mozilla.org/firefox/addon/self-destructing-cookies/).
- Translations by the community on [Crowdin](https://crowdin.com/project/cookie-autodelete).
