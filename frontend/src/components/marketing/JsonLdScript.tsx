export interface JsonLdScriptProps {
  data: Record<string, unknown> | readonly Record<string, unknown>[];
}

/**
 * Emits validated JSON-LD structured data in server-rendered pages.
 */
export function JsonLdScript({ data }: JsonLdScriptProps) {
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
  );
}
