# Changelog

<!-- <START NEW CHANGELOG ENTRY> -->

## [1.1.41] - 2026-12-10

### Changed

- Draw the seam beside a coloured tab against any neighbour: the same colour, a different colour, or an uncoloured tab
- Scope the uncoloured line to the current panel colour when the current tab is coloured, and require the bar to hold the colour when it is uncoloured
- Describe the seam and the uncoloured line in the settings and the README as they now behave

### Fixed

- Show the 1px line under an inactive uncoloured tab and the add button when the current tab is uncoloured

## [1.1.40] - 2026-12-08

### Changed

- One computed grey per colour and theme feeds both the vertical seam and the horizontal line, measured against the inactive and active shades and the theme tab bar background
- The settings text and the README describe the active tab that opens into the panel

### Fixed

- The seam between two same-colour tabs is painted when the pair contains the active tab
- The active tab has no bottom line and stays delimited by its two grey edge seams
- The horizontal line runs under the uncoloured tab and the add button in the current tab's grey

## [1.1.39] - 2026-12-07

### Changed

- Show the divider contrast setting as labelled choices: Low (2:1), Medium (3:1), High (4:1); saved values are unchanged
- Make the Clear command label and caption translatable
- Load the dynamic style module only when the settings load
- Declare that the tab colour commands take no arguments

## [1.1.38] - 2026-12-07

### Added

- Draw a computed contrast grey as the line under every inactive coloured tab, measured against the tab's inactive and active shades

### Changed

- Rename the dynamic divider setting to "Contrast lines on inactive coloured tabs" and describe the line under inactive tabs in both contrast settings and the README

## [1.1.37] - 2026-11-13

### Changed

- Poll the store after the menu pick in the close and reopen test
- State in the README that a renamed file loses its colour
- Ignore the PayPal donate link in the link check
- Name the scoped package in the extension API section and remove unused menu rules

## [1.1.34] - 2026-11-05

### Changed

- Default the divider contrast setting to low (2:1)

## [1.1.33] - 2026-10-31

### Changed

- Add the jupyterlab discovery block of the template

## [1.1.32] - 2026-10-31

### Changed

- Require Python 3.12

## [1.1.31] - 2026-10-31

### Changed

- Apply the template files and packages the upgrade left out
- Record 1.1.29 in the changelog and journal

## [1.1.29] - 2026-10-31

### Changed

- No functional changes - released on request with a clean tree since 1.1.28

## [1.1.28] - 2026-10-30

### Changed

- Upgrade to extension template v4.6.5 and Makefile 1.46

### Fixed

- Take the scoped @stellarshenson/jupyterlab-colourful-tab-extension npm name

## 1.1.25

### Changed

- No functional changes - released on request with a clean tree since 1.1.24

## 1.1.24

### Fixed

- A second browser window no longer erases the colours another window stored
- One file open in two views keeps its colour in every view
- Coloured tabs and their toolbar strip no longer flash the stock colour on every tab switch and save
- A colour picked while a document loads no longer overrides a later pick or Clear
- A claimed file tab restores its stored colour after a reload
- A pick or Clear on one view reaches every view of the same file
- A file whose name contains `Path: ` no longer has its stored colour keyed to the name tail
- File paths beginning with `terminal:` or `path:` no longer collide with reserved storage keys
- A menu action on a claimed view no longer deletes the stored colour other views and windows rely on

### Changed

- A menu pick or Clear on a claimed view writes nothing to storage; the acted view keeps the user's choice for the page session, and the stored colour stays for the file's other views
- Extension template updated to v4.6.5 and the canonical Makefile to 1.46, with `@jupyterlab/*` 4.6.4, eslint 9, typescript-eslint 8 and Galata 5.6.4

## 1.1.21

### Changed

- New light-theme palette. The previous pastels were drawn for stock JupyterLab Light's white tab bar and turned loud on light themes with a grey bar, where the selected shades were the brightest objects on screen. The six hues are kept; every shade is now a muted tint derived in CIELAB (inactive lightness 80, chroma 18; selected lightness 72.5, chroma 28, with lemon and mint at 38) that reads as a soft pastel on white and grey bars alike. The dark palette is unchanged
- The new values are the defaults in the stylesheet, the settings schema and the code. A palette saved earlier in the Settings Editor still wins, so a user who had saved the old values keeps them until the `palette.light` block is reset

## 1.1.20

### Added

- Extension API: `claim(widget)` on `IColourfulTabs` lets another extension declare that it persists a tab's colour. A claimed tab is never written to browser storage, a pick or a clear on it deletes any entry stored for it before, and claims are reference counted so one holder releasing cannot cancel another's
- Extension API: `colourChanged`, a signal carrying `{ widgetId, colourId }` for every colour picked from the right-click menu and every clear, with `colourId` null for a clear. It is the only way to learn of a choice - a stored value is a leftover rather than evidence of a click
- A `jupyter_server` extension serving `GET /colourful-tab/terminals`, which answers the pty process identity behind each terminal name. The browser cannot work this out for itself: `GET /api/terminals` reports only `name` and `last_activity`, and `last_activity` moves forward for a reused name exactly as it does for a busy one

