/** Where something comes from, as a link in the small print. */
export function Credit({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="whitespace-nowrap underline decoration-current/40 underline-offset-2 transition-colors hover:decoration-current"
    >
      {children}
    </a>
  );
}
