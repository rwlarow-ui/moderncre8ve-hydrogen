import type { PageDefinition, PageItem } from "../types";

/**
 * The Lakewood Collection coming-soon page (`/pages/lakewood-collection`).
 * Ported from the teaser prototype in `docs/marketing/` (README there has the
 * piece list, sources and photo notes). No prices and no products: nothing here
 * is in Shopify yet, and the prices are unconfirmed. Photos live in
 * `public/images/lakewood/`.
 */
const PIECES: [slug: string, name: string, materials: string][] = [
  ["ronin-lounge-chair", "Ronin lounge chair", "Solid ash, saddle leather"],
  ["hinoki-armchair", "Hinoki armchair", "Solid ash, soaped finish"],
  ["fjord-armchair", "Fjord armchair", "Solid ash, carved seat"],
  ["cordoba-dining-chair", "Córdoba dining chair", "Solid ash, saddle leather"],
  ["wren-chair", "Wren chair", "Solid ash, woven paper cord"],
  ["linden-chair", "Linden chair", "Solid ash, ash-veneer seat"],
  ["cord-dining-chair", "Cord dining chair", "Solid ash, woven paper cord"],
  ["cord-side-chair", "Cord side chair", "Solid ash, woven paper cord"],
  [
    "cord-chair-walnut-stain",
    "Cord chair, walnut stain",
    "Solid ash, woven paper cord",
  ],
  ["stacking-chair", "Stacking chair", "Solid ash, upholstered seat"],
  [
    "upholstered-armchair",
    "Upholstered armchair",
    "Solid ash, upholstered seat",
  ],
  ["walnut-chair", "Walnut chair", "Solid walnut"],
  ["walnut-armchair", "Walnut armchair", "Solid walnut"],
  ["low-stool", "Low stool", "Solid walnut"],
  ["counter-stool", "Counter stool", "Solid walnut"],
  ["bar-stool", "Bar stool", "Solid walnut"],
  ["writing-desk", "Writing desk", "Solid ash, hanging drawers"],
];

const pieceItems: PageItem[] = PIECES.map(([slug, name, materials]) => ({
  id: `lakewood-piece-${slug}`,
  type: "coming-soon-piece",
  data: {
    imageSrc: `/images/lakewood/${slug}.jpg`,
    name,
    materials,
    wide: slug === "writing-desk",
  },
}));

export const lakewoodCollection: PageDefinition = {
  rootId: "lakewood-root",
  items: [
    {
      id: "lakewood-root",
      type: "main",
      children: [{ id: "lakewood-collection" }, { id: "notify" }],
    },
    {
      id: "lakewood-collection",
      type: "coming-soon-collection",
      children: pieceItems.map(({ id }) => ({ id })),
      data: {
        eyebrow: "Coming winter 2027",
        heading: "The Lakewood Collection",
        lede: "Thirteen chairs, three stools and a desk in solid ash and walnut.",
        buttonText: "Notify me at launch",
        buttonLink: "#notify",
      },
    },
    ...pieceItems,
    {
      id: "notify",
      type: "newsletter",
      children: [
        { id: "notify-heading" },
        { id: "notify-text" },
        { id: "notify-form" },
      ],
      // `id` becomes the element id, the target of the header's "#notify" button.
      data: { id: "notify", gap: 20, verticalPadding: "large" },
    },
    {
      id: "notify-heading",
      type: "heading",
      data: { content: "Be first to see Lakewood", as: "h2" },
    },
    {
      id: "notify-text",
      type: "paragraph",
      data: {
        content:
          "Leave your email and we'll tell you when the collection launches.",
      },
    },
    {
      id: "notify-form",
      type: "newsletter-form",
      data: {
        buttonText: "Notify me",
        successText: "Thank you. We'll email you at launch.",
      },
    },
  ],
};
