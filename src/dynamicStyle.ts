// Dynamic style generation for the user-editable palette. Kept free of
// JupyterLab imports so it is directly executable under jest. style/base.css
// stays untouched as the no-settings fallback; the CSS built here redefines
// the same variables from an injected <style> appended to <head>, which wins
// the cascade at equal specificity.

import { COLOURS } from './colours';
import { dividerGrey } from './contrast';

/** Inactive and active hex shades of one colour in one theme. */
export interface IPaletteEntry {
  inactive: string;
  active: string;
}

/** Shades per colour id for a single theme. */
export type ThemePalette = { [colourId: string]: IPaletteEntry };

/** The full palette: shades for both themes. */
export interface IPalette {
  light: ThemePalette;
  dark: ThemePalette;
}

/** The tab bar background colour per theme. */
export interface IThemeBackgrounds {
  light: string;
  dark: string;
}

/**
 * The tab bar background per theme: the colour an uncoloured tab is painted
 * (--jp-layout-color2). The line under an uncoloured tab is drawn on that
 * colour, so the one divider grey must also clear the contrast target there.
 *
 * The values are the hardest cases of the themes the extension runs on:
 * #b0b0b0 is the darkest light tab bar (Titanium light); Steel light #aeb4bc
 * and JupyterLab Light #eeeeee are lighter. #404b54 is the lightest dark one
 * (Steel dark); JupyterLab Dark #424242 and Titanium dark #3c3f41 are darker.
 * A grey that meets the target against these bounds meets it in each theme.
 */
export const THEME_BACKGROUNDS: IThemeBackgrounds = {
  light: '#b0b0b0',
  dark: '#404b54'
};

/**
 * Colour ids in menu order; the CSS class per colour is jp-colourful-tab-<id>.
 * Derived from COLOURS (the source of the classes actually applied to tabs)
 * so a colour added or renamed there cannot drift out of the dynamic CSS.
 */
const COLOUR_IDS = COLOURS.map(c => c.id);

/** A user-supplied colour is accepted only as a 6-digit hex string. */
const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** Divider contrast magnitude selectable in settings. */
export type DividerContrast = 'low' | 'medium' | 'high';

/**
 * Target contrast ratio per magnitude. Retuned one notch subtler after live
 * use (the 1.1.14 ladder read too strong): high is the original 4.0:1
 * strength, medium the WCAG non-text minimum, and low a deliberate hairline
 * BELOW that floor - the divider is an aesthetic aid, not text, so subtlety
 * on explicit user choice outranks the guideline. Must stay identical to the
 * dividerContrast enum in schema/plugin.json - the anti-drift test pins the
 * two together.
 */
export const CONTRAST_TARGETS: { [K in DividerContrast]: number } = {
  low: 2.0,
  medium: 3.0,
  high: 4.0
};

/**
 * The value if it is a known contrast magnitude, otherwise 'low'. Guards
 * the raw settings value the same way mergePalette guards the palette.
 * Membership is derived from CONTRAST_TARGETS so a new magnitude added there
 * is accepted without touching this guard.
 *
 * @param value - the raw dividerContrast value from the setting registry
 */
export function asDividerContrast(value: unknown): DividerContrast {
  return typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(CONTRAST_TARGETS, value)
    ? (value as DividerContrast)
    : 'low';
}

/** The id of the injected <style> element. */
const STYLE_ID = 'jp-colourful-tab-dynamic-style';

/**
 * The canonical palette. Must stay identical to the variable values in
 * style/base.css and the settings schema defaults - the anti-drift test in
 * src/__tests__/dynamicStyle.spec.ts pins all three copies together.
 */
