// Developed by Codaki - https://codaki.com

/**
 * codaki-ui-check: the cheap gate of the Codaki UI standard, run during verify-work on the developer's machine.
 *
 *   1. Every pair of the token contract (a surface and the text drawn on it) reaches WCAG AA, 4.5:1.
 *   2. The source tree renders the Powered by Codaki signature (directly, or through SignInLayout).
 *
 * Usage: node scripts/codaki-ui-check.ts [--css <file>]... [--src <dir>]
 * The CSS file defaults to `tailwind.css` from components.json, else src/index.css; the source dir to src.
 * Node 22.18+ runs this file as is (type stripping), so there is no build step and no dependency.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const AA_CONTRAST = 4.5;

interface ContractPair {
  readonly surface: string;
  readonly text: string;
  /** A required pair fails when a token is missing; an optional one is skipped when its surface is absent. */
  readonly required: boolean;
}

const CONTRACT_PAIRS: readonly ContractPair[] = [
  { surface: 'background', text: 'foreground', required: true },
  { surface: 'card', text: 'card-foreground', required: false },
  { surface: 'popover', text: 'popover-foreground', required: false },
  { surface: 'primary', text: 'primary-foreground', required: true },
  { surface: 'secondary', text: 'secondary-foreground', required: false },
  { surface: 'muted', text: 'muted-foreground', required: false },
  { surface: 'accent', text: 'accent-foreground', required: false },
  { surface: 'success', text: 'success-foreground', required: true },
  { surface: 'warning', text: 'warning-foreground', required: true },
  { surface: 'info', text: 'info-foreground', required: true },
];

/** Components that may render the signature; the files defining them do not count as usage. */
const SIGNATURE_USAGE = /<(PoweredByCodaki|SignInLayout)[\s/>]/;
const SIGNATURE_DEFINITION = /export function (PoweredByCodaki|SignInLayout)\b/;

type Rgb = readonly [number, number, number];
type TokenMap = Map<string, string>;

interface CliOptions {
  readonly cssFiles: readonly string[];
  readonly srcDir: string;
}

function parseArgs(argv: readonly string[]): CliOptions {
  const cssFiles: string[] = [];
  let srcDir = 'src';
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if ((flag === '--css' || flag === '--src') && value === undefined) {
      throw new Error(`${flag} needs a value`);
    }
    if (flag === '--css' && value !== undefined) {
      cssFiles.push(value);
      index += 1;
    } else if (flag === '--src' && value !== undefined) {
      srcDir = value;
      index += 1;
    }
  }
  return { cssFiles: cssFiles.length > 0 ? cssFiles : [defaultCssFile()], srcDir };
}

function defaultCssFile(): string {
  if (existsSync('components.json')) {
    const config: unknown = JSON.parse(readFileSync('components.json', 'utf8'));
    if (typeof config === 'object' && config !== null && 'tailwind' in config) {
      const tailwind: unknown = config.tailwind;
      if (typeof tailwind === 'object' && tailwind !== null && 'css' in tailwind && typeof tailwind.css === 'string') {
        return tailwind.css;
      }
    }
  }
  return join('src', 'index.css');
}

/** The declarations of every `selector { … }` block whose selector matches, in source order. */
function blockDeclarations(css: string, selector: RegExp): Array<[string, string]> {
  const declarations: Array<[string, string]> = [];
  for (const match of css.matchAll(selector)) {
    const open = match.index + match[0].length;
    let depth = 1;
    let close = open;
    while (close < css.length && depth > 0) {
      if (css[close] === '{') depth += 1;
      if (css[close] === '}') depth -= 1;
      close += 1;
    }
    for (const declaration of css.slice(open, close - 1).matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
      const name = declaration[1];
      const value = declaration[2];
      if (name !== undefined && value !== undefined) {
        declarations.push([name.replace(/^color-/, ''), value.trim()]);
      }
    }
  }
  return declarations;
}

