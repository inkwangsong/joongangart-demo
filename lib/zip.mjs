// ZIP 묶기(압축 없음) — 사람별 명세서를 한 파일로. 한글 파일 이름이 깨지지 않게 UTF-8 표시(0x0800)를 켭니다.
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC_T[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

/** files: [{ name: string, data: Uint8Array }] → Uint8Array */
export function zipBytes(files, now = new Date()) {
  const enc = new TextEncoder(); const parts = []; const cent = []; let off = 0;
  const dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xFFFF;
  const dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  const put = (size, fields) => { const v = new DataView(new ArrayBuffer(size)); fields.forEach(([o, x, n]) => (n === 4 ? v.setUint32(o, x, true) : v.setUint16(o, x, true))); return new Uint8Array(v.buffer); };
  for (const f of files) {
    const nm = enc.encode(f.name); const crc = crc32(f.data); const len = f.data.length;
    parts.push(put(30, [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, len, 4], [22, len, 4], [26, nm.length, 2], [28, 0, 2]]), nm, f.data);
    cent.push(put(46, [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, len, 4], [24, len, 4], [28, nm.length, 2], [42, off, 4]]), nm);
    off += 30 + nm.length + len;
  }
  const csz = cent.reduce((a, u) => a + u.length, 0);
  const end = put(22, [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, csz, 4], [16, off, 4]]);
  const all = [...parts, ...cent, end]; const out = new Uint8Array(all.reduce((a, u) => a + u.length, 0));
  let p = 0; for (const u of all) { out.set(u, p); p += u.length; }
  return out;
}
