/**
 * AI suggestions for one field at a time (milestone 3B). Provider: Anthropic Messages API when ANTHROPIC_API_KEY is
 * set (model AI_MODEL, default claude-sonnet-5-5); AI_PROVIDER=test uses a labelled, deterministic test adapter.
 * The model only ever sees the selected text and the instruction, returns structured JSON, and its answer is
 * validated (non-empty, sensible length, links/emails/numbers preserved). It cannot save or publish anything.
 */
import { getSecret } from 'astro:env/server';

export interface Suggestion { text: string; provider: 'anthropic' | 'test'; model: string }
export class AiError extends Error { constructor(message: string, public status = 502) { super(message); } }

export function aiProvider(): 'anthropic' | 'test' | null {
  const p = getSecret('AI_PROVIDER')?.trim().toLowerCase();
  if (p === 'test') return 'test';
  if (getSecret('ANTHROPIC_API_KEY')) return 'anthropic';
  return null;
}

const SYSTEM = `You help Jolene Prins edit text on her personal website (she is a coach in Amsterdam who writes about life between Dutch and Indian culture). You receive ONE piece of text from one field and an instruction.
Rules:
- Change only what the instruction asks. Keep her voice, first person, and British/Dutch-English spelling as written.
- Keep every fact, name, place, number, date, quotation, email address and link exactly as they are.
- Do not add new facts, claims, hashtags or emojis. Plain text only: no Markdown, no surrounding quotes.
- Reply with JSON only: {"text": "<the edited text>"}`;

const keepers = (s: string) => [...s.matchAll(/https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.]+|\b\d[\d.,:]*\b/g)].map((m) => m[0].replace(/[.,]$/, ''));

export function validate(original: string, text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) throw new AiError('The suggestion came back empty.');
  const t = text.trim().replace(/^["“]|["”]$/g, '');
  if (t.length > Math.max(original.length * 2.5, original.length + 600)) throw new AiError('The suggestion was much longer than the original, so it was not used.');
  const lost = keepers(original).filter((k) => !t.includes(k));
  if (lost.length) throw new AiError(`The suggestion dropped ${lost.slice(0, 2).join(', ')}, so it was not used.`);
  return t;
}

function testAdapter(text: string, instruction: string): string {
  const i = instruction.toLowerCase();
  if (/short|trim|concise|cut/.test(i)) {
    const sentences = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) ?? [text];
    const keep = Math.max(1, Math.ceil(sentences.length / 2));
    return sentences.slice(0, keep).join('').trim();
  }
  if (/spell|grammar|typo/.test(i)) return text.replace(/\s{2,}/g, ' ').replace(/\bi\b/g, 'I').replace(/(^|[.!?]\s+)([a-z])/g, (_, a, b) => a + b.toUpperCase()).trim();
  return text.replace(/\s{2,}/g, ' ').trim() + ' (test suggestion)';
}

export async function suggest(input: { text: string; instruction: string; field: string }): Promise<Suggestion> {
  const provider = aiProvider();
  if (!provider) throw new AiError('AI suggestions are not switched on yet (no ANTHROPIC_API_KEY). You can still edit everything by hand.', 503);
  if (provider === 'test') return { text: validate(input.text, testAdapter(input.text, input.instruction)), provider, model: 'test adapter' };
  const model = getSecret('AI_MODEL')?.trim() || 'claude-sonnet-5-5';
  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': getSecret('ANTHROPIC_API_KEY')!, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: 2000, system: SYSTEM, messages: [{ role: 'user', content: JSON.stringify({ field: input.field, instruction: input.instruction, text: input.text }) }] }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    throw new AiError((e as Error).name === 'TimeoutError' ? 'The AI took too long to answer. Try again, or edit by hand.' : 'The AI service could not be reached. Try again later, or edit by hand.');
  }
  if (!res.ok) throw new AiError(res.status === 401 ? 'The AI key is not valid. Check ANTHROPIC_API_KEY.' : `The AI service answered with an error (${res.status}). Try again later.`);
  const body = await res.json().catch(() => null);
  const raw = body?.content?.find?.((c: any) => c.type === 'text')?.text ?? '';
  let parsed: any;
  try { parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch { throw new AiError('The AI answer was not in the expected format, so it was not used.'); }
  return { text: validate(input.text, parsed?.text), provider, model };
}
