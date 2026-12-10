import { expect, IJupyterLabPageFixture, test } from '@jupyterlab/galata';

/**
 * The tab divider and the settings behind it. Every 1px seam between adjacent
 * tabs where at least one tab carries a colour class gets a computed grey -
 * darker than the tab in the light theme, brighter in the dark theme - for a
 * same-colour pair, a pair of two different colours and an uncoloured
 * neighbour on either side, including a pair that contains the current tab.
 * The same grey draws the 1px line under every tab of the bar except the
 * current tab, which has no line and opens into the panel. An uncoloured tab
 * and the add button in a bar that holds a coloured tab take that colour's
 * grey whatever tab is current, including an uncoloured current tab, so the
 * line never appears broken. `dynamicDivider`, `dividerContrast`
 * and `palette` take effect as soon as the setting registry saves them,
 * without a reload.
 *
 * The theme's own seams and lines are measured with `dynamicDivider` off
 * rather than hardcoded, so the comparison holds under any theme. Settings are
 * written through the setting registry, the channel the Settings Editor saves
 * through; Galata keeps them in memory per test.
 */

const PLUGIN = '@stellarshenson/jupyterlab-colourful-tab-extension:plugin';

/** The two borders that meet at the seam between two tabs, and both tab colours. */
interface ISeam {
  adjacent: boolean;
  left: string;
  right: string;
  tabBg: string;
  rightBg: string;
}

async function seam(
  page: IJupyterLabPageFixture,
  leftId: string,
  rightId: string
): Promise<ISeam> {
  return page.evaluate(
    ([l, r]) => {
      const tab = (id: string): Element | null =>
        document.querySelector(
          `#jp-main-dock-panel .lm-TabBar-tab[data-id="${CSS.escape(id)}"]`
        );
      const left = tab(l);
      const right = tab(r);
      return {
        adjacent: !!left && left.nextElementSibling === right,
        left: left ? getComputedStyle(left).borderRightColor : 'missing',
        right: right ? getComputedStyle(right).borderLeftColor : 'missing',
        tabBg: left ? getComputedStyle(left).backgroundColor : 'missing',
        rightBg: right ? getComputedStyle(right).backgroundColor : 'missing'
      };
    },
    [leftId, rightId]
  );
}

/** The `::after` line an element draws: colour and painted geometry. */
interface ILine {
  content: string;
  colour: string;
  bottom: string;
  left: string;
  width: string;
  tabWidth: number;
  tabBg: string;
}

/**
 * The computed `::after` line of one main-area tab, or of the add button when
 * `tabId` is null.
 */
async function lineOf(
  page: IJupyterLabPageFixture,
  tabId: string | null
): Promise<ILine> {
  return page.evaluate((id: string | null) => {
    const element: Element | null = id
      ? document.querySelector(
          `#jp-main-dock-panel .lm-TabBar-tab[data-id="${CSS.escape(id)}"]`
        )
      : document.querySelector('#jp-main-dock-panel .lm-TabBar-addButton');
    if (!element) {
      return {
        content: 'missing',
        colour: 'missing',
        bottom: 'missing',
        left: 'missing',
        width: 'missing',
        tabWidth: 0,
        tabBg: 'missing'
      };
    }
    const style = getComputedStyle(element, '::after');
    return {
      content: style.content,
      colour: style.borderBottomColor,
      bottom: style.bottom,
      left: style.left,
      width: style.width,
      tabWidth: element.getBoundingClientRect().width,
      tabBg: getComputedStyle(element).backgroundColor
    };
  }, tabId);
}

/** The colour of the line under one main-area tab. */
async function underline(
  page: IJupyterLabPageFixture,
  tabId: string
): Promise<string> {
  return (await lineOf(page, tabId)).colour;
}

/** `rgb(r, g, b)` as computed by the browser, to its three channels. */
function channels(rgb: string): number[] {
  const match = rgb.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  expect(match).not.toBeNull();
  return (match as RegExpMatchArray).slice(1).map(Number);
}

