// Readable setting values: dropdown choices, display text and the format preview.
// Pure logic. The same file is in src/CodeApp/src/values.ts and src/GenPages/shared/values.ts: keep them identical.
import type { SettingDefinition } from './settings';

/** Value lists from the Custom API jhrb_GetSettingCatalogs. */
export interface Catalogs {
  timezones: { code: number; name: string; bias: number }[];
  locales: { lcid: number; name: string; code: string }[];
  languages: number[];
  currencies: { id: string; name: string; iso: string; symbol: string }[];
  dashboards: { id: string; name: string; interactive: boolean }[];
  solutions: { id: string; name: string; uniqueName: string }[];
}

/** One dropdown entry. `value` is the stored value as text (GUIDs lower case). */
export interface Choice { value: string; label: string; hint?: string }

const CATALOG_EDITORS = ['timezone', 'locale', 'language', 'currency', 'dashboard', 'solution'];

/** True when the setting's choices come from jhrb_GetSettingCatalogs. */
export function needsCatalogs(def: SettingDefinition): boolean {
  return !!def.editor && CATALOG_EDITORS.indexOf(def.editor) >= 0;
}

const HALF_HOURS: Choice[] = Array.from({ length: 48 }, (_, i) => {
  const t = `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
  return { value: t, label: t };
});

function localeName(cat: Catalogs, lcid: number): string {
  return cat.locales.find((l) => l.lcid === lcid)?.name ?? `Language ${lcid}`;
}

/**
 * Time zones west to east by the offset in their name, "(GMT+01:00) ...", then by name. That offset can differ from `bias`
 * (standard time), so sorting by bias alone puts some zones among their neighbours' offset.
 */
function byOffset(zones: Catalogs['timezones']): Catalogs['timezones'] {
  const offset = (t: { name: string; bias: number }) => {
    const m = /^\((?:GMT|UTC)(?:([+-])(\d{2}):(\d{2}))?\)/.exec(t.name);
    return !m ? -t.bias : m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  };
  return zones.slice().sort((a, b) => offset(a) - offset(b) || a.name.localeCompare(b.name));
}

/**
 * Dropdown entries for a setting, or undefined when it is edited as free input (or its catalogue has not loaded yet).
 * Freeform settings (def.freeform) take other values too.
 */
export function choicesFor(def: SettingDefinition, cat?: Catalogs): Choice[] | undefined {
  if (def.options) return def.options.map((o) => ({ value: String(o.value), label: o.label }));
  switch (def.editor) {
    case 'time': return HALF_HOURS;
    case 'timezone': return cat && byOffset(cat.timezones).map((t) => ({ value: String(t.code), label: t.name }));
    case 'locale': return cat?.locales.map((l) => ({ value: String(l.lcid), label: l.name, hint: `${l.code} · ${l.lcid}` }));
    case 'language': return cat && [{ value: '0', label: 'Not set (base language)' }].concat(cat.languages.map((l) => ({ value: String(l), label: localeName(cat, l) })));
    case 'currency': return cat?.currencies.map((c) => ({ value: c.id.toLowerCase(), label: `${c.name} (${c.iso}, ${c.symbol})` }));
    case 'dashboard': return cat?.dashboards.map((d) => ({ value: d.id.toLowerCase(), label: d.name, hint: d.interactive ? 'Interactive' : undefined }));
    case 'solution': return cat?.solutions.map((s) => ({ value: s.id.toLowerCase(), label: s.name, hint: s.uniqueName }));
    default: return undefined;
  }
}

/** Stored value -> dropdown key. */
export function choiceKey(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  return /^[0-9a-f]{8}-/i.test(s) ? s.toLowerCase() : s;
}

/** Dropdown key -> stored value. */
export function fromChoiceKey(def: SettingDefinition, key: string): unknown {
  if (key === '') return null;
  return def.kind === 'Integer' || def.kind === 'Choice' ? Number(key) : key;
}

const UNIT_MS: Record<string, number> = { min: 60000, h: 3600000 };

/** Duration settings are stored in milliseconds and edited in def.unit. */
export function toUnit(def: SettingDefinition, ms: unknown): number | null {
  if (ms === null || ms === undefined || ms === '') return null;
  return Number(ms) / (UNIT_MS[def.unit ?? 'min'] ?? 60000);
}

export function fromUnit(def: SettingDefinition, n: number | null): number | null {
  return n === null || isNaN(n) ? null : Math.round(n * (UNIT_MS[def.unit ?? 'min'] ?? 60000));
}

const SPACES: Record<string, string> = { ' ': 'Space', ' ': 'Non-breaking space' };

/** Display text for a stored value. Empty for no value; never a bare code when its meaning is known. */
export function formatValue(def: SettingDefinition, value: unknown, cat?: Catalogs): string {
  if (value === null || value === undefined || value === '') return '';
  if (def.kind === 'Boolean') return value === true || String(value).toLowerCase() === 'true' ? 'Yes' : 'No';
  if (def.editor === 'duration') {
    const n = toUnit(def, value);
    return n === null ? '' : `${Math.round(n * 100) / 100} ${def.unit ?? 'min'}`;
  }
  const choices = choicesFor(def, cat);
  if (choices) {
    const hit = choices.find((c) => c.value === choiceKey(value));
    if (hit) return hit.label;
    if (def.kind === 'String') return SPACES[String(value)] ?? String(value);
    return `Unknown (${String(value)})`;
  }
  return SPACES[String(value)] ?? String(value);
}

/** Values the plugins write as invariant text (jhrb_ResolveEffectiveSettings, the activity log): "True", "105", a GUID, "(empty)". */
export function parseInvariant(def: SettingDefinition, s: string | undefined | null): unknown {
  if (s === undefined || s === null || s === '' || s === '(empty)') return null;
  if (def.kind === 'Boolean') return s.toLowerCase() === 'true';
  if (def.kind === 'Integer' || def.kind === 'Choice') {
    const n = Number(s);
    return isNaN(n) ? s : n;
  }
  return s;
}

/** Display text for a value the plugins wrote as invariant text. */
export function formatInvariant(def: SettingDefinition | undefined, s: string | undefined | null, cat?: Catalogs): string {
  if (!def) return s ?? '';
  return formatValue(def, parseInvariant(def, s), cat) || (s === '(empty)' ? '(empty)' : s ?? '');
}

/** One activity log change as text: "old → applied", or "attempted reverted to applied" for a revert. */
export function logChangeText(def: SettingDefinition | undefined, reverted: boolean, entry: { oldValue?: string; attempted?: string; applied?: string }, cat?: Catalogs): string {
  const t = (s: string | undefined) => formatInvariant(def, s, cat) || '(empty)';
  return reverted ? `${t(entry.attempted)} reverted to ${t(entry.applied)}` : `${t(entry.oldValue)} → ${t(entry.applied)}`;
}

// ---- Format preview -------------------------------------------------------------------------------------------------

/** Sample output of the format settings: what a user with these values sees. */
export interface FormatSamples { date: string; time: string; number: string; negativeNumber: string; currency: string; negativeCurrency: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Renders a .NET custom date/time pattern ("M/d/yyyy", "h:mm tt"). "/" and ":" are the separators. */
export function renderPattern(pattern: string, d: Date, sep: { date: string; time: string; am: string; pm: string }): string {
  const h = d.getHours();
  return pattern.replace(/'[^']*'|"[^"]*"|\\.|dddd|ddd|dd|d|MMMM|MMM|MM|M|yyyy|yyy|yy|y|HH|H|hh|h|mm|m|ss|s|tt|t|\/|:/g, (t) => {
    switch (t) {
      case 'dddd': return DAYS[d.getDay()];
      case 'ddd': return DAYS[d.getDay()].slice(0, 3);
      case 'dd': return pad(d.getDate());
      case 'd': return String(d.getDate());
      case 'MMMM': return MONTHS[d.getMonth()];
      case 'MMM': return MONTHS[d.getMonth()].slice(0, 3);
      case 'MM': return pad(d.getMonth() + 1);
      case 'M': return String(d.getMonth() + 1);
      case 'yyyy': case 'yyy': return String(d.getFullYear());
      case 'yy': return pad(d.getFullYear() % 100);
      case 'y': return String(d.getFullYear() % 100);
      case 'HH': return pad(h);
      case 'H': return String(h);
      case 'hh': return pad(h % 12 || 12);
      case 'h': return String(h % 12 || 12);
      case 'mm': return pad(d.getMinutes());
      case 'm': return String(d.getMinutes());
      case 'ss': return pad(d.getSeconds());
      case 's': return String(d.getSeconds());
      case 'tt': return h < 12 ? sep.am : sep.pm;
      case 't': return (h < 12 ? sep.am : sep.pm).slice(0, 1);
      case '/': return sep.date;
      case ':': return sep.time;
      default: return t.charAt(0) === '\\' ? t.slice(1) : t.slice(1, -1);
    }
  });
}

/** Groups integer digits like .NET NumberGroupSizes: "3" -> 123,456,789; "3;2" -> 12,34,56,789; "3;0" -> 123456,789; "0" -> none. */
export function groupDigits(digits: string, groupFormat: string, separator: string): string {
  const sizes = groupFormat.split(';').map((s) => parseInt(s, 10)).filter((n) => !isNaN(n));
  if (!sizes.length || sizes[0] === 0) return digits;
  const parts: string[] = [];
  let rest = digits;
  let i = 0;
  while (rest.length) {
    const size = sizes[Math.min(i, sizes.length - 1)];
    if (size === 0 || rest.length <= size) { parts.unshift(rest); break; }
    parts.unshift(rest.slice(-size));
    rest = rest.slice(0, -size);
    i++;
  }
  return parts.join(separator);
}

const NEGATIVE_NUMBER = ['(n)', '-n', '- n', 'n-', 'n -'];
const POSITIVE_CURRENCY = ['$n', 'n$', '$ n', 'n $'];
const NEGATIVE_CURRENCY = ['($n)', '-$n', '$-n', '$n-', '(n$)', '-n$', 'n-$', 'n$-', '-n $', '-$ n', 'n $-', '$ n-', '$ -n', 'n- $', '($ n)', '(n $)'];

/**
 * Samples for the format settings. `get` returns the value a user would end up with (undefined = not set at this layer
 * or below); unset values fall back to en-US defaults.
 */
export function formatSamples(get: (attribute: string) => unknown): FormatSamples {
  const str = (a: string, d: string) => { const v = get(a); return v === null || v === undefined || v === '' ? d : String(v); };
  const num = (a: string, d: number) => { const v = get(a); return v === null || v === undefined || v === '' || isNaN(Number(v)) ? d : Number(v); };
  const sep = { date: str('dateseparator', '/'), time: str('timeseparator', ':'), am: str('amdesignator', 'AM'), pm: str('pmdesignator', 'PM') };
  const sample = new Date(2026, 11, 31, 14, 5, 0);
  const amount = (precision: number) => {
    const fixed = (1234567.891).toFixed(Math.max(0, Math.min(precision, 10)));
    const [int, frac] = fixed.split('.');
    return groupDigits(int, str('numbergroupformat', '3'), str('numberseparator', ',')) + (frac ? str('decimalsymbol', '.') + frac : '');
  };
  const n = amount(2);
  const c = amount(num('currencydecimalprecision', 2));
  const symbol = str('currencysymbol', '$');
  const fill = (pattern: string | undefined, value: string) => (pattern ?? 'n').replace(/n|\$/g, (t) => (t === 'n' ? value : symbol));
  return {
    date: renderPattern(str('dateformatstring', 'M/d/yyyy'), sample, sep),
    time: renderPattern(str('timeformatstring', 'h:mm tt'), sample, sep),
    number: n,
    negativeNumber: fill(NEGATIVE_NUMBER[num('negativeformatcode', 1)], n),
    currency: fill(POSITIVE_CURRENCY[num('currencyformatcode', 0)], c),
    negativeCurrency: fill(NEGATIVE_CURRENCY[num('negativecurrencyformatcode', 0)], c),
  };
}

/** Attributes the format preview reads. */
export const FORMAT_ATTRIBUTES = [
  'dateformatstring', 'dateseparator', 'timeformatstring', 'timeseparator', 'amdesignator', 'pmdesignator', 'decimalsymbol', 'numberseparator',
  'numbergroupformat', 'negativeformatcode', 'currencyformatcode', 'currencysymbol', 'currencydecimalprecision', 'negativecurrencyformatcode',
];
