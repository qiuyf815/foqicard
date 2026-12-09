import { LINE_ID_TOKEN_HEADER } from "../../shared/line";

/** Apply after tRPC prepares its default HTTP headers. */
export function privateCardResponseMeta({
  paths,
}: {
  paths?: readonly string[];
}) {
  if (!paths?.some(path => path.startsWith("myCards."))) return {};
  return {
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      Vary: `trpc-accept, accept, ${LINE_ID_TOKEN_HEADER}`,
    },
  };
}
