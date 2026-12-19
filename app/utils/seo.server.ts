import type { SeoConfig } from "@shopify/hydrogen";
import type {
  Article,
  Blog,
  Collection,
  Image,
  Page,
  Product,
  ShopPolicy,
} from "@shopify/hydrogen/storefront-api-types";
import type {
  BreadcrumbList,
  CollectionPage,
  FAQPage,
  Offer,
  WithContext,
} from "schema-dts";
import type { ProductQuery, ShopFragment } from "storefront-api.generated";
import { faq as faqPageDefinition } from "~/page-builder/pages/faq";
import type { PageDefinition } from "~/page-builder/types";
import { collectionFaqs } from "~/utils/collection-faqs";
import {
  collectionSeoDescriptions,
  collectionSeoOverrides,
} from "~/utils/collection-seo-descriptions";
import { isRequestOnly, productClass } from "~/utils/product-class";
import {
  parseProductDimensions,
  productDimensionsJsonLd,
} from "~/utils/product-dimensions";
import { productRelationsJsonLd } from "~/utils/product-relations";
import { parseProductSpecs, productSpecsJsonLd } from "~/utils/product-specs";
import { type WoodCareContent, woodCareContent } from "~/utils/wood-care";

function root({
  shop,
  url,
}: {
  shop: ShopFragment;
  url: Request["url"];
}): SeoConfig {
  return {
    title: shop?.name,
    titleTemplate: "%s | ModernCre8ve",
    description: truncate(
      shop?.description ??
        "Handcrafted modern furniture made in Cleveland, Ohio",
    ),
    handle: "@moderncre8ve",
    url,
    robots: {
      noIndex: false,
      noFollow: false,
    },
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        name: "ModernCre8ve",
        logo: shop.brand?.logo?.image?.url,
        sameAs: [
          "https://www.instagram.com/moderncre8ve",
          "https://www.facebook.com/moderncre8ve",
        ],
        url,
        potentialAction: {
          "@type": "SearchAction",
          target: `${url}search?q={search_term}`,
          query: "required name='search_term'",
        },
      },
      {
        "@context": "https://schema.org",
        "@type": "FurnitureStore",
        name: "ModernCre8ve",
        description:
          "Handcrafted modern furniture made in Cleveland, Ohio. Mid-century, Scandinavian, and Japandi designs by Amish artisans.",
        url,
        telephone: "(216) 502-0755",
        email: "info@moderncre8ve.com",
        address: {
          "@type": "PostalAddress",
          streetAddress: "1400 E 36th Street, Suite 2802A",
          addressLocality: "Cleveland",
          addressRegion: "OH",
          postalCode: "44114",
          addressCountry: "US",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: 41.5074,
          longitude: -81.6641,
        },
        openingHoursSpecification: {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "09:00",
          closes: "17:00",
        },
        priceRange: "$$",
        sameAs: [
          "https://www.instagram.com/moderncre8ve",
          "https://www.facebook.com/moderncre8ve",
        ],
      },
    ],
  };
}

