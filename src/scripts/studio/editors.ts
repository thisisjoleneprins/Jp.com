/** Page-level controllers: single documents (pages, navigation, author) and collections (gallery, press). */
import type { Field } from '../../lib/studio/specs';
import { call, el, esc, liveText, sessionEndedHtml, type Res } from './api';
import { renderFields, showErrors } from './form';

interface Shell { form: HTMLElement; message: HTMLElement; badge: HTMLElement; saved: HTMLElement; save: HTMLButtonElement; preview: HTMLButtonElement; publish: HTMLButtonElement }
const shell = (): Shell => ({
  form: document.getElementById('form')!, message: document.getElementById('message')!, badge: document.getElementById('status-badge')!,
  saved: document.getElementById('save-state')!, save: document.getElementById('btn-save') as HTMLButtonElement,
  preview: document.getElementById('btn-preview') as HTMLButtonElement, publish: document.getElementById('btn-publish') as HTMLButtonElement,
});

function say(s: Shell, kind: '' | 'ok' | 'warn' | 'error', html: string) { s.message.className = `editor__message ${kind ? `notice notice--${kind}` : ''}`; s.message.innerHTML = html; }
const issuesText = (issues: Record<string, string[]>) => Object.values(issues).flat().slice(0, 4).map(esc).join(' ');

function failure(s: Shell, r: Res, action: string, retry: () => void, payload: () => unknown, prefix = '') {
  if (r.status === 401) return say(s, 'error', sessionEndedHtml(action));
  if (r.status === 409) {
    say(s, 'error', `${esc(r.json.error)} <button type="button" class="btn btn--small" id="reload">Reload latest</button><textarea class="conflict" readonly rows="4"></textarea>`);
    (s.message.querySelector('.conflict') as HTMLTextAreaElement).value = JSON.stringify(payload(), null, 2);
    s.message.querySelector('#reload')!.addEventListener('click', () => { dirty = false; location.reload(); });
    return;
  }
  if (r.status === 422) { showErrors(s.form, r.json.fields, prefix); return say(s, 'error', esc(r.json.error ?? 'Please check the highlighted fields.')); }
  say(s, 'error', `${esc(r.json.error ?? 'Something went wrong.')} <button type="button" class="btn btn--small" id="retry">Try again</button>`);
  s.message.querySelector('#retry')!.addEventListener('click', retry);
}

let dirty = false;
window.addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

function busy(s: Shell, on: boolean, label = '') { [s.save, s.preview, s.publish].forEach((b) => (b.disabled = on)); if (on) s.saved.textContent = label; }

