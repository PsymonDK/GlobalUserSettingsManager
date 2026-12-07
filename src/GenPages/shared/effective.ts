import { settingByAttribute, type SettingDefinition } from './settings';
import { parseInvariant } from './values';
import { getUserSettings } from './directory';
import { resolveEffective, type EffectiveSetting } from './operations';
import { ref } from './dv';
import type { Row } from './env';

/** One managed setting for one user: what they should have, where it comes from, and what they have now. */
export interface EffectiveRow {
  def: SettingDefinition;
  effective: EffectiveSetting;
  /** Value the user should have (parsed from the API's invariant text). */
  target: unknown;
  /** Value in the user's usersettings row; undefined when the row does not exist. */
  current: unknown;
  differs: boolean;
}

function readCurrent(def: SettingDefinition, row: Row | undefined): unknown {
  if (!row) return undefined;
  return def.kind === 'Lookup' || def.kind === 'LookupText' ? ref(row, def.attribute) : row[def.attribute];
}

function norm(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  return String(v).toLowerCase();
}

export interface UserEffective { rows: EffectiveRow[]; layers: string[]; inScope: boolean; hasSettingsRow: boolean }

export async function loadUserEffective(userId: string): Promise<UserEffective> {
  const [eff, current] = await Promise.all([resolveEffective(userId), getUserSettings(userId)]);
  const rows: EffectiveRow[] = [];
  for (const e of eff.settings) {
    const def = settingByAttribute(e.setting);
    if (!def || e.mode === 'Inherit') continue;
    const target = parseInvariant(def, e.value);
    const now = readCurrent(def, current);
    rows.push({
      def,
      effective: e,
      target,
      current: current ? now : undefined,
      differs: !!current && norm(target) !== norm(now),
    });
  }
  rows.sort((a, b) => Number(b.differs) - Number(a.differs) || a.def.label.localeCompare(b.def.label));
  return { rows, layers: eff.layers, inScope: eff.inScope, hasSettingsRow: !!current };
}