export const DEFAULT_PALETTE: IPalette = {
  light: {
    rose: { inactive: '#e8bbc6', active: '#e39fb1' },
    peach: { inactive: '#ddc2a7', active: '#d2ab82' },
    lemon: { inactive: '#ccc8a6', active: '#bab56d' },
    mint: { inactive: '#b3cdb1', active: '#87c086' },
    sky: { inactive: '#a5cce5', active: '#77bae0' },
    lavender: { inactive: '#cfc1e1', active: '#bfa9da' }
  },
  dark: {
    rose: { inactive: '#4e3138', active: '#3a2328' },
    peach: { inactive: '#4e4032', active: '#3a3126' },
    lemon: { inactive: '#4e4b32', active: '#3a3825' },
    mint: { inactive: '#324e37', active: '#253b2a' },
    sky: { inactive: '#28394d', active: '#1d2a38' },
    lavender: { inactive: '#40324e', active: '#30253a' }
  }
};

/** The value as a plain object, or null if it is not one. */
function asRecord(value: unknown): { [key: string]: unknown } | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as { [key: string]: unknown })
    : null;
}

/** The value if it is a valid hex colour string, otherwise the fallback. */
function hexOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_PATTERN.test(value)
    ? value
    : fallback;
}

/**
 * Deep-merge user settings data over DEFAULT_PALETTE, field by field.
 *
 * A user value replaces the default only when it is a 6-digit hex string;
 * anything else (missing, malformed, wrong type) leaves that field's default
 * in place. Unknown colour keys are ignored. Never throws, whatever shape the
 * settings hand over.
 *
 * @param user - the raw palette value from the setting registry
 */
export function mergePalette(user: unknown): IPalette {
  const userPalette = asRecord(user);
  const merged: IPalette = { light: {}, dark: {} };
  for (const theme of ['light', 'dark'] as const) {
    const userTheme = asRecord(userPalette ? userPalette[theme] : null);
    for (const id of COLOUR_IDS) {
      const fallback = DEFAULT_PALETTE[theme][id];
      const entry = asRecord(userTheme ? userTheme[id] : null);
      merged[theme][id] = {
        inactive: hexOr(entry ? entry.inactive : null, fallback.inactive),
        active: hexOr(entry ? entry.active : null, fallback.active)
      };
    }
  }
  return merged;
}

/** The 12 variable declarations for one theme's palette. */
function variableBlock(selector: string, palette: ThemePalette): string {
  const lines = [`${selector} {`];
  for (const id of COLOUR_IDS) {
    lines.push(`  --jp-colourful-tab-${id}: ${palette[id].inactive};`);
    lines.push(`  --jp-colourful-tab-${id}-active: ${palette[id].active};`);
  }
  lines.push('}');
  return lines.join('\n');
}

/**
 * The four seam rules for one colour: its own grey on every border that faces
 * a neighbouring tab.
 *
 * Each tab carries a 1px border on both sides and consecutive tabs overlap by
 * 1px, so the earlier tab's border-right and the later tab's border-left paint
 * the same column. Both sides get the grey so the visible column does not
 * depend on which border paints last. The first two rules cover the coloured
 * tab on either side of any neighbour; the last two cover an uncoloured
 * neighbour on either side of the coloured tab. A pair of two different
 * colours takes its own pair grey from mixedSeamRules, which wins by
 * specificity; a same-colour pair keeps this colour's grey. The current tab is
 * not excluded: a pair containing it keeps its seam. Only the colour is
 * overridden; the theme keeps the border width and style.
 */
function dividerRules(id: string, grey: string, prefix: string): string {
  const tab = `.lm-TabBar-tab.jp-colourful-tab-${id}`;
  const plain = '.lm-TabBar-tab:not([class*="jp-colourful-tab-"])';
  return [
    `${prefix}${tab}:has(+ .lm-TabBar-tab) { border-right-color: ${grey} !important; }`,
    `${prefix}.lm-TabBar-tab + ${tab} { border-left-color: ${grey} !important; }`,
    `${prefix}${plain}:has(+ ${tab}) { border-right-color: ${grey} !important; }`,
    `${prefix}${tab} + ${plain} { border-left-color: ${grey} !important; }`
  ].join('\n');
}