function home(): SeoConfig {
  return {
    title: "Handcrafted Mid-Century Modern & Scandinavian Furniture",
    titleTemplate: "%s | ModernCre8ve",
    description:
      "Handcrafted mid-century modern, Scandinavian & Japandi furniture by Amish artisans in solid hardwoods. 12–16 week lead times. Free white glove delivery.",
    handle: "@moderncre8ve",
    robots: {
      noIndex: false,
      noFollow: false,
    },
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: "Handcrafted Mid-Century Modern & Scandinavian Furniture | ModernCre8ve",
        description:
          "Shop handcrafted mid-century modern, Scandinavian & Japandi furniture. Made by Amish artisans in solid hardwoods.",
        url: "https://moderncre8ve.com/",
      },
      {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        name: "ModernCre8ve",
        image: "https://moderncre8ve.com/logo.png",
        description:
          "Handcrafted modern furniture made in Cleveland, Ohio. Mid-century, Scandinavian, and Japandi designs built by Amish artisans in solid American hardwood.",
        url: "https://moderncre8ve.com",
        telephone: "+12165020755",
        email: "info@moderncre8ve.com",
        priceRange: "$$$$",
        address: {
          "@type": "PostalAddress",
          streetAddress: "1400 E 36th Street, Suite 2802A",
          addressLocality: "Cleveland",
          addressRegion: "OH",
          postalCode: "44114",
          addressCountry: "US",
        },
        geo: {
          "@type": "GeoCoordinates",
          latitude: 41.5074,
          longitude: -81.6641,
        },
        openingHoursSpecification: {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "09:00",
          closes: "17:00",
        },
        sameAs: [
          "https://www.instagram.com/moderncre8ve",
          "https://www.facebook.com/moderncre8ve",
        ],
      },
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: "How long does custom furniture take?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "All furniture is handcrafted to order. Please allow 12–16 weeks for production and white glove delivery. Wax products ship within 3–5 business days.",
            },
          },
          {
            "@type": "Question",
            name: "What wood species do you offer?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "We build in solid American hardwoods: walnut, white oak, maple, and cherry. All lumber is sourced from domestic mills. Over 60% of our orders are fully custom — you choose the species, dimensions, and finish.",
            },
          },
          {
            "@type": "Question",
            name: "What payment methods do you accept?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "We accept all major credit cards (Visa, Mastercard, American Express), Apple Pay, Google Pay, and Shop Pay installments.",
            },
          },
          {
            "@type": "Question",
            name: "What is your return policy?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Because each piece is handcrafted to order, we do not accept returns on custom furniture. We stand behind our craftsmanship with a one-year warranty against defects in materials and workmanship. Please report any delivery damage within 72 hours of delivery.",
            },
          },
          {
            "@type": "Question",
            name: "How does shipping work?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "We offer free white glove in-home delivery with assembly for 95%+ of orders. Our delivery team will bring your furniture inside, assemble it, and remove all packaging.",
            },
          },
        ],
      },
    ],
  };
}

/** The wood-care content for a housewares product, if it has any. */
function woodCareFor(
  productData: ProductQuery["product"] | null | undefined,
): WoodCareContent | undefined {
  return productData && productClass(productData) === "housewares"
    ? woodCareContent(productData.handle)
    : undefined;
}

/** FAQPage for the wood-care FAQ, word for word as shown on the page. */
function woodCareFaqJsonLd(content: WoodCareContent): WithContext<FAQPage> {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: content.faq.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

function productJsonLd({
  product: productData,
  selectedVariant,
  url,
  reviews,
}: {
  product: ProductQuery["product"];
  selectedVariant: ProductQuery["product"]["selectedOrFirstAvailableVariant"];
  url: Request["url"];
  reviews?: { rating: number; reviewCount: number };
}): SeoConfig["jsonLd"] {
  const origin = new URL(url).origin;
  const woodCare = woodCareFor(productData);
  const description = truncate(
    woodCare?.seoDescription ??
      productData?.seo?.description ??
      productData?.description,
  );

  // Google recommends priceValidUntil + itemCondition on every Offer. Furniture
  // is made to order with prices stable within the year, so validity rolls to
  // the end of next year.
  const priceValidUntil = `${new Date().getFullYear() + 1}-12-31`;
  const itemCondition = "https://schema.org/NewCondition";
  // Request-only pieces cannot be bought online (the cart refuses them), so
  // they don't claim InStock. Search Console flags offers with no availability
  // (merchant listings and product snippets, Dec 2026), so they say
  // LimitedAvailability: orderable, but only once the maker confirms the
  // request. Google's list has no MadeToOrder value.
  const requestOnly = isRequestOnly(productData ?? {});
  const offerAvailability = (availableForSale: boolean) => ({
    availability: !availableForSale
      ? ("https://schema.org/OutOfStock" as const)
      : requestOnly
        ? ("https://schema.org/LimitedAvailability" as const)
        : ("https://schema.org/InStock" as const),
  });

  // Create offers array from adjacent variants
  const offers: Offer[] = [];
  if (productData?.adjacentVariants) {
    for (const variant of productData.adjacentVariants) {
      const variantUrl = new URL(url);
      for (const option of variant.selectedOptions) {
        variantUrl.searchParams.set(option.name, option.value);
      }
      offers.push({
        "@type": "Offer",
        ...offerAvailability(variant.availableForSale),
        itemCondition,
        price: Number.parseFloat(variant.price.amount),
        priceCurrency: variant.price.currencyCode,
        priceValidUntil,
        sku: variant?.sku ?? "",
        url: variantUrl.toString(),
      });
    }
  }

  // If no adjacent variants, add the selected variant
  if (offers.length === 0 && selectedVariant) {
    offers.push({
      "@type": "Offer",
      ...offerAvailability(selectedVariant.availableForSale),
      itemCondition,
      price: Number.parseFloat(selectedVariant.price.amount),
      priceCurrency: selectedVariant.price.currencyCode,
      priceValidUntil,
      sku: selectedVariant?.sku ?? "",
      url,
    });
  }

  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Products",
          item: `${origin}/products`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: productData.title,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      brand: {
        "@type": "Brand",
        name: productData.vendor,
      },
      description,
      image: [selectedVariant?.image?.url ?? ""],
      name: productData.title,
      offers,
      // Real Judge.me ratings, shown on the product page. Only emitted when
      // there is at least one review with a non-zero average — never fabricated.
      ...(reviews && reviews.reviewCount > 0 && reviews.rating > 0
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: Math.round(reviews.rating * 10) / 10,
              reviewCount: reviews.reviewCount,
              bestRating: 5,
              worstRating: 1,
            },
          }
        : {}),
      sku: selectedVariant?.sku ?? "",
      url,
      ...(productData.category?.name && {
        category: productData.category.name,
      }),
      // material / color / size / additionalProperty from Shopify category
      // metafields (shopify.* → shopify--* metaobjects).
      ...productSpecsJsonLd(parseProductSpecs(productData.specs)),
      // width / depth / height (QuantitativeValue, inches) when set in Shopify.
      ...productDimensionsJsonLd(
        parseProductDimensions(productData.dimensions),
      ),
      ...(productData.handle &&
        productRelationsJsonLd(productData.handle, origin, {
          imported: productClass(productData) === "imported",
        })),
    },
    // Same questions and answers as the FAQ shown on the page.
    ...(woodCare ? [woodCareFaqJsonLd(woodCare)] : []),
  ];
}

