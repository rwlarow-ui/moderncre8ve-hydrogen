/** Initial context is dated, not a claim of current artifact contents. */
export const OPS_SECTIONS = [
  "todos",
  "daily",
  "catalog",
  "marketing",
  "sales",
  "tech",
  "brand",
];
const source = (
  id,
  section,
  title,
  artifactId,
  date,
  summary,
  visibility = "team",
  status = "current",
) => ({
  id,
  section,
  title,
  url: `https://claude.ai/artifact/${artifactId}`,
  date,
  summary,
  visibility,
  status,
  freshnessDays:
    section === "daily" || section === "todos"
      ? 1
      : section === "catalog"
        ? 3
        : section === "brand"
          ? 90
          : section === "tech"
            ? 30
            : 7,
});
export const OPS_SOURCES = [
  source(
    "rob-todos",
    "todos",
    "Rob’s to-dos",
    "Hrzg53T6XdHe8XdTCwayXU",
    "2026-12-13",
    "Ops Hub checklist from the December 13 hand-off: PRs to approve, the secret steps only Rob can do (request form token, PO email sender, ChatGPT hub retirement) in order, and the decisions waiting on him. Republished twice a day by a scheduled Claude task.",
    "owner",
  ),
  source(
    "catalog-todos",
    "catalog",
    "Catalog to-dos",
    "R2RV5rj8Q4KRNrkFg49sKx",
    "2026-12-19",
    "41 of the 64 rollout products are live, 22 are Draft and 1 is Archived. Open: confirm prices on the 28 request-only products activated in December (3 on December 4, 25 on December 16) and fix their copy; decide the Santa Monica Large consolidation, which is live without its review; approve the imported chair prices (cost plus 50% teaser, unconfirmed); clear the findings from the failed November 26 reviews; decide the five Unlisted products with live pages; check Shopify Catalog and AI channel listings for request-only products and close the gap for carts made outside the site.",
  ),
  source(
    "wave-2-push-plan",
    "catalog",
    "Wave 2 single-push plan",
    "DkRj6CT3n7XpCWrQNxAW6o",
    "2026-11-20",
    "Wave 2 plan, last refreshed December 9. As of December 19 four of the ten products are live as request-only (the Kineko TV stand was activated December 16, after the plan was written) and six are still Draft. What still blocks each, the pricing and FSC decisions needed first, the push-day sequence and the Shopify Admin checklist. No push date set.",
    "team",
    "draft",
  ),
  source(
    "catalog-cleanup",
    "catalog",
    "Product Catalog Cleanup",
    "3UNmgxHKarZTDrAYfnzQC4",
    "2026-11-09",
    "October audit: Santa Monica dining-table price grid, product descriptions, lead times, messaging, redirects, handles and collection metadata. Replaced by Catalog to-dos.",
    "team",
    "historical",
  ),
  source(
    "december-calendar",
    "marketing",
    "December content calendar",
    "1rU9CFNVgRGUHG4Kk5anD5",
    "2026-11-12",
    "Draft Instagram and Facebook content for Tuesdays, Thursdays and Sundays, plus two text-only emails. Awaiting real-home photos, a wax last-order date and a decision about promoting limited wax stock.",
    "team",
    "draft",
  ),
  source(
    "seo-visibility",
    "marketing",
    "SEO & AI visibility",
    "H94tPwe4zQA9jkm3ktjMwH",
    "2026-12-07",
    "Snapshot rechecked December 7: all 99 URLs load, 16 live products, crawler access and structured data good. Open: Houzz still shows the old Beachwood address and phone, and Coffee Tables and Custom Made Furniture are published but empty (noindex). Next recheck December 18.",
  ),
  source(
    "trade-pipeline",
    "sales",
    "Trade pipeline",
    "39UMR8H4bcLXpAH6jx6nQV",
    "2026-11-04",
    "Dated pipeline: verify the custom extension-table quote reply and unsent design/construction outreach. Trade discount, chair claims and Barkman restaurant-run capacity require decisions.",
  ),
  source(
    "daily-dashboard",
    "daily",
    "Rob’s Daily Dashboard",
    "D3vDk8zszVCWuNQBG1JdUY",
    "2026-11-12",
    "Paid unshipped orders, weekly sales and team/Barkman threads. Production stages have no authoritative source yet. Historical: the Daily tab shows this live.",
    "owner",
    "historical",
  ),
  source(
    "daybook",
    "daily",
    "Rob’s Daybook",
    "UwSzDKxSjcMDSN94bFnvgd",
    "2026-11-12",
    "Next seven days of Google Calendar and unread Primary Gmail. Available to both Ops owners. Historical: the Daily tab shows this live.",
    "owner",
    "historical",
  ),
  source(
    "brief-2026-11-12",
    "daily",
    "Morning brief · November 12",
    "TEY2GfRPemjqboobKQPCN6",
    "2026-11-12",
    "Dated brief: Barkman payment for orders 1834/1835, missing GA4 sessions and Xin Yean shipment timing. Verify current status before acting.",
    "owner",
    "historical",
  ),
  source(
    "brief-2026-11-01",
    "daily",
    "Sunday brief · November 1",
    "Lf52xTqNQo6kK4aUJ18Xwe",
    "2026-11-01",
    "Dated brief: custom dining-booth callback; dealer paperwork and Capri quote recorded as resolved at that time.",
    "owner",
    "historical",
  ),
  source(
    "debt-register",
    "tech",
    "Debt Register",
    "UN6CYadovkS4S62GUNNxpg",
    "2026-12-10",
    "Summary of docs/tech-debt-2026-10.md at the repository head: 25 items, four resolved (#1, #6, #10, #16). The repository file is the register of record; re-check an item against the code before treating it as open.",
  ),
  source(
    "replacing-weaverse",
    "tech",
    "Replacing Weaverse",
    "81nCX7mGoHtk1ZBCR7Zqaq",
    "2026-08-25",
    "Historical platform research. This storefront already uses the in-repository page builder.",
    "team",
    "historical",
  ),
  source(
    "design-system",
    "brand",
    "ModernCre8ve design system",
    "H49MeNrFxcLRqt9whArVdo",
    "2026-10-09",
    "November 20 export: voice, email signature and quote template. Its colours and fonts (Jost, Spectral, emerald) predate the storefront restyle; the site now uses Schibsted Grotesk and the palette in the repository’s brand skill, which takes precedence.",
  ),
];
export function visibleSources(user, section) {
  return OPS_SOURCES.filter(
    (item) =>
      (!section || item.section === section) &&
      (item.visibility === "team" || user.role === "owner"),
  );
}
export function requireSource(id, user) {
  const source = visibleSources(user).find((item) => item.id === id);
  if (!source) throw new Response("Source not found", { status: 404 });
  return source;
}