/**
 * The two grouped seam rules for one unordered pair of different colours.
 *
 * One colour's own grey need not meet the target against the other tab's
 * shade, so the pair grey is computed against all four shades of the pair and
 * the theme background. Each rule groups both orders of the pair: the
 * border-right of either tab before the other, and the border-left of either
 * tab after the other. The four class selectors outrank the three of
 * dividerRules, so the pair grey wins over either colour's own grey, and each
 * pair is emitted once for both orders.
 */
function mixedSeamRules(
  a: string,
  b: string,
  grey: string,
  prefix: string
): string {
  const tabA = `.lm-TabBar-tab.jp-colourful-tab-${a}`;
  const tabB = `.lm-TabBar-tab.jp-colourful-tab-${b}`;
  return [
    `${prefix}${tabA}:has(+ ${tabB}), ${prefix}${tabB}:has(+ ${tabA}) { border-right-color: ${grey} !important; }`,
    `${prefix}${tabA} + ${tabB}, ${prefix}${tabB} + ${tabA} { border-left-color: ${grey} !important; }`
  ].join('\n');
}

/**
 * The rule for the 1px line under one colour's inactive tabs.
 *
 * The theme draws that line as the ::after bottom border of every inactive
 * tab. It separates the tab's inactive shade from the strip below, which the
 * current panel's toolbar paints in the active shade, so the grey is computed
 * against both. :not(:focus-visible) keeps the theme's keyboard-focus colour.
 * :not(.lm-mod-current) is the active-tab cue: the current tab has no line, so
 * it opens into the panel and the line ends at its two vertical edge seams.
 */
function underlineRule(id: string, grey: string, prefix: string): string {
  return `${prefix}.lm-TabBar-tab.jp-colourful-tab-${id}:not(.lm-mod-current):not(:focus-visible)::after { border-bottom-color: ${grey} !important; }`;
}

/**
 * The rule that extends a colour's line under the uncoloured tabs and the add
 * button, scoped to the colour of the current tab.
 *
 * The theme gives those elements its own line, which is invisible against an
 * uncoloured tab painted in the same colour (1.00:1 for README.md in the dark
 * theme), so a colour's grey replaces it. The line sits above the strip below,
 * which the current panel's toolbar paints in the current colour's active
 * shade, so only the current colour's grey was computed against the surface it
 * touches. Arm (a) matches a bar whose current tab is this colour; arm (b)
 * matches a bar whose current tab is uncoloured (DEF-DIVIDE-32) and that holds
 * this colour, where the toolbar keeps the theme background and every grey is
 * safe because that background is one of its dividerGrey inputs. A bar with no
 * coloured tab keeps the theme line; a single-colour bar takes that colour's
 * grey; among several held colours the last rule in COLOUR_IDS order supplies
 * the grey, and with the shipped palette at the default low contrast all six
 * greys coincide, while dark medium and high split lemon by one level.
 * :not(.lm-mod-current) keeps the current uncoloured tab open into the panel,
 * and :not(:focus-visible) keeps the theme's keyboard-focus colour.
 */
function uncolouredLineRule(id: string, grey: string, prefix: string): string {
  const target =
    '.lm-TabBar-tab:not([class*="jp-colourful-tab-"]):not(.lm-mod-current):not(:focus-visible)::after';
  const colourCurrent = `${prefix}.lm-DockPanel-tabBar:has(.lm-TabBar-tab.jp-colourful-tab-${id}.lm-mod-current)`;
  const plainCurrent = `${prefix}.lm-DockPanel-tabBar:has(.lm-TabBar-tab.lm-mod-current:not([class*="jp-colourful-tab-"])):has(.lm-TabBar-tab.jp-colourful-tab-${id})`;
  return `${colourCurrent} ${target}, ${colourCurrent} .lm-TabBar-addButton::after, ${plainCurrent} ${target}, ${plainCurrent} .lm-TabBar-addButton::after { border-bottom-color: ${grey} !important; }`;
}

