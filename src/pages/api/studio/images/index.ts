import type { APIRoute } from 'astro';
import { guardApi, json } from '../../../../lib/server/auth';
import { libraryImages } from '../../../../lib/server/studio-assets';
import { uploadImage } from '../../../../lib/server/studio-images';
import { MAX_UPLOAD_BYTES } from '../../../../lib/server/image-pipeline';
export const prerender = false;

export const GET: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  return json({ images: await libraryImages() });
};

/** Upload: multipart form with `file`, optional `alt`, `credit`, `aspect` ("w:h" to crop to a shape). */
export const POST: APIRoute = async (ctx) => {
  const owner = await guardApi(ctx); if (owner instanceof Response) return owner;
  const length = Number(ctx.request.headers.get('content-length') ?? 0);
  if (length > MAX_UPLOAD_BYTES + 200_000) return json({ error: 'This file is too large. Please use an image under 4 MB.' }, 413);
  let form: FormData;
  try { form = await ctx.request.formData(); } catch { return json({ error: 'The upload was incomplete. Please try again.' }, 400); }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return json({ error: 'Choose an image file to upload.' }, 400);
  try {
    const r = await uploadImage(file, { alt: String(form.get('alt') ?? ''), credit: String(form.get('credit') ?? ''), aspect: String(form.get('aspect') ?? '') }, owner.email);
    return r.ok ? json(r, 201) : json(r, r.status);
  } catch (err) {
    console.error('studio upload error:', (err as Error).message);
    return json({ error: 'The upload failed. Nothing was saved — try again.' }, 500);
  }
};
