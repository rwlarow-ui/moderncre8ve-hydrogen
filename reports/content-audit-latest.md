# Content Audit

Generated: 2026-12-03T15:43:39.852Z

## Summary

- Audited URLs: 91
- Flagged live URLs: 6
- Source-only findings: 5
- Severity counts: critical 0, high 0, medium 9, low 2

## Highest Priority Live Findings

- [medium] product https://moderncre8ve.com/products/copy-of-santa-monica-bench-modern-walnut-bench -> suspicious_handle_or_slug
  Evidence: Handle `copy-of-santa-monica-bench-modern-walnut-bench` still contains a copy-of prefix. | Storefront product "The Santa Monica Bench - Modern Walnut Bench" exists with description length 1794.
  Source: Published product route
  Fix: Confirm the published handle is intentional. If not, create a clean canonical handle and redirect the old URL.
- [low] page https://moderncre8ve.com/pages/trade-1 -> suspicious_handle_or_slug
  Evidence: Handle `trade-1` looks like a duplicate page slug. | Storefront page "TRADE" exists with body length 0.
  Source: Mapped page definition: app/page-builder/pages/trade; published page route
  Fix: Confirm the published handle is intentional. If not, create a clean canonical handle and redirect the old URL.

## Source Risks

- [medium] https://moderncre8ve.com/pages/cleveland-workshop-showroom -> no_repo_fallback
  Evidence: Page handle `cleveland-workshop-showroom` is present in the live sitemap but not mapped in app/page-builder/pages/index.ts. | Storefront page "Visit Our Cleveland Workshop & Showroom" exists with body length 2761.
  Fix: Either add a page definition for this handle or confirm the default page template is intended.
- [medium] https://moderncre8ve.com/pages/custom-kitchen-cabinets-cleveland -> no_repo_fallback
  Evidence: Page handle `custom-kitchen-cabinets-cleveland` is present in the live sitemap but not mapped in app/page-builder/pages/index.ts. | Storefront page "Cleveland Custom Cabinets | Tailored to Your Style and Space" exists with body length 865.
  Fix: Either add a page definition for this handle or confirm the default page template is intended.
- [medium] https://moderncre8ve.com/pages/privacy-policy -> no_repo_fallback
  Evidence: Page handle `privacy-policy` is present in the live sitemap but not mapped in app/page-builder/pages/index.ts. | Storefront page "Privacy Policy" exists with body length 60295.
  Fix: Either add a page definition for this handle or confirm the default page template is intended.
- [medium] https://moderncre8ve.com/pages/terms-of-service -> no_repo_fallback
  Evidence: Page handle `terms-of-service` is present in the live sitemap but not mapped in app/page-builder/pages/index.ts. | Storefront page "Terms of Service" exists with body length 22044.
  Fix: Either add a page definition for this handle or confirm the default page template is intended.
- [medium] app/page-builder/pages/homepage.ts -> page_definition_empty_fields
  Evidence: app/page-builder/pages/homepage.ts contains 1 empty string field(s). | Empty field: product
  Fix: Fill or remove empty content fields so mapped pages do not render blank components.
- [medium] app/page-builder/pages/press.ts -> page_definition_empty_fields
  Evidence: app/page-builder/pages/press.ts contains 9 empty string field(s). | Empty field: content | Empty field: content | Empty field: content | Empty field: content | Empty field: content | Empty field: content | Empty field: content | Empty field: content | Empty field: content
  Fix: Fill or remove empty content fields so mapped pages do not render blank components.
- [medium] app/sections/image-with-text/image.tsx -> source_placeholder_image_fallback
  Evidence: app/sections/image-with-text/image.tsx:60 contains "IMAGES_PLACEHOLDERS.image".
  Fix: Require a real image for published sections or render nothing instead of a placeholder asset.
- [medium] app/sections/slideshow/slide.tsx -> source_placeholder_image_fallback
  Evidence: app/sections/slideshow/slide.tsx:466 contains "IMAGES_PLACEHOLDERS.banner_1".
  Fix: Guard published slideshow slides so missing images do not fall back to placeholder banners.
- [low] app/page-builder/pages/default-product.ts -> page_definition_demo_markers
  Evidence: app/page-builder/pages/default-product.ts contains marker hits: \bplaceholder\b.
  Fix: Confirm these marker strings are not production-facing copy, then remove or replace them if they are placeholders.

## Flagged URL Inventory

- product https://moderncre8ve.com/products/copy-of-santa-monica-bench-modern-walnut-bench
  Findings: suspicious_handle_or_slug
- page https://moderncre8ve.com/pages/custom-kitchen-cabinets-cleveland
  Findings: no_repo_fallback
- page https://moderncre8ve.com/pages/terms-of-service
  Findings: no_repo_fallback
- page https://moderncre8ve.com/pages/privacy-policy
  Findings: no_repo_fallback
- page https://moderncre8ve.com/pages/trade-1
  Findings: suspicious_handle_or_slug
- page https://moderncre8ve.com/pages/cleveland-workshop-showroom
  Findings: no_repo_fallback