/** `#rrggbb` as the browser computes it, `rgb(r, g, b)`. */
function hexToRgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(o => parseInt(hex.slice(o, o + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** WCAG 2.x relative luminance of a computed `rgb(...)` colour. */
function luminance(rgb: string): number {
  const [r, g, b] = channels(rgb).map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two computed `rgb(...)` colours. */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A neutral grey: all three channels equal. */
function isGrey(rgb: string): boolean {
  const [r, g, b] = channels(rgb);
  return r === g && g === b;
}

/** Write one setting the way the Settings Editor does, through the registry. */
async function setSetting(
  page: IJupyterLabPageFixture,
  key: string,
  value: unknown
): Promise<void> {
  await page.evaluate(
    async ([plugin, k, v]) => {
      const registry = await (window as any).galata.getPlugin(
        '@jupyterlab/apputils-extension:settings'
      );
      await registry.set(plugin, k, v);
    },
    [PLUGIN, key, value] as [string, string, unknown]
  );
}

const NOTEBOOK = JSON.stringify({
  cells: [],
  metadata: {
    kernelspec: {
      name: 'python3',
      display_name: 'Python 3',
      language: 'python'
    }
  },
  nbformat: 4,
  nbformat_minor: 5
});

/** Open a file through the contents API and return its widget id. */
async function openFile(
  page: IJupyterLabPageFixture,
  path: string,
  content: string
): Promise<string> {
  await page.contents.uploadContent(content, 'text', path);
  const id = await page.evaluate(
    async p =>
      (
        await (window as any).jupyterapp.commands.execute('docmanager:open', {
          path: p
        })
      ).id as string,
    path
  );
  await page
    .locator(`#jp-main-dock-panel .lm-TabBar-tab[data-id="${id}"]`)
    .waitFor();
  return id;
}

/** Open a new notebook through the contents API and return its widget id. */
async function openNotebook(
  page: IJupyterLabPageFixture,
  path: string
): Promise<string> {
  return openFile(page, path, NOTEBOOK);
}

async function activate(
  page: IJupyterLabPageFixture,
  widgetId: string
): Promise<void> {
  await page
    .locator(`#jp-main-dock-panel .lm-TabBar-tab[data-id="${widgetId}"]`)
    .click();
}

/** Colour a tab the way a consumer extension does: `IColourfulTabs.setColour`. */
async function colourByApi(
  page: IJupyterLabPageFixture,
  widgetId: string,
  colourId: string
): Promise<void> {
  await page.evaluate(
    async ([id, colour]) => {
      const api = await (window as any).galata.getPlugin(
        '@stellarshenson/jupyterlab-colourful-tab-extension:plugin'
      );
      const app = (window as any).jupyterapp;
      const widget = Array.from(app.shell.widgets('main')).find(
        (w: any) => w.id === id
      );
      api.setColour(widget, colour);
    },
    [widgetId, colourId]
  );
}

/**
 * Three notebooks in one tab bar, the first two rose and the third uncoloured
 * and current, so the first two form an INACTIVE same-coloured pair.
 */
async function rosePair(
  page: IJupyterLabPageFixture,
  tmpPath: string
): Promise<{ first: string; second: string; other: string }> {
  const first = await openNotebook(page, `${tmpPath}/first.ipynb`);
  const second = await openNotebook(page, `${tmpPath}/second.ipynb`);
  const other = await openNotebook(page, `${tmpPath}/other.ipynb`);
  await colourByApi(page, first, 'rose');
  await colourByApi(page, second, 'rose');
  await activate(page, other);
  expect((await seam(page, first, second)).adjacent).toBe(true);
  return { first, second, other };
}

/** The muted light palette (v1.1.21) and the dark palette, rose pair. */
const ROSE = {
  light: { inactive: '#e8bbc6', active: '#e39fb1' },
  dark: { inactive: '#4e3138', active: '#3a2328' }
};

/** A deepened rose: its active shade is a hard surface for the line above. */
const DEEP_ROSE = {
  light: { inactive: '#c08080', active: '#a06060' },
  dark: { inactive: '#8a6a72', active: '#7a5a62' }
};

for (const theme of ['light', 'dark'] as const) {
  // The grey sits on the far side of the tab colour from the theme background
  const towardTheme = (grey: string, tabBg: string): boolean =>
    theme === 'light'
      ? luminance(grey) < luminance(tabBg)
      : luminance(grey) > luminance(tabBg);

  test.describe(`same-colour divider, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      if (theme === 'dark') {
        await page.theme.setDarkTheme();
      } else {
        await page.theme.setLightTheme();
      }
    });

    // Criteria "Divider between same-coloured tabs", "Divider direction per
    // theme" and "dynamicDivider toggle applies live"
    // (ACC-DIVIDE-46, ACC-DIVIDE-47, ACC-DIVIDE-48)
    test('grey seam between two same-coloured tabs, current included', async ({
      page,
      tmpPath
    }) => {
      const { first, second, other } = await rosePair(page, tmpPath);

      // The theme's own seam, with the divider switched off live
      await setSetting(page, 'dynamicDivider', false);
      const plain = await seam(page, first, second);

      // Back on, live: the pair's seam turns a contrastive grey on both
      // sides, at least the default low 2:1 against the tab colour
      await setSetting(page, 'dynamicDivider', true);
      await activate(page, other);
      const divided = await seam(page, first, second);
      expect(divided.right).toEqual(divided.left);
      expect(divided.left).not.toEqual(plain.left);
      expect(isGrey(divided.left)).toBe(true);
      expect(contrast(divided.left, divided.tabBg)).toBeGreaterThanOrEqual(2);
      expect(towardTheme(divided.left, divided.tabBg)).toBe(true);

      // Either tab current: the same-colour seam keeps the grey on both
      // sides, so the line does not stop at the current tab (ACC-DIVIDE-55)
      await activate(page, second);
      await expect
        .poll(() => seam(page, first, second))
        .toEqual({
          ...divided,
          rightBg: hexToRgb(ROSE[theme].active)
        });
      await activate(page, first);
      await expect
        .poll(() => seam(page, first, second))
        .toEqual({
          ...divided,
          tabBg: hexToRgb(ROSE[theme].active)
        });

      // A different-colour neighbour takes a grey seam too: every seam beside
      // a coloured tab is separated, not only a same-colour pair
      // (ACC-DIVIDE-58-EVERY-SEAM)
      await colourByApi(page, second, 'sky');
      await expect
        .poll(async () => {
          const pair = await seam(page, first, second);
          return {
            adjacent: pair.adjacent,
            equal: pair.left === pair.right,
            grey: isGrey(pair.left),
            changed: pair.left !== plain.left
          };
        })
        .toEqual({ adjacent: true, equal: true, grey: true, changed: true });
    });

    // Criteria "Seam beside a coloured tab in any adjacency" and "Seam grey
    // visible from both sides" (ACC-DIVIDE-58-EVERY-SEAM, ACC-DIVIDE-59-BOTH-SIDES)
    test('grey seam beside a coloured tab in any adjacency', async ({
      page,
      tmpPath
    }) => {
      // Bar order: README | sky1 | sky2 | mint | sky3 | README2, sky1 current.
      // The bar covers sky-sky, sky-mint and the uncoloured neighbours on both
      // sides; the screenshot's two mint seams are the cases that showed the
      // theme border before this fix
      const readme = await openFile(page, `${tmpPath}/README.md`, '# readme\n');
      const sky1 = await openNotebook(page, `${tmpPath}/sky1.ipynb`);
      const sky2 = await openNotebook(page, `${tmpPath}/sky2.ipynb`);
      const mint = await openNotebook(page, `${tmpPath}/mint.ipynb`);
      const sky3 = await openNotebook(page, `${tmpPath}/sky3.ipynb`);
      const readme2 = await openFile(
        page,
        `${tmpPath}/README2.md`,
        '# readme\n'
      );
      for (const id of [sky1, sky2, sky3]) {
        await colourByApi(page, id, 'sky');
      }
      await colourByApi(page, mint, 'mint');
      await activate(page, sky1);

      const ids = [readme, sky1, sky2, mint, sky3, readme2];
      const pairs: Array<[string, string]> = ids
        .slice(1)
        .map((id, index) => [ids[index], id]);
      const readSeams = (): Promise<ISeam[]> =>
        Promise.all(
          pairs.map(([leftId, rightId]) => seam(page, leftId, rightId))
        );

      // The theme's own seam per pair, with the divider off
      await setSetting(page, 'dynamicDivider', false);
      const plain = await readSeams();
      await setSetting(page, 'dynamicDivider', true);

      // Live: every pair takes the same grey on both borders and none keeps
      // the theme seam
      await expect
        .poll(async () => {
          const seams = await readSeams();
          return seams.map((entry, index) => ({
            adjacent: entry.adjacent,
            equal: entry.left === entry.right,
            grey: isGrey(entry.left),
            changed: entry.left !== plain[index].left
          }));
        })
        .toEqual(
          pairs.map(() => ({
            adjacent: true,
            equal: true,
            grey: true,
            changed: true
          }))
        );

      // The grey meets the default low 2:1 target against the background on
      // each adjacent side: the active or inactive shade of a coloured tab, or
      // the theme background under an uncoloured tab
      const divided = await readSeams();
      for (const entry of divided) {
        for (const background of [entry.tabBg, entry.rightBg]) {
          expect(contrast(entry.left, background)).toBeGreaterThanOrEqual(2);
          expect(towardTheme(entry.left, background)).toBe(true);
        }
      }

      // The two mint seams reproduce the screenshot: grey, not the Steel dark
      // theme border #4d5a65 that the screenshot showed before the fix
      for (const mintSeam of [divided[2], divided[3]]) {
        expect(isGrey(mintSeam.left)).toBe(true);
        if (theme === 'dark') {
          expect(mintSeam.left).not.toEqual(hexToRgb('#4d5a65'));
        }
      }
    });

    // Criterion "Grey line under inactive tabs" (ACC-DIVIDE-54-UNDERLINE)
    test('grey line under an inactive coloured tab', async ({
      page,
      tmpPath
    }) => {
      const { first, second, other } = await rosePair(page, tmpPath);
      // second current: first is an inactive rose tab above the rose strip
      await activate(page, second);

      const line = await underline(page, first);
      expect(isGrey(line)).toBe(true);
      for (const shade of [ROSE[theme].inactive, ROSE[theme].active]) {
        expect(contrast(line, hexToRgb(shade))).toBeGreaterThanOrEqual(2);
        expect(towardTheme(line, hexToRgb(shade))).toBe(true);
      }

      // Off, live: the theme's own line, as under the uncoloured tab
      await setSetting(page, 'dynamicDivider', false);
      const themeLine = await underline(page, other);
      await expect.poll(() => underline(page, first)).toEqual(themeLine);
      expect(themeLine).not.toEqual(line);
    });

    // Criteria "Same-colour seam matches the line, including the current tab"
    // and "Horizontal line ends at the active tab"
    // (ACC-DIVIDE-55-SEAM-MATCH, ACC-DIVIDE-56-LINE-SPAN)
    test('one grey runs the seam, and the line stops at the current tab', async ({
      page,
      tmpPath
    }) => {
      const first = await openNotebook(page, `${tmpPath}/first.ipynb`);
      const second = await openNotebook(page, `${tmpPath}/second.ipynb`);
      const current = await openNotebook(page, `${tmpPath}/current.ipynb`);
      const fourth = await openNotebook(page, `${tmpPath}/fourth.ipynb`);
      const readme = await openFile(page, `${tmpPath}/README.md`, '# readme\n');
      for (const id of [first, second, current, fourth]) {
        await colourByApi(page, id, 'rose');
      }
      // The current tab sits between two rose tabs, so both of its edges are
      // same-colour seams; README.md is the uncoloured tab at the end
      await activate(page, current);

      // The inactive pair's seam is the bar's reference grey
      const pair = await seam(page, first, second);
      expect(pair.adjacent).toBe(true);
      expect(pair.right).toEqual(pair.left);
      const grey = pair.right;
      expect(isGrey(grey)).toBe(true);

      // Both seams at the current tab's edges take the same grey on both
      // sides, so the line ends exactly at those two vertical edges
      for (const [leftId, rightId] of [
        [second, current],
        [current, fourth]
      ]) {
        const edge = await seam(page, leftId, rightId);
        expect(edge.adjacent).toBe(true);
        expect(edge.left).toEqual(grey);
        expect(edge.right).toEqual(grey);
      }

      // Every inactive tab and the add button draw the one line, wide enough
      // to meet its neighbours without a gap
      const lines = {
        first: await lineOf(page, first),
        second: await lineOf(page, second),
        fourth: await lineOf(page, fourth),
        readme: await lineOf(page, readme),
        addButton: await lineOf(page, null)
      };
      for (const entry of Object.values(lines)) {
        expect(entry.content).toEqual('""');
        expect(entry.colour).toEqual(grey);
        expect(entry.bottom).toEqual('0px');
        expect(entry.left).toEqual('-1px');
        // getComputedStyle serializes width to 6 significant digits, so allow
        // that rounding difference and nothing more
        expect(parseFloat(entry.width)).toBeGreaterThanOrEqual(
          entry.tabWidth - 0.01
        );
      }

      // The current tab has no bottom line: it keeps its active shade and
      // opens into the panel
      const currentLine = await lineOf(page, current);
      expect(currentLine.content).toEqual('none');
      expect(currentLine.tabBg).toEqual(hexToRgb(ROSE[theme].active));

      // The uncoloured tab's line sits on that tab's own theme background,
      // not on a palette shade, so it must clear the default low target there
      expect(
        contrast(lines.readme.colour, lines.readme.tabBg)
      ).toBeGreaterThanOrEqual(2);
      expect(towardTheme(lines.readme.colour, lines.readme.tabBg)).toBe(true);

      // The same grey runs under an uncoloured tab in every supported light
      // theme, including Titanium light (not installed in CI), whose tab bar
      // #b0b0b0 is the darkest light bound
      if (theme === 'light') {
        expect(
          contrast(lines.readme.colour, hexToRgb('#b0b0b0'))
        ).toBeGreaterThanOrEqual(2);
      }

      // Off, live: the theme's lines return under the inactive and uncoloured
      // tabs, and the current tab still has none
      await setSetting(page, 'dynamicDivider', false);
      const themeLine = await lineOf(page, readme);
      const themeAddButton = await lineOf(page, null);
      expect(themeLine.colour).toEqual(themeAddButton.colour);
      expect(themeLine.colour).not.toEqual(grey);
      await expect.poll(() => underline(page, first)).toEqual(themeLine.colour);
      await expect
        .poll(async () => (await lineOf(page, current)).content)
        .toEqual('none');
    });

    // Criterion "Grey line under an uncoloured tab when the current tab is
    // uncoloured" (ACC-DIVIDE-57-UNCOLOURED-LINE)
    test('grey line under an uncoloured tab while an uncoloured tab is current', async ({
      page,
      tmpPath
    }) => {
      const coloured = await openNotebook(page, `${tmpPath}/coloured.ipynb`);
      const readme = await openFile(page, `${tmpPath}/README.md`, '# readme\n');
      const current = await openNotebook(page, `${tmpPath}/current.ipynb`);
      await colourByApi(page, coloured, 'rose');
      // The bar holds one coloured tab and two uncoloured tabs; the current
      // tab is uncoloured, the state DEF-DIVIDE-32 was reported in
      await activate(page, current);

      // The coloured tab's line is the bar's reference grey
      const grey = await underline(page, coloured);
      expect(isGrey(grey)).toBe(true);

      // The inactive uncoloured tab takes the same grey, visible against its
      // own theme background
      const readmeLine = await lineOf(page, readme);
      expect(readmeLine.content).toEqual('""');
      expect(readmeLine.colour).toEqual(grey);
      expect(
        contrast(readmeLine.colour, readmeLine.tabBg)
      ).toBeGreaterThanOrEqual(2);
      expect(towardTheme(readmeLine.colour, readmeLine.tabBg)).toBe(true);

      // The add button carries the same line
      const addButton = await lineOf(page, null);
      expect(addButton.content).toEqual('""');
      expect(addButton.colour).toEqual(grey);

      // The current uncoloured tab has no line, so it opens into the panel
      expect((await lineOf(page, current)).content).toEqual('none');

      // Off, live: the theme's own lines return under the uncoloured tab, the
      // add button and the coloured tab
      await setSetting(page, 'dynamicDivider', false);
      const themeReadme = await lineOf(page, readme);
      const themeAddButton = await lineOf(page, null);
      expect(themeReadme.colour).toEqual(themeAddButton.colour);
      expect(themeReadme.colour).not.toEqual(grey);
      await expect
        .poll(() => underline(page, coloured))
        .toEqual(themeReadme.colour);
      await expect
        .poll(async () => (await lineOf(page, current)).content)
        .toEqual('none');
    });

    // Criterion "Grey line under an uncoloured tab scoped to the current
    // colour" (ACC-DIVIDE-57-UNCOLOURED-LINE)
    test('uncoloured line follows the current colour, not a later colour', async ({
      page,
      tmpPath
    }) => {
      // Bar order: README | rose(current) | lavender | README2. The bar holds
      // two colours whose greys differ, and the current rose tab paints the
      // toolbar below in its active shade. The uncoloured line must take
      // rose's grey, computed against that shade; the pre-fix wide trigger let
      // the later lavender rule win, reaching 1.11:1 (light) or 1.37:1 (dark)
      // against it, below the default low 2:1 target
      const readme = await openFile(page, `${tmpPath}/README.md`, '# readme\n');
      const rose = await openNotebook(page, `${tmpPath}/rose.ipynb`);
      const lavender = await openNotebook(page, `${tmpPath}/lavender.ipynb`);
      await openFile(page, `${tmpPath}/README2.md`, '# readme\n');
      await setSetting(page, 'palette', {
        [theme]: { rose: DEEP_ROSE[theme] }
      });
      await colourByApi(page, rose, 'rose');
      await colourByApi(page, lavender, 'lavender');
      await activate(page, rose);
      const active = hexToRgb(DEEP_ROSE[theme].active);
      await expect
        .poll(async () => (await lineOf(page, rose)).tabBg)
        .toEqual(active);

      // Off then on, live, so the measured line is the injected rule and not
      // a theme line that happens to clear the target
      await setSetting(page, 'dynamicDivider', false);
      const themeLine = await lineOf(page, readme);
      await setSetting(page, 'dynamicDivider', true);
      await expect
        .poll(async () => (await lineOf(page, readme)).colour)
        .not.toEqual(themeLine.colour);

      // The README and add-button lines take the current colour's grey and
      // clear the default low target against the rose toolbar below
      const readmeLine = await lineOf(page, readme);
      expect(readmeLine.content).toEqual('""');
      expect(isGrey(readmeLine.colour)).toBe(true);
      expect(contrast(readmeLine.colour, active)).toBeGreaterThanOrEqual(2);
      expect(towardTheme(readmeLine.colour, active)).toBe(true);
      const addButton = await lineOf(page, null);
      expect(addButton.content).toEqual('""');
      expect(addButton.colour).toEqual(readmeLine.colour);
      expect(contrast(addButton.colour, active)).toBeGreaterThanOrEqual(2);
    });

    // Criteria "Divider contrast ladder", "Palette editor applies live" and
    // "Muted light palette" (ACC-DIVIDE-49, ACC-DIVIDE-50, ACC-DIVIDE-53)
    test('contrast and palette settings apply live', async ({
      page,
      tmpPath
    }) => {
      const { first, second, other } = await rosePair(page, tmpPath);

      // The shipped palette as rendered: inactive and active rose shades
      expect((await seam(page, first, second)).tabBg).toEqual(
        hexToRgb(ROSE[theme].inactive)
      );
      await activate(page, first);
      expect((await seam(page, first, second)).tabBg).toEqual(
        hexToRgb(ROSE[theme].active)
      );
      await activate(page, other);

      // low 2:1, medium 3:1, high 4:1 - each a strictly stronger grey
      const ratios: number[] = [];
      for (const [magnitude, target] of [
        ['low', 2],
        ['medium', 3],
        ['high', 4]
      ] as const) {
        await setSetting(page, 'dividerContrast', magnitude);
        const divided = await seam(page, first, second);
        const ratio = contrast(divided.left, divided.tabBg);
        expect(ratio).toBeGreaterThanOrEqual(target);
        expect(towardTheme(divided.left, divided.tabBg)).toBe(true);
        ratios.push(ratio);
      }
      expect(ratios[1]).toBeGreaterThan(ratios[0]);
      expect(ratios[2]).toBeGreaterThan(ratios[1]);

      // A palette edit repaints the tabs and recomputes the grey: the grey
      // computed for the default rose would fall under 3:1 on the new shade
      await setSetting(page, 'dividerContrast', 'medium');
      const before = await seam(page, first, second);
      const edited = theme === 'light' ? '#b4a0c8' : '#6a4a58';
      await setSetting(page, 'palette', {
        [theme]: { rose: { inactive: edited } }
      });
      const after = await seam(page, first, second);
      expect(after.tabBg).toEqual(hexToRgb(edited));
      expect(contrast(before.left, after.tabBg)).toBeLessThan(3);
      expect(after.right).toEqual(after.left);
      expect(isGrey(after.left)).toBe(true);
      expect(contrast(after.left, after.tabBg)).toBeGreaterThanOrEqual(3);
      expect(towardTheme(after.left, after.tabBg)).toBe(true);
    });
  });
}
