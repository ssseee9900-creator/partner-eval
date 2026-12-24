/* 옛 형식 문서(.hwp .doc .xls .ppt)에서 글자만 꺼내요. 브라우저 안에서만 읽고 어디에도 보내지 않아요. */
(() => {
  'use strict';
  const err = m => Object.assign(new Error(m), { say: true }), LOCK = '암호가 걸린 파일이에요. 암호를 푼 파일을 넣어 주세요', END = 0xFFFFFFFA;
  const view = u => new DataView(u.buffer, u.byteOffset, u.byteLength), u16s = (u, a, n) => new TextDecoder('utf-16le').decode(u.subarray(a, a + n * 2)), cp = (u, a, n) => new TextDecoder('windows-1252').decode(u.subarray(a, a + n));
  /* 복합 문서(OLE) 안의 스트림 목록 */
  function cfb(u) {
    const d = view(u), ss = 1 << d.getUint16(30, true), ms = 1 << d.getUint16(32, true), at = s => (s + 1) * ss, per = ss / 4, difat = [], fat = [];
    for (let i = 0; i < 109; i++) difat.push(d.getUint32(76 + i * 4, true));
    for (let s = d.getUint32(68, true), k = 0; s < END && k < 1e4; k++) { for (let i = 0; i < per - 1; i++) difat.push(d.getUint32(at(s) + i * 4, true)); s = d.getUint32(at(s) + (per - 1) * 4, true); }
    for (const s of difat) if (s < END) for (let i = 0; i < per; i++) fat.push(at(s) + i * 4 + 4 <= u.length ? d.getUint32(at(s) + i * 4, true) : 0xFFFFFFFF);
    const chain = (s, f, src, size, off) => { const out = []; let n = 0; while (s < END && n <= f.length) { out.push(src.subarray(off(s), off(s) + size)); s = f[s]; n++; } const r = new Uint8Array(out.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of out) { r.set(x, p); p += x.length; } return r; };
    const big = s => chain(s, fat, u, ss, at), dir = big(d.getUint32(48, true)), dd = view(dir), ents = [];
    for (let i = 0; i + 128 <= dir.length; i += 128) { const n = dd.getUint16(i + 64, true); ents.push({ name: n > 2 ? u16s(dir, i, n / 2 - 1) : '', type: dir[i + 66], l: dd.getUint32(i + 68, true), r: dd.getUint32(i + 72, true), c: dd.getUint32(i + 76, true), s: dd.getUint32(i + 116, true), size: dd.getUint32(i + 120, true) }); }
    const mf = big(d.getUint32(60, true)), md = view(mf), mfat = []; for (let i = 0; i + 4 <= mf.length; i += 4) mfat.push(md.getUint32(i, true));
    const mini = big(ents[0].s), cut = d.getUint32(56, true), files = {}, seen = new Set(), st = [[ents[0].c, '']];
    while (st.length) { const [i, p] = st.pop(), e = ents[i]; if (!e || seen.has(i)) continue; seen.add(i); st.push([e.l, p], [e.r, p]); if (e.type === 1) st.push([e.c, p + e.name + '/']); else if (e.type === 2) files[p + e.name] = () => (e.size < cut ? chain(e.s, mfat, mini, ms, s => s * ms) : big(e.s)).subarray(0, e.size); }
    return files;
  }
  /* 압축 풀기(raw deflate). 한글 파일은 압축 뒤에 다른 값이 붙어 있어 브라우저 기본 기능이 거부해요 */
  function inflate(u) {
    let out = new Uint8Array(Math.max(4096, u.length * 6)), o = 0, p = 0, bb = 0, bn = 0;
    const need = n => { if (o + n > out.length) { if (o + n > 2e8) throw new Error('too big'); const x = new Uint8Array(Math.max(out.length * 2, o + n)); x.set(out); out = x; } };
    const bits = n => { while (bn < n) { if (p >= u.length) throw new Error('eof'); bb |= u[p++] << bn; bn += 8; } const v = bb & ((1 << n) - 1); bb >>>= n; bn -= n; return v; };
    const tree = L => { const c = new Uint16Array(16), s = []; for (const l of L) c[l]++; c[0] = 0; const f = new Uint16Array(16); for (let i = 1; i < 16; i++) f[i] = f[i - 1] + c[i - 1]; L.forEach((l, i) => { if (l) s[f[l]++] = i; }); return { c, s }; };
    const sym = t => { let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const n = t.c[l]; if (code - n < first) return t.s[idx + code - first]; idx += n; first = (first + n) << 1; code <<= 1; } throw new Error('code'); };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    for (let fin = 0; !fin;) { fin = bits(1); const ty = bits(2); let lt, dt;
      if (ty === 0) { bb = bn = 0; const n = u[p] | u[p + 1] << 8; p += 4; if (p + n > u.length) throw new Error('eof'); need(n); out.set(u.subarray(p, p + n), o); o += n; p += n; continue; }
      if (ty === 1) { lt = tree(Array.from({ length: 288 }, (_, i) => i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)); dt = tree(Array(30).fill(5)); }
      else if (ty === 2) { const a = bits(5) + 257, b = bits(5) + 1, c = bits(4) + 4, L = Array(19).fill(0); for (let i = 0; i < c; i++) L[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3); const t = tree(L), l = []; while (l.length < a + b) { const s = sym(t); if (s < 16) l.push(s); else { const v = s === 16 ? l[l.length - 1] : 0; for (let k = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); k--;) l.push(v); } } lt = tree(l.slice(0, a)); dt = tree(l.slice(a, a + b)); }
      else throw new Error('block');
      for (let s; (s = sym(lt)) !== 256;) { if (s < 256) { need(1); out[o++] = s; continue; } const n = LB[s - 257] + bits(LX[s - 257]), d = sym(dt), q = DB[d] + bits(d < 4 ? 0 : (d >> 1) - 1); if (q > o) throw new Error('dist'); need(n); for (let i = 0; i < n; i++, o++) out[o] = out[o - q]; } }
    return out.subarray(0, o);
  }

  function hwp(F) {
    const h = F.FileHeader(), fl = view(h).getUint32(36, true), out = [];
    if (fl & 2) throw err(LOCK); if (fl & 4) throw err('배포용 한글 문서라 읽을 수 없어요. PDF로 저장해서 넣어 주세요'); if (fl & 16) throw err('회사 보안(DRM)이 걸린 한글 문서예요. 보안을 푼 파일을 넣어 주세요');
    for (const n of Object.keys(F).filter(n => /^BodyText\/Section\d+$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
      let u = F[n](); if (fl & 1) u = inflate(u); const d = view(u);
      for (let p = 0; p + 4 <= u.length;) { const x = d.getUint32(p, true); let z = x >>> 20; p += 4; if (z === 0xFFF) { z = d.getUint32(p, true); p += 4; }
        if ((x & 1023) === 67) { let s = ''; const e = Math.min(p + z, u.length); for (let i = p; i + 2 <= e; i += 2) { const c = d.getUint16(i, true); if (c > 31) s += String.fromCharCode(c); else if (c === 10) s += '\n'; else if (c === 24) s += '-'; else if (c === 30 || c === 31) s += ' '; else if (c && c !== 13 && c < 24) { if (c === 9) s += '\t'; i += 14; } } if (s.trim()) out.push(s.trimEnd()); }
        p += z; }
    }
    return { text: out.join('\n'), pics: Object.keys(F).filter(n => /^BinData\/.+\.(jpe?g|png|bmp|gif|tiff?|wmf|emf)$/i.test(n)).length };
  }

  function doc(F) {
    const u = F.WordDocument(), d = view(u), fl = d.getUint16(10, true); if (fl & 0x100) throw err(LOCK); if (d.getUint16(2, true) < 0xC1) throw err('아주 오래된 워드 파일이에요. PDF로 저장해서 넣어 주세요');
    const t = F[fl & 0x200 ? '1Table' : '0Table'](), td = view(t); let p = d.getUint32(0x1A2, true), s = ''; const e = p + d.getUint32(0x1A6, true);
    while (p < e && t[p] === 1) p += 3 + td.getUint16(p + 1, true);
    const n = (td.getUint32(p + 1, true) - 4) / 12; p += 5;
    for (let i = 0; i < n; i++) { const c = td.getUint32(p + (i + 1) * 4, true) - td.getUint32(p + i * 4, true), fc = td.getUint32(p + (n + 1) * 4 + i * 8 + 2, true), a = fc & 0x3FFFFFFF; s += fc & 0x40000000 ? cp(u, a / 2, c) : u16s(u, a, c); }
    const pics = (s.match(/\x01/g) || []).length; let r; do { r = s; s = s.replace(/\x13[^\x13\x14\x15]*(?:\x14([^\x13\x14\x15]*))?\x15/g, (m, x) => x || ''); } while (r !== s);
    return { text: s.replace(/\x07\x07/g, '\n').replace(/\x07/g, ' | ').replace(/[\r\x0b\x0c]/g, '\n').replace(/[\x00-\x08\x0e-\x1f]/g, '').replace(/\n{3,}/g, '\n\n'), pics };
  }

  function ppt(F) {
    const u = F['PowerPoint Document'](), d = view(u), cu = view(F['Current User']()), H = p => ({ v: d.getUint16(p, true), t: d.getUint16(p + 2, true), z: d.getUint32(p + 4, true) }), at = new Map(); let doc0 = 0;
    if (cu.getUint32(12, true) === 0xF3D1C4DF) throw err(LOCK);
    for (let p = cu.getUint32(16, true), k = 0; p && k < 1e4; k++) { doc0 = doc0 || d.getUint32(p + 24, true); let q = d.getUint32(p + 20, true); const e = q + 8 + H(q).z; q += 8; while (q < e) { const x = d.getUint32(q, true); q += 4; for (let i = 0; i < x >>> 20; i++, q += 4) if (!at.has((x & 0xFFFFF) + i)) at.set((x & 0xFFFFF) + i, d.getUint32(q, true)); } p = d.getUint32(p + 16, true); }
    const walk = (p, e, f) => { while (p + 8 <= e) { const h = H(p); if (!f(h, p + 8) && (h.v & 15) === 15) walk(p + 8, Math.min(p + 8 + h.z, e), f); p += 8 + h.z; } };
    const text = (h, p) => h.t === 4000 ? u16s(u, p, h.z / 2) : h.t === 4008 ? [...u.subarray(p, p + h.z)].map(c => String.fromCharCode(c)).join('') : '', slides = []; let cur; const D = at.get(doc0); let pics = 0;
    walk(D + 8, D + 8 + H(D).z, (h, p) => { if (h.t === 4080) { if (h.v >> 4) return true; } else if (h.t === 1011) slides.push(cur = { id: d.getUint32(p, true), s: [] }); else if (cur && text(h, p)) cur.s.push(text(h, p)); else if (h.t === 1000 && h.v >> 4) return true; });
    for (const x of slides) { const p = at.get(x.id); if (p != null) walk(p + 8, p + 8 + H(p).z, (h, q) => { if (text(h, q)) x.s.push(text(h, q)); else if (h.t === 0xF00B) for (let i = 0; i < h.v >> 4; i++) if ((d.getUint16(q + i * 6, true) & 0x3FFF) === 260) pics++; }); }
    return { text: slides.map((x, i) => `[슬라이드 ${i + 1}]\n${x.s.join('\n').replace(/[\r\x0b]/g, '\n')}`).join('\n'), n: slides.reduce((a, x) => a + x.s.length, 0), pics };
  }

  function xls(F) {
    if (!F.Workbook) throw err('아주 오래된 엑셀 파일이에요. .xlsx나 PDF로 저장해서 넣어 주세요');
    const u = F.Workbook(), d = view(u), recs = []; for (let p = 0; p + 4 <= u.length;) { const t = d.getUint16(p, true), z = d.getUint16(p + 2, true); recs.push({ t, p: p + 4, z, o: p }); p += 4 + z; }
    const ustr = (p, n) => u[p] & 1 ? u16s(u, p + 1, n) : [...u.subarray(p + 1, p + 1 + n)].map(c => String.fromCharCode(c)).join(''), sst = [], xf = [], fmt = {}, sheets = [];
    for (let i = 0; i < recs.length; i++) { const r = recs[i];
      if (r.t === 0x2F) throw err(LOCK); else if (r.t === 0xE0) xf.push(d.getUint16(r.p + 2, true)); else if (r.t === 0x41E) fmt[d.getUint16(r.p, true)] = ustr(r.p + 4, d.getUint16(r.p + 2, true)); else if (r.t === 0x85) sheets.push({ o: d.getUint32(r.p, true), type: u[r.p + 5], name: ustr(r.p + 7, u[r.p + 6]) });
      else if (r.t === 0xFC) { const seg = [r]; while (recs[i + 1] && recs[i + 1].t === 0x3C) seg.push(recs[++i]); let k = 0, p = r.p + 8; const e = () => seg[k].p + seg[k].z, nx = () => { if (k + 1 >= seg.length) throw new Error('sst'); p = seg[++k].p; }, skip = n => { while (n) { if (p >= e()) nx(); const m = Math.min(n, e() - p); p += m; n -= m; } };
        for (let c = d.getUint32(r.p + 4, true); c > 0; c--) { if (p >= e()) { if (k + 1 >= seg.length) break; nx(); } let n = d.getUint16(p, true), f = u[p + 2], s = ''; p += 3; let rt = 0, ex = 0; if (f & 8) { rt = d.getUint16(p, true); p += 2; } if (f & 4) { ex = d.getUint32(p, true); p += 4; }
          while (n) { if (p >= e()) { nx(); f = u[p++]; } const w = f & 1 ? 2 : 1, m = Math.min(n, Math.floor((e() - p) / w)); if (!m) throw new Error('sst'); s += w === 2 ? u16s(u, p, m) : [...u.subarray(p, p + m)].map(x => String.fromCharCode(x)).join(''); p += m * w; n -= m; } skip(rt * 4 + ex); sst.push(s); } } }
    const rk = v => { let n; if (v & 2) n = v >> 2; else { const b = new DataView(new ArrayBuffer(8)); b.setInt32(4, v & ~3, true); n = b.getFloat64(0, true); } return v & 1 ? n / 100 : n; }, out = [];
    for (const sh of sheets) { if (sh.type) continue; out.push(`[시트: ${sh.name}]`); const rows = new Map(); let last = null, dep = 0; const put = (p, v, c) => { const r = d.getUint16(p, true); if (!rows.has(r)) rows.set(r, []); rows.get(r)[c == null ? d.getUint16(p + 2, true) : c] = v; }, num = (v, x) => window.PELegacy.num(v, xf[x], fmt[xf[x]]);
      for (let i = recs.findIndex(r => r.o === sh.o); i >= 0 && i < recs.length; i++) { const { t, p, z } = recs[i]; if (t === 0x809) dep++; else if (t === 0x0A) { if (!--dep) break; } else if (dep > 1) continue; else if (t === 0xFD) put(p, sst[d.getUint32(p + 6, true)] || ''); else if (t === 0x204) put(p, ustr(p + 8, d.getUint16(p + 6, true))); else if (t === 0x203) put(p, num(d.getFloat64(p + 6, true), d.getUint16(p + 4, true))); else if (t === 0x27E) put(p, num(rk(d.getInt32(p + 6, true)), d.getUint16(p + 4, true)));
        else if (t === 0xBD) { const c = d.getUint16(p + 2, true); for (let k = 0; 4 + k * 6 + 6 <= z - 2; k++) put(p, num(rk(d.getInt32(p + 6 + k * 6, true)), d.getUint16(p + 4 + k * 6, true)), c + k); }
        else if (t === 0x06) { if (d.getUint16(p + 12, true) !== 0xFFFF) put(p, num(d.getFloat64(p + 6, true), d.getUint16(p + 4, true))); else if (!u[p + 6]) last = p; } else if (t === 0x207 && last != null) { put(last, ustr(p + 2, d.getUint16(p, true))); last = null; } }
      for (const r of [...rows.keys()].sort((a, b) => a - b)) { const c = Array.from(rows.get(r), x => x == null ? '' : String(x)); if (c.some(x => x.trim())) out.push(c.join(' | ')); } }
    return { text: out.join('\n'), n: out.length - sheets.filter(s => !s.type).length, pics: recs.some(r => { if (r.t !== 0xEB) return false; for (let i = r.p; i < r.p + r.z - 1; i++) if (u[i] === 7 && u[i + 1] === 0xF0) return true; }) ? -1 : 0 };
  }

  window.PELegacy = {
    /* 엑셀은 날짜를 숫자로 저장해서, 표시 형식이 날짜면 날짜로 바꿔요 */
    num(v, id, code) {
      const c = String(code || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''), D = code ? /[yd]/i.test(c) || /m/i.test(c) && !/[hs0#]/i.test(c) : (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58);
      if (!D || !(v >= 1 && v < 2958466)) return String(v); const t = new Date(Math.round((v - 25569) * 86400) * 1000).toISOString(); return v % 1 ? t.slice(0, 16).replace('T', ' ') : t.slice(0, 10);
    },
    async read(file) {
      const F = cfb(new Uint8Array(await file.arrayBuffer()));
      if (F.EncryptedPackage) throw err(LOCK); if (F.FileHeader) return hwp(F); if (F.WordDocument) return doc(F); if (F['PowerPoint Document']) return ppt(F); if (F.Workbook || F.Book) return xls(F);
      throw new Error('unknown');
    }
  };
})();