/**
 * The CSS for the injected style element: variable redefinitions for both
 * themes and, when enabled, the divider rules.
 *
 * One grey per colour and theme is computed from the palette at runtime (never
 * hardcoded) so user palette edits keep their contrast: darker than the tab
 * colour in the light theme, brighter in the dark theme, targeting the
 * configured ratio (CONTRAST_TARGETS[contrast]) against BOTH the inactive and
 * the active shade AND the tab bar background an uncoloured tab is painted.
 * The seam touches either shade and the line under the tabs touches the
 * active shade below. The line under an uncoloured tab touches the current
 * panel's active toolbar shade when the current tab is coloured, and the
 * theme background when the current tab is uncoloured; the uncoloured line
 * rule is scoped to those two cases so the grey it applies was computed
 * against the surface below. One value keeps the seam and the line identical
 * (ACC-DIVIDE-55) and visible under an uncoloured tab (ACC-DIVIDE-56).
 * A seam between two different colours takes its own pair grey, computed
 * against all four shades of the pair and the theme background, because one
 * tab's own grey need not clear the target against the other tab's shade
 * (ACC-DIVIDE-58, ACC-DIVIDE-59).
 *
 * @param palette - the merged palette to emit
 * @param dynamicDivider - whether to emit the divider rules
 * @param contrast - divider contrast magnitude; default 'low' (2.0:1)
 * @param backgrounds - tab bar background per theme; default THEME_BACKGROUNDS
 */
export function buildDynamicCss(
  palette: IPalette,
  dynamicDivider: boolean,
  contrast: DividerContrast = 'low',
  backgrounds: IThemeBackgrounds = THEME_BACKGROUNDS
): string {
  const darkSelector = "[data-jp-theme-light='false']";
  const target = CONTRAST_TARGETS[contrast];
  const blocks = [
    variableBlock(':root', palette.light),
    variableBlock(darkSelector, palette.dark)
  ];
  if (dynamicDivider) {
    for (const id of COLOUR_IDS) {
      const light = palette.light[id];
      const dark = palette.dark[id];
      const lightGrey = dividerGrey(
        [light.inactive, light.active, backgrounds.light],
        'darker',
        target
      );
      const darkGrey = dividerGrey(
        [dark.inactive, dark.active, backgrounds.dark],
        'brighter',
        target
      );
      blocks.push(
        dividerRules(id, lightGrey, ''),
        dividerRules(id, darkGrey, `${darkSelector} `),
        underlineRule(id, lightGrey, ''),
        underlineRule(id, darkGrey, `${darkSelector} `),
        uncolouredLineRule(id, lightGrey, ''),
        uncolouredLineRule(id, darkGrey, `${darkSelector} `)
      );
    }
    for (let i = 0; i < COLOUR_IDS.length; i++) {
      for (let j = i + 1; j < COLOUR_IDS.length; j++) {
        const a = COLOUR_IDS[i];
        const b = COLOUR_IDS[j];
        const lightGrey = dividerGrey(
          [
            palette.light[a].inactive,
            palette.light[a].active,
            palette.light[b].inactive,
            palette.light[b].active,
            backgrounds.light
          ],
          'darker',
          target
        );
        const darkGrey = dividerGrey(
          [
            palette.dark[a].inactive,
            palette.dark[a].active,
            palette.dark[b].inactive,
            palette.dark[b].active,
            backgrounds.dark
          ],
          'brighter',
          target
        );
        blocks.push(
          mixedSeamRules(a, b, lightGrey, ''),
          mixedSeamRules(a, b, darkGrey, `${darkSelector} `)
        );
      }
    }
  }
  return blocks.join('\n') + '\n';
}

/**
 * Upsert the injected <style id="jp-colourful-tab-dynamic-style"> element in
 * <head> and set its content. No-op outside a browser (node-env jest).
 *
 * @param css - the stylesheet content, as built by buildDynamicCss
 */
export function applyDynamicStyle(css: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = css;
}