function product({
  product: productData,
  url,
  reviews,
}: {
  product: ProductQuery["product"];
  url: Request["url"];
  reviews?: { rating: number; reviewCount: number };
}): SeoConfig {
  // Wood-care products carry their own title and meta (app/utils/wood-care.ts);
  // they take precedence over the Shopify SEO fields.
  const woodCare = woodCareFor(productData);
  const description = truncate(
    woodCare?.seoDescription ??
      productData?.seo?.description ??
      productData?.description ??
      "",
  );
  const selectedVariant = productData?.selectedOrFirstAvailableVariant;
  // Prefer the selected variant's image (has width/height in the fragment),
  // fall back to featuredImage (url/altText only) so og:image is populated
  // even when variants share a single asset.
  const variantImage = selectedVariant?.image;
  const featured = productData?.featuredImage;
  const seoMedia: SeoConfig["media"] = variantImage?.url
    ? {
        type: "image",
        url: variantImage.url,
        height: variantImage.height,
        width: variantImage.width,
        altText: variantImage.altText ?? productData?.title ?? "",
      }
    : featured?.url
      ? {
          type: "image",
          url: featured.url,
          altText: featured.altText ?? productData?.title ?? "",
        }
      : undefined;
  return {
    title: truncateTitle(
      woodCare?.seoTitle ||
        stripBrandSuffix(productData?.seo?.title) ||
        productData?.title ||
        "",
    ),
    description,
    handle: "@moderncre8ve",
    url,
    media: seoMedia,
    jsonLd: productJsonLd({
      product: productData,
      selectedVariant,
      url,
      reviews,
    }),
  };
}

type CollectionRequiredFields = Omit<
  Collection,
  "products" | "descriptionHtml" | "metafields" | "image" | "updatedAt"
> & {
  products: { nodes: Pick<Product, "handle">[] };
  image?: null | Pick<Image, "url" | "height" | "width" | "altText">;
  descriptionHtml?: null | Collection["descriptionHtml"];
  updatedAt?: null | Collection["updatedAt"];
  metafields?: null | Collection["metafields"];
};

