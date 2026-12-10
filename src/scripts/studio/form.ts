/** Form engine: renders a Studio spec (src/lib/studio/specs.ts) over a document and edits it in place. */
import type { Field } from '../../lib/studio/specs';
import { el } from './api';
import { aiButton } from './ai';
import { imageField, imageById } from './library';
import { blocksEditor } from './blocks';

export interface Ctx { onChange: () => void; ai: { kind: string; id: string }; path: string }

const fieldBox = (f: { label: string; help?: string }, path: string, control: Node, extra?: Node | null) =>
  el('div', { class: 'field', dataset: { path } }, el('div', { class: 'field__top' }, el('span', { class: 'field__label', text: f.label }), extra ?? null), f.help ? el('p', { class: 'field__hint', text: f.help }) : null, control, el('p', { class: 'field__error' }));

export function renderFields(fields: Field[], data: any, ctx: Ctx): HTMLElement {
  const wrap = el('div', { class: 'fields' });
  for (const f of fields) wrap.append(renderField(f, data, ctx));
  return wrap;
}

function renderField(f: Field, data: any, ctx: Ctx): HTMLElement {
  const path = ctx.path ? `${ctx.path}.${f.key}` : f.key;
  const id = `f-${path.replace(/[^a-z0-9]+/gi, '-')}`;
  switch (f.type) {
    case 'text': case 'url': case 'email': case 'textarea': {
      const input = (f.type === 'textarea'
        ? el('textarea', { id, rows: f.rows ?? 4, maxlength: f.max })
        : el('input', { id, type: f.type === 'text' ? 'text' : f.type, maxlength: f.max, inputmode: f.type === 'url' ? 'url' : undefined })) as HTMLInputElement | HTMLTextAreaElement;
      input.value = data[f.key] ?? '';
      input.oninput = () => { data[f.key] = input.value; ctx.onChange(); };
      const box = fieldBox(f, path, input, f.ai ? aiButton(input, { ...ctx.ai, label: f.label }) : null);
      (box.querySelector('.field__label') as HTMLElement).replaceWith(el('label', { class: 'field__label', for: id, text: f.label + (f.optional ? ' (optional)' : '') }));
      return box;
    }
    case 'number': {
      const input = el('input', { id, type: 'number', min: f.min, max: f.max, step: 1 }) as HTMLInputElement;
      input.value = String(data[f.key] ?? f.min);
      input.oninput = () => { data[f.key] = Number(input.value); ctx.onChange(); };
      return fieldBox(f, path, input);
    }
    case 'date': {
      const input = el('input', { id, type: 'date' }) as HTMLInputElement;
      input.value = data[f.key] ?? '';
      input.oninput = () => { data[f.key] = input.value; ctx.onChange(); };
      return fieldBox(f, path, input);
    }
    case 'boolean': {
      const input = el('input', { id, type: 'checkbox' }) as HTMLInputElement;
      input.checked = f.key === 'motion' ? data[f.key] !== false : data[f.key] === true;
      input.onchange = () => { data[f.key] = input.checked; ctx.onChange(); };
      return el('div', { class: 'field field--check', dataset: { path } }, el('label', { for: id }, input, ` ${f.label}`), f.help ? el('p', { class: 'field__hint', text: f.help }) : null, el('p', { class: 'field__error' }));
    }
    case 'select': {
      const input = el('select', { id }, ...f.options.map((o) => el('option', { value: o.value, text: o.label }))) as HTMLSelectElement;
      input.value = data[f.key] ?? f.options[0].value;
      if (!data[f.key]) data[f.key] = input.value;
      input.onchange = () => { data[f.key] = input.value; ctx.onChange(); };
      return fieldBox(f, path, input);
    }
    case 'image': {
      const picker = imageField({ value: data[f.key] ?? '', optional: f.optional, label: f.label, onChange: (v) => { if (v) data[f.key] = v; else delete data[f.key]; ctx.onChange(); },
        matchShape: f.matchShapeOf ? async () => { const other = data[f.matchShapeOf!]; const a = other ? await imageById(other) : undefined; return a ? { w: a.w, h: a.h, label: 'other photo' } : undefined; } : undefined });
      return fieldBox({ ...f, label: f.label + (f.optional ? ' (optional)' : '') }, path, picker.el);
    }
    case 'link': {
      data[f.key] ??= { label: '', href: '' };
      const label = el('input', { type: 'text', maxlength: 120, 'aria-label': `${f.label}: text` }) as HTMLInputElement;
      const href = el('input', { type: 'text', maxlength: 500, 'aria-label': `${f.label}: link`, placeholder: '/coaching or https://…' }) as HTMLInputElement;
      label.value = data[f.key].label ?? ''; href.value = data[f.key].href ?? '';
      label.oninput = () => { data[f.key].label = label.value; ctx.onChange(); };
      href.oninput = () => { data[f.key].href = href.value; ctx.onChange(); };
      return fieldBox(f, path, el('div', { class: 'link-field' }, el('label', {}, el('span', { class: 'field__hint', text: 'Text' }), label), el('label', {}, el('span', { class: 'field__hint', text: 'Goes to' }), href)));
    }
    case 'group': {
      const box = el('fieldset', { class: 'group', dataset: { path } }, el('legend', { text: f.label }), f.help ? el('p', { class: 'field__hint', text: f.help }) : null);
      const body = el('div', {});
      const draw = () => body.replaceChildren(data[f.key] ? renderFields(f.fields, data[f.key], { ...ctx, path }) : el('p', { class: 'field__hint', text: 'Not used.' }));
      if (f.optional) {
        const toggle = el('input', { type: 'checkbox', checked: !!data[f.key] }) as HTMLInputElement;
        toggle.onchange = () => { if (toggle.checked) data[f.key] ??= {}; else data[f.key] = null; draw(); ctx.onChange(); };
        box.append(el('label', { class: 'field--check' }, toggle, ' Include'));
      } else data[f.key] ??= {};
      draw(); box.append(body, el('p', { class: 'field__error' }));
      return box;
    }
    case 'blocks': {
      const ed = blocksEditor(data[f.key] ?? [], { onChange: () => { data[f.key] = ed.value(); ctx.onChange(); }, ai: { ...ctx.ai, label: f.label } });
      return fieldBox(f, path, ed.el);
    }
    case 'list': {
      data[f.key] ??= [];
      const arr: any[] = data[f.key];
      const box = el('fieldset', { class: 'group list', dataset: { path } }, el('legend', { text: f.label }), f.help ? el('p', { class: 'field__hint', text: f.help }) : null);
      const items = el('div', { class: 'list__items' });
      const blank = () => (f.item.type === 'group' ? {} : f.item.type === 'link' ? { label: '', href: '' } : '');
      const draw = () => {
        items.replaceChildren(...arr.map((_, i) => {
          const title = f.titleKey && typeof arr[i] === 'object' ? arr[i][f.titleKey] : '';
          const head = el('div', { class: 'list__head' }, el('span', { class: 'blk__type', text: `${f.itemLabel} ${i + 1}${title ? ` · ${title}` : ''}` }),
            f.fixed ? null : el('span', { class: 'blk__tools' },
              el('button', { type: 'button', class: 'btn btn--small', text: '↑', disabled: i === 0, 'aria-label': `Move ${f.itemLabel} ${i + 1} up`, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; ctx.onChange(); draw(); } }),
              el('button', { type: 'button', class: 'btn btn--small', text: '↓', disabled: i === arr.length - 1, 'aria-label': `Move ${f.itemLabel} ${i + 1} down`, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; ctx.onChange(); draw(); } }),
              el('button', { type: 'button', class: 'btn btn--small', text: 'Remove', disabled: f.min !== undefined && arr.length <= f.min, 'aria-label': `Remove ${f.itemLabel} ${i + 1}`, onclick: () => { if (!confirm(`Remove ${f.itemLabel.toLowerCase()} ${i + 1}?`)) return; arr.splice(i, 1); ctx.onChange(); draw(); } })));
          const holder = { v: arr[i] };
          const proxy = new Proxy(holder, { set(t, k, v) { (t as any)[k] = v; arr[i] = v; return true; } }) as any;
          const itemField = { ...f.item, key: 'v', label: f.item.type === 'group' ? `${f.itemLabel} ${i + 1}` : f.item.label } as Field;
          const body = f.item.type === 'group' ? renderFields((f.item as any).fields, arr[i], { ...ctx, path: `${path}.${i}` }) : renderField(itemField, proxy, { ...ctx, path: `${path}.${i}` });
          if (f.item.type !== 'group') body.dataset.path = `${path}.${i}`;
          return el('div', { class: 'list__item' }, head, body);
        }));
      };
      draw();
      box.append(items);
      if (!f.fixed) box.append(el('button', { type: 'button', class: 'btn btn--small', text: `Add ${f.itemLabel.toLowerCase()}`, onclick: () => {
        if (f.max !== undefined && arr.length >= f.max) { alert(`At most ${f.max}.`); return; }
        arr.push(blank()); ctx.onChange(); draw();
        (items.lastElementChild?.querySelector('input, textarea') as HTMLElement | null)?.focus();
      } }));
      box.append(el('p', { class: 'field__error' }));
      return box;
    }
  }
}

