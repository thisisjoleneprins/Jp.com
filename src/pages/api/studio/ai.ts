import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../lib/server/auth';
import { suggest, AiError } from '../../../lib/server/ai';
export const prerender = false;

const recent: number[] = [];

/** One suggestion for one field: { kind, id, field, text, instruction } → { text, provider, model }. Never saves. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const input = await ctx.request.json().catch(() => null);
  const text = typeof input?.text === 'string' ? input.text : '';
  const instruction = typeof input?.instruction === 'string' ? input.instruction.trim() : '';
  if (!text.trim() || !instruction) return json({ error: 'Send the text and an instruction.' }, 400);
  if (text.length > 8000 || instruction.length > 300) return json({ error: 'This text is too long for a suggestion. Select a shorter part.' }, 413);
  const now = Date.now();
  while (recent.length && now - recent[0] > 60000) recent.shift();
  if (recent.length >= 20) return json({ error: 'That’s a lot of suggestions in a minute. Wait a moment and try again.' }, 429);
  recent.push(now);
  try {
    return json(await suggest({ text, instruction, field: String(input.field ?? 'text').slice(0, 120) }));
  } catch (e) {
    if (e instanceof AiError) return json({ error: e.message }, e.status);
    console.error('studio ai error:', (e as Error).message);
    return json({ error: 'No suggestion this time. Your text is unchanged.' }, 502);
  }
};
