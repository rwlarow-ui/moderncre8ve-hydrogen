# Catalog rollout acceptance review · November 26, 2026

**Reviewer:** Codex · **Recorded:** 2026-11-26T16:30:35.578Z

None of the five recorded batch reviews passed acceptance. All 60 rollout dispositions remain held. Shopify returned nine released and four protected products active, all on MODERNCRE8VE (291307159851), and 51 drafts absent from that publication. The [Shopify snapshot](snapshot-2026-11-26T16-20-26.000Z.json) records all 668 variants and exact publication IDs. The wax stock count fell from six to five since the November 20 snapshot. It was the only changed product record.

## Released products

All nine pages returned HTTP 200 at desktop and iPhone 13 viewport sizes in Chrome. Each loaded its primary image, had a self-canonical indexable URL, and was found in the listed collection, storefront search, and the [product sitemap](https://moderncre8ve.com/sitemap/products/1.xml). No horizontal overflow was observed.

All 102 released variant URLs displayed the Shopify price and expected option controls. The 73 variants on standard purchase pages rendered the matching variant ID in the Add to Cart form. The 29 request-only configurations displayed prices and no main Add to Cart form. All 102 are available for sale in Shopify. Product JSON-LD listed InStock on standard pages and omitted availability on the request-only pages. The default pages generally emitted a subset of offers.

| Product | Variants and Shopify prices | Publications | Live collection and search | Cart or request evidence |
| --- | ---: | ---: | --- | --- |
| [Vista table](https://moderncre8ve.com/products/scandinavian-dining-table-extendable-dining-table) | 36 · $3,550–$8,175 | 10 | [mid-century-modern-dining-tables](https://moderncre8ve.com/collections/mid-century-modern-dining-tables) / [Vista](https://moderncre8ve.com/search?q=Vista) | Guest cart $5,025 and checkout HTTP 302 |
| [Bosco bed](https://moderncre8ve.com/products/bosco-walnut-mid-century-modern-bed-handmade) | 20 · $3,350–$5,350 | 10 | [modern-bed-frames](https://moderncre8ve.com/collections/modern-bed-frames) / [Bosco](https://moderncre8ve.com/search?q=Bosco) | Guest cart $4,600 and checkout HTTP 302 |
| [Warwick bed](https://moderncre8ve.com/products/scandinavian-solid-hardwood-bed-frame) | 12 · $3,450–$5,350 | 9 | [modern-bed-frames](https://moderncre8ve.com/collections/modern-bed-frames) / [Warwick](https://moderncre8ve.com/search?q=Warwick) | Request form opened for Queen / Maple at $3,925 |
| [Lareaux’s Cure All](https://moderncre8ve.com/products/lareauxs-furniture-wax) | 1 · $24.97 | 3 | [housewares](https://moderncre8ve.com/collections/housewares) / [Lareaux](https://moderncre8ve.com/search?q=Lareaux) | Guest cart $24.97 and checkout HTTP 302 |
| [Haven credenza](https://moderncre8ve.com/products/the-haven-a-mid-century-modern-credenza) | 1 · $4,500 | 10 | [mid-century-modern-credenza](https://moderncre8ve.com/collections/mid-century-modern-credenza) / [Haven](https://moderncre8ve.com/search?q=Haven) | Request form opened at $4,500 |
| [Vista chairs](https://moderncre8ve.com/products/the-vista-modern-dining-chair) | 5 · $249–$349 | 10 | [modern-dining-chairs](https://moderncre8ve.com/collections/modern-dining-chairs) / [Vista](https://moderncre8ve.com/search?q=Vista) | Guest cart $349 and checkout HTTP 302 |
| [Seymour chair](https://moderncre8ve.com/products/the-seymour-modern-dining-chair) | 3 · $299 | 9 | [modern-dining-chairs](https://moderncre8ve.com/collections/modern-dining-chairs) / [Seymour](https://moderncre8ve.com/search?q=Seymour) | Guest cart $299 and checkout HTTP 302 |
| [Vermonter bench](https://moderncre8ve.com/products/contemporary-dining-bench-vermonter) | 16 · $1,300–$2,100 | 10 | [benches](https://moderncre8ve.com/collections/benches) / [Vermonter](https://moderncre8ve.com/search?q=Vermonter) | Request form opened for 52 x 14 x 18 / Walnut at $1,300 |
| [Santa Monica bench](https://moderncre8ve.com/products/copy-of-santa-monica-bench-modern-walnut-bench) | 8 · $1,200–$1,800 | 2 | [benches](https://moderncre8ve.com/collections/benches) / [Santa Monica](https://moderncre8ve.com/search?q=Santa%20Monica) | Guest cart $1,200 and checkout HTTP 302 |

Six standard products added successfully at the displayed prices in isolated guest carts. After saving the available delivery-details deferral where needed, the checkout host returned HTTP 302 from its cart handoff endpoint. The Vista table’s tested $5,025 configuration had zero recorded stock and inventory tracking off. The hydrated Vista session also displayed the matching cart drawer line. No order was placed.

### Findings by product

- **Vista table**. The FSC claim needs substantiation.
- **Bosco bed**. Barkman quotes for Twin and California King remain pending under ADR-0007.
- **Warwick bed**. The specification panel lists walnut and storage options. Shopify has four wood choices and no storage variants. The FSC claim needs substantiation.
- **Lareaux’s Cure All**. The lead-time box says 3–5 business days and the description says 3–7. The Shipping panel mentions white-glove assembly, and the wax-only cart requires furniture delivery details. The standard-ground shipping rate and estimate remain pending.
- **Haven credenza**. Shopify marks the untracked zero-stock variant available for sale while Hydrogen presents a request-only flow.
- **Vista chairs**. FSC and sets-of-2/4/6 copy need confirmation. At least one untracked variant reports −8 in Shopify.
- **Seymour chair**. Found in Modern Dining Chairs and storefront search. Shopify does not assign it to the all-products collection.
- **Vermonter bench**. The FSC claim needs substantiation. Shopify marks all 16 untracked zero-stock variants available for sale while Hydrogen presents a request-only flow.
- **Santa Monica bench**. The FSC claim and untracked CONTINUE policy need owner confirmation. Publication matches the owner’s two-channel direction recorded in the batch.

Eight releases are on more than two publications. The Santa Monica bench is on Online Store and MODERNCRE8VE, as directed by the owner. The release checklist specifies MODERNCRE8VE only unless otherwise directed.

## Pending checks

- **Analytics**. The Shopify privacy API confirmed the analytics grant on the homepage. On the product page the clean Vista session reported Shopify analytics processing allowed and explicit visitor choice unset. Observed GA4 collection events numbered 0. The browser queued view_item, add_to_cart and begin_checkout. The test queued an add_to_cart value of $0 for a $5,025 line and omitted its item price. Delivery and payload validation remain pending.
- **Request-only enforcement and delivery**. The three request forms opened with the sampled selection and price. Successful submission and owner notification remain unverified. The November 24 review documented a checkout bypass outside Hydrogen. The current Admin data still shows all 29 request-only variants as saleable and no new cross-channel checkout test was run.
- **Unavailable variant**. No released or protected variant was unavailable in Shopify. The in-scope sold-out control remains pending.
- **Wax shipping**. The delivery-details deferral allowed the handoff. A standard-ground rate and delivery estimate remain pending.
- **Owner approvals and copy**. Pricing/margin, fulfillment, specifications, origin, inventory, content, imagery and merchandising acceptance remain pending. Specs were inspected where present. Vista chairs, Seymour and Santa Monica bench lacked a separate Specifications accordion. Full image-gallery and origin-claim reviews remain pending.

## Protected products

All four remained active and published to MODERNCRE8VE. Each had its primary image, self-canonical URL, collection/search and sitemap discovery, and a matching guest cart line.

| Product | Desktop / mobile HTTP | Guest cart line |
| --- | --- | ---: |
| [Bossa Nova](https://moderncre8ve.com/products/bossa-nova-modern-dining-table-small-handmade-ohio) | 200 / 200 | $5,025 |
| [Santa Monica table](https://moderncre8ve.com/products/the-santa-monica-mid-century-modern-dining-table) | 200 / 200 | $5,025 |
| [Payne table](https://moderncre8ve.com/products/payne-oval-extendable-dining-table-for-6-8) | 200 / 200 | $5,025 |
| [Mansfield bed](https://moderncre8ve.com/products/minimalist-bed-frame-ohio) | 200 / 200 | $4,600 |

## Held drafts and consolidation

Fifty of 51 draft URLs returned the expected noindex “This piece is being refreshed” 404. [Sputnik Mixed](https://moderncre8ve.com/products/sputnik-mixed) returned HTTP 301 to [a homepage anchor](https://moderncre8ve.com/#seogid93631) and landed on the indexable homepage. No draft product URL appeared in the product sitemap or in links checked on the sampled product and collection pages. The Sputnik redirect and the sitewide link and origin-claim checks remain pending.

All five consolidation candidates remain draft. Variant-by-variant destination equivalence, approved prices and redirect acceptance remain pending. The source records retain their existing owners, blockers and dates.
