/** Confirmation email (Phase 5A): transactional, plain and branded, with an HTML and a text part. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function confirmationEmail({ link, collections, brand }: { link: string; collections: string[]; brand: string }) {
  const list = collections.length === 2 ? `${collections[0]} and ${collections[1]}` : collections[0];
  const subject = `Please confirm your subscription to ${brand}’s stories`;
  const text = [
    `Hello,`,
    ``,
    `Someone (hopefully you) asked to receive new stories from ${brand} by email: ${list}.`,
    ``,
    `To confirm, open this link and press “Confirm subscription”. The link works for 48 hours:`,
    link,
    ``,
    `If you didn’t ask for this, ignore this email. You won’t be subscribed and won’t hear from us again.`,
    ``,
    `— ${brand}`,
  ].join('\n');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f5efeb;color:#140404;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5efeb;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'Times New Roman',serif;font-size:22px;font-weight:700;letter-spacing:.02em;">${esc(brand)}</td></tr>
<tr><td style="padding:8px 32px 0;font-size:16px;line-height:24px;">
<p style="margin:0 0 16px;">Hello,</p>
<p style="margin:0 0 16px;">Someone (hopefully you) asked to receive new stories from ${esc(brand)} by email: <strong>${esc(list)}</strong>.</p>
<p style="margin:0 0 24px;">To confirm, open the link and press “Confirm subscription”. It works for 48 hours.</p>
</td></tr>
<tr><td style="padding:0 32px 24px;"><a href="${esc(link)}" style="display:inline-block;background:#140404;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;text-transform:uppercase;padding:14px 24px;border-radius:999px;">Open the confirmation page</a></td></tr>
<tr><td style="padding:0 32px 24px;font-size:14px;line-height:21px;color:#6b6464;">
<p style="margin:0 0 12px;">If the button doesn’t work, copy this address into your browser:<br><a href="${esc(link)}" style="color:#140404;word-break:break-all;">${esc(link)}</a></p>
<p style="margin:0;">If you didn’t ask for this, ignore this email. You won’t be subscribed and won’t hear from us again.</p>
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}
