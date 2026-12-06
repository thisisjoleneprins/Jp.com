# Neon setup — verification (06 Dec 2026 20:29)

Run by `scripts/neon-setup.sh` on the Mac. Project divine-mountain-77510283, branch production.

```
applied 0001_content.sql
imported 245 documents: story 29, page 5, settings 1, author 1, gallery_pair 22, media_entry 7, asset 180
PASS | connect | neon · ep-fragrant-sky-bgxvn7yx-pooler.c-9.eu-central-1.aws.neon.tech · PostgreSQL 18.7 · 664 ms
PASS | schema | content_documents, content_revisions, schema_migrations
PASS | content imported | asset 180/180, author 1/1, gallery_pair 22/22, media_entry 5/7, page 5/5, settings 1/1, story 29/29
PASS | every published file is in the database | 243 published in database · 243 in src/content · missing 0 
PASS | write → publish → read → delete | throwaway document removed with its revisions
5 pass / 5
180 assets, 1666 files checked, 0 problems
content: pulled published snapshot from neon (29 stories) → src/content
PASS | build pulled its content from Neon
PASS | / → 200, contains “Jolene”
PASS | /blog/ → 200, contains “Eavesdropping”
PASS | /blog/eavesdropping/ → 200, contains “Eavesdropping”
PASS | /blog/a-gap-year-after-40/ → 200, contains “Gap”
PASS | /media/ → 200, contains “Business”
PASS | /coaching/ → 200, contains “oaching”
applied 0001_content.sql
PASS | migrations re-run idempotently | 
PASS | import | 243 documents
PASS | re-import is idempotent | 243 revisions after two imports
PASS | import refused once the Studio has edited content | 
PASS | every published document round-trips unchanged | 243 published · missing 0 · changed 0 
PASS | drafts stay in the database | 0 draft documents held back
PASS | unpublished story leaves the snapshot | 
PASS | publishing a draft edit reaches the snapshot | 
PASS | slug constraint enforced | 
9 pass / 9
PASS | hero image /media/home-hero-poster-480.3041dd5b.avif → 200 image/avif, 16520 bytes
```