/** Show server field errors (keys are dotted paths, optionally prefixed "docId:"). */
export function showErrors(root: HTMLElement, fields: Record<string, string[]> = {}, prefix = '') {
  root.querySelectorAll('.field--invalid').forEach((x) => x.classList.remove('field--invalid'));
  root.querySelectorAll('.field__error').forEach((x) => (x.textContent = ''));
  let first: HTMLElement | null = null;
  for (const [key, msgs] of Object.entries(fields)) {
    let path = prefix && key.startsWith(prefix) ? key.slice(prefix.length) : key;
    let scope: HTMLElement = root;
    const m = path.match(/^([a-z0-9-]+):(.*)$/);
    if (m) { const sc = root.querySelector<HTMLElement>(`[data-path="${CSS.escape(m[1])}"]`); if (sc) { scope = sc; (sc as HTMLDetailsElement).open = true; } path = m[2]; }
    let target: HTMLElement | null = null;
    for (let p = path; p && !target; p = p.includes('.') ? p.slice(0, p.lastIndexOf('.')) : '') target = scope.querySelector(`[data-path="${CSS.escape(p)}"]`);
    target ??= scope.querySelector('.field__error')?.parentElement as HTMLElement | null;
    if (!target) continue;
    target.classList.add('field--invalid');
    const e = target.querySelector(':scope > .field__error'); if (e) e.textContent = msgs.join(' ');
    first ??= target;
  }
  (first?.querySelector('input, textarea, select, button') as HTMLElement | null)?.focus();
}
