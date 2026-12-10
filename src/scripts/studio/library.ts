/** Image picker + uploader (the media library dialog), shared by every Studio editor. */
import { call, el, esc, prepareUpload } from './api';

export interface Img { id: string; alt: string; credit: string; w: number; h: number; color: string; thumb: string; published: boolean; needsAlt: boolean }
let cache: Promise<Img[]> | undefined;
export const images = (refresh = false) => {
  if (refresh || !cache) cache = call('/api/studio/images').then((r) => (r.status === 200 ? (r.json.images as Img[]) : []));
  return cache;
};
export async function imageById(id: string): Promise<Img | undefined> { return (await images()).find((i) => i.id === id); }

/** Opens the library. Resolves with the chosen image id, or null if closed. */
export function pickImage(opts: { current?: string; label?: string; matchShape?: { w: number; h: number; label: string } } = {}): Promise<string | null> {
  return new Promise((resolve) => {
    const search = el('input', { id: 'library-search', type: 'search', placeholder: 'Search by description or file name', 'aria-label': 'Search images' });
    const grid = el('div', { class: 'library__grid' });
    const status = el('p', { class: 'field__hint', role: 'status', 'aria-live': 'polite' });
    const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic', 'aria-label': 'Choose a photo to upload' });
    const alt = el('input', { type: 'text', maxlength: 300, placeholder: 'Describe the photo (alt text)', 'aria-label': 'Describe the photo (alt text)' });
    const credit = el('input', { type: 'text', maxlength: 200, placeholder: 'Photographer / credit (optional)', 'aria-label': 'Credit (optional)' });
    const match = opts.matchShape ? el('label', { class: 'library__match' }, el('input', { type: 'checkbox', checked: true }), ` Match the shape of the ${opts.matchShape.label} (${opts.matchShape.w}×${opts.matchShape.h})`) : null;
    const uploadBtn = el('button', { type: 'button', class: 'btn btn--primary btn--small', text: 'Upload' });
    const dialog = el('dialog', { class: 'library', 'aria-label': opts.label ?? 'Choose an image' },
      el('div', { class: 'library__head' }, el('h2', { text: opts.label ?? 'Choose an image' }), search, el('button', { type: 'button', class: 'btn btn--small', text: 'Close', onclick: () => finish(null) })),
      el('div', { class: 'library__upload' }, el('strong', { text: 'Upload a new photo' }), file, alt, credit, match, uploadBtn, status),
      grid);
    let done = false;
    const finish = (v: string | null) => { if (done) return; done = true; dialog.close(); dialog.remove(); resolve(v); };
    dialog.addEventListener('close', () => finish(null));
    const render = async () => {
      const q = search.value.trim().toLowerCase();
      const list = (await images()).filter((a) => !q || a.alt.toLowerCase().includes(q) || a.id.includes(q)).slice(0, 150);
      grid.replaceChildren(...list.map((a) => {
        const b = el('button', { type: 'button', class: 'library__item', 'aria-pressed': String(opts.current === a.id), title: a.alt || a.id, onclick: () => finish(a.id) },
          el('img', { loading: 'lazy', alt: '', src: a.thumb, style: `aspect-ratio:${a.w}/${a.h};background:${a.color}` }),
          el('span', { text: a.alt || '(no description yet)' }),
          !a.published ? el('em', { class: 'library__tag', text: 'new' }) : null);
        return b;
      }));
      if (!list.length) grid.append(el('p', { class: 'field__hint', text: 'No images match.' }));
    };
    search.oninput = render;
    uploadBtn.onclick = async () => {
      const f = file.files?.[0];
      if (!f) { status.textContent = 'Choose a photo first.'; return; }
      if (!alt.value.trim()) { status.textContent = 'Describe the photo first — it is read aloud to blind visitors and shown if it can’t load.'; alt.focus(); return; }
      uploadBtn.disabled = true; status.textContent = 'Preparing…';
      try {
        const ready = await prepareUpload(f);
        status.textContent = `Uploading ${(ready.size / 1e6).toFixed(1)} MB and making the web versions…`;
        const fd = new FormData(); fd.append('file', ready); fd.append('alt', alt.value); fd.append('credit', credit.value);
        if (opts.matchShape && (match?.querySelector('input') as HTMLInputElement).checked) fd.append('aspect', `${opts.matchShape.w}:${opts.matchShape.h}`);
        const r = await call('/api/studio/images', 'POST', fd);
        if (r.status === 201) { await images(true); finish(r.json.doc.id); return; }
        status.innerHTML = esc(r.json.error ?? 'The upload failed.') + (r.status === 401 ? ' <a href="/studio/login" target="_blank" rel="noopener">Sign in again ↗</a>' : '');
      } catch (e) { status.textContent = (e as Error).message; }
      uploadBtn.disabled = false;
    };
    document.body.append(dialog);
    dialog.showModal();
    render(); search.focus();
  });
}

/** A field showing the chosen image with Change / Remove. */
export function imageField(opts: { value: string; optional?: boolean; onChange: (id: string) => void; label: string; matchShape?: () => Promise<{ w: number; h: number; label: string } | undefined> }) {
  const box = el('div', { class: 'picker' });
  let value = opts.value;
  const render = async () => {
    const a = value ? await imageById(value) : undefined;
    box.replaceChildren(
      a ? el('img', { src: a.thumb, alt: '', style: `aspect-ratio:${a.w}/${a.h};background:${a.color}` }) : value ? el('p', { class: 'field__hint', text: `Image ${value}` }) : el('p', { class: 'field__hint', text: 'No image chosen.' }),
      a ? el('p', { class: 'field__hint', text: (a.alt || '(no description yet)') + (a.credit ? ` · ${a.credit}` : '') + (!a.published ? ' · new, goes live when you publish' : '') }) : '',
      el('div', { class: 'picker__actions' },
        el('button', { type: 'button', class: 'btn btn--small picker-btn', text: value ? 'Change' : 'Choose image', onclick: async () => {
          const id = await pickImage({ current: value, label: opts.label, matchShape: await opts.matchShape?.() });
          if (id) { value = id; opts.onChange(id); render(); }
        } }),
        value && opts.optional ? el('button', { type: 'button', class: 'studio-link', text: 'Remove', onclick: () => { value = ''; opts.onChange(''); render(); } }) : null,
        value ? el('a', { href: `/studio/images/${value}`, target: '_blank', rel: 'noopener', class: 'studio-link', text: 'Alt text & focus ↗' }) : null),
    );
  };
  render();
  return { el: box, set: (v: string) => { value = v; render(); } };
}
