// Request bodies, read with a hard size cap.
// Reads a request body up to a cap, whatever the content-length header says. Over the cap: TooLarge.
export class TooLarge extends Error {}
export async function readBodyCapped(request, cap) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > cap) { try { await reader.cancel(); } catch {} throw new TooLarge("The request body is too large."); }
    chunks.push(value);
  }
  const buf = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return new TextDecoder("utf-8").decode(buf);
}
