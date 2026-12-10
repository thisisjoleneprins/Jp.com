/**
 * AI-assisted editing: a "Suggest" button next to a text field. Only that field's text and the instruction go to
 * the server; the proposal is shown next to the original; Accept puts it in the draft (still unsaved), Discard drops
 * it. A failure leaves the field untouched. AI can never save or publish.
 */
import { call, el, esc } from './api';

const QUICK = ['Shorten this', 'Fix spelling and grammar', 'Make it warmer', 'Make it clearer and simpler'];

export function aiButton(target: HTMLInputElement | HTMLTextAreaElement, ctx: { kind: string; id: string; label: string }) {
  return el('button', { type: 'button', class: 'ai-btn', text: '✦ Suggest', 'aria-label': `Suggest an edit for: ${ctx.label}`, onclick: () => openDialog(target, ctx) });
}

function wordsDiff(a: string, b: string): string {
  // Small word-level diff (LCS) for the proposal view.
  const A = a.split(/(\s+)/), B = b.split(/(\s+)/);
  if (A.length * B.length > 400000) return esc(b);
  const dp = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  let i = 0, j = 0, out = '';
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { out += esc(A[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { if (A[i].trim()) out += `<del>${esc(A[i])}</del>`; else out += esc(A[i]); i++; }
    else { out += `<ins>${esc(B[j])}</ins>`; j++; }
  }
  while (i < A.length) { if (A[i].trim()) out += `<del>${esc(A[i])}</del>`; i++; }
  while (j < B.length) { out += `<ins>${esc(B[j])}</ins>`; j++; }
  return out;
}

function openDialog(target: HTMLInputElement | HTMLTextAreaElement, ctx: { kind: string; id: string; label: string }) {
  const original = target.value;
  const instruction = el('input', { type: 'text', maxlength: 300, placeholder: 'What should change? e.g. “Shorten this introduction”', 'aria-label': 'Instruction' });
  const chips = el('div', { class: 'ai__chips' }, ...QUICK.map((q) => el('button', { type: 'button', class: 'btn btn--small', text: q, onclick: () => { instruction.value = q; void ask(); } })));
  const status = el('p', { class: 'field__hint', role: 'status', 'aria-live': 'polite' });
  const result = el('div', { class: 'ai__result', hidden: true });
  const go = el('button', { type: 'button', class: 'btn btn--primary btn--small', text: 'Get suggestion' });
  const dialog = el('dialog', { class: 'ai', 'aria-label': `Suggest an edit: ${ctx.label}` },
    el('div', { class: 'ai__head' }, el('h2', { text: `Suggest an edit · ${ctx.label}` }), el('button', { type: 'button', class: 'btn btn--small', text: 'Close', onclick: () => dialog.close() })),
    el('p', { class: 'field__hint', text: 'Only this field’s text is sent. You decide whether to use the suggestion; nothing is saved or published automatically.' }),
    el('div', { class: 'ai__ask' }, instruction, go), chips, status, result);
  dialog.addEventListener('close', () => dialog.remove());
  instruction.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); void ask(); } });
  go.onclick = () => void ask();
  async function ask() {
    if (!instruction.value.trim()) { status.textContent = 'Write what should change, or pick one of the suggestions.'; instruction.focus(); return; }
    if (!original.trim()) { status.textContent = 'This field is empty — write something first.'; return; }
    go.disabled = true; status.textContent = 'Thinking…'; result.hidden = true;
    const r = await call('/api/studio/ai', 'POST', { kind: ctx.kind, id: ctx.id, field: ctx.label, text: original, instruction: instruction.value });
    go.disabled = false;
    if (r.status !== 200) { status.textContent = `${r.json.error ?? 'No suggestion this time.'} Your text is unchanged.`; return; }
    status.textContent = r.json.provider === 'test' ? 'Test suggestion — made by the built-in test adapter, no AI model was called.' : `Suggestion from ${r.json.model}.`;
    const suggestion: string = r.json.text;
    result.hidden = false;
    result.replaceChildren(
      el('div', { class: 'ai__cols' },
        el('div', {}, el('h3', { text: 'Current' }), el('p', { class: 'ai__text', text: original })),
        el('div', {}, el('h3', { text: 'Suggested' }), Object.assign(el('p', { class: 'ai__text' }), { innerHTML: wordsDiff(original, suggestion) }))),
      el('div', { class: 'ai__actions' },
        el('button', { type: 'button', class: 'btn btn--primary btn--small', text: 'Use suggestion', onclick: () => {
          target.value = suggestion; target.dispatchEvent(new Event('input', { bubbles: true })); dialog.close(); target.focus();
          document.dispatchEvent(new CustomEvent('studio:ai-accepted', { detail: { label: ctx.label } }));
        } }),
        el('button', { type: 'button', class: 'btn btn--small', text: 'Discard', onclick: () => dialog.close() })));
  }
  document.body.append(dialog);
  dialog.showModal();
  instruction.focus();
}