/** Single document: page, navigation & footer, author. */
export function initDocEditor(cfg: { kind: string; id: string; fields: Field[]; doc: any; issues: Record<string, string[]>; previewUrl: string; publicPath: string }) {
  const s = shell();
  const data = structuredClone(cfg.doc.draft);
  let version: number = cfg.doc.version;
  let state = { isPublished: cfg.doc.isPublished, publishedVersion: cfg.doc.publishedVersion as number | null };
  const status = () => {
    const st = !state.isPublished ? 'draft' : state.publishedVersion !== version ? 'changed' : 'published';
    s.badge.className = `badge badge--${st}`;
    s.badge.textContent = { draft: 'Not published', published: 'Published', changed: 'Changes not yet live' }[st];
    s.saved.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
  };
  const onChange = () => { dirty = true; status(); };
  s.form.replaceChildren(renderFields(cfg.fields, data, { onChange, ai: { kind: cfg.kind, id: cfg.id }, path: '' }));
  status();
  if (Object.keys(cfg.issues).length) say(s, 'warn', `Before this can be published: ${issuesText(cfg.issues)}`);
  async function save(): Promise<boolean> {
    busy(s, true, 'Saving…');
    const r = await call(`/api/studio/docs/${cfg.kind}/${cfg.id}`, 'PUT', { version, data });
    busy(s, false);
    if (r.status !== 200) { status(); failure(s, r, 'Save draft', () => void save(), () => data); return false; }
    version = r.json.doc.version; state = { isPublished: r.json.doc.isPublished, publishedVersion: r.json.doc.publishedVersion }; dirty = false; status();
    showErrors(s.form, {});
    s.saved.textContent = `Saved ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
    const iss = r.json.issues ?? {};
    if (Object.keys(iss).length) say(s, 'warn', `Draft saved. Before publishing: ${issuesText(iss)}`);
    else say(s, state.isPublished ? 'warn' : '', state.isPublished ? 'Draft saved. The live page is unchanged until you press Publish.' : 'Draft saved.');
    return true;
  }
  async function publish() {
    if (dirty && !(await save())) return;
    busy(s, true, 'Publishing…');
    const r = await call(`/api/studio/docs/${cfg.kind}/${cfg.id}/publish`, 'POST', { version });
    busy(s, false);
    if (r.status !== 200) { status(); return failure(s, r, 'Publish', () => void publish(), () => data); }
    version = r.json.doc.version; state = { isPublished: true, publishedVersion: r.json.doc.publishedVersion }; status();
    const l = liveText(r.json.live);
    say(s, l.kind, `Published.${l.extra} <a href="${esc(cfg.publicPath)}" target="_blank" rel="noopener">View on the site ↗</a>`);
  }
  s.save.onclick = () => void save();
  s.publish.onclick = () => void publish();
  s.preview.onclick = async () => { const w = window.open('about:blank', '_blank'); if (dirty && !(await save())) { w?.close(); return; } if (w) w.location.href = cfg.previewUrl; };
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); void save(); } });
}

/** Collection: gallery pairs or press & media entries — one ordered list, saved and published together. */
export function initCollectionEditor(cfg: { kind: 'gallery_pair' | 'media_entry'; fields: Field[]; docs: any[]; issues: Record<string, Record<string, string[]>>; previewUrl: string; publicPath: string; itemLabel: string; title: (d: any) => string; blank: () => any; reorder: boolean }) {
  const s = shell();
  type Item = { id?: string; version?: number; data: any; publishedStatus: 'published' | 'draft' | 'changed' | 'new' };
  const statusOf = (d: any): Item['publishedStatus'] => (!d.isPublished ? 'draft' : d.version !== d.publishedVersion ? 'changed' : 'published');
  let items: Item[] = cfg.docs.map((d) => ({ id: d.id, version: d.version, data: structuredClone(d.draft), publishedStatus: statusOf(d) }));
  const open = new Set<number>();
  const onChange = () => { dirty = true; s.saved.textContent = 'Unsaved changes'; };
  const anyChanges = () => items.some((i) => i.publishedStatus !== 'published' && (i.publishedStatus !== 'draft' || i.data.status === 'published'));
  const header = () => {
    const pending = items.filter((i) => i.publishedStatus === 'changed' || i.publishedStatus === 'new' || (i.publishedStatus === 'draft' && i.data.status === 'published')).length;
    s.badge.className = `badge badge--${pending ? 'changed' : 'published'}`;
    s.badge.textContent = pending ? `${pending} change${pending === 1 ? '' : 's'} not yet live` : 'Everything published';
    s.saved.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
  };
  function draw() {
    s.form.replaceChildren(...items.map((it, i) => {
      const shown = el('input', { type: 'checkbox', checked: it.data.status === 'published' }) as HTMLInputElement;
      shown.onchange = () => { it.data.status = shown.checked ? 'published' : 'draft'; onChange(); draw(); };
      const det = el('details', { class: 'coll__item', open: open.has(i), dataset: { path: it.id ?? `new-${i}` } },
        el('summary', {}, el('span', { class: 'coll__title', text: `${cfg.reorder ? `${i + 1}. ` : ''}${cfg.title(it.data) || `New ${cfg.itemLabel.toLowerCase()}`}` }),
          el('span', { class: `badge badge--${it.data.status !== 'published' ? 'draft' : it.publishedStatus === 'published' ? 'published' : 'changed'}`, text: it.data.status !== 'published' ? 'Hidden' : it.publishedStatus === 'published' ? 'On the site' : 'Not yet live' })),
        el('div', { class: 'coll__body' },
          el('div', { class: 'coll__tools' },
            el('label', { class: 'field--check' }, shown, ' Show on the site'),
            cfg.reorder ? el('span', { class: 'blk__tools' },
              el('button', { type: 'button', class: 'btn btn--small', text: '↑ Move up', disabled: i === 0, onclick: () => { [items[i - 1], items[i]] = [items[i], items[i - 1]]; open.clear(); open.add(i - 1); onChange(); draw(); } }),
              el('button', { type: 'button', class: 'btn btn--small', text: '↓ Move down', disabled: i === items.length - 1, onclick: () => { [items[i + 1], items[i]] = [items[i], items[i + 1]]; open.clear(); open.add(i + 1); onChange(); draw(); } })) : null),
          renderFields(cfg.fields, it.data, { onChange, ai: { kind: cfg.kind, id: it.id ?? 'new' }, path: '' })));
      det.addEventListener('toggle', () => { if ((det as HTMLDetailsElement).open) open.add(i); else open.delete(i); });
      return det;
    }), el('button', { type: 'button', class: 'btn', text: `Add ${cfg.itemLabel.toLowerCase()}`, onclick: () => { items.push({ data: { ...cfg.blank(), status: 'draft' }, publishedStatus: 'new' }); open.clear(); open.add(items.length - 1); onChange(); draw(); } }));
    header();
  }
  draw();
  const issueCount = Object.keys(cfg.issues).length;
  if (issueCount) say(s, 'warn', `${issueCount} item(s) need attention before publishing.`);
  async function save(): Promise<boolean> {
    busy(s, true, 'Saving…');
    const r = await call(`/api/studio/collections/${cfg.kind}`, 'PUT', { items: items.map((i) => ({ id: i.id, version: i.version, data: i.data })) });
    busy(s, false);
    if (r.status !== 200) { header(); failure(s, r, 'Save', () => void save(), () => items.map((i) => i.data)); return false; }
    items = r.json.docs.map((d: any) => ({ id: d.id, version: d.version, data: structuredClone(d.draft), publishedStatus: statusOf(d) }));
    dirty = false; draw();
    const n = Object.keys(r.json.issues ?? {}).length;
    say(s, n ? 'warn' : '', n ? `Saved. ${n} item(s) need attention before publishing: ${Object.entries(r.json.issues).slice(0, 3).map(([id, iss]: any) => `${esc(id)} — ${issuesText(iss)}`).join('; ')}` : `Saved ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}. ${anyChanges() ? 'Press Publish to put the changes on the site.' : ''}`);
    return true;
  }
  async function publish() {
    if (dirty && !(await save())) return;
    busy(s, true, 'Publishing…');
    const r = await call(`/api/studio/collections/${cfg.kind}/publish`, 'POST', { items: items.map((i) => ({ id: i.id, version: i.version })) });
    busy(s, false);
    if (r.status !== 200) { header(); return failure(s, r, 'Publish', () => void publish(), () => items.map((i) => i.data)); }
    items = r.json.docs.map((d: any) => ({ id: d.id, version: d.version, data: structuredClone(d.draft), publishedStatus: statusOf(d) }));
    draw();
    const l = liveText(r.json.live);
    say(s, l.kind, `Published.${l.extra} <a href="${esc(cfg.publicPath)}" target="_blank" rel="noopener">View on the site ↗</a>`);
  }
  s.save.onclick = () => void save();
  s.publish.onclick = () => void publish();
  s.preview.onclick = async () => { const w = window.open('about:blank', '_blank'); if (dirty && !(await save())) { w?.close(); return; } if (w) w.location.href = cfg.previewUrl; };
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); void save(); } });
}