### Fixed

- A terminal tab could inherit the colour of a terminal that had already closed. The server hands a closed terminal's name to the next terminal created, and the stored colour was keyed on that name alone, so the entry survived every prune - a recycled name is present in the running list, which is the only thing the prune could check. A terminal colour now carries the pty incarnation behind its name and is dropped as soon as that stops matching

### Changed

- **Upgrading from an earlier release clears the terminal tab colours you had set.** They were stored with no process identity, and an entry that cannot be tied to a live pty process is indistinguishable from the stale entry the new check exists to remove. It happens once, at the first start after the upgrade, and only to terminal tabs - colours on file tabs are keyed by path and are untouched
- With the server extension unavailable, no colour can be verified, so terminal colours fall back to the running-list prune the extension had before
- This release also carries the divider contrast retune listed under 1.1.16, which was committed after that version was published and so has never been in a released artefact

## 1.1.16

### Changed

- Retuned the divider contrast ladder one notch subtler after live use: low now targets 2:1 (a deliberate hairline below the WCAG non-text floor - the divider is an aesthetic aid, not text), medium 3:1 (the WCAG non-text minimum, still the default), high 4:1 (exactly the previous medium - its greys are byte-identical, so users who prefer the old default strength select high). The previous 6:1 tier is gone

## 1.1.15

### Added

- Divider contrast setting (`dividerContrast`): low targets 3:1 (the WCAG non-text minimum, subtlest line), medium 4:1 (the previous fixed behaviour, still the default), high 6:1 (strongest separation). Selectable in the Settings Editor next to the divider toggle; divider greys are recomputed live from the chosen magnitude and the palette

### Fixed

- The divider no longer recolours a seam that touches the selected (active) tab - the active tab is already distinguished by its own distinct shade, so the grey belongs only between two inactive same-coloured tabs; pairs involving the active tab keep the theme's default seam. Divider greys are now computed against the inactive shade only, giving slightly subtler lines

## 1.1.14

### Added

- Dynamic divider between adjacent same-coloured tabs: the theme's 1px seam is recoloured with a greyscale stroke computed at runtime to at least 4:1 contrast against both the inactive and active shade of the tab colour - darker than the tabs in the light theme, brighter in the dark theme. Both sides of the seam are set (the previous tab's right border normally renders it, but the next tab's left border wins when that tab is selected). Toggleable via the new `dynamicDivider` setting (on by default)
- Palette editor in the JupyterLab Settings Editor (Settings - Colourful Tabs): every colour name exposes its inactive and active shade for both the light and dark theme as editable hex values. Edits apply live - tabs, the active toolbar strip, menu swatches and divider greys all follow, since everything reads the same CSS variables and the divider greys are recomputed from the palette
- If the user settings file is invalid (bad hex, unknown key), the extension falls back to the default palette with the divider still active, instead of silently disabling the feature

### Fixed

- The npm package now ships the `schema/` directory - previously the new settings schema would have been missing from the published tarball

## 1.1.13

### Fixed

- A brand-new tab no longer opens already coloured. Colours were stored under identifiers that get reused: a launcher's widget id (`launcher-0`) is a counter that restarts every browser session, so the first launcher always inherited the colour, and a terminal's session name is handed straight back out by the server when the terminal closes, so the next terminal to receive that number inherited its colour. A colour is now persisted only for a tab with a real identity - a file (its path) or a terminal (its live session) - and a terminal's colour is dropped once the server stops listing that session. Tabs without a stable identity are still colourable; the colour simply does not outlive the session

### Changed

- Tab identity resolution moved into `src/identity.ts` so it can be unit-tested directly; the previous suite could not execute it

## 1.1.12

### Changed

- Darkened the dark-theme active (selected) tab shades by the same ~13% as the 1.1.11 base colours (e.g. rose `#43282e` to `#3a2328`), so the selected tab keeps its familiar darker-than-siblings contrast against the newly darkened inactive tabs

## 1.1.11

### Changed

- Darkened the dark-theme inactive (base) tab colours by about 13% (e.g. rose `#5a3840` to `#4e3138`) - they were too bright next to the dark chrome; the active (selected) shades are unchanged and remain visibly darker than the new base, preserving the selected-tab distinction

## 1.1.10

### Fixed

- API-tinted tabs no longer flicker between two colours - the stored right-click menu colours never overwrite a tab that already shows a colour, and setting a colour through the public `setColour` API now removes any stored menu colour for that tab; previously a stale menu colour saved under a reused terminal session name kept fighting the API colour on every tab update (visible as e.g. brown/blue flicker) and attached itself to new terminals the user never coloured

## 1.1.9

### Fixed

- Tab colours no longer bleed onto other panels in split layouts - the toolbar strip is now paired with its own panel's current tab (matched via the shared widget id), so a coloured tab in one split never paints the toolbar of a different widget; previously an API-tinted terminal (which has no toolbar of its own) always painted its colour onto another panel's toolbar, e.g. the notebook beside it

## 1.1.8

### Fixed

