import clsx from "clsx";
import type { RefObject } from "react";
import { createSchema, type SectionComponentProps } from "~/page-builder";

interface ComingSoonPieceProps extends SectionComponentProps {
  imageSrc: string;
  name: string;
  materials: string;
  wide: boolean;
}

/**
 * One piece in a coming-soon collection. Photos are on white and blend into
 * the page with multiply; every piece is drawn to the same scale on its canvas,
 * so stools read shorter than chairs. A wide piece (the desk) spans two columns.
 */
const ComingSoonPiece = ({
  ref,
  ...props
}: ComingSoonPieceProps & { ref?: RefObject<HTMLDivElement | null> }) => {
  const {
    imageSrc = "",
    name = "",
    materials = "",
    wide = false,
    ...rest
  } = props;

  return (
    <div
      ref={ref}
      {...rest}
      className={clsx("flex flex-col gap-6", wide && "sm:col-span-2")}
    >
      {imageSrc && (
        <img
          src={imageSrc}
          alt={name}
          width={wide ? 1498 : 700}
          height={616}
          loading="lazy"
          decoding="async"
          className="h-[300px] w-full object-contain object-bottom mix-blend-multiply"
        />
      )}
      <div className="border-line border-t pt-4">
        <h2 className="font-medium text-[17px] leading-snug">{name}</h2>
        {materials && <p className="mt-1 text-body-subtle">{materials}</p>}
      </div>
    </div>
  );
};

export default ComingSoonPiece;

export const schema = createSchema({
  type: "coming-soon-piece",
  title: "Coming-soon piece",
  settings: [
    {
      group: "Content",
      inputs: [
        { type: "image", name: "imageSrc", label: "Photo" },
        { type: "text", name: "name", label: "Name", defaultValue: "" },
        {
          type: "text",
          name: "materials",
          label: "Materials",
          defaultValue: "",
        },
        {
          type: "switch",
          name: "wide",
          label: "Span two columns",
          defaultValue: false,
        },
      ],
    },
  ],
});
