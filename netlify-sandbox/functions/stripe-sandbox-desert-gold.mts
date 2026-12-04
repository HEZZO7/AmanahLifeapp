import { getStore } from "@netlify/blobs";
import { GetObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createSandboxHandler, FILE_NAME, FUNCTION_NAME } from "../../app/frontend/supabase/functions/stripe-sandbox-desert-gold/handler.ts";
import { netlifyDelivery, netlifySandboxConfig } from "../delivery.ts";

const base = `/${FUNCTION_NAME}`;
const archiveSha256 = "532d64970a5f7c4fc5d0af9304426084f7fe48f2f861642b604be811352c14ee";
export const config = {
  path: ["/stripe-sandbox-desert-gold", "/stripe-sandbox-desert-gold/healthz", "/stripe-sandbox-desert-gold/download/:token"],
};

export default async function handler(request: Request, context: {
  site: { name: string };
  deploy: { published: boolean };
}) {
  const { origin, pathname } = new URL(request.url);
  const enabled = netlifySandboxConfig(process.env, origin, context.site.name, context.deploy.published);
  if (!enabled) return new Response("Sandbox fulfillment unavailable", { status: 503 });
  if (!pathname.startsWith(base)) return new Response(null, { status: 404 });

  const blobs = getStore({ name: "amanahlife-desert-gold-sandbox-orders", consistency: "strong" });
  const store = {
    read: async (key: string) => {
      const entry = await blobs.getWithMetadata(key, { type: "json" });
      if (!entry) return null;
      if (!entry.etag) throw new Error("Order ETag is missing");
      return { etag: entry.etag, data: entry.data as unknown };
    },
    write: async (key: string, data: unknown, condition: { onlyIfNew: true } | { onlyIfMatch: string }) =>
      (await blobs.setJSON(key, data, condition)).modified,
  };
  const storage = new S3Client({
    endpoint: `https://${enabled.accountId}.r2.cloudflarestorage.com`,
    region: "auto",
    forcePathStyle: true,
    maxAttempts: 1,
    credentials: { accessKeyId: enabled.keyId, secretAccessKey: enabled.secretKey },
  });
  const object = { Bucket: enabled.bucket, Key: FILE_NAME };
  const delivery = netlifyDelivery(store, async () => {
    const head = await storage.send(new HeadObjectCommand(object), { abortSignal: AbortSignal.timeout(5000) });
    if (!head.ContentLength || head.Metadata?.sha256 !== archiveSha256) {
      throw new Error("Sandbox package missing or does not match the approved archive");
    }
    return getSignedUrl(storage, new GetObjectCommand(object), { expiresIn: 60 });
  });
  return createSandboxHandler(enabled, delivery)(request);
}
