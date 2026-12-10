/** Block editor for story bodies and coaching tiles: paragraphs, headings, pull quotes, lists, notes and photos. */
import { el } from './api';
import { aiButton } from './ai';
import { imageField } from './library';

export type Block = { type: string; text?: string; items?: string[]; layout?: 'single' | 'pair'; images?: string[] };
const LABEL: Record<string, string> = { paragraph: 'Paragraph', heading: 'Heading', quote: 'Pull quote', list: 'List', notes: 'Notes', figure: 'Photos' };

export function blocksEditor(initial: Block[], opts: { onChange: () => void; ai?: { kind: string; id: string; label: string }; photos?: boolean }) {
  const blocks: Block[] = structuredClone(initial ?? []);
  const list = el('div', { class: 'blocks' });
  const changed = () => opts.onChange();
  const hasText = (b: Block) => !!(b.text?.trim() || b.items?.some((x) => x.trim()) || b.images?.length);
  function render(focusIndex?: number) {
    list.replaceChildren(...blocks.map((b, i) => {
      const tools = el('span', { class: 'blk__tools' },
        ...([['up', '↑', i === 0], ['down', '↓', i === blocks.length - 1], ['remove', 'Remove', false]] as const).map(([act, label, dis]) =>
          el('button', { type: 'button', class: 'btn btn--small', text: label, disabled: dis, 'aria-label': `${act === 'remove' ? 'Remove' : act === 'up' ? 'Move up' : 'Move down'}: ${LABEL[b.type]} ${i + 1}`, onclick: () => {
            if (act === 'remove') { if (hasText(b) && !confirm('Remove this block?')) return; blocks.splice(i, 1); }
            else { const j = act === 'up' ? i - 1 : i + 1; [blocks[i], blocks[j]] = [blocks[j], blocks[i]]; }
            changed(); render();
          } })));
      const box = el('div', { class: `blk blk--${b.type}` }, el('div', { class: 'blk__head' }, el('span', { class: 'blk__type', text: LABEL[b.type] ?? b.type }), tools));
      if (b.type === 'figure') {
        const layout = el('select', { 'aria-label': `Photo layout ${i + 1}` }, el('option', { value: 'single', text: 'One photo, full width' }), el('option', { value: 'pair', text: 'Two photos side by side' }));
        layout.value = b.layout ?? 'single';
        layout.onchange = () => { b.layout = layout.value as 'single' | 'pair'; b.images = (b.images ?? []).slice(0, b.layout === 'pair' ? 2 : 1); changed(); render(); };
        const slots = el('div', { class: 'blk__figure' });
        const count = b.layout === 'pair' ? 2 : 1;
        for (let k = 0; k < count; k++) slots.append(imageField({ value: b.images?.[k] ?? '', label: `Photo ${k + 1}`, onChange: (id) => { b.images ??= []; b.images[k] = id; b.images = b.images.filter(Boolean); changed(); } }).el);
        box.append(el('label', { class: 'field__hint' }, 'Layout ', layout), slots);
      } else {
        const multi = b.type === 'list' || b.type === 'notes';
        const ta = el('textarea', { rows: b.type === 'heading' ? 1 : Math.min(12, Math.max(3, Math.ceil(((b.text ?? b.items?.join('\n') ?? '').length) / 90))), 'aria-label': `${LABEL[b.type]} ${i + 1}`, placeholder: multi ? 'One item per line' : '' }) as HTMLTextAreaElement;
        ta.value = multi ? (b.items ?? []).join('\n') : b.text ?? '';
        ta.oninput = () => { if (multi) b.items = ta.value.split('\n'); else b.text = ta.value; changed(); };
        box.append(ta);
        if (opts.ai && !multi) box.querySelector('.blk__head')!.insertBefore(aiButton(ta, { ...opts.ai, label: `${opts.ai.label}: ${LABEL[b.type].toLowerCase()} ${i + 1}` }), tools);
      }
      return box;
    }));
    if (focusIndex !== undefined) (list.children[focusIndex]?.querySelector('textarea, select, button.picker-btn') as HTMLElement | null)?.focus();
  }
  const types = ['paragraph', 'heading', 'quote', 'list', 'notes', ...(opts.photos === false ? [] : ['figure'])];
  const add = el('div', { class: 'blocks__add', role: 'group', 'aria-label': 'Add a block' }, el('span', { class: 'field__hint', text: 'Add:' }),
    ...types.map((t) => el('button', { type: 'button', class: 'btn btn--small', dataset: { add: t }, text: LABEL[t], onclick: () => {
      blocks.push(t === 'list' || t === 'notes' ? { type: t, items: [''] } : t === 'figure' ? { type: 'figure', layout: 'single', images: [] } : { type: t, text: '' });
      changed(); render(blocks.length - 1);
    } })));
  render();
  return { el: el('div', { class: 'blocks-editor' }, list, add), value: () => blocks.map((b) => (b.type === 'list' || b.type === 'notes' ? { ...b, items: (b.items ?? []).map((x) => x.trim()).filter(Boolean) } : b)).filter((b) => b.type !== 'figure' || (b.images?.length ?? 0) > 0) };
}
