// the tsconfig only auto-includes jest types; pull in node's for fs/path
/// <reference types="node" />
import * as fs from 'fs';
import * as path from 'path';

import Ajv from 'ajv';

import { contrastRatio, relativeLuminance } from '../contrast';
import {
  applyDynamicStyle,
  asDividerContrast,
  buildDynamicCss,
  CONTRAST_TARGETS,
  DEFAULT_PALETTE,
  DividerContrast,
  IPalette,
  mergePalette
} from '../dynamicStyle';

const COLOUR_IDS = ['rose', 'peach', 'lemon', 'mint', 'sky', 'lavender'];
const DARK_SELECTOR = "[data-jp-theme-light='false']";

/** The declarations inside a variable block, matched by its selector. */
function variableBlock(css: string, selector: string): string {
  // require ' {' right after the selector so divider-rule prefixes don't match
  const match = css.match(
    new RegExp(selector.replace(/[[\]']/g, '\\$&') + ' \\{([\\s\\S]*?)\\}')
  );
  expect(match).not.toBeNull();
  return (match as RegExpMatchArray)[1];
}

/** The selector prefix for the theme, empty in the light theme. */
function themePrefix(dark: boolean): string {
  return dark ? `${DARK_SELECTOR} ` : '';
}

/** The first rule line whose selector starts with `selector`. */
function ruleWith(css: string, selector: string): string {
  const line = css
    .split('\n')
    .find(candidate => candidate.startsWith(selector));
  expect(line).toBeDefined();
  return line as string;
}

/** The first `#rrggbb` in a rule. */
function hexIn(rule: string): string {
  const match = rule.match(/#[0-9a-fA-F]{6}/);
  expect(match).not.toBeNull();
  return (match as RegExpMatchArray)[0];
}

/** The grey on the right border of a coloured tab's seam, per theme. */
function dividerGreyFor(css: string, id: string, dark: boolean): string {
  const tab = `.lm-TabBar-tab.jp-colourful-tab-${id}`;
  return hexIn(
    ruleWith(css, `${themePrefix(dark)}${tab}:has(+ .lm-TabBar-tab) {`)
  );
}

/** The grey on the left border of a coloured tab's seam, per theme. */
function leftSeamGreyFor(css: string, id: string, dark: boolean): string {
  const tab = `.lm-TabBar-tab.jp-colourful-tab-${id}`;
  return hexIn(ruleWith(css, `${themePrefix(dark)}.lm-TabBar-tab + ${tab} {`));
}

/** The grey of one side of a mixed-colour pair's grouped seam rule. */
function mixedSeamGreyFor(
  css: string,
  a: string,
  b: string,
  dark: boolean,
  side: 'right' | 'left'
): string {
  const prefix = themePrefix(dark);
  const tabA = `.lm-TabBar-tab.jp-colourful-tab-${a}`;
  const tabB = `.lm-TabBar-tab.jp-colourful-tab-${b}`;
  const selector =
    side === 'right'
      ? `${prefix}${tabA}:has(+ ${tabB}), ${prefix}${tabB}:has(+ ${tabA}) {`
      : `${prefix}${tabA} + ${tabB}, ${prefix}${tabB} + ${tabA} {`;
  return hexIn(ruleWith(css, selector));
}

/** The grey of the line under a colour's inactive tabs, per theme. */
function underlineGreyFor(css: string, id: string, dark: boolean): string {
  return hexIn(
    ruleWith(
      css,
      `${themePrefix(dark)}.lm-TabBar-tab.jp-colourful-tab-${id}:not(.lm-mod-current):not(:focus-visible)::after {`
    )
  );
}

/** The grey the bar's uncoloured tabs and add button take, per theme. */
function uncolouredLineGreyFor(css: string, id: string, dark: boolean): string {
  const prefix = themePrefix(dark);
  const bar = `.lm-DockPanel-tabBar:has(.lm-TabBar-tab.jp-colourful-tab-${id}.lm-mod-current)`;
  const rule = ruleWith(
    css,
    `${prefix}${bar} .lm-TabBar-tab:not([class*="jp-colourful-tab-"]):not(.lm-mod-current):not(:focus-visible)::after, `
  );
  expect(rule).toContain(`${prefix}${bar} .lm-TabBar-addButton::after`);
  return hexIn(rule);
}

describe('buildDynamicCss', () => {
  const css = buildDynamicCss(DEFAULT_PALETTE, true);

  it('redefines all 12 variables per theme, dark scoped to the theme attribute', () => {
    const light = variableBlock(css, ':root');
    const dark = variableBlock(css, DARK_SELECTOR);
    expect(light.match(/--jp-colourful-tab-/g)).toHaveLength(12);
    expect(dark.match(/--jp-colourful-tab-/g)).toHaveLength(12);
    for (const id of COLOUR_IDS) {
      const entry = DEFAULT_PALETTE.light[id];
      expect(light).toContain(`--jp-colourful-tab-${id}: ${entry.inactive};`);
      expect(light).toContain(
        `--jp-colourful-tab-${id}-active: ${entry.active};`
      );
      const darkEntry = DEFAULT_PALETTE.dark[id];
      expect(dark).toContain(
        `--jp-colourful-tab-${id}: ${darkEntry.inactive};`
      );
      expect(dark).toContain(
        `--jp-colourful-tab-${id}-active: ${darkEntry.active};`
      );
    }
  });

  it('emits the coloured-side seam rules for any neighbouring tab in both themes', () => {
    // a coloured tab's border takes its own grey beside any neighbour: the
    // same colour, a different colour or an uncoloured tab. Between two tabs
    // the previous tab's border-right renders the seam, but both sides get
    // the grey so the outcome does not hinge on paint order. The current tab
    // is not excluded: a pair containing it keeps its seam (ACC-DIVIDE-58)
    const tab = '.lm-TabBar-tab.jp-colourful-tab-rose';
    for (const dark of [false, true]) {
      const prefix = themePrefix(dark);
      const grey = dividerGreyFor(css, 'rose', dark);
      expect(css).toContain(
        `${prefix}${tab}:has(+ .lm-TabBar-tab) { border-right-color: ${grey} !important; }`
      );
      expect(css).toContain(
        `\n${prefix}.lm-TabBar-tab + ${tab} { border-left-color: ${grey} !important; }`
      );
    }
  });

  it('does not exclude the current tab from any seam rule', () => {
    // a pair containing the current tab takes the grey, so the seam does not
    // stop at the current tab (ACC-DIVIDE-55). Four rules per colour and two
    // grouped rules per unordered pair, in both themes
    const pairs = (COLOUR_IDS.length * (COLOUR_IDS.length - 1)) / 2;
    const seams = css
      .split('\n')
      .filter(
        line =>
          line.includes('border-right-color') ||
          line.includes('border-left-color')
      );
    expect(seams).toHaveLength(2 * (COLOUR_IDS.length * 4 + pairs * 2));
    expect(seams.some(line => line.includes('lm-mod-current'))).toBe(false);
  });

  it('no seam rule refers to focus', () => {
    // keyboard focus keeps the theme's ::after focus colour; it must not
    // change the vertical seam
    const seams = css
      .split('\n')
      .filter(
        line =>
          line.includes('border-right-color') ||
          line.includes('border-left-color')
      );
    expect(seams.some(line => line.includes(':focus'))).toBe(false);
  });

  it('greys the seam beside an uncoloured tab on either side', () => {
    // an uncoloured neighbour takes the coloured tab's own grey on the border
    // that faces it, so the seam reads the same on both sides
    // (ACC-DIVIDE-58)
    const plain = '.lm-TabBar-tab:not([class*="jp-colourful-tab-"])';
    for (const id of COLOUR_IDS) {
      const tab = `.lm-TabBar-tab.jp-colourful-tab-${id}`;
      for (const dark of [false, true]) {
        const prefix = themePrefix(dark);
        const grey = dividerGreyFor(css, id, dark);
        expect(css).toContain(
          `${prefix}${plain}:has(+ ${tab}) { border-right-color: ${grey} !important; }`
        );
        expect(css).toContain(
          `\n${prefix}${tab} + ${plain} { border-left-color: ${grey} !important; }`
        );
      }
    }
  });

  it('emits a grouped seam rule for every colour pair in both themes', () => {
    // one tab's own grey need not meet the target against the other tab's
    // shade, so each unordered pair of different colours gets a pair grey
    // computed against all four shades, on both borders (ACC-DIVIDE-59)
    for (let i = 0; i < COLOUR_IDS.length; i++) {
      for (let j = i + 1; j < COLOUR_IDS.length; j++) {
        const a = COLOUR_IDS[i];
        const b = COLOUR_IDS[j];
        for (const dark of [false, true]) {
          const theme = dark ? 'dark' : 'light';
          const grey = mixedSeamGreyFor(css, a, b, dark, 'right');
          expect(mixedSeamGreyFor(css, a, b, dark, 'left')).toEqual(grey);
          for (const id of [a, b]) {
            const entry = DEFAULT_PALETTE[theme][id];
            for (const shade of [entry.inactive, entry.active]) {
              expect(contrastRatio(grey, shade)).toBeGreaterThanOrEqual(
                CONTRAST_TARGETS.low
              );
            }
          }
        }
      }
    }
  });

  it('greys the line under inactive tabs, keeping the keyboard-focus colour', () => {
    // only the coloured-tab underline rules: the uncoloured-tab rules carry
    // the same :not(.lm-mod-current):not(:focus-visible) suffix, and they are
    // counted by their own tests below
    const underlines = css
      .split('\n')
      .filter(line =>
        /^(?:\[data-jp-theme-light='false'\] )?\.lm-TabBar-tab\.jp-colourful-tab-[a-z]+:not\(\.lm-mod-current\):not\(:focus-visible\)::after \{/.test(
          line
        )
      );
    // one rule per colour per theme
    expect(underlines).toHaveLength(COLOUR_IDS.length * 2);
    for (const rule of underlines) {
      expect(rule).toContain(':not(:focus-visible)::after');
    }
    expect(underlineGreyFor(css, 'mint', true)).toEqual('#787878');
  });

  it('uses one grey per colour and theme for the seam and every line', () => {
    // the contract that makes the vertical seam and the horizontal line read
    // as one boundary: one dividerGrey value, computed against both shades of
    // the colour and the tab bar background, feeds the seam and both line
    // rules (ACC-DIVIDE-55, ACC-DIVIDE-56)
    for (const magnitude of Object.keys(
      CONTRAST_TARGETS
    ) as DividerContrast[]) {
      const variant = buildDynamicCss(DEFAULT_PALETTE, true, magnitude);
      for (const id of COLOUR_IDS) {
        for (const dark of [false, true]) {
          const seam = dividerGreyFor(variant, id, dark);
          expect(leftSeamGreyFor(variant, id, dark)).toEqual(seam);
          expect(underlineGreyFor(variant, id, dark)).toEqual(seam);
          expect(uncolouredLineGreyFor(variant, id, dark)).toEqual(seam);
        }
      }
    }
  });

  it('draws no line under the current tab, so it opens into the panel', () => {
    // the theme gives the current tab no ::after line and the injected rules
    // must not add one: the line under the neighbouring tabs ends at the
    // current tab's two vertical edge seams (ACC-DIVIDE-56)
    expect(css).not.toContain('lm-mod-current::after');
    expect(css).not.toContain("content: ''");
  });

  it('scopes the uncoloured line to the current tab colour or an uncoloured current tab', () => {
    // the line sits above the current panel's toolbar, painted in the current
    // colour's active shade, so arm (a) matches this colour only while its tab
    // is current; arm (b) matches an uncoloured current tab, where the toolbar
    // keeps the theme background. The current uncoloured tab is excluded in
    // the rule so it still opens into the panel, and a keyboard-focused tab
    // keeps the theme focus line (ACC-DIVIDE-57)
    for (const dark of [false, true]) {
      const prefix = themePrefix(dark);
      const target =
        '.lm-TabBar-tab:not([class*="jp-colourful-tab-"]):not(.lm-mod-current):not(:focus-visible)::after';
      const colourCurrentBar =
        '.lm-DockPanel-tabBar:has(.lm-TabBar-tab.jp-colourful-tab-rose.lm-mod-current)';
      const plainCurrentBar =
        '.lm-DockPanel-tabBar:has(.lm-TabBar-tab.lm-mod-current:not([class*="jp-colourful-tab-"])):has(.lm-TabBar-tab.jp-colourful-tab-rose)';
      const rule = ruleWith(css, `${prefix}${colourCurrentBar} ${target}, `);
      expect(rule).toContain(
        `${prefix}${colourCurrentBar} .lm-TabBar-addButton::after`
      );
      expect(rule).toContain(`${prefix}${plainCurrentBar} ${target}`);
      expect(rule).toContain(
        `${prefix}${plainCurrentBar} .lm-TabBar-addButton::after`
      );
      expect(uncolouredLineGreyFor(css, 'rose', dark)).toEqual(
        dividerGreyFor(css, 'rose', dark)
      );
    }
  });

  it('lets the last colour in menu order supply the grey when greys differ', () => {
    // arm (b) matches only while the bar holds the colour, so among several
    // held colours the last rule in COLOUR_IDS order supplies the grey; the
    // coloured-current arm matches exactly one colour, so emission order
    // cannot decide it. With the shipped palette at the default
    // low contrast all six greys coincide; dark medium and high split lemon by
    // one level, and a user palette can expose the difference (ACC-DIVIDE-57)
    const palette = mergePalette({
      light: { rose: { inactive: '#303030', active: '#282828' } }
    });
    const custom = buildDynamicCss(palette, true);
    const rose = uncolouredLineGreyFor(custom, 'rose', false);
    const lavender = uncolouredLineGreyFor(custom, 'lavender', false);
    expect(rose).toEqual('#000000');
    expect(lavender).not.toEqual(rose);
    const armB =
      '.lm-DockPanel-tabBar:has(.lm-TabBar-tab.lm-mod-current:not([class*="jp-colourful-tab-"]))';
    const lightRules = custom
      .split('\n')
      .filter(line => line.includes(armB) && !line.startsWith(DARK_SELECTOR));
    expect(lightRules).toHaveLength(COLOUR_IDS.length);
    expect(hexIn(lightRules[0])).toEqual(rose);
    expect(hexIn(lightRules[COLOUR_IDS.length - 1])).toEqual(lavender);
  });

  it('omits divider rules when dynamicDivider is off, keeping the variables', () => {
    const plain = buildDynamicCss(DEFAULT_PALETTE, false);
    expect(plain).not.toContain('border-right-color');
    expect(plain).not.toContain('border-left-color');
    expect(plain).not.toContain('border-bottom-color');
    expect(plain).not.toContain(':has(');
    expect(plain).not.toContain('lm-mod-current::after');
    expect(plain).not.toContain('lm-TabBar-addButton');
    expect(plain.match(/--jp-colourful-tab-/g)).toHaveLength(24);
  });

  it('greys the seam darker than the tab in light theme, brighter in dark', () => {
    for (const id of COLOUR_IDS) {
      const lightGrey = dividerGreyFor(css, id, false);
      const darkGrey = dividerGreyFor(css, id, true);
      expect(relativeLuminance(lightGrey)).toBeLessThan(
        relativeLuminance(DEFAULT_PALETTE.light[id].inactive)
      );
      expect(relativeLuminance(darkGrey)).toBeGreaterThan(
        relativeLuminance(DEFAULT_PALETTE.dark[id].inactive)
      );
    }
  });
});

describe('divider contrast magnitudes', () => {
  const magnitudes = Object.keys(CONTRAST_TARGETS) as DividerContrast[];

  /**
   * The tab bar backgrounds of the themes this extension runs on: Titanium,
   * Steel and JupyterLab in each theme. The grey must clear the target
   * against all of them, not only against the tab's own shades.
   */
  const TAB_BAR_BACKGROUNDS: { [K in 'light' | 'dark']: string[] } = {
    light: ['#eeeeee', '#aeb4bc', '#b0b0b0'],
    dark: ['#424242', '#404b54', '#3c3f41']
  };

  it('pins the target values - the deliberately subtle post-1.1.14 ladder', () => {
    // the magnitude tests below read CONTRAST_TARGETS themselves, so without
    // this pin a retuned value would pass the whole suite while shifting
    // every user's default visuals. The ladder was retuned one notch subtler
    // by user decision after live use: high carries the original 4.0
    expect(CONTRAST_TARGETS).toEqual({ low: 2.0, medium: 3.0, high: 4.0 });
  });

  it('defaults to low', () => {
    expect(buildDynamicCss(DEFAULT_PALETTE, true)).toEqual(
      buildDynamicCss(DEFAULT_PALETTE, true, 'low')
    );
  });

  it('meets each magnitude target against both shades in both themes', () => {
    // the one grey feeds the seam (which touches the two neighbours' shades)
    // and every line (inactive and active), so it must clear the target
    // against both shades of the colour
    for (const magnitude of magnitudes) {
      const css = buildDynamicCss(DEFAULT_PALETTE, true, magnitude);
      const target = CONTRAST_TARGETS[magnitude];
      for (const id of COLOUR_IDS) {
        for (const dark of [false, true]) {
          const grey = dividerGreyFor(css, id, dark);
          const entry = DEFAULT_PALETTE[dark ? 'dark' : 'light'][id];
          for (const shade of [entry.inactive, entry.active]) {
            expect(contrastRatio(grey, shade)).toBeGreaterThanOrEqual(target);
          }
        }
      }
    }
  });

  it('meets each target on both sides of every mixed seam', () => {
    // the pair grey feeds both borders of the seam, so it must clear the
    // target against all four shades of the pair at every magnitude and lie
    // toward the theme from each of them (ACC-DIVIDE-59)
    for (const magnitude of magnitudes) {
      const css = buildDynamicCss(DEFAULT_PALETTE, true, magnitude);
      const target = CONTRAST_TARGETS[magnitude];
      for (let i = 0; i < COLOUR_IDS.length; i++) {
        for (let j = i + 1; j < COLOUR_IDS.length; j++) {
          const a = COLOUR_IDS[i];
          const b = COLOUR_IDS[j];
          for (const dark of [false, true]) {
            const theme = dark ? 'dark' : 'light';
            const grey = mixedSeamGreyFor(css, a, b, dark, 'right');
            for (const id of [a, b]) {
              const entry = DEFAULT_PALETTE[theme][id];
              for (const shade of [entry.inactive, entry.active]) {
                expect(contrastRatio(grey, shade)).toBeGreaterThanOrEqual(
                  target
                );
                const toward = dark
                  ? relativeLuminance(grey) > relativeLuminance(shade)
                  : relativeLuminance(grey) < relativeLuminance(shade);
                expect(toward).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it('meets each target for the line under a tab against both shades, toward the theme', () => {
    // the line sits between the inactive tab and the strip below, which the
    // current panel's toolbar paints in the active shade
    for (const magnitude of magnitudes) {
      const css = buildDynamicCss(DEFAULT_PALETTE, true, magnitude);
      const target = CONTRAST_TARGETS[magnitude];
      for (const id of COLOUR_IDS) {
        for (const dark of [false, true]) {
          const grey = underlineGreyFor(css, id, dark);
          const entry = DEFAULT_PALETTE[dark ? 'dark' : 'light'][id];
          for (const shade of [entry.inactive, entry.active]) {
            expect(contrastRatio(grey, shade)).toBeGreaterThanOrEqual(target);
            const toward = dark
              ? relativeLuminance(grey) > relativeLuminance(shade)
              : relativeLuminance(grey) < relativeLuminance(shade);
            expect(toward).toBe(true);
          }
        }
      }
    }
  });

  it('meets each target for an uncoloured tab line against the tab bar background', () => {
    // the line under an uncoloured tab is drawn on the tab bar background, not
    // on a palette shade, so the one grey must clear the target against that
    // background in every theme too (ACC-DIVIDE-56)
    for (const magnitude of magnitudes) {
      const css = buildDynamicCss(DEFAULT_PALETTE, true, magnitude);
      const target = CONTRAST_TARGETS[magnitude];
      for (const id of COLOUR_IDS) {
        for (const dark of [false, true]) {
          const grey = uncolouredLineGreyFor(css, id, dark);
          for (const background of TAB_BAR_BACKGROUNDS[
            dark ? 'dark' : 'light'
          ]) {
            expect(contrastRatio(grey, background)).toBeGreaterThanOrEqual(
              target
            );
            const toward = dark
              ? relativeLuminance(grey) > relativeLuminance(background)
              : relativeLuminance(grey) < relativeLuminance(background);
            expect(toward).toBe(true);
          }
        }
      }
    }
  });

  it('steps the grey strictly further from the tabs as the magnitude rises', () => {
    // strict on every ADJACENT pair for every colour: an equal grey would
    // make a magnitude option a visible no-op in the settings UI. Iterating
    // pairs (not hardcoded indexes) keeps a future magnitude covered too
    for (const id of COLOUR_IDS) {
      const greys = magnitudes.map(magnitude => {
        const css = buildDynamicCss(DEFAULT_PALETTE, true, magnitude);
        return {
          light: relativeLuminance(dividerGreyFor(css, id, false)),
          dark: relativeLuminance(dividerGreyFor(css, id, true))
        };
      });
      for (let i = 1; i < greys.length; i++) {
        // light theme goes darker with magnitude, dark theme brighter
        expect(greys[i].light).toBeLessThan(greys[i - 1].light);
        expect(greys[i].dark).toBeGreaterThan(greys[i - 1].dark);
      }
    }
  });

  it('clamps to the direction extreme when a user palette makes high unreachable', () => {
    // documented degrade in BOTH directions: a bright dark-theme shade makes
    // 6:1 impossible brighter-ward (clamp #ffffff), a near-black light-theme
    // shade makes it impossible darker-ward (clamp #000000) - the divider
    // rides the clamp rather than silently dropping the rule
    const palette = mergePalette({
      light: { rose: { inactive: '#303030', active: '#282828' } },
      dark: { rose: { inactive: '#c8c8c8', active: '#d0d0d0' } }
    });
    const css = buildDynamicCss(palette, true, 'high');
    expect(dividerGreyFor(css, 'rose', false)).toEqual('#000000');
    expect(dividerGreyFor(css, 'rose', true)).toEqual('#ffffff');
  });

  it('asDividerContrast guards raw settings values', () => {
    expect(asDividerContrast('low')).toEqual('low');
    expect(asDividerContrast('medium')).toEqual('medium');
    expect(asDividerContrast('high')).toEqual('high');
    expect(asDividerContrast(undefined)).toEqual('low');
    expect(asDividerContrast('HIGH')).toEqual('low');
    expect(asDividerContrast(42)).toEqual('low');
    // membership is derived from CONTRAST_TARGETS - prototype-chain keys of
    // the object must not slip through the `in`-style check
    expect(asDividerContrast('toString')).toEqual('low');
  });
});

describe('mergePalette', () => {
  it('returns the defaults for undefined input', () => {
    expect(mergePalette(undefined)).toEqual(DEFAULT_PALETTE);
  });

  it('applies a partial valid override to exactly that field', () => {
    const merged = mergePalette({ light: { rose: { inactive: '#123456' } } });
    expect(merged.light.rose.inactive).toEqual('#123456');
    expect(merged.light.rose.active).toEqual(DEFAULT_PALETTE.light.rose.active);
    const untouched: IPalette = {
      light: { ...merged.light, rose: DEFAULT_PALETTE.light.rose },
      dark: merged.dark
    };
    expect(untouched).toEqual(DEFAULT_PALETTE);
  });

  it('rejects invalid values field-wise and ignores unknown colour keys', () => {
    const merged = mergePalette({
      light: {
        rose: { inactive: 'red', active: '#12345' },
        peach: { inactive: 42, active: null },
        crimson: { inactive: '#123456', active: '#123456' }
      }
    });
    expect(merged).toEqual(DEFAULT_PALETTE);
  });

  it('never throws on malformed input', () => {
    expect(mergePalette(null)).toEqual(DEFAULT_PALETTE);
    expect(mergePalette([])).toEqual(DEFAULT_PALETTE);
    expect(mergePalette('x')).toEqual(DEFAULT_PALETTE);
    expect(mergePalette(42)).toEqual(DEFAULT_PALETTE);
    expect(mergePalette({ light: 7, dark: [] })).toEqual(DEFAULT_PALETTE);
  });
});

describe('applyDynamicStyle', () => {
  it('upserts a single style element appended to head', () => {
    applyDynamicStyle(':root { --a: 1; }');
    const style = document.getElementById('jp-colourful-tab-dynamic-style');
    expect(style).not.toBeNull();
    expect(style?.parentElement).toBe(document.head);
    expect(style?.textContent).toEqual(':root { --a: 1; }');
    applyDynamicStyle(':root { --a: 2; }');
    expect(
      document.querySelectorAll('#jp-colourful-tab-dynamic-style')
    ).toHaveLength(1);
    expect(style?.textContent).toEqual(':root { --a: 2; }');
  });
});

// Anti-drift: the canonical palette lives in three places - the schema
// defaults, DEFAULT_PALETTE, and the style/base.css fallback variables -
// and the colour ids are enumerated a fourth time in the schema's own
// definitions (themePalette, additionalProperties: false). These tests pin
// all copies together.
describe('default palette copies', () => {
  const schema = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../schema/plugin.json'), 'utf8')
  );

  it('schema/plugin.json palette default equals DEFAULT_PALETTE', () => {
    expect(schema.properties.palette.default).toEqual(DEFAULT_PALETTE);
  });

  it('schema defaults compose cleanly under the registry validator', () => {
    // mirror the setting registry's composer (ajv with useDefaults, strict
    // off): composing even empty user settings fills in the schema defaults
    // and validates them against the schema's own definitions. A colour id
    // drifting in definitions.themePalette alone would fail here with an
    // additionalProperties error - the same failure that would otherwise
    // reject settingRegistry.load() and silently disable the whole feature.
    const composer = new Ajv({ useDefaults: true, strict: false });
    const validate = composer.compile(schema);
    const composite: Record<string, unknown> = {};
    expect(validate(composite)).toBe(true);
    expect(validate.errors).toBeNull();
    expect(composite.palette).toEqual(DEFAULT_PALETTE);
    expect(composite.dynamicDivider).toBe(true);
    expect(composite.dividerContrast).toEqual('low');
  });

  it('schema dividerContrast values and default match CONTRAST_TARGETS', () => {
    expect(
      schema.properties.dividerContrast.oneOf.map(
        (option: { const: string }) => option.const
      )
    ).toEqual(Object.keys(CONTRAST_TARGETS));
    expect(schema.properties.dividerContrast.default).toEqual('low');
    // the guard's junk fallback must be the same value as the schema default,
    // so malformed settings degrade to the product default, not a third value
    expect(asDividerContrast(undefined)).toEqual(
      schema.properties.dividerContrast.default
    );
  });

  it('schema dividerContrast description ratios match CONTRAST_TARGETS', () => {
    // the description states the ratios in prose ("low targets 3:1 ...") -
    // a retuned target with a stale description would be legacy fiction on
    // the settings UI, so each magnitude's number is pinned to the constant
    const description: string = schema.properties.dividerContrast.description;
    for (const [magnitude, target] of Object.entries(CONTRAST_TARGETS)) {
      // escape the dot so a future fractional target stays an exact match
      const ratio = String(target).replace('.', '\\.');
      expect(description).toMatch(new RegExp(`${magnitude}\\D*${ratio}:1`));
    }
  });

  it('tolerates unknown top-level user keys but rejects malformed palettes', () => {
    // the registry validates raw user data against this schema before
    // composing - a root additionalProperties: false would reject the whole
    // file (discarding a valid palette) over any stray key, e.g. one written
    // by a newer extension version before a downgrade
    const composer = new Ajv({ useDefaults: true, strict: false });
    const validate = composer.compile(schema);
    expect(
      validate({
        futureSetting: true,
        palette: { light: { rose: { inactive: '#123456' } } }
      })
    ).toBe(true);
    expect(
      validate({ palette: { light: { crimson: { inactive: '#123456' } } } })
    ).toBe(false);
  });

  it('style/base.css variables equal DEFAULT_PALETTE', () => {
    const baseCss = fs.readFileSync(
      path.resolve(__dirname, '../../style/base.css'),
      'utf8'
    );
    const sections = baseCss.split(DARK_SELECTOR);
    expect(sections).toHaveLength(2);
    const themes: Array<['light' | 'dark', string]> = [
      ['light', sections[0]],
      ['dark', sections[1]]
    ];
    for (const [theme, section] of themes) {
      const pattern =
        /--jp-colourful-tab-([a-z]+)(-active)?:\s*(#[0-9a-fA-F]{6})/g;
      const declarations: RegExpExecArray[] = [];
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(section)) !== null) {
        declarations.push(match);
      }
      expect(declarations).toHaveLength(12);
      for (const [, id, active, hex] of declarations) {
        const field = active ? 'active' : 'inactive';
        expect(`${theme}.${id}.${field}: ${hex.toLowerCase()}`).toEqual(
          `${theme}.${id}.${field}: ${DEFAULT_PALETTE[theme][id][field]}`
        );
      }
    }
  });
});
