const button = document.querySelector("#download");
const status = document.querySelector("#status");
const token = location.hash.slice(1);
const route = location.pathname === "/download-desert-gold-live.html"
  ? "stripe-live-desert-gold" : "stripe-sandbox-desert-gold";
const base = `/${route}/archive/${encodeURIComponent(token)}`;
if (/^[0-9a-f-]{36}$/i.test(token)) {
  button.disabled = false;
  status.textContent = "";
} else {
  status.textContent = "Open the private download link from your email.";
}
button.addEventListener("click", async () => {
  button.disabled = true;
  try {
    const info = await fetch(`${base}/info`, { cache: "no-store" });
    if (!info.ok) throw new Error("Download link unavailable");
    const { chunks, bytes, filename = "AmanahLife-Desert-Gold.zip" } = await info.json();
    const chunkSize = 4 * 1024 * 1024;
    if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > 100417965 ||
      chunks !== Math.ceil(bytes / chunkSize) || !/^AmanahLife-[A-Za-z-]+\.zip$/.test(filename)) {
      throw new Error("Unexpected archive format");
    }
    const pieces = [];
    for (let index = 0; index < chunks; index++) {
      status.textContent = `Preparing download (${index + 1}/${chunks})…`;
      const result = await fetch(`${base}/${index}`, { cache: "no-store" });
      if (!result.ok) throw new Error("Download part unavailable");
      const piece = await result.arrayBuffer();
      if (piece.byteLength !== Math.min(chunkSize, bytes - index * chunkSize)) {
        throw new Error("Unexpected download part size");
      }
      pieces.push(piece);
    }
    const zip = new Blob(pieces, { type: "application/zip" });
    if (zip.size !== bytes) throw new Error("Incomplete archive");
    const url = URL.createObjectURL(zip);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    status.textContent = "Download ready.";
  } catch {
    status.textContent = "Could not download the file. Try again or contact AmanahLife support if the link has expired.";
  } finally {
    button.disabled = false;
  }
});
