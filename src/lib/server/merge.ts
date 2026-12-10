/**
 * Spec-guided merge: apply the editable fields from the browser onto the stored draft. Only fields declared in the
 * spec are taken (with type coercion); everything else in the stored document is preserved untouched. This doubles
 * as structural validation of untrusted input.
 */
import type { Field } from '../studio/specs';
import { draftBlock } from './blocks';

export class MergeError extends Error { constructor(public path: string, message: string) { super(message); } }

const str = (v: unknown, path: string, max = 20000): string => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string') throw new MergeError(path, 'Expected text.');
  if (v.length > max) throw new MergeError(path, `Keep this under ${max} characters.`);
  return v.replace(/\r\n/g, '\n');
};
const slugify = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';

export function mergeFields(existing: any, incoming: any, fields: Field[], path = ''): any {
  const out: any = existing && typeof existing === 'object' && !Array.isArray(existing) ? { ...existing } : {};
  const src = incoming && typeof incoming === 'object' ? incoming : {};
  for (const f of fields) {
    const p = path ? `${path}.${f.key}` : f.key;
    const v = src[f.key];
    const set = (val: any, optional = false) => { if (optional && (val === '' || val === undefined || val === null)) delete out[f.key]; else out[f.key] = val; };
    out[f.key] = undefined; delete out[f.key];
    switch (f.type) {
      case 'text': case 'textarea': case 'url': case 'email': {
        const s = f.type === 'textarea' ? str(v, p, f.max ?? 20000) : str(v, p, f.max ?? 2000).trim();
        set(f.type === 'textarea' ? s.trim() : s, f.optional); break;
      }
      case 'date': { const s = str(v, p, 10).trim(); if (s && !/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new MergeError(p, 'Use a date like 2026-12-10.'); set(s, f.optional); break; }
      case 'number': { const n = Number(v); if (!Number.isInteger(n) || n < f.min || n > f.max) throw new MergeError(p, `Choose a whole number from ${f.min} to ${f.max}.`); set(n); break; }
      case 'boolean': set(v === true); break;
      case 'select': { const s = str(v, p, 100); if (!f.options.some((o) => o.value === s)) throw new MergeError(p, 'Choose one of the options.'); set(s); break; }
      case 'image': { const s = str(v, p, 120).trim(); if (s && !/^[a-z0-9-]+$/.test(s)) throw new MergeError(p, 'Unknown image.'); set(s, f.optional || !s); break; }
      case 'link': {
        const o = v && typeof v === 'object' ? v : {};
        set({ ...(existing?.[f.key] ?? {}), label: str(o.label, `${p}.label`, 120).trim(), href: str(o.href, `${p}.href`, 500).trim() }); break;
      }
      case 'group': {
        if (f.optional && (v === null || v === undefined)) { delete out[f.key]; break; }
        set(mergeFields(existing?.[f.key], v, f.fields, p)); break;
      }
      case 'blocks': {
        if (!Array.isArray(v)) throw new MergeError(p, 'Expected a list of blocks.');
        if (v.length > 400) throw new MergeError(p, 'Too many blocks.');
        set(v.map((b, i) => { const r = draftBlock.safeParse(b); if (!r.success) throw new MergeError(`${p}.${i}`, 'Unknown block type.'); return r.data; })); break;
      }
      case 'list': {
        if (!Array.isArray(v)) throw new MergeError(p, 'Expected a list.');
        const prev: any[] = Array.isArray(existing?.[f.key]) ? existing[f.key] : [];
        if (f.fixed && v.length !== prev.length) throw new MergeError(p, `This list always has ${prev.length} items.`);
        if (f.min !== undefined && v.length < f.min) throw new MergeError(p, `Keep at least ${f.min}.`);
        if (f.max !== undefined && v.length > f.max) throw new MergeError(p, `At most ${f.max}.`);
        const used = new Set<string>();
        set(v.map((item, i) => {
          const ip = `${p}.${i}`;
          if (f.item.type === 'group') {
            const id = typeof item?.id === 'string' ? item.id : undefined;
            const before = (id && prev.find((x) => x?.id === id)) || (f.fixed ? prev[i] : undefined) || {};
            const merged = mergeFields(before, item, f.item.fields, ip);
            if (f.idFrom || 'id' in before) {
              let nid = before.id ?? slugify(String(merged[f.idFrom ?? 'title'] ?? 'item'));
              while (used.has(nid)) nid = `${nid}-2`;
              used.add(nid); merged.id = nid;
            }
            return 'id' in merged ? { id: merged.id, ...merged } : merged;
          }
          const wrapped = mergeFields({ x: prev[i] }, { x: item }, [{ ...f.item, key: 'x' } as Field], p.replace(/\.$/, ''));
          return wrapped.x;
        }));
        break;
      }
    }
  }
  return out;
}

/** Every asset id referenced by a document (image fields, figure blocks, gallery pairs…). */
export function assetRefs(value: unknown, key = '', out: string[] = []): string[] {
  if (Array.isArray(value)) {
    if (key === 'images') value.forEach((v) => typeof v === 'string' && out.push(v));
    else value.forEach((v) => assetRefs(v, '', out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string' && /^(image|mainImage|cardImage|portraitImage|heroImage|poster|video|videoPoster|overlay|india|netherlands)$/.test(k)) out.push(v);
      else assetRefs(v, k, out);
    }
  }
  return [...new Set(out)];
}
