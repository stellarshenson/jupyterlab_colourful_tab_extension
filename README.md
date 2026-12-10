# jupyterlab_colourful_tab_extension

[![GitHub Actions](https://github.com/stellarshenson/jupyterlab_colourful_tab_extension/actions/workflows/build.yml/badge.svg)](https://github.com/stellarshenson/jupyterlab_colourful_tab_extension/actions/workflows/build.yml)
[![npm version](https://img.shields.io/npm/v/@stellarshenson/jupyterlab-colourful-tab-extension.svg)](https://www.npmjs.com/package/@stellarshenson/jupyterlab-colourful-tab-extension)
[![PyPI version](https://img.shields.io/pypi/v/jupyterlab-colourful-tab-extension.svg)](https://pypi.org/project/jupyterlab-colourful-tab-extension/)
[![Total PyPI downloads](https://static.pepy.tech/badge/jupyterlab-colourful-tab-extension)](https://pepy.tech/project/jupyterlab-colourful-tab-extension)
[![JupyterLab 4](https://img.shields.io/badge/JupyterLab-4-orange.svg)](https://jupyterlab.readthedocs.io/en/stable/)
[![Brought To You By KOLOMOLO](https://img.shields.io/badge/Brought%20To%20You%20By-KOLOMOLO-00ffff?style=flat)](https://kolomolo.com)
[![Donate PayPal](https://img.shields.io/badge/Donate-PayPal-blue?style=flat)](https://www.paypal.com/donate/?hosted_button_id=B4KPBJDLLXTSA)

> [!TIP]
> This extension is part of the [stellars_jupyterlab_extensions](https://github.com/stellarshenson/stellars_jupyterlab_extensions) metapackage. Install all Stellars extensions at once: `pip install stellars_jupyterlab_extensions`

A JupyterLab extension that applies pastel colours to tabs for visual identification when many tabs are open.

Coloured tabs make it easy to identify different notebooks and files at a glance.

![](.resources/screenshot-tabs.png)

Right-click any tab to select a colour from the "Tab Colour" submenu.

![](.resources/screenshot-menu.png)

## Features

Assign colours to tabs via right-click context menu for easy visual identification when working with multiple notebooks and files.

**Colour options**:

- Red, Orange, Yellow, Green, Blue, Purple
- Pastel shades optimised for both light and dark themes

**Key features**:

- Right-click any tab to assign a colour from the "Tab Colour" submenu
- Selected (active) tab shows a distinct shade of its colour so it stands out from other coloured tabs
- Colours persist across browser refreshes via localStorage - a file keeps its colour by path, a terminal for as long as its session runs; a renamed file loses its colour at the next reload, and a file later created at the old path takes it
- Notebook toolbar matches the active tab colour
- The 1px line runs under every tab except the current tab, which opens into the panel; one computed grey draws the seam beside a coloured tab against any neighbour - the same colour, a different colour, or an uncoloured tab - and also draws the line under an uncoloured tab and the add button in a bar that holds a coloured tab, whatever tab is current (darker in the light theme, brighter in the dark theme). Toggleable via the `dynamicDivider` setting, with strength selectable via `dividerContrast` (low 2:1 hairline, medium 3:1, high 4:1; low is the default)
- Editable palette in the Settings Editor (Settings Editor → Colourful Tab Extension): inactive and active shades per colour name, for both themes - edits apply live to tabs, toolbar, menu swatches and divider greys
- A terminal's colour is released once its session ends, so the next terminal to reuse that number starts clear
- Tabs with no lasting identity of their own (the launcher, for example) can still be coloured, but the colour is not stored: it lasts until the tab is closed or the page is reloaded

Yes, this is yet another mass-produced JupyterLab extension that does one trivially simple thing. We are almost embarrassed by how utterly unremarkable it is - just some CSS classes and a context menu. But someone had to do it, and here we are. You're welcome.

## Requirements

- JupyterLab >= 4.6.0

## Install

To install the extension, execute:

```bash
pip install jupyterlab_colourful_tab_extension
```

## Uninstall

To remove the extension, execute:

```bash
pip uninstall jupyterlab_colourful_tab_extension
```

## Server extension

The package installs a `jupyter_server` extension next to the frontend. It serves one route, and its only job is to say which pty process is behind each terminal.

- `GET /colourful-tab/terminals` answers `{"terminals": {"<name>": "<fingerprint>"}}`, where the fingerprint is the terminal's pty process id paired with that process's start time
- The browser cannot answer this itself: `GET /api/terminals` reports `name` and `last_activity` only, and `last_activity` moves forward for a reused name exactly as it does for a busy one, so it cannot separate one incarnation of a name from the next
- Terminal names are slots - the server hands a closed terminal's name to the next terminal created - so a stored colour is kept only while the fingerprint behind its name is unchanged, and a recycled name starts clear
- With the route unavailable (server extension disabled, or an older release) the frontend falls back to dropping the colours of terminals the server no longer lists as running
- **Upgrading from an earlier release clears the terminal tab colours you had set.** They were stored with no fingerprint, and an entry that cannot be tied to a live pty process is indistinguishable from the stale entry this check exists to remove. It happens once, at the first start after the upgrade, and only to terminal tabs - colours on file tabs are keyed by path and are untouched, except a file whose path begins `terminal:`: that colour was stored in the terminal namespace and is dropped with the terminals

## Extension API

Other extensions can tint a widget's tab, learn what the user picked on it, and take the tab's colour over entirely, through the public `IColourfulTabs` token. It has three members.

- Import the token from `@stellarshenson/jupyterlab-colourful-tab-extension` and request it as an `optional` (or `requires`) plugin dependency
- `setColour(widget, colourId)` tints a tab, where `colourId` is one of `rose`, `peach`, `lemon`, `mint`, `sky`, `lavender`, or `null` to clear. The tint rides the widget's Lumino `title.className`, so it survives tab re-renders and reordering with no DOM querying. On an unclaimed tab it also drops whatever the right-click menu had stored for that tab, so the two do not fight over it
- `colourChanged` is a Lumino signal carrying `{ widgetId, colourId }` for every colour picked from the menu and every clear, with `colourId` null for a clear. It is the only way to learn of a choice: a stored value is a leftover rather than evidence of a click, and a claimed tab is never stored at all
- `claim(widget)` declares that the caller persists this tab's colour and returns an `IDisposable` that releases it. Claims are counted, so one holder's dispose leaves another holder's claim standing
- The claim suppresses persistence: a pick or a clear on a claimed tab paints it and is announced, and writes nothing at all. The entry stored for the tab is left in place, because it is the file's (or terminal's) colour shared by every view of it, in this window or another; the acted view is not repainted from it again for the session unless a later menu pick on that view stores a newer colour, so the choice is not undone before the owner files it. A claimed choice is never stored, so a reload can show the stored colour again on a view whose owner paints nothing
- A stored colour is still restored onto a tab carrying no colour class, which for a claimed tab means its owner has painted nothing and the user has not picked or cleared that view this session. There it must also still match the fingerprint of the terminal now behind its name - an unverified entry is what a recycled name leaves behind - so the owner's colour wins whenever it has one and a verified earlier choice of the user's shows when it does not. Nothing is handed over and no second copy of the colour is made

```ts
import {
  JupyterFrontEnd,
  JupyterFrontEndPlugin
} from '@jupyterlab/application';
import { IColourfulTabs } from '@stellarshenson/jupyterlab-colourful-tab-extension';

const plugin: JupyterFrontEndPlugin<void> = {
  id: 'my_extension:plugin',
  autoStart: true,
  optional: [IColourfulTabs],
  activate: (app: JupyterFrontEnd, colourfulTabs: IColourfulTabs | null) => {
    if (colourfulTabs) {
      colourfulTabs.setColour(widget, 'sky');
    }
  }
};
```

> [!IMPORTANT]
> The consumer must declare `@stellarshenson/jupyterlab-colourful-tab-extension` as a shared `singleton` in its `package.json` `jupyterlab.sharedPackages` block (with `"bundled": false`). Without it, module federation serves two copies of the token and the `optional` dependency silently resolves to `null`.
