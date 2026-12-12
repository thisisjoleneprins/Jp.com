import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { preview } from '../../../../../lib/server/newsletter/campaigns';
export const prerender = false;

/** The email exactly as it would be built from the saved draft (or the approved snapshot): { subject, html, text }. */
export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const r = await preview(ctx.params.id ?? '', 'preview');
  return r ? json({ subject: r.subject, html: r.html, text: r.text, version: r.campaign.version }) : json({ error: 'This issue no longer exists.' }, 404);
};
