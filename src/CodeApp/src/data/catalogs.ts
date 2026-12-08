// Value lists for catalogue-backed settings (time zone, locale, languages, currency, dashboard, solution), loaded once per
// app session from the Custom API jhrb_GetSettingCatalogs.
import { useEffect, useState } from 'react';
import { Jhrb_GetSettingCatalogsService } from '../generated/services/Jhrb_GetSettingCatalogsService';
import type { Catalogs } from '../values';
import { unwrap } from './dv';

let pending: Promise<Catalogs> | undefined;

export function loadCatalogs(): Promise<Catalogs> {
  if (!pending) {
    pending = unwrap(Jhrb_GetSettingCatalogsService.jhrb_GetSettingCatalogs())
      .then((out) => JSON.parse(String((out as Record<string, unknown>).Catalogs ?? '{}')) as Catalogs);
    pending.catch(() => { pending = undefined; });
  }
  return pending;
}

/** The catalogues, or undefined while they load (or if loading failed: values then show as their codes). */
export function useCatalogs(): Catalogs | undefined {
  const [catalogs, setCatalogs] = useState<Catalogs>();
  useEffect(() => {
    let live = true;
    loadCatalogs().then((c) => { if (live) setCatalogs(c); }).catch((e) => { console.warn('jhrb_GetSettingCatalogs failed', e); });
    return () => { live = false; };
  }, []);
  return catalogs;
}
