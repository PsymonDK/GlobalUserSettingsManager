import { useEffect, useState, type ReactNode } from 'react';
import { Combobox, Dropdown, Option, Input, Switch } from '@fluentui/react-components';
import { LockClosed12Regular } from '@fluentui/react-icons';
import { Mode, type SettingDefinition } from '../settings';
import { choicesFor, choiceKey, fromChoiceKey, formatValue, formatSamples, needsCatalogs, renderPattern, toUnit, fromUnit, type Catalogs, type Choice } from '../values';
import { isGuid } from '../data/dv';

const MODES = [
  { value: Mode.Inherit, name: 'Inherit' },
  { value: Mode.Default, name: 'Default' },
  { value: Mode.Locked, name: 'Locked' },
];

/** Inherit / Default / Locked as one segmented control. aria-pressed carries the state, not colour alone. */
export function ModeSwitch({ label, mode, onChange, disabled }: { label: string; mode: number; onChange: (m: number) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={`Mode for ${label}`} className="mode-switch">
      {MODES.map((m) => (
        <button key={m.value} type="button" aria-pressed={mode === m.value} disabled={disabled} onClick={() => onChange(m.value)}>
          {m.value === Mode.Locked && <LockClosed12Regular />}
          {m.name}
        </button>
      ))}
    </div>
  );
}

/** Searchable list of choices; with def.freeform, typed text is a value too. */
function ChoicePicker({ def, choices, value, onChange, label }: { def: SettingDefinition; choices: Choice[]; value: unknown; onChange: (v: unknown) => void; label: string }) {
  const key = choiceKey(value);
  const selected = choices.find((c) => c.value === key);
  const shown = selected ? selected.label : formatValue(def, value);
  const [text, setText] = useState(shown);
  const [typing, setTyping] = useState(false);
  useEffect(() => { setText(shown); setTyping(false); }, [shown]);
  const q = typing ? text.trim().toLowerCase() : '';
  const list = q ? choices.filter((c) => `${c.label} ${c.value} ${c.hint ?? ''}`.toLowerCase().includes(q)) : choices;

  const typed = (t: string) => {
    setText(t); setTyping(true);
    if (!def.freeform) return;
    if (t === '') { onChange(null); return; }
    const v = fromChoiceKey(def, t);
    if (typeof v !== 'number' || !isNaN(v)) onChange(v);
  };

  return (
    <Combobox aria-label={label} appearance="filled-darker" freeform={def.freeform} value={text} selectedOptions={selected ? [selected.value] : []}
      placeholder={def.freeform ? 'Select or type a value' : 'Select a value'} style={{ minWidth: 0, width: '100%' }}
      onInput={(e) => typed((e.target as HTMLInputElement).value)}
      onOptionSelect={(_, d) => { if (d.optionValue !== undefined && d.optionValue !== '__none') { setTyping(false); onChange(fromChoiceKey(def, d.optionValue)); } }}
      onBlur={() => { if (!def.freeform) { setTyping(false); setText(shown); } }}>
      {list.length === 0
        ? <Option disabled value="__none" text="No matches">No matches</Option>
        : list.slice(0, 300).map((c) => (
          <Option key={c.value} value={c.value} text={c.label}>{c.hint ? <span>{c.label} <span className="small muted">{c.hint}</span></span> : c.label}</Option>
        ))}
    </Combobox>
  );
}

