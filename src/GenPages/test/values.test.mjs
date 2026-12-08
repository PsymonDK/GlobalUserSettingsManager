// Checks for shared/values.ts (choices, display text, format preview). Run: npm test (also part of npm run check).
// values.ts is pure, so it is transpiled with the project's TypeScript and loaded without a bundler.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(join(tmpdir(), 'dus-values-'));
const js = ts.transpileModule(readFileSync(join(root, 'shared', 'values.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
writeFileSync(join(dir, 'values.cjs'), js);
const v = createRequire(import.meta.url)(join(dir, 'values.cjs'));
rmSync(dir, { recursive: true, force: true });
const settings = JSON.parse(readFileSync(join(root, '..', '..', 'schema', 'settings.json'), 'utf8').replace(/^\uFEFF/, ''));
const defs = Object.fromEntries(settings.map((d) => [d.attribute, d]));

// The code app has a copy of values.ts; it must stay identical.
assert.strictEqual(readFileSync(join(root, '..', 'CodeApp', 'src', 'values.ts'), 'utf8').replace(/\r\n/g, '\n'), readFileSync(join(root, 'shared', 'values.ts'), 'utf8').replace(/\r\n/g, '\n'),
  'src/CodeApp/src/values.ts differs from src/GenPages/shared/values.ts');
const cat = { timezones: [{ code: 105, name: '(GMT+01:00) Brussels, Copenhagen, Madrid, Paris', bias: -60 }], locales: [{ lcid: 1030, name: 'Danish - Denmark', code: 'da-dk' }, { lcid: 1033, name: 'English - United States', code: 'en-us' }],
  languages: [1033], currencies: [{ id: 'AB12CD34-0000-0000-0000-000000000000', name: 'Danish Krone', iso: 'DKK', symbol: 'kr.' }], dashboards: [], solutions: [] };
const eq = (a, b) => assert.strictEqual(a, b);
eq(v.groupDigits('1234567', '3', ','), '1,234,567');
eq(v.groupDigits('123456789', '3;2', ','), '12,34,56,789');
eq(v.groupDigits('123456789', '3;0', ','), '123456,789');
eq(v.groupDigits('123456789', '0', ','), '123456789');
eq(v.formatValue(defs.timezonecode, 105, cat), '(GMT+01:00) Brussels, Copenhagen, Madrid, Paris');
eq(v.formatValue(defs.timezonecode, 105), '105');
eq(v.formatValue(defs.timezonecode, 999, cat), 'Unknown (999)');
// Sorted by the offset in the name, not by bias (British Columbia has bias 480 but shows -07:00).
eq(v.choicesFor(defs.timezonecode, { ...cat, timezones: [
  { code: 1, name: '(GMT-07:00) Pacific Time (British Columbia)', bias: 480 },
  { code: 2, name: '(GMT-08:00) Pacific Time (US & Canada)', bias: 480 },
  { code: 3, name: '(GMT-07:00) Arizona', bias: 420 },
  { code: 4, name: '(GMT) Coordinated Universal Time', bias: 60 },
  { code: 5, name: '(UTC+02:00) Khartoum', bias: -180 },
  { code: 6, name: '(GMT+01:00) Brussels', bias: -60 }] }).map((c) => c.value).join(), '2,3,1,4,6,5');
eq(v.formatValue(defs.uilanguageid, 0, cat), 'Not set (base language)');
eq(v.formatValue(defs.uilanguageid, 1033, cat), 'English - United States');
eq(v.formatValue(defs.transactioncurrencyid, 'ab12cd34-0000-0000-0000-000000000000', cat), 'Danish Krone (DKK, kr.)');
eq(v.formatValue(defs.defaultcalendarview, 1), 'Week');
eq(v.formatValue(defs.outlooksyncinterval, 900000), '15 min');
eq(v.formatValue(defs.addressbooksyncinterval, 86400000), '24 h');
eq(v.fromUnit(defs.outlooksyncinterval, 30), 1800000);
eq(v.formatValue(defs.numberseparator, '\u00a0'), 'Non-breaking space');
eq(v.formatValue(defs.dateformatstring, 'dd-MM-yyyy'), 'dd-MM-yyyy');
eq(v.formatValue(defs.negativecurrencyformatcode, 8), '-1.1 $');
eq(v.formatValue(defs.calendartype, 6), 'Unknown (6)');
eq(v.formatInvariant(defs.isguidedhelpenabled, 'True'), 'Yes');
eq(v.formatInvariant(defs.paginglimit, '(empty)'), '(empty)');
eq(v.logChangeText(defs.defaultcalendarview, false, { oldValue: '0', applied: '2' }), 'Day → Month');
eq(v.logChangeText(defs.timezonecode, true, { attempted: '92', applied: '105' }, cat), 'Unknown (92) reverted to (GMT+01:00) Brussels, Copenhagen, Madrid, Paris');
eq(v.fromChoiceKey(defs.paginglimit, '100'), 100);
const us = v.formatSamples(() => undefined);
assert.deepStrictEqual(us, { date: '12/31/2026', time: '2:05 PM', number: '1,234,567.89', negativeNumber: '-1,234,567.89', currency: '$1,234,567.89', negativeCurrency: '($1,234,567.89)' });
const dk = { dateformatstring: 'dd/MM/yyyy', dateseparator: '-', timeformatstring: 'HH:mm', timeseparator: '.', decimalsymbol: ',', numberseparator: '.', negativeformatcode: 1, currencyformatcode: 3, currencysymbol: 'kr.', negativecurrencyformatcode: 8, currencydecimalprecision: 2 };
assert.deepStrictEqual(v.formatSamples((a) => dk[a]), { date: '31-12-2026', time: '14.05', number: '1.234.567,89', negativeNumber: '-1.234.567,89', currency: '1.234.567,89 kr.', negativeCurrency: '-1.234.567,89 kr.' });
eq(v.formatSamples((a) => ({ currencysymbol: 'kn', currencyformatcode: 0 })[a]).currency, 'kn1,234,567.89');
eq(v.renderPattern("dddd d MMMM yyyy 'at' h:mm tt", new Date(2026, 11, 31, 9, 5), { date: '/', time: ':', am: 'AM', pm: 'PM' }), 'Thursday 31 December 2026 at 9:05 AM');
console.log('all values.ts checks passed');
