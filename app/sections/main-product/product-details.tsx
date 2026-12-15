import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import * as Accordion from "@radix-ui/react-accordion";
import clsx from "clsx";
import { Link, useLoaderData } from "react-router";
import type { loader as productLoader } from "~/routes/($locale).products.$productHandle";
import { demoteHeadingOnes } from "~/utils/description-html";
import { parseProductDimensions } from "~/utils/product-dimensions";
import { type ProductSpec, parseProductSpecs } from "~/utils/product-specs";

interface ProductDetailsProps {
  showShippingPolicy: boolean;
  showRefundPolicy: boolean;
  showShortDescription?: boolean;
  showSpecifications?: boolean;
  product?: any;
  shop?: any;
}

export function ProductDetails({
  showShippingPolicy,
  showRefundPolicy,
  showShortDescription = true,
  showSpecifications = true,
  product: propProduct,
  shop: propShop,
}: ProductDetailsProps) {
  // Try to get data from props first, fallback to useLoaderData if available
  let product, shop;

  try {
    // biome-ignore lint/correctness/useHookAtTopLevel: unconditional call; try only guards a missing route context
    const loaderData = useLoaderData<typeof productLoader>();
    product = propProduct || loaderData?.product;
    shop = propShop || loaderData?.shop;
  } catch {
    // If useLoaderData fails (not in route context), use props
    product = propProduct;
    shop = propShop;
  }

  if (!product) {
    return null;
  }

  const { description, descriptionHtml, summary } = product || {};
  const { shippingPolicy, refundPolicy } = shop || {};
  const specs: Pick<ProductSpec, "label" | "values">[] = showSpecifications
    ? [
        ...parseProductSpecs(product?.specs),
        ...parseProductDimensions(product?.dimensions).map((d) => ({
          label: d.label,
          values: [`${d.inches} in`],
        })),
      ]
    : [];
  const details = [
    showShortDescription &&
      summary && {
        title: "Summary",
        content: formatPlainTextAsHtml(summary),
      },
    (descriptionHtml || description) && {
      title: "Description",
      // The page title is the only H1; pasted description H1s become H2s.
      content: descriptionHtml
        ? demoteHeadingOnes(descriptionHtml)
        : formatPlainTextAsHtml(description),
    },
    specs.length > 0 && {
      title: "Specifications",
      content: formatSpecsAsHtml(specs),
    },
    showShippingPolicy &&
      shippingPolicy?.body && {
        title: "Shipping",
        content: getExcerpt(shippingPolicy.body),
        learnMore: `/policies/${shippingPolicy.handle}`,
      },
    showRefundPolicy &&
      refundPolicy?.body && {
        title: "Returns",
        content: getExcerpt(refundPolicy.body),
        learnMore: `/policies/${refundPolicy.handle}`,
      },
  ].filter(Boolean);

  if (details.length === 0) {
    return null;
  }

  return (
    <Accordion.Root type="multiple">
      {details.map(({ title, content, learnMore }, index) => (
        <Accordion.Item
          key={title}
          value={title}
          className={clsx(
            index === details.length - 1 && "border-line-subtle border-b",
            "data-[state=open]:pb-6",
          )}
        >
          <Accordion.Trigger
            className={clsx([
              "flex w-full justify-between py-6",
              "border-line-subtle border-t",
              "data-[state=open]:[&>.minus]:inline-block",
              "data-[state=open]:[&>.plus]:hidden",
            ])}
          >
            <span className="font-semibold uppercase">{title}</span>
            <MinusIcon className="minus hidden h-4 w-4" />
            <PlusIcon className="plus h-4 w-4" />
          </Accordion.Trigger>
          {/* forceMount keeps closed panels in the server-rendered HTML
              (Radix sets `hidden` on them), so search engines can read the
              description and specs without the panel being opened. */}
          <Accordion.Content
            forceMount
            style={
              {
                "--expand-to": "var(--radix-accordion-content-height)",
                "--expand-duration": "0.15s",
                "--collapse-from": "var(--radix-accordion-content-height)",
                "--collapse-duration": "0.15s",
              } as React.CSSProperties
            }
            className={clsx([
              "overflow-hidden",
              "data-[state=closed]:animate-collapse",
              "data-[state=open]:animate-expand",
            ])}
          >
            <div
              suppressHydrationWarning
              className="prose dark:prose-invert !text-body-subtle font-normal"
              dangerouslySetInnerHTML={{ __html: content }}
            />
            {learnMore && (
              <Link
                className="border-line-subtle border-b pb-px text-body-subtle"
                to={learnMore}
              >
                Learn more
              </Link>
            )}
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}

/**
 * Category attributes as a definition list. Server-rendered (not lazy) so the
 * values are in the initial HTML for crawlers and AI shopping agents.
 */
function formatSpecsAsHtml(specs: Pick<ProductSpec, "label" | "values">[]) {
  const rows = specs
    .map(
      (s) =>
        `<div><dt>${escapeHtml(s.label)}</dt><dd>${escapeHtml(s.values.join(", "))}</dd></div>`,
    )
    .join("");
  return `<dl class="product-specs">${rows}</dl>`;
}

function getExcerpt(text: string) {
  const regex = /<p.*>(.*?)<\/p>/;
  const match = regex.exec(text);
  return match?.length ? match[0] : text;
}

function formatPlainTextAsHtml(text?: string) {
  if (!text) {
    return "";
  }

  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("");
}

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
