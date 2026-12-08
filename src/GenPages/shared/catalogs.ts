// Value lists for catalogue-backed settings (time zone, locale, languages, currency, dashboard, solution), loaded once per
// browser session from the Custom API jhrb_GetSettingCatalogs and shared by all pages.
import * as React from 'react';
import { callApi } from './env';
import type { Catalogs } from './values';

export function loadCatalogs(): Promise<Catalogs> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  if (!w.__dusCatalogs) {
    w.__dusCatalogs = callApi('jhrb_GetSettingCatalogs', {}).then((out) => JSON.parse(String(out.Catalogs ?? '{}')) as Catalogs);
    w.__dusCatalogs.catch(() => { w.__dusCatalogs = undefined; });
  }
  return w.__dusCatalogs;
}

/** The catalogues, or undefined while they load (or if loading failed: values then show as their codes). */
export function useCatalogs(): Catalogs | undefined {
  const [catalogs, setCatalogs] = React.useState<Catalogs>();
  React.useEffect(() => {
    let live = true;
    loadCatalogs().then((c) => { if (live) setCatalogs(c); }).catch((e) => { console.warn('jhrb_GetSettingCatalogs failed', e); });
    return () => { live = false; };
  }, []);
  return catalogs;
}
