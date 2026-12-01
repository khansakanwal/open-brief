// A minimal ZIP writer for the kit page's download: "stored" entries (no compression),
// UTF-8 names, CRC-32 checked. It runs in the browser and in Node and imports nothing.
// Written for the Open Brief Kit; the format follows PKWARE's APPNOTE.TXT (sections
// 4.3.7 local file header, 4.3.12 central directory header, 4.3.16 end of central
// directory). Archives over 4 GB or 65,535 files are refused rather than written wrong.

/**
 * The CRC-32 table (polynomial 0xEDB88320), made once.
 */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

/**
 * Compute the CRC-32 of some bytes.
 *
 * :param bytes: A Uint8Array.
 * :return: The checksum as an unsigned 32-bit number.
 */
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * The fixed time stamp every entry gets (2026-01-01 00:00), so the same files always
 * make the same archive.
 */
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/**
 * Build a ZIP archive.
 *
 * :param entries: A list of {path, data}, where data is a string (written as UTF-8) or a
 *   Uint8Array. Paths use "/" and must be relative.
 * :param prefix: A folder name to put every entry in, or "" for none.
 * :return: The archive as a Uint8Array.
 * :raises Error: For an unsafe path or an archive too large for this simple format.
 */
export function makeZip(entries, prefix = "") {
  const encoder = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  if (entries.length > 0xffff) {
    throw new Error("Too many files for a simple ZIP archive.");
  }
  for (const entry of entries) {
    const path = `${prefix ? `${prefix}/` : ""}${entry.path}`;
    if (!path || path.startsWith("/") || path.split("/").includes("..") || path.includes("\\")) {
      throw new Error(`Unsafe path in the archive: ${path}`);
    }
    const name = encoder.encode(path);
    const data = typeof entry.data === "string" ? encoder.encode(entry.data) : entry.data;
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true); // version needed: 2.0
    view.setUint16(6, 0x0800, true); // flag: UTF-8 names
    view.setUint16(8, 0, true); // method: stored
    view.setUint16(10, DOS_TIME, true);
    view.setUint16(12, DOS_DATE, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true);
    view.setUint16(28, 0, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cview = new DataView(central.buffer);
    cview.setUint32(0, 0x02014b50, true);
    cview.setUint16(4, 0x031e, true); // made by: Unix, 3.0
    cview.setUint16(6, 20, true);
    cview.setUint16(8, 0x0800, true);
    cview.setUint16(10, 0, true);
    cview.setUint16(12, DOS_TIME, true);
    cview.setUint16(14, DOS_DATE, true);
    cview.setUint32(16, crc, true);
    cview.setUint32(20, data.length, true);
    cview.setUint32(24, data.length, true);
    cview.setUint16(28, name.length, true);
    cview.setUint16(30, 0, true); // extra length
    cview.setUint16(32, 0, true); // comment length
    cview.setUint16(34, 0, true); // disk number
    cview.setUint16(36, 0, true); // internal attributes
    cview.setUint32(38, (0o100644 << 16) >>> 0, true); // external: a regular file, rw-r--r--
    cview.setUint32(42, offset, true);
    central.set(name, 46);
    locals.push(local, data);
    centrals.push(central);
    offset += local.length + data.length;
    if (offset > 0xffffffff) {
      throw new Error("The archive is too large for a simple ZIP file.");
    }
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const eview = new DataView(end.buffer);
  eview.setUint32(0, 0x06054b50, true);
  eview.setUint16(8, entries.length, true);
  eview.setUint16(10, entries.length, true);
  eview.setUint32(12, centralSize, true);
  eview.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + end.length);
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
