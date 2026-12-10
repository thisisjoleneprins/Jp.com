import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../../lib/server/auth';
import { replaceImage } from '../../../../../lib/server/studio-images';
import { MAX_UPLOAD_BYTES } from '../../../../../lib/server/image-pipeline';
export const prerender = false;

/** Replace the file: multipart `file`, `version`, optional `aspect`. The original stays if anything fails. */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  if (Number(ctx.request.headers.get('content-length') ?? 0) > MAX_UPLOAD_BYTES + 200_000) return json({ error: 'This file is too large. Please use an image under 4 MB. The current image is unchanged.' }, 413);
  let form: FormData;
  try { form = await ctx.request.formData(); } catch { return json({ error: 'The upload was incomplete. The current image is unchanged.' }, 400); }
  const file = form.get('file');
  const version = Number(form.get('version'));
  if (!(file instanceof File) || !Number.isInteger(version)) return json({ error: 'Choose an image file. The current image is unchanged.' }, 400);
  try {
    const r = await replaceImage(ctx.params.id ?? '', version, file, { aspect: String(form.get('aspect') ?? '') }, owner.email);
    return r.ok ? json(r) : json(r, r.status);
  } catch (err) {
    console.error('studio replace error:', (err as Error).message);
    return json({ error: 'The replacement failed. The current image is unchanged — try again.' }, 500);
  }
};