/** Editor for one profile value: a list when the setting has choices (options or a catalogue), else by kind. */
export function ValueEditor({ def, value, onChange, displayName, catalogs }: {
  def: SettingDefinition; value: unknown; onChange: (v: unknown) => void; displayName?: string; catalogs?: Catalogs;
}) {
  const label = `Value for ${def.label}`;
  const choices = choicesFor(def, catalogs);
  const loading = needsCatalogs(def) && !choices;
  let control: ReactNode;
  let note: ReactNode = def.help;

  if (def.kind === 'Boolean') {
    control = <Switch aria-label={label} checked={value === true} label={value === true ? 'Yes' : 'No'} onChange={(_, d) => onChange(d.checked)} />;
  } else if (def.editor === 'duration') {
    const n = toUnit(def, value);
    control = (
      <Input aria-label={label} appearance="filled-darker" type="number" min={0} style={{ width: '100%' }} contentAfter={<span className="small muted">{def.unit === 'h' ? 'hours' : 'minutes'}</span>}
        value={n === null ? '' : String(n)} onChange={(_, d) => onChange(d.value === '' ? null : fromUnit(def, Number(d.value)))} />
    );
  } else if (choices && !def.freeform && choices.length <= 12) {
    const key = choiceKey(value);
    const text = choices.find((o) => o.value === key)?.label ?? formatValue(def, value);
    control = (
      <Dropdown aria-label={label} appearance="filled-darker" style={{ minWidth: 0, width: '100%' }} value={text} selectedOptions={key ? [key] : []}
        placeholder="Select a value" onOptionSelect={(_, d) => onChange(d.optionValue === undefined ? null : fromChoiceKey(def, d.optionValue))}>
        {choices.map((o) => <Option key={o.value} value={o.value}>{o.label}</Option>)}
      </Dropdown>
    );
  } else if (choices) {
    control = <ChoicePicker def={def} choices={choices} value={value} onChange={onChange} label={label} />;
    if ((def.editor === 'pattern:date' || def.editor === 'pattern:time') && value) {
      const sample = renderPattern(String(value), new Date(2026, 11, 31, 14, 5, 0), { date: '/', time: ':', am: 'AM', pm: 'PM' });
      note = <>Sample: <strong>{sample}</strong>{def.help ? ` · ${def.help}` : ''}</>;
    }
  } else if (def.kind === 'Integer') {
    control = (
      <Input aria-label={label} appearance="filled-darker" type="number" style={{ width: '100%' }} value={value === null || value === undefined ? '' : String(value)}
        min={def.min ?? undefined} max={def.max ?? undefined} onChange={(_, d) => onChange(d.value === '' ? null : Number(d.value))} />
    );
  } else if (def.kind === 'Lookup' || def.kind === 'LookupText' || def.kind === 'GuidText') {
    const text = value === null || value === undefined ? '' : String(value);
    control = <Input aria-label={label} aria-invalid={text !== '' && !isGuid(text)} appearance="filled-darker" style={{ width: '100%' }} value={text} placeholder="Record id (GUID)"
      onChange={(_, d) => onChange(d.value.trim() === '' ? null : d.value.trim())} />;
    if (text !== '' && !isGuid(text)) note = <span className="status danger">Enter a GUID</span>;
    else if (displayName) note = displayName;
  } else {
    control = <Input aria-label={label} appearance="filled-darker" style={{ width: '100%' }} value={value === null || value === undefined ? '' : String(value)} maxLength={def.maxLength}
      onChange={(_, d) => onChange(d.value)} />;
  }
  if (loading) note = 'Loading the value list…';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', minWidth: 0 }}>
      {control}
      {note && <span className="small muted">{note}</span>}
    </div>
  );
}

/** What users get from the format settings, as one sample line. `get` returns a setting's resulting value or undefined. */
export function FormatPreview({ get }: { get: (attribute: string) => unknown }) {
  const s = formatSamples(get);
  return (
    <div role="note" aria-label="Format preview" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', alignItems: 'baseline', padding: '8px 16px', background: 'var(--colorNeutralBackground2)', borderBottom: '1px solid var(--colorNeutralStroke3)' }}>
      <span className="small muted">Users see</span>
      <span>{s.date}</span><span>{s.time}</span><span>{s.number}</span><span>{s.negativeNumber}</span><span>{s.currency}</span><span>{s.negativeCurrency}</span>
      <span className="small muted">Values from this profile, then Global; unset values show en-US defaults.</span>
    </div>
  );
}