function collectionJsonLd({
  url,
  collection: collectionData,
}: {
  url: Request["url"];
  collection: CollectionRequiredFields;
}): SeoConfig["jsonLd"] {
  const origin = new URL(url).origin;
  const itemListElement: CollectionPage["mainEntity"] =
    collectionData.products.nodes.map((prod, index) => {
      return {
        "@type": "ListItem",
        position: index + 1,
        url: `${origin}/products/${prod.handle}`,
      };
    });

  const jsonLdItems: SeoConfig["jsonLd"] = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Collections",
          item: `${origin}/collections`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: collectionData.title,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name:
        collectionSeoOverrides[collectionData.handle]?.title ||
        stripBrandSuffix(collectionData?.seo?.title) ||
        stripBrandSuffix(collectionData?.title) ||
        collectionData?.title ||
        "",
      description: truncate(
        collectionSeoOverrides[collectionData.handle]?.description ??
          collectionData?.seo?.description ??
          collectionData?.description ??
          stripHtmlTags(
            collectionSeoDescriptions[collectionData?.handle ?? ""]?.rich ?? "",
          ) ??
          "",
      ),
      image: collectionData?.image?.url,
      url: `${origin}/collections/${collectionData.handle}`,
      mainEntity: {
        "@type": "ItemList",
        itemListElement,
      },
    },
  ];

  // Inject FAQPage schema if FAQs exist for this collection. An empty
  // collection (every product held or drafted) gets none: an FAQ about a
  // category with nothing to buy reads as a dead store (tech-debt #15).
  const faqs = collectionFaqs[collectionData.handle];
  if (faqs?.length && !isEmptyCollection(collectionData)) {
    (jsonLdItems as any[]).push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    });
  }

  return jsonLdItems;
}

/**
 * True when the collection has no live products on this page of results.
 * Drafts never reach the Storefront API, so during the catalog hold a
 * category can be empty; it is noindexed until a product returns.
 */
function isEmptyCollection(collectionData: CollectionRequiredFields) {
  return (collectionData.products?.nodes?.length ?? 0) === 0;
}

function collection({
  collection: collectionData,
  url,
}: {
  collection: CollectionRequiredFields;
  url: Request["url"];
}): SeoConfig {
  return {
    robots: {
      noIndex: isEmptyCollection(collectionData),
      noFollow: false,
    },
    title: truncateTitle(
      collectionSeoOverrides[collectionData.handle]?.title ||
        stripBrandSuffix(collectionData?.seo?.title) ||
        stripBrandSuffix(collectionData?.title) ||
        collectionData?.title ||
        "",
    ),
    description: truncate(
      collectionSeoOverrides[collectionData.handle]?.description ??
        collectionData?.seo?.description ??
        collectionData?.description ??
        collectionSeoDescriptions[collectionData?.handle ?? ""]?.meta ??
        "",
    ),
    titleTemplate: "%s | ModernCre8ve",
    url,
    media: {
      type: "image",
      url: collectionData?.image?.url,
      height: collectionData?.image?.height,
      width: collectionData?.image?.width,
      altText: collectionData?.image?.altText,
    },
    jsonLd: collectionJsonLd({ collection: collectionData, url }),
  };
}

interface CollectionListRequiredFields {
  nodes: Omit<CollectionRequiredFields, "products">[];
}

function collectionsJsonLd({
  url,
  collections,
}: {
  url: Request["url"];
  collections: CollectionListRequiredFields;
}): SeoConfig["jsonLd"] {
  const origin = new URL(url).origin;
  const itemListElement: CollectionPage["mainEntity"] = collections.nodes.map(
    (col, index) => {
      return {
        "@type": "ListItem",
        position: index + 1,
        url: `${origin}/collections/${col.handle}`,
      };
    },
  );

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Collections",
    description: "All collections",
    url,
    mainEntity: {
      "@type": "ItemList",
      itemListElement,
    },
  };
}

function listCollections({
  collections,
  url,
}: {
  collections: CollectionListRequiredFields;
  url: Request["url"];
}): SeoConfig {
  return {
    title: "Collections",
    titleTemplate: "%s | ModernCre8ve",
    description: "All collections",
    url,
    jsonLd: collectionsJsonLd({ collections, url }),
  };
}

