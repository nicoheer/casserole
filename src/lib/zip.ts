/** Kleinstes ZIP: Dateien nur aneinandergereiht, nicht gepackt. Fotos sind schon gepackt. */
export type ZipFile = { name: string; data: Uint8Array };

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc(d: Uint8Array) {
  let c = 0xffffffff;
  for (const b of d) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function zip(files: ZipFile[]): Blob {
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let at = 0;
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const { name, data } of files) {
    const n = new TextEncoder().encode(name);
    // Gemeinsamer Teil beider Köpfe: Version, UTF-8-Namen, ungepackt, Zeit, Prüfsumme, Grössen, Namenslänge
    const common = new DataView(new ArrayBuffer(26));
    [20, 0x800, 0, time, date].forEach((v, i) => common.setUint16(i * 2, v, true));
    common.setUint32(10, crc(data), true);
    common.setUint32(14, data.length, true);
    common.setUint32(18, data.length, true);
    common.setUint16(22, n.length, true);
    const c = new Uint8Array(common.buffer);
    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), c, n, data);
    const tail = new DataView(new ArrayBuffer(14));
    tail.setUint32(10, at, true);
    index.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), c, new Uint8Array(tail.buffer), n);
    at += 30 + n.length + data.length;
  }
  const size = index.reduce((s, x) => s + x.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, at, true);
  return new Blob([...parts, ...index, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}

/** Liest nur ungepackte Dateien, also unsere eigenen Sicherungen */
export function unzip(buffer: ArrayBuffer): Map<string, Uint8Array> {
  const v = new DataView(buffer);
  const files = new Map<string, Uint8Array>();
  let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("bad_backup");
  let at = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(at, true) !== 0x02014b50 || v.getUint16(at + 10, true) !== 0) throw new Error("bad_backup");
    const size = v.getUint32(at + 24, true);
    const nameLength = v.getUint16(at + 28, true);
    const start = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength));
    const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true);
    files.set(name, new Uint8Array(buffer, from, size));
    at += 46 + nameLength + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return files;
}