- A tab tinted through the public `setColour` API (for example by jupyterlab_claude_code_extension when restoring a conversation) now also colours the toolbar strip below it, not just the tab; the toolbar colour is read from the tab's live class so it follows both the right-click menu and the API, instead of only the menu

## 1.1.7

### Fixed

- The current tab's toolbar (the coloured strip directly below the tab) again matches the tab's colour - a regression from 1.1.5, which gave the selected tab a distinct shade but left its toolbar on the base shade, so the strip below the active tab looked uncoloured; the toolbar now takes the same active shade as its tab

## 1.1.6

### Fixed

- Selected-tab accent bar no longer disappears on coloured tabs - the public `setColour` API now preserves the shell's `jp-mod-current` current-tab class (and any other tab title class) instead of overwriting it, so a tab tinted by another extension keeps its selection accent when re-tinted

## 1.1.5

### Added

- Selected (active) dock tab now renders a distinct shade of its colour - brighter/more saturated in the light theme, darker in the dark theme - so the current coloured tab stands out from inactive coloured tabs

## 1.1.4

### Changed

- Maintenance re-release; no functional changes since 1.1.3

## 1.1.3

### Fixed

- Tab colours no longer disappear after visiting the JupyterHub control panel and returning to JupyterLab - removed the restore-time cleanup that deleted colours from localStorage before tab identifiers had resolved

### Changed

- Build tooling: adopted the canonical Makefile (v1.34) that uses a project-local `.nodeenv/` instead of overwriting the conda node prefix, fixing intermittent "Text file busy" publish failures

## 1.0.20

### Added

- Public `IColourfulTabs` token so other extensions can tint a widget's dock tab programmatically via `setColour(widget, colourId)`
- `@lumino/coreutils` dependency and `sharedPackages` federation singleton so the token resolves to one runtime instance across extensions
- Extension API section in README documenting the token and usage
- Unit tests for the token id and `setColour` behaviour (id→class mappings, clear on null/unknown, disposed-widget guard)

### Changed

- Extracted `COLOURS` and the tab-tinting logic into `src/colours.ts` (imports only `@lumino/widgets`) to decouple the testable API from the JupyterLab-heavy plugin module

## 1.0.15

### Theme-Aware Colour Icons

- Added coloured square icons next to each colour option in context menu
- Icons use CSS variables for automatic light/dark theme switching
- Added `@jupyterlab/ui-components` dependency for `LabIcon`
- Created `createColourIcon()` function with CSS class-based SVG fill

## 1.0.10

### Screenshots and Documentation

- Added screenshots to README showing coloured tabs and context menu
- Added self-deprecating comment to README
- Fixed prettier formatting for CI lint check

### CI/CD Fixes

- Fixed `package.json` repository URL for npm release check
- Added `homepage` and `bugs.url` fields
- Fixed CSS lint errors (modern color notation, empty lines before rules)

## 1.0.9

### Dark Mode Colours

- Darkened all dark theme colours for better visibility
- Rose: `#5a3840`, Peach: `#5a4a3a`, Lemon: `#5a563a`
- Mint: `#3a5a3f`, Sky: `#2e4258`, Lavender: `#4a3a5a`

### CI/CD Updates

- Updated `build.yml` to match reference project workflow
- Python version updated to 3.12
- Removed server extension checks (frontend-only extension)
- Added `ignore_links` for badge URLs in link checker

### README Updates

- Updated features to accurately describe context menu colour selection
- Listed available colours and key features
- Documented toolbar colouring and persistence

## 1.0.7

### Toolbar Colouring

- Notebook toolbar now matches the active tab colour
- Added `applyToolbarColour()` function that syncs toolbar with tab colour
- Toolbar colour updates on tab switch, colour application, and initial load

## 1.0.3

### Colour Persistence Across Browser Refresh

- Tab colours now persist across browser refreshes via localStorage
- Files identified by path extracted from title attribute
- Terminals identified by session name via `ITerminalTracker`
- Added `@jupyterlab/terminal` dependency
- Added cleanup function for colours of closed tabs
- Renamed colour labels to base colours (Red, Orange, Yellow, Green, Blue, Purple)
- Adjusted light theme blue (`#a8d4f0`) and dark theme colours for better visibility

## 0.1.12

### Colour Persistence on Tab Switch

- Fixed colours disappearing when switching tabs due to JupyterLab re-rendering
- Enhanced MutationObserver to watch for class attribute changes on tabs
- Added 50ms debouncing via `debouncedRefresh()` to batch rapid DOM changes
- Smart mutation filtering only reacts to relevant tab changes

## 0.1.11

### Tab Colour Application Fix

- Fixed colours not being applied to tabs
- Refactored to use JupyterLab's `data-id` attribute on tab elements
- Removed DockPanel import (private API)
- Stores tab element reference directly from contextmenu event

## 0.1.10

### Initial Release

- Right-click context menu with "Tab Colour" submenu
- Six pastel colours: Rose, Peach, Lemon, Mint, Sky, Lavender
- Theme-aware colours for light and dark modes
- CSS variable-based colour definitions using `[data-jp-theme-light='false']` selector
- Removed server extension components (frontend-only)

<!-- <END NEW CHANGELOG ENTRY> -->
