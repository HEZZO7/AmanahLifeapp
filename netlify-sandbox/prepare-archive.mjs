import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { archiveSha256, archiveSize, chunkHashes, chunkSize, sha256 } from "./archive.mjs";

const [, , source, output] = process.argv;
if (!source || !output) throw new Error("Usage: node prepare-archive.mjs <Desert Gold ZIP> <private output directory>");
const file = await readFile(source);
if (file.length !== archiveSize || sha256(file) !== archiveSha256) {
  throw new Error("The file does not match the approved Desert Gold archive.");
}
await mkdir(output, { mode: 0o700 });
for (let index = 0; index < chunkHashes.length; index++) {
  const chunk = file.subarray(index * chunkSize, (index + 1) * chunkSize);
  if (sha256(chunk) !== chunkHashes[index]) throw new Error("Archive chunk checksum mismatch.");
  await writeFile(resolve(output, String(index)), chunk, { mode: 0o600, flag: "wx" });
}
console.log(`Verified ${archiveSize} bytes and prepared ${chunkHashes.length} private chunks.`);
