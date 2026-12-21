/**
 * Transport encoding for `/api/ask` request bodies (ADR-081).
 *
 * The browser gzips the aggregates context with the built-in Compression Streams API
 * (no dependency). The server reads the header below and unzips with a hard output cap.
 */

/** Request header that marks a gzip-compressed JSON body. */
export const ASK_ENCODING_HEADER = "X-Sanket-Encoding";
export const ASK_ENCODING_GZIP = "gzip";

/** Gzip a JSON-serialisable value. Works in browsers and Node 18+. */
export async function gzipJson(value: unknown): Promise<Uint8Array> {
  const stream = new Blob([JSON.stringify(value)])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