function article({
  article: articleData,
  url,
}: {
  article: Pick<
    Article,
    "title" | "contentHtml" | "seo" | "publishedAt" | "excerpt"
  > & {
    image?: null | Pick<
      NonNullable<Article["image"]>,
      "url" | "height" | "width" | "altText"
    >;
  };
  url: Request["url"];
}): SeoConfig {
  return {
    title: truncateTitle(
      stripBrandSuffix(articleData?.seo?.title) || articleData?.title || "",
    ),
    description: truncate(articleData?.seo?.description ?? ""),
    titleTemplate: "%s | ModernCre8ve",
    url,
    media: {
      type: "image",
      url: articleData?.image?.url,
      height: articleData?.image?.height,
      width: articleData?.image?.width,
      altText: articleData?.image?.altText,
    },
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Article",
      alternativeHeadline: articleData.title,
      articleBody: articleData.contentHtml,
      datePublished: articleData?.publishedAt,
      description: truncate(
        articleData?.seo?.description || articleData?.excerpt || "",
      ),
      headline: articleData?.seo?.title || "",
      image: articleData?.image?.url,
      url,
      author: {
        "@type": "Organization",
        name: "ModernCre8ve",
        url: "https://moderncre8ve.com",
      },
      publisher: {
        "@type": "Organization",
        name: "ModernCre8ve",
        url: "https://moderncre8ve.com",
      },
    },
  };
}

function blog({
  blog: blogData,
  url,
}: {
  blog: Pick<Blog, "seo" | "title">;
  url: Request["url"];
}): SeoConfig {
  return {
    title: truncateTitle(
      stripBrandSuffix(blogData?.seo?.title) || blogData?.title || "",
    ),
    description: truncate(blogData?.seo?.description || ""),
    titleTemplate: "%s | ModernCre8ve",
    url,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Blog",
      name: blogData?.seo?.title || blogData?.title || "",
      description: blogData?.seo?.description || "",
      url,
    },
  };
}

/** Fallback meta descriptions for pages that lack one in Shopify */
const PAGE_META_DESCRIPTIONS: Record<string, string> = {
  "lakewood-collection":
    "The Lakewood Collection: thirteen chairs, three stools and a writing desk in solid ash and walnut. Coming winter 2027. Sign up to hear at launch.",
  "about-us":
    "Cleveland-made mid-century modern, Scandinavian & Japandi furniture, handcrafted from solid hardwoods. 12–16 week lead times, white glove delivery.",
  "about-us-1":
    "Cleveland-made mid-century modern, Scandinavian & Japandi furniture, handcrafted from solid hardwoods. 12–16 week lead times, white glove delivery.",
  "trade-1":
    "Designers and architects: join the ModernCre8ve trade program for exclusive pricing on handcrafted modern furniture for residential and commercial projects.",
  "shipping-policy":
    "ModernCre8ve shipping: white glove in-home delivery with assembly for furniture orders. Wax products ship in 3–5 business days. Free shipping on most orders.",
  "wrong-turn":
    "The page you're looking for has moved or doesn't exist. Browse our handcrafted modern furniture collections or contact us for help.",
};

function page({
  page: pageData,
  url,
}: {
  page: Pick<Page, "title" | "seo"> & { handle?: string | null };
  url: Request["url"];
}): SeoConfig {
  // Use the page handle or extract from URL for fallback lookup
  const handle =
    pageData?.handle || new URL(url).pathname.split("/pages/").pop() || "";
  const fallbackDesc = PAGE_META_DESCRIPTIONS[handle] || "";
  return {
    description: truncate(pageData?.seo?.description || fallbackDesc),
    title: truncateTitle(
      stripBrandSuffix(pageData?.seo?.title) || pageData?.title || "",
    ),
    titleTemplate: "%s | ModernCre8ve",
    url,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: pageData.title,
      },
      ...(handle === "faq" ? [compositionFaqJsonLd(faqPageDefinition)] : []),
    ] as SeoConfig["jsonLd"],
  };
}

/**
 * FAQPage built from the accordion items of a page composition, so the markup
 * says exactly what the page shows and cannot drift from it.
 */
export function compositionFaqJsonLd(
  definition: PageDefinition,
): WithContext<FAQPage> {
  const questions = definition.items
    .filter((item) => item.type === "accordion--item")
    .map((item) => item.data as { title?: string; content?: string })
    .filter((data) => data?.title && data?.content);
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: questions.map((data) => ({
      "@type": "Question",
      name: data.title as string,
      acceptedAnswer: {
        "@type": "Answer",
        text: stripHtmlTags(data.content as string),
      },
    })),
  };
}

