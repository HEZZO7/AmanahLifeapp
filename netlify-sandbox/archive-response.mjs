import { archiveSize, chunkHashes, chunkKey, sha256 } from "./archive.mjs";

export const ARCHIVE_BASE = "/stripe-sandbox-desert-gold/archive";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
const tokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sevenDays = 7 * 24 * 60 * 60 * 1000;

export async function archiveResponse(request, findDownload, readChunk, now = Date.now, base = ARCHIVE_BASE) {
  if (request.method !== "GET") return new Response(null, { status: 405, headers });
  const path = new URL(request.url).pathname;
  if (!path.startsWith(`${base}/`)) return new Response(null, { status: 404, headers });
  const [token, part, excess] = path.slice(base.length + 1).split("/");
  if (!tokenPattern.test(token) || !part || excess !== undefined || (part !== "info" && !/^[0-5]$/.test(part))) {
    return new Response(null, { status: 404, headers });
  }
  const order = await findDownload(token);
  const issued = Date.parse(order?.created_at);
  const age = now() - issued;
  if (!Number.isFinite(age) || age < 0 || age >= sevenDays) return new Response(null, { status: 404, headers });
  if (part === "info") return Response.json({ chunks: chunkHashes.length, bytes: archiveSize }, { headers });
  const index = Number(part);
  const data = await readChunk(chunkKey(index));
  if (!data || sha256(Buffer.from(data)) !== chunkHashes[index]) {
    return new Response(null, { status: 503, headers });
  }
  return new Response(data, { headers: { ...headers, "Content-Type": "application/octet-stream" } });
}
