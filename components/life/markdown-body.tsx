import Markdown, { type Components } from "react-markdown";

/**
 * Markdown from a note or a project's notes, rendered on the server. react-markdown never
 * renders raw HTML, and links open in a new tab without the opener.
 */
export function MarkdownBody({ children }: { children: string }) {
  return (
    <Markdown components={MARKDOWN} urlTransform={webLinksOnly}>
      {children}
    </Markdown>
  );
}

/** Only web and mail links; anything else (relative, "//host", other schemes) is dropped. */
function webLinksOnly(url: string): string {
  return /^(https?:|mailto:)/i.test(url) ? url : "";
}

const MARKDOWN: Components = {
  h1: ({ children }) => (
    <h2 className="mt-2 font-display text-2xl font-extrabold uppercase">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h3 className="mt-2 font-display text-xl font-extrabold uppercase">
      {children}
    </h3>
  ),
  h3: ({ children }) => <h4 className="mt-1 font-bold">{children}</h4>,
  ul: ({ children }) => (
    <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>
  ),
  // A link the filter dropped (empty href) is plain text, not a link to this page.
  a: ({ href, children }) =>
    !href ? (
      <span>{children}</span>
    ) : (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-primary-text underline underline-offset-2"
      >
        {children}
      </a>
    ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-track pl-3 text-foreground-soft">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded-cell bg-muted px-1 py-0.5 text-[13px]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-cell bg-muted p-3">{children}</pre>
  ),
  img: ({ alt }) => <span>{alt}</span>,
};