function policy({
  policy: policyData,
  url,
}: {
  policy: Pick<ShopPolicy, "title" | "body">;
  url: Request["url"];
}): SeoConfig {
  return {
    description: truncate(policyData?.body ?? ""),
    title: policyData?.title,
    titleTemplate: "%s | ModernCre8ve",
    url,
  };
}

function policies({
  policies: policiesData,
  url,
}: {
  policies: Pick<ShopPolicy, "title" | "handle">[];
  url: Request["url"];
}): SeoConfig {
  const origin = new URL(url).origin;
  const itemListElement: BreadcrumbList["itemListElement"] = policiesData
    .filter(Boolean)
    .map((pol, index) => {
      return {
        "@type": "ListItem",
        position: index + 1,
        name: pol.title,
        item: `${origin}/policies/${pol.handle}`,
      };
    });
  return {
    title: "Policies",
    titleTemplate: "%s | ModernCre8ve",
    description: "ModernCre8ve store policies",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement,
      },
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        description: "ModernCre8ve store policies",
        name: "Policies",
        url,
      },
    ],
  };
}

export const seoPayload = {
  article,
  blog,
  collection,
  home,
  listCollections,
  page,
  policies,
  policy,
  product,
  root,
};

/**
 * Strip trailing brand-name suffix from Shopify SEO titles to avoid
 * duplication when the titleTemplate already appends "| ModernCre8ve".
 * Handles variations like "| Moderncre8ve", "- ModernCre8ve",
 * "from Moderncre8ve", "by moderncre8ve".
 * Also strips Shopify-appended resource-type suffixes like "| Collection",
 * "| Page", "| Journal", "| Product" that bloat title length.
 */
function stripBrandSuffix(title: string | undefined | null): string {
  if (!title) {
    return "";
  }
  const cleaned = title
    // 1. Strip trailing brand after a separator: "… | Moderncre8ve"
    .replace(/\s*[|\-–—]\s*modern\s*cre8ve\s*$/i, "")
    // 2. Strip trailing "from/by Moderncre8ve"
    .replace(/\s+(?:from|by)\s+modern\s*cre8ve\s*$/i, "")
    // 3. Strip mid-string brand between separators:
    //    "… | MODERNCRE8VE | …" or "… | MODERNCRE8VE: …"
    .replace(/\s*[|\-–—]\s*modern\s*cre8ve\s*[:||\-–—]\s*/i, " | ")
    // 4. Strip leading brand with separator: "MODERNCRE8VE: …" or "MODERNCRE8VE | …"
    .replace(/^modern\s*cre8ve\s*[:||\-–—]\s*/i, "")
    // 5. Strip trailing Shopify resource-type suffixes:
    //    "… | Collection", "… | Page", "… | Journal", "… | Product"
    .replace(/\s*[|\-–—]\s*(?:Collection|Page|Journal|Product|Blog)\s*$/i, "")
    .trim();
  // If after stripping the entire title is just the brand name, discard it
  // so the fallback (e.g. collection.title) is used instead.
  if (/^modern\s*cre8ve$/i.test(cleaned)) {
    return "";
  }
  return cleaned;
}

/**
 * Truncate a title to fit within the SEO budget.
 * The titleTemplate appends " | ModernCre8ve" (16 chars), so the base title
 * must stay under (maxFinal - 16) = 104 chars to keep the rendered title ≤ 120.
 * Truncates at the last whole word and appends "…" if needed.
 */
function truncateTitle(title: string, maxFinal = 120): string {
  const SUFFIX_LEN = " | ModernCre8ve".length; // 16
  const maxBase = maxFinal - SUFFIX_LEN; // 104

  if (!title || title.length <= maxBase) {
    return title;
  }
  // Truncate at word boundary
  const trimmed = title.slice(0, maxBase - 1).replace(/[\s|,\-–—]+\S*$/, "");
  return `${trimmed}…`;
}

/**
 * Truncate a string to a given length, adding an ellipsis if it was truncated
 * @param str - The string to truncate
 * @param num - The maximum length of the string
 * @returns The truncated string
 * @example
 * ```js
 * truncate('Hello world', 5) // 'Hello...'
 * ```
 */
function truncate(str: string, num = 155): string {
  if (typeof str !== "string") {
    return "";
  }
  if (str.length <= num) {
    return str;
  }
  return `${str.slice(0, num - 3)}...`;
}

function stripHtmlTags(str: string): string {
  if (typeof str !== "string") {
    return "";
  }

  return str
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
