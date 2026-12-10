/**
 * "Import from Word" (milestone 3B): turn a .docx into story blocks. Headings → headings, Quote styles →
 * pull quotes, bullet/numbered lists → lists, footnotes → notes, everything else → paragraphs. Photos inside the
 * document are not imported (choose them from the library). The result is a private draft, checked before publish.
 */
import mammoth from 'mammoth';

const decode = (s: string) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, ' ').trim();

export interface Imported { title?: string; body: { type: string; text?: string; items?: string[] }[]; warnings: string[] }

export async function importDocx(buffer: Buffer): Promise<Imported> {
  const result = await mammoth.convertToHtml({ buffer }, {
    styleMap: ["p[style-name='Quote'] => blockquote:fresh", "p[style-name='Intense Quote'] => blockquote:fresh", "p[style-name='Title'] => h1:fresh"],
    convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
  });
  const html = result.value;
  const body: Imported['body'] = [];
  let title: string | undefined;
  const notes: string[] = [];
  const re = /<(h[1-6]|p|blockquote|ul|ol)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  for (const m of html.matchAll(re)) {
    const tag = m[1].toLowerCase(), inner = m[3];
    if (tag === 'ul' || tag === 'ol') {
      const items = [...inner.matchAll(/<li(\s[^>]*)?>([\s\S]*?)<\/li>/gi)].map((li) => ({ id: li[1] ?? '', text: decode(li[2].replace(/<a[^>]*href="#footnote-ref[^"]*"[^>]*>.*?<\/a>/gi, '')) })).filter((x) => x.text);
      if (items.length && items.every((x) => /footnote|endnote/.test(x.id))) notes.push(...items.map((x) => x.text));
      else if (items.length) body.push({ type: 'list', items: items.map((x) => x.text) });
      continue;
    }
    const text = decode(inner.replace(/<sup>[\s\S]*?<\/sup>/gi, ''));
    if (!text) continue;
    if (tag === 'h1' && !title && !body.length) { title = text; continue; }
    if (tag.startsWith('h')) body.push({ type: 'heading', text });
    else if (tag === 'blockquote') body.push({ type: 'quote', text });
    else body.push({ type: 'paragraph', text });
  }
  if (notes.length) body.push({ type: 'notes', items: notes });
  const warnings = result.messages.filter((x) => x.type === 'warning').map((x) => x.message).slice(0, 5);
  if (/<img/i.test(html)) warnings.push('Photos in the Word file were not imported — choose them from the library.');
  return { title, body, warnings };
}
