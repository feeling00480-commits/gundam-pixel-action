// Revalidate each GLB using the host's ETag / Last-Modified, reusing unchanged bodies.
export async function fetchModel(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: controller.signal });
    if (!res.ok) throw new Error(url + ' HTTP ' + res.status);
    const buf = await res.arrayBuffer();
    const view = new DataView(buf);
    if (buf.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 ||
        view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== buf.byteLength) {
      throw new Error('Invalid GLB ' + url);
    }
    return buf;
  } finally {
    clearTimeout(timeout);
  }
}
