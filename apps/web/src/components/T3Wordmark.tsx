import type { SVGProps } from "react";

// Fork wordmark. The viewBox spans the cap height, as the T3 mark's did, so callers sizing it with
// `h-[1cap]` keep it on the text baseline.
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 450 73" overflow="visible" xmlns="http://www.w3.org/2000/svg">
      <text
        x="0"
        y="73"
        fill="currentColor"
        fontFamily="inherit"
        fontSize="100"
        fontWeight="600"
        textLength="450"
        lengthAdjust="spacingAndGlyphs"
      >
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
        {"Cod"}
        <tspan className="fill-warning-foreground">3</tspan>
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
        {"Desk"}
      </text>
    </svg>
  );
}
