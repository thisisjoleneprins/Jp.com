/**
 * Newsletter issue email (Phase 5B). One snapshot → the Studio preview, the test email and the real issue, so what
 * Jolene approves is what readers get. Editable text is escaped (including Resend's {{{…}}} placeholders, so a typed
 * brace can never become a merge tag). Only the real issue carries Resend's unsubscribe link; previews and tests show an
 * inert, labelled stand-in instead.
 */
export interface IssueSnapshot {
  ref: string;
  subject: string;
  previewText: string;
  intro: string;
  brand: string;
  origin: string;
  collectionLabel: string;
  senderDetails?: string;
  storyVersion: number;
  story: { id: string; title: string; subtitle?: string; excerpt: string; url: string; image?: { src: string; alt: string; credit?: string; width: number; height: number } };
}
export type RenderMode = 'preview' | 'test' | 'live';

const esc = (s: string) => s.replace(/[&<>"'{}]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '{': '&#123;', '}': '&#125;' })[c]!);
const plain = (s: string) => { let t = s; while (/\{\{|\}\}/.test(t)) t = t.replace(/\{\{/g, '{ {').replace(/\}\}/g, '} }'); return t; };
const paras = (s: string) => s.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
export const UNSUBSCRIBE_PLACEHOLDER = '{{{RESEND_UNSUBSCRIBE_URL}}}';
const INERT = 'Unsubscribe or change collections (this link works in the real issue)';

export function renderIssue(s: IssueSnapshot, mode: RenderMode) {
  const subject = mode === 'test' ? `[Test] ${s.subject}` : s.subject;
  const intro = paras(s.intro);
  const live = mode === 'live';
  const unsubHtml = live
    ? `<a href="${UNSUBSCRIBE_PLACEHOLDER}" style="color:#140404;">Unsubscribe or change which collections you receive</a>`
    : `<span style="color:#6b6464;text-decoration:underline;" title="Inactive in previews and tests" aria-label="${esc(INERT)}">${esc(INERT)}</span>`;
  const banner = mode === 'test'
    ? `<tr><td style="padding:12px 32px;background:#fff8ea;border-bottom:1px solid #e9d8b5;font-size:13px;line-height:19px;color:#6b4400;"><strong>Test email</strong> — sent only to the test inbox, not to subscribers. Links to the story are real; the unsubscribe link is inactive.</td></tr>`
    : mode === 'preview'
      ? `<tr><td style="padding:12px 32px;background:#eef2f7;border-bottom:1px solid #d3dbe6;font-size:13px;line-height:19px;color:#28384d;"><strong>Preview</strong> — nothing has been sent.</td></tr>`
      : '';
  const img = s.story.image;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f5efeb;color:#140404;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(s.previewText)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5efeb;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;">
${banner}
<tr><td style="padding:28px 32px 4px;"><a href="${esc(s.origin)}/" style="font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:700;color:#140404;text-decoration:none;">${esc(s.brand)}</a></td></tr>
<tr><td style="padding:0 32px 20px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#6b6464;">${esc(s.collectionLabel)}</td></tr>
${intro.length ? `<tr><td style="padding:0 32px 8px;font-size:16px;line-height:25px;">${intro.map((p) => `<p style="margin:0 0 14px;">${esc(p)}</p>`).join('')}</td></tr>` : ''}
${img ? `<tr><td style="padding:8px 32px 0;"><a href="${esc(s.story.url)}"><img src="${esc(img.src)}" width="536" alt="${esc(img.alt)}" style="display:block;width:100%;max-width:536px;height:auto;border:0;background:#e9e2dd;"></a>${img.credit ? `<p style="margin:6px 0 0;font-size:12px;line-height:17px;color:#6b6464;">${esc(img.credit)}</p>` : ''}</td></tr>` : ''}
<tr><td style="padding:20px 32px 0;">
<h1 style="margin:0 0 6px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:34px;font-weight:700;"><a href="${esc(s.story.url)}" style="color:#140404;text-decoration:none;">${esc(s.story.title)}</a></h1>
${s.story.subtitle ? `<p style="margin:0 0 10px;font-size:17px;line-height:24px;color:#3a2a2a;">${esc(s.story.subtitle)}</p>` : ''}
<p style="margin:0 0 22px;font-size:16px;line-height:25px;">${esc(s.story.excerpt)}</p>
</td></tr>
<tr><td style="padding:0 32px 32px;"><a href="${esc(s.story.url)}" style="display:inline-block;background:#140404;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:.02em;text-transform:uppercase;padding:14px 26px;border-radius:999px;">Read the story</a></td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid #eee6e1;font-size:12px;line-height:18px;color:#6b6464;">
<p style="margin:0 0 8px;">You’re receiving this because you subscribed to ${esc(s.collectionLabel)} at <a href="${esc(s.origin)}/" style="color:#140404;">${esc(s.origin.replace(/^https:\/\//, ''))}</a>.</p>
<p style="margin:0 0 8px;">${unsubHtml}</p>
<p style="margin:0;">${esc(s.senderDetails ?? `${s.brand}`)}</p>
</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    mode === 'test' ? 'TEST EMAIL — sent only to the test inbox, not to subscribers. The unsubscribe link is inactive.\n' : '',
    mode === 'preview' ? 'PREVIEW — nothing has been sent.\n' : '',
    `${plain(s.brand)} · ${plain(s.collectionLabel)}`,
    '',
    ...intro.map((p) => `${plain(p)}\n`),
    plain(s.story.title).toUpperCase(),
    s.story.subtitle ? plain(s.story.subtitle) : '',
    '',
    plain(s.story.excerpt),
    '',
    `Read the story: ${s.story.url}`,
    '',
    '—',
    `You’re receiving this because you subscribed to ${plain(s.collectionLabel)} at ${s.origin.replace(/^https:\/\//, '')}.`,
    live ? `Unsubscribe or change which collections you receive: ${UNSUBSCRIBE_PLACEHOLDER}` : `${INERT}.`,
    plain(s.senderDetails ?? s.brand),
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim() + '\n';
  return { subject, html, text };
}
