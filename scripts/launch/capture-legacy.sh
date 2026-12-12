#!/usr/bin/env bash
# Phase 6B/6C preparation (run on the Mac): capture what Claude's workspace can't reach. Read-only: it changes nothing.
#  - the current public DNS of joleneprins.com (web, mail, SPF, DMARC, common DKIM selectors) for the 6C rollback record
#  - the old WordPress site's URL list (sitemaps) for the 6B redirect map
# Output goes to _work/ (git-ignored). DNS records are public, but keep the file private as the pre-cutover record.
set -uo pipefail
cd "$(dirname "$0")/../.."
mkdir -p _work
D=joleneprins.com; OUT=_work/dns-$D-$(date +%Y%m%d-%H%M).txt
{
  echo "# DNS snapshot of $D taken $(date -u +%FT%TZ) from $(hostname)"
  for t in NS SOA A AAAA CNAME MX TXT CAA; do echo "## $D $t"; dig +noall +answer "$D" "$t"; done
  for h in www mail autodiscover _dmarc; do for t in A AAAA CNAME TXT MX; do r=$(dig +noall +answer "$h.$D" "$t"); [ -n "$r" ] && { echo "## $h.$D $t"; echo "$r"; }; done; done
  for s in default selector1 selector2 google k1 mail dkim hostnet resend; do r=$(dig +noall +answer "$s._domainkey.$D" TXT); [ -n "$r" ] && { echo "## $s._domainkey.$D TXT"; echo "$r"; }; done
} > "$OUT"
echo "DNS snapshot: $OUT ($(grep -vc '^#' "$OUT") record lines)"
URLS=_work/legacy-urls.txt; : > "$URLS"
for sm in https://$D/sitemap_index.xml https://$D/wp-sitemap.xml https://$D/sitemap.xml https://www.$D/sitemap_index.xml; do
  body=$(curl -sL --max-time 20 "$sm") || continue
  echo "$body" | grep -o '<loc>[^<]*</loc>' | sed 's/<\/*loc>//g' | while read -r loc; do
    if [[ "$loc" == *.xml* ]]; then curl -sL --max-time 20 "$loc" | grep -o '<loc>[^<]*</loc>' | sed 's/<\/*loc>//g'; else echo "$loc"; fi
  done >> "$URLS"
done
sort -u "$URLS" -o "$URLS"
echo "Old site URLs: $URLS ($(wc -l < "$URLS") URLs)"
[ -s "$URLS" ] || echo "No sitemap found. Export the page/post list from WordPress, or from Google Search Console → Pages, into $URLS (one URL per line)."
