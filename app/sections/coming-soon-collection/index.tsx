import type { RefObject } from "react";
import type { SectionProps } from "~/components/section";
import { layoutInputs, Section } from "~/components/section";
import { createSchema } from "~/page-builder";

interface ComingSoonCollectionProps extends SectionProps {
  eyebrow: string;
  heading: string;
  lede: string;
  buttonText: string;
  buttonLink: string;
}

/**
 * A coming-soon collection: date line, title, one-line lede and one CTA over a
 * 3-up grid of pieces (name, materials, photo). No prices, no cart. Built from
 * the Lakewood teaser prototype (`docs/marketing/chair-collection-teaser.html`).
 */
const ComingSoonCollection = ({
  ref,
  ...props
}: ComingSoonCollectionProps & { ref?: RefObject<HTMLElement | null> }) => {
  const {
    eyebrow = "",
    heading = "",
    lede = "",
    buttonText = "",
    buttonLink = "",
    children,
    ...rest
  } = props;

  return (
    <Section ref={ref} {...rest}>
      <div className="flex flex-col gap-16 py-16 md:gap-24 md:py-24">
        <header className="flex flex-col items-start gap-6">
          {eyebrow && <p className="text-body-subtle">{eyebrow}</p>}
          {heading && (
            <h1 className="font-normal text-[40px] leading-tight md:text-6xl">
              {heading}
            </h1>
          )}
          {lede && <p className="max-w-[520px] text-lg">{lede}</p>}
          {buttonText && buttonLink && (
            <a
              href={buttonLink}
              className="mt-4 inline-block rounded-md bg-(--color-text) px-6 py-5 text-(--color-background) transition-colors duration-300 hover:bg-[#e0601b] hover:text-(--color-text) motion-reduce:transition-none"
            >
              {buttonText}
            </a>
          )}
        </header>
        <div className="grid grid-cols-1 gap-x-12 gap-y-16 sm:grid-cols-2 lg:grid-cols-3">
          {children}
        </div>
      </div>
    </Section>
  );
};

export default ComingSoonCollection;

export const schema = createSchema({
  type: "coming-soon-collection",
  title: "Coming-soon collection",
  childTypes: ["coming-soon-piece"],
  settings: [
    { group: "Layout", inputs: layoutInputs },
    {
      group: "Content",
      inputs: [
        { type: "text", name: "eyebrow", label: "Date line", defaultValue: "" },
        { type: "text", name: "heading", label: "Heading", defaultValue: "" },
        { type: "textarea", name: "lede", label: "Lede", defaultValue: "" },
        {
          type: "text",
          name: "buttonText",
          label: "Button text",
          defaultValue: "Notify me at launch",
        },
        {
          type: "text",
          name: "buttonLink",
          label: "Button link",
          defaultValue: "#notify",
        },
      ],
    },
  ],
});
