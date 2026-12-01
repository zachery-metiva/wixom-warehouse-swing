import { Fragment } from "react";

/** Renders waiver text the way the door app stores it: plain text with
 *  **bold** spans and blank lines between paragraphs. No HTML is trusted. */
export function PolicyText({ text, className = "" }: { text: string; className?: string }) {
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className={className}>
      {paragraphs.map((p, i) => (
        <p key={i} className="mt-3 first:mt-0">
          {p.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={j} className="font-bold text-white">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <Fragment key={j}>
                {part.split("\n").map((line, k, all) => (
                  <Fragment key={k}>
                    {line}
                    {k < all.length - 1 ? <br /> : null}
                  </Fragment>
                ))}
              </Fragment>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
