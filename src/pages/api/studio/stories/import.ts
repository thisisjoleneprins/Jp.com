import type { APIRoute } from 'astro';
import { guardApi, markPrivate } from '../../../../lib/server/auth';
import { createStory, saveDraft, getStoryDoc } from '../../../../lib/server/studio-stories';
import { importDocx } from '../../../../lib/server/word-import';
export const prerender = false;

/** Create a draft story from a Word file (form post from /studio/stories/new). */
export const POST: APIRoute = async (ctx) => {
  const see = (location: string) => { const h = new Headers({ Location: location }); markPrivate(h); return new Response(null, { status: 303, headers: h }); };
  const back = (msg: string) => see(`/studio/stories/new?error=${encodeURIComponent(msg)}`);
  const owner = await guardApi(ctx);
  if (owner instanceof Response) return owner.status === 401 ? see('/studio/login?next=/studio/stories/new') : back('Request refused.');
  let form: FormData;
  try { form = await ctx.request.formData(); } catch { return back('The upload was incomplete. Please try again.'); }
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return back('Choose a Word file (.docx).');
  if (file.size > 4_400_000) return back('This Word file is too large (max 4 MB). Remove the photos from it and try again.');
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.subarray(0, 2).toString('latin1') !== 'PK') return back('This isn’t a .docx file. In Word or Pages, choose File → Export → Word (.docx).');
  let imported;
  try { imported = await importDocx(bytes); } catch { return back('This Word file could not be read. Try saving it again as .docx.'); }
  if (!imported.body.length) return back('No text was found in this Word file.');
  const title = String(form.get('title') ?? '').trim() || imported.title || file.name.replace(/\.docx$/i, '');
  const created = await createStory({ title, collection: String(form.get('collection') ?? '') }, owner.email);
  if (!created.ok) return back(created.error);
  const doc = await getStoryDoc(created.id);
  const saved = await saveDraft(created.id, doc!.version, { title, subtitle: '', excerpt: '', collection: doc!.draft.collection, mainImage: '', body: imported.body }, owner.email);
  if (!saved.ok) return back(saved.error);
  return see(`/studio/stories/${created.id}?created&imported=${encodeURIComponent(file.name.slice(0, 80))}`);
};