function readTokens(cssFiles: readonly string[]): { light: TokenMap; dark: TokenMap | null } {
  const css = cssFiles.map((file) => readFileSync(file, 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const light: TokenMap = new Map([
    ...blockDeclarations(css, /@theme(?:\s+inline)?\s*\{/g),
    ...blockDeclarations(css, /:root\s*\{/g),
  ]);
  const darkDeclarations = blockDeclarations(css, /\.dark\s*\{/g);
  const dark = darkDeclarations.length > 0 ? new Map([...light, ...darkDeclarations]) : null;
  return { light, dark };
}

/** Follows `var(--x)` references; `--color-x` and `--x` name the same token. */
function resolveToken(tokens: TokenMap, name: string, depth = 0): string | undefined {
  const value = tokens.get(name);
  if (value === undefined || depth > 8) return value;
  const reference = /^var\(--([\w-]+)\)$/.exec(value);
  const target = reference?.[1]?.replace(/^color-/, '');
  if (target === undefined || target === name) return value;
  return resolveToken(tokens, target, depth + 1);
}

function parseNumbers(body: string): number[] {
  return body
    .replace(/\/.*$/, '')
    .split(/[\s,]+/)
    .filter((part) => part.length > 0)
    .map((part) => Number.parseFloat(part));
}

function hasTransparency(body: string): boolean {
  const alpha = /\/\s*([\d.]+)(%?)/.exec(body);
  if (alpha?.[1] === undefined) return false;
  const amount = Number.parseFloat(alpha[1]) / (alpha[2] === '%' ? 100 : 1);
  return amount < 1;
}

function hslToRgb(hue: number, saturation: number, lightness: number): Rgb {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const channel = (offset: number): number => {
    const k = (offset + hue / 30) % 12;
    return l - (chroma / 2) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

function oklchToRgb(lightness: number, chroma: number, hue: number): Rgb {
  const radians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(radians);
  const b = chroma * Math.sin(radians);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const [red = 0, green = 0, blue = 0] = linear.map((value) => {
    const clamped = Math.min(1, Math.max(0, value));
    return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
  });
  return [red, green, blue];
}

/** An sRGB colour in 0..1, `null` for a format this check does not read, `'translucent'` for alpha < 1. */
function parseColor(value: string): Rgb | null | 'translucent' {
  const color = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(color)?.[1];
  if (hex !== undefined) {
    if (hex.length === 8 && hex.slice(6) !== 'ff') return 'translucent';
    const full = hex.length === 3 ? hex.replace(/./g, (digit) => digit + digit) : hex.slice(0, 6);
    const channel = (start: number): number => Number.parseInt(full.slice(start, start + 2), 16) / 255;
    return [channel(0), channel(2), channel(4)];
  }
  const functional = /^(rgb|rgba|hsl|hsla|oklch)\((.*)\)$/.exec(color);
  const kind = functional?.[1];
  const body = functional?.[2];
  if (kind === undefined || body === undefined) return null;
  if (hasTransparency(body)) return 'translucent';
  const [first = Number.NaN, second = Number.NaN, third = Number.NaN] = parseNumbers(body.replace(/deg/g, ''));
  if ([first, second, third].some(Number.isNaN)) return null;
  if (kind === 'oklch') {
    const lightness = body.trim().split(/\s+/)[0]?.endsWith('%') ? first / 100 : first;
    return oklchToRgb(lightness, second, third);
  }
  if (kind === 'hsl' || kind === 'hsla') return hslToRgb(first, second, third);
  const scale = body.includes('%') ? 100 : 255;
  return [first / scale, second / scale, third / scale];
}

function luminance([red, green, blue]: Rgb): number {
  const linear = (channel: number): number =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrast(first: Rgb, second: Rgb): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
}

/** Checks one theme; returns the failure lines and prints every result. */
function checkTheme(label: string, tokens: TokenMap): string[] {
  const failures: string[] = [];
  for (const pair of CONTRACT_PAIRS) {
    const hasSurface = tokens.has(pair.surface);
    if (!hasSurface && !pair.required) continue;
    // A surface without its own text token is read with the page's text colour, which is what Tailwind inherits.
    const textName = tokens.has(pair.text) ? pair.text : 'foreground';
    const surfaceValue = resolveToken(tokens, pair.surface);
    const textValue = resolveToken(tokens, textName);
    const title = `${label} ${pair.surface} / ${textName}`;
    if (surfaceValue === undefined || textValue === undefined || (pair.required && !tokens.has(pair.text))) {
      failures.push(`${label} ${pair.surface} / ${pair.text}: missing token (install @codaki/codaki-theme or define it)`);
      continue;
    }
    const surface = parseColor(surfaceValue);
    const text = parseColor(textValue);
    if (surface === 'translucent' || text === 'translucent' || surface === null || text === null) {
      console.log(`skip ${title}: cannot measure "${surfaceValue}" / "${textValue}"`);
      continue;
    }
    const ratio = contrast(surface, text);
    const line = `${title} ${ratio.toFixed(2)}:1`;
    if (ratio < AA_CONTRAST) {
      failures.push(`${line} is under ${AA_CONTRAST.toFixed(1)}:1`);
    } else {
      console.log(`ok   ${line}`);
    }
  }
  return failures;
}

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) {
      files.push(...sourceFiles(path));
    } else if (entry.isFile() && /\.(tsx|jsx)$/.test(entry.name)) {
      files.push(path);
    }
  }
  return files;
}

function signatureUsages(srcDir: string): string[] {
  return sourceFiles(srcDir).filter((file) => {
    const source = readFileSync(file, 'utf8');
    return SIGNATURE_USAGE.test(source) && !SIGNATURE_DEFINITION.test(source);
  });
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const { light, dark } = readTokens(options.cssFiles);
  const failures = checkTheme('light', light);
  if (dark !== null) failures.push(...checkTheme('dark ', dark));

  const usages = signatureUsages(options.srcDir);
  if (usages.length === 0) {
    failures.push(`no screen under ${options.srcDir} renders <PoweredByCodaki> or <SignInLayout>`);
  } else {
    console.log(`ok   signature rendered in: ${usages.join(', ')}`);
  }

  if (failures.length > 0) {
    for (const failure of failures) console.error(`FAIL ${failure}`);
    process.exitCode = 1;
    return;
  }
  console.log('codaki-ui-check passed');
}

main();
