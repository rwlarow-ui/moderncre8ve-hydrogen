---
name: analytics-ga4
description: GA4 / Google Analytics reference for the ModernCre8ve storefront — live measurement ID, property, stream, other IDs not to use, Google Cloud project and service account, and how the SEO Truth Layer pipeline runs. Use when touching analytics, PUBLIC_GOOGLE_GTM_ID, custom-analytics.tsx, GA4 reports, or the SEO Truth Layer.
---

# Google Analytics / GTM

- **Tag ID to load (`PUBLIC_GOOGLE_GTM_ID`):** `G-08LS6GEXG3` ("g4 new"), the Google tag for property `251836602` and the ID Shopify's Google & YouTube app shows. The env var name says GTM, but the value is a Google tag ID; there is no GTM container. The **live** value is whatever Oxygen holds, rendered by `app/components/root/custom-analytics.tsx` — there is no ID in the repo. `npx shopify hydrogen env list` needs interactive auth. Keep local `.env` in step with Oxygen.
- **Stream / measurement ID in reports:** `G-G4Q4Z6MM4B` — the only data stream ("Moderncre8ve", stream 2149185054) of property `251836602`, which reports and the SEO Truth Layer read. Hits sent through the `G-08LS6GEXG3` tag arrive with `tid=G-G4Q4Z6MM4B`.
- **Do not load `G-G4Q4Z6MM4B` directly.** Tested 2026-12-10 on a bare page with only the standard snippet: `gtag('config', 'G-G4Q4Z6MM4B')` sends no hits, whichever script is loaded, and the script Google serves for that ID has no Analytics destination. `gtag('config', 'G-08LS6GEXG3')` sends `page_view` and `add_to_cart` to `www.google-analytics.com` with `tid=G-G4Q4Z6MM4B`, and they pass the site's CSP. Oxygen held `G-G4Q4Z6MM4B` from 2026-10-08 to 2026-12-10; in that time the property recorded no events from `moderncre8ve.com` (only `checkout.moderncre8ve.com`). The owner switched Oxygen to `G-08LS6GEXG3` on 2026-12-10.
- **How to check delivery:** a tag loading is not proof. Watch for `/g/collect` requests in the browser's network panel, or query the property by `hostName` — `moderncre8ve.com` must appear.
- **GA4 Property:** `251836602`
- **Other IDs:** `G-R1KFYYKE48` is the Weaverse demo ID — never use it.
- **Google Cloud Project:** `mindful-quasar-486518-r9`
- **Service Account:** `moderncre8ve-829@mindful-quasar-486518-r9.iam.gserviceaccount.com`
- **SEO Truth Layer:** source is vendored at `seo-truth-layer/`, but the pipeline **runs daily at 14:00 UTC from the separate `github.com/rwlarow-ui/moderncre8ve-seo-truth-layer` repo**. GitHub only executes workflows under the root `.github/workflows/`, so `seo-truth-layer/.github/workflows/seo-pipeline.yml` in this repo never runs. Its secrets (`GA4_PROPERTY_ID`, `GOOGLE_SA_JSON`, `RESEND_API_KEY`, `SITE_URL`) live on that other repo.
