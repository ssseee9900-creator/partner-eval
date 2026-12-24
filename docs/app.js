'use strict';
/* ===== 파트너사 이행수준평가 분석·관리 (홈페이지) ===== */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS_KEY = 'implEval26_v1';
/* 평가 기준·배점은 공개 코드에 두지 않고 로그인한 뒤 서버에서 받음 */
const CFG = JSON.parse(document.getElementById('chk27').textContent).cfg;
const ITEMS = CFG.items;
ITEMS.forEach((it, i) => it.n = `${i + 1}.${it.s}`);
const SUBS = CFG.subs;
const TRADES = ['기계소화','철콘(건축)','철콘(토목)','일반전기','토공사(건축)','토공사(토목)','철골공사','커튼월','PC','철거공사','플랜트(기계)','플랜트(배관)','플랜트(건축)','플랜트(철골)','플랜트(토목)'];
const DEF_SET = CFG.def;

/* ---------- 공통 유틸 ---------- */
const num = v => { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const m = String(v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
const digits = s => String(s ?? '').replace(/\D/g, '');
const norm = s => String(s || '').toLowerCase().replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\(합자\)/g, '').replace(/[^가-힣a-z0-9]/g, '');
const avg = a => { const b = a.filter(v => v != null && isFinite(v)); return b.length ? b.reduce((s, v) => s + v, 0) / b.length : null; };
const sum = a => a.reduce((s, v) => s + (+v || 0), 0);
const uniq = a => [...new Set(a.filter(v => v != null && v !== ''))];
const f1 = (v, d = 1) => v == null || !isFinite(v) ? '-' : (Math.round(v * 10 ** d) / 10 ** d).toLocaleString('ko-KR', { maximumFractionDigits: d });
const f0 = v => v == null ? '-' : Math.round(v).toLocaleString('ko-KR');
const pct = (a, b) => b ? (a / b * 100) : null;
const bizFmt = s => { const d = digits(s); return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : (s || ''); };
const today = () => { const d = new Date(), p = v => String(v).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const stamp = () => { const d = new Date(), p = v => String(v).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`; };
const uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function dice(a, b) {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const bg = s => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.substr(i, 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const A = bg(a), B = bg(b); let inter = 0; for (const [k, n] of A) inter += Math.min(n, B.get(k) || 0);
  return 2 * inter / (a.length + b.length - 2);
}
function normTrade(t) {
  const s = String(t || '').replace(/\s/g, ''); if (!s) return '';
  const civ = /토목/.test(s);
  if (/플랜트/.test(s)) { const m = s.match(/기계|배관|건축|철골|토목/); return m ? `플랜트(${m[0]})` : '플랜트(기계)'; }
  if (/커튼|C\/W|창호/i.test(s)) return '커튼월';
  if (/철근콘크리트|철콘|^RC|RC\(/i.test(s)) return civ ? '철콘(토목)' : '철콘(건축)';
  if (/토공/.test(s)) return civ ? '토공사(토목)' : '토공사(건축)';
  if (/전기/.test(s)) return '일반전기';
  if (/소화|기계설비|기계/.test(s)) return '기계소화';
  if (/철골/.test(s)) return '철골공사';
  if (/커튼/.test(s)) return '커튼월';
  if (/^PC|PC공사|프리캐스트/i.test(s)) return 'PC';
  if (/철거|해체/.test(s)) return '철거공사';
  return String(t).trim();
}
function certCat(t) {
  const s = String(t || '').toUpperCase(); const k = /KOSHA/.test(s), i = /ISO|45001/.test(s);
  return k && i ? 'KOSHA-MS + ISO45001' : k ? 'KOSHA-MS' : i ? 'ISO45001' : '미인증';
}
function parseStaff(t) {
  if (t == null) return { ded: null, dual: null };
  if (typeof t === 'number') return { ded: t, dual: null };
  const s = String(t).replace(/\s/g, '');
  let ded = null, dual = null, m;
  if ((m = s.match(/전담(\d+)/))) ded = +m[1];
  if ((m = s.match(/겸직(\d+)/))) dual = +m[1];
  if (ded == null && (m = s.match(/(\d+)명?\(?전담/))) ded = +m[1];
  if (dual == null && (m = s.match(/(\d+)명?\(?겸직/))) dual = +m[1];
  if (ded == null && dual == null && (m = s.match(/(\d+)/))) ded = +m[1];
  return { ded, dual };
}
function parseMoney(t) { // 억 단위
  const m = String(t).replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(조|억|천만|백만|만)?/); if (!m) return null;
  const v = +m[1], u = m[2] || '억';
  return u === '조' ? v * 10000 : u === '천만' ? v / 10 : u === '백만' ? v / 100 : u === '만' ? v / 10000 : v;
}
function parseRev(t) {
  if (t == null) return { rev: null, lrev: null };
  if (typeof t === 'number') return { rev: t, lrev: null };
  const s = String(t); const pm = s.match(/\(([^)]*)\)/);
  const outer = s.replace(/\([^)]*\)/g, ' ');
  return { rev: parseMoney(outer), lrev: pm ? parseMoney(pm[1]) : null };
}
const xlDate = v => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
  const m = String(v).match(/(20\d{2})\D{0,3}(\d{1,2})\D{0,3}(\d{1,2})/) || String(v).match(/(\d{2})\.(\d{1,2})\.(\d{1,2})/);
  if (!m) return null; const y = m[1].length === 2 ? '20' + m[1] : m[1];
  return `${y}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
};

/* ---------- 저장소 ---------- */
let store, storeOk = true;
function loadStore() { return PE.initialStore(DEF_SET); }
function saveStore() { store.savedAt = new Date().toLocaleString('ko-KR'); PE.changed(); updateInfo(); }
function updateInfo() {
  const n = store.evals.length, c = Object.keys(store.companies).length;
  const sv = (store.ev27 || []).filter(e => e.saved), done = new Set(sv.map(e => digits((e.saved.gap || {}).biz)).filter(b => b && TGT27.some(t => t.biz === b)));
  $('#dataInfo').innerHTML = `'27 대상 업체 <b>${TGT27.length}</b>곳 · 실시 <b>${sv.length}</b>건 · 평가 완료 <b>${done.size}</b>곳 (${f1(pct(done.size, TGT27.length), 0)}%)`;
  const sa = $('#savedAt'); 
  const ss = document.getElementById('stSaved'); if (ss) ss.textContent = PE.syncText();
}

/* ---------- 등급 계산 ---------- */
const gradeOf = t => { if (t == null) return null; const g = store.set.grade; for (let i = 0; i < g.length; i++) if (t >= g[i]) return i + 1; return g.length + 1; };
const regGradeOf = t => { if (t == null) return null; const g = store.set.reg; for (let i = 0; i < g.length; i++) if (t >= g[i]) return i + 1; return g.length + 1; };
const grTag = g => g == null ? '<span class="mute">-</span>' : `<span class="gr gr${Math.min(7, Math.max(1, Math.round(g)))}">${g}</span>`;
const nextOrd = () => Math.max(0, ...Object.values(store.companies).map(c => c.ord || 0)) + 1;
const evalTotal = e => e.total != null ? e.total : (e.items && e.items.some(v => v != null) ? sum(e.items) : null);

/* 평가 + 업체 결합 행 */
function deriveRow(e) {
  const c = store.companies[e.key] || {};
  const total = evalTotal(e), grade = gradeOf(total);
  const st = (e.ded == null && e.dual == null) ? parseStaff(e.staff) : { ded: e.ded, dual: e.dual };
  const regAvg = avg([c.reg25, c.reg26]), regG = regGradeOf(regAvg);
  const [w1, w2, w3] = store.set.w;
  const comp = c.esg != null && regG != null && grade != null ? Math.round((c.esg * w1 + regG * w2 + grade * w3) * 10) / 10 : null;
  const lshare = e.rev && e.lrev != null ? e.lrev / e.rev * 100 : null;
  return { e, c, id: e.id, key: e.key, name: c.name || '(이름 없음)', biz: c.biz, trade: normTrade(c.trade) || '미지정', round: e.round || 1, date: e.date, final: !!e.final,
    total, grade, items: e.items || [], cert: certCat(e.cert), certRaw: e.cert, rev: e.rev, lrev: e.lrev, lshare, ded: st.ded, dual: st.dual,
    dept: e.dept, sites: e.sites, lsites: e.lsites, esg: c.esg, reg25: c.reg25, reg26: c.reg26, regAvg, regG, comp, compG: comp == null ? null : Math.round(comp),
    prev25: c.prev25, prev25g: c.prev25g, prevG: c.prev25g, subs: e.subs, note: e.note, opinion: e.opinion, src: e.src, month: e.date ? +e.date.slice(5, 7) : null };
}
function evalsByKey() { const m = {}; store.evals.forEach(e => (m[e.key] = m[e.key] || []).push(e)); Object.values(m).forEach(a => a.sort((x, y) => (x.date || '').localeCompare(y.date || '') || (x.round || 1) - (y.round || 1))); return m; }
function finalEval(list) { return list.find(e => e.final) || list[list.length - 1]; }

/* ---------- 분석 공통 필터 ---------- */
const F = { year: '27', basis: 'final', trades: new Set(), cert: '' };
function basisRows() {
  if (F.year === '27') return rows27all().filter(r => r.total != null);
  const by = evalsByKey(), out = [];
  for (const list of Object.values(by)) {
    if (F.basis === 'all') list.forEach(e => out.push(e));
    else if (F.basis === 'first') out.push(list[0]);
    else out.push(finalEval(list));
  }
  return out.map(deriveRow).filter(r => r.total != null);
}
function fRows() { return basisRows().filter(r => (!F.trades.size || F.trades.has(r.trade)) && (!F.cert || r.cert === F.cert)); }
function allTrades() { const t = uniq([...planList().map(c => normTrade(c.trade)), ...(F.year === '27' ? saved27().map(v => normTrade(v.gap.trade)) : [])]); return [...TRADES.filter(x => t.includes(x)), ...t.filter(x => !TRADES.includes(x)).sort()]; }
function renderFbar() {
  const trades = allTrades();
  const html = `<div class="fbar">
    <div class="row"><span class="lb">연도</span><select class="fYear"><option value="27" ${F.year === '27' ? 'selected' : ''}>'27 평가 (이 프로그램에서 작성·취합)</option><option value="26" ${F.year === '26' ? 'selected' : ''}>'26 관리대장</option></select>
      <span class="lb">기준</span>
      <select class="fBasis"><option value="final" ${F.basis === 'final' ? 'selected' : ''}>업체별 최종 결과 (반영 O)</option><option value="first" ${F.basis === 'first' ? 'selected' : ''}>업체별 1차 평가 결과</option><option value="all" ${F.basis === 'all' ? 'selected' : ''}>모든 평가 건 (1~3차 전부)</option></select>
      <span class="lb">인증</span><select class="fCert"><option value="">전체</option>${['ISO45001', 'KOSHA-MS', 'KOSHA-MS + ISO45001', '미인증'].map(v => `<option ${F.cert === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <span class="grow"></span><span class="sub fCnt"></span></div>
    <div class="row"><span class="lb">공종</span><div class="chips"><span class="chip ${F.trades.size ? '' : 'on'}" data-t="">전체</span>${trades.map(t => `<span class="chip ${F.trades.has(t) ? 'on' : ''}" data-t="${esc(t)}">${esc(t)}</span>`).join('')}
      <span class="chip" data-grp="건축">건축 묶음</span><span class="chip" data-grp="토목">토목 묶음</span><span class="chip" data-grp="플랜트">플랜트 묶음</span></div></div></div>`;
  $$('.fbarHost').forEach(h => h.innerHTML = html);
  const n = fRows().length; $$('.fCnt').forEach(x => x.textContent = F.year === '27' && !saved27().length ? "아직 저장된 '27 평가가 없어요 · 연도를 '26으로 바꾸면 '26 결과를 볼 수 있어요" : `분석 대상 ${n}건`);
}
document.addEventListener('change', ev => {
  if (ev.target.matches('.fBasis')) { F.basis = ev.target.value; rerender(); }
  if (ev.target.matches('.fYear')) { F.year = ev.target.value; F.trades.clear(); rerender(); }
  if (ev.target.matches('.fCert')) { F.cert = ev.target.value; rerender(); }
});
document.addEventListener('click', ev => {
  const ch = ev.target.closest('.fbar .chip'); if (!ch) return;
  if (ch.dataset.grp) { const g = ch.dataset.grp; F.trades = new Set(allTrades().filter(t => g === '플랜트' ? /플랜트/.test(t) : g === '토목' ? /토목/.test(t) && !/플랜트/.test(t) : !/토목|플랜트/.test(t))); }
  else if (!ch.dataset.t) F.trades.clear();
  else F.trades.has(ch.dataset.t) ? F.trades.delete(ch.dataset.t) : F.trades.add(ch.dataset.t);
  rerender();
});
let curTab = 'pHome';
function rerender() { renderFbar(); ({ pHome: renderHome, p27: render27, pSheet: renderSheet, pList: renderList, pCont: renderCont, pSched: renderSched, pTrade: renderTrade, pRev: renderRev, pPivot: renderPivot, pSub: renderSub, pData: renderData, ...PE.tabs }[curTab] || (() => {}))(); }
function showTab(id) {
  if (curTab === 'p27' && id !== 'p27') flush27();
  curTab = id; $$('.tab').forEach(t => t.classList.toggle('on', t.dataset.tab === id)); $$('.panel').forEach(p => p.hidden = p.id !== id);
  { const tb = document.querySelector(`.tab[data-tab='${id}']`), d = tb && tb.closest('details'); if (d) d.open = true; updHead(id); }
  rerender(); window.scrollTo(0, 0);
}

/* ---------- 차트 ---------- */
function hbars(items, { max, fmt = v => f1(v), ref } = {}) {
  const mx = max ?? Math.max(1, ...items.map(i => Math.max(i.value || 0, i.value2 || 0)));
  return `<div class="hb">${items.map(it => `<div class="hbr" data-tip="${esc(it.tip || `${it.label}: ${fmt(it.value)}`)}">
    <div class="hbl">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</div>
    <div class="hbt">${it.value2 !== undefined ? `<div class="hbf sm" style="width:${Math.max(0, Math.min(100, (it.value || 0) / mx * 100))}%"></div><div class="hbf sm alt" style="width:${Math.max(0, Math.min(100, (it.value2 || 0) / mx * 100))}%"></div>`
      : `<div class="hbf" style="width:${Math.max(0, Math.min(100, (it.value || 0) / mx * 100))}%"></div>`}
      ${ref != null ? `<div class="ref" style="left:${ref / mx * 100}%"></div>` : ''}</div>
    <div class="hbv">${fmt(it.value)}${it.value2 !== undefined ? `<small class="mute" style="display:block;font-weight:normal">${fmt(it.value2)}</small>` : ''}</div></div>`).join('')}</div>`;
}
function niceStep(r) { const p = 10 ** Math.floor(Math.log10(r || 1)), f = r / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }
function scatter(pts, { xLabel, yLabel, log, yMax }) {
  if (pts.length < 2) return '<div class="mute" style="padding:20px">값이 있는 업체가 부족해요.</div>';
  const W = 980, H = 380, L = 50, B = 40, R = 16, T = 14;
  const tx = v => log ? Math.log10(Math.max(v, 0.5)) : v;
  const xs = pts.map(p => tx(p.x)), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs); if (x0 === x1) { x0 -= 1; x1 += 1; } const pd = (x1 - x0) * .04; x0 -= pd; x1 += pd;
  let y0 = Math.floor(Math.min(...ys) / 10) * 10, y1 = yMax ?? Math.ceil(Math.max(...ys) / 10) * 10; if (y0 === y1) y1 = y0 + 10;
  const sx = v => L + (tx(v) - x0) / (x1 - x0) * (W - L - R), sy = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const hp = pts.filter(p => p.hi), base = hp.length >= 2 ? hp : pts;
  const bx = base.map(p => tx(p.x)), by = base.map(p => p.y), mx = avg(bx), my = avg(by);
  const sxy = base.reduce((s, p, i) => s + (bx[i] - mx) * (by[i] - my), 0), sxx = bx.reduce((s, v) => s + (v - mx) ** 2, 0), syy = by.reduce((s, v) => s + (v - my) ** 2, 0);
  const slope = sxx ? sxy / sxx : 0, r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  const yst = niceStep((y1 - y0) / 6), yt = []; for (let t = y0; t <= y1 + 1e-9; t += yst) yt.push(+t.toFixed(4));
  let xt = [];
  if (log) { for (let e = Math.floor(x0); e <= Math.ceil(x1); e++) for (const m of [1, 2, 5]) { const v = m * 10 ** e; if (Math.log10(v) >= x0 && Math.log10(v) <= x1) xt.push(v); } }
  else { const st = niceStep((x1 - x0) / 6); for (let t = Math.ceil(x0 / st) * st; t <= x1; t += st) xt.push(+t.toFixed(4)); }
  const lx0 = x0, lx1 = x1, ly = v => my + slope * (v - mx);
  const fromT = v => log ? 10 ** v : v;
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="ch">
    ${yt.map(t => `<line class="gl" x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}"/><text x="${L - 6}" y="${sy(t) + 4}" text-anchor="end">${f1(t)}</text>`).join('')}
    ${xt.map(t => `<line class="gl" x1="${sx(t)}" x2="${sx(t)}" y1="${T}" y2="${H - B}"/><text x="${sx(t)}" y="${H - B + 15}" text-anchor="middle">${f1(t)}</text>`).join('')}
    <line class="ax" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
    <text x="${(W + L) / 2}" y="${H - 4}" text-anchor="middle">${esc(xLabel)}${log ? ' (로그 눈금)' : ''}</text>
    <text x="12" y="${(H - B) / 2}" text-anchor="middle" transform="rotate(-90 12 ${(H - B) / 2})">${esc(yLabel)}</text>
    ${pts.filter(p => !p.hi).map(p => `<circle class="pt" cx="${sx(p.x)}" cy="${sy(p.y)}" r="5" fill="#c5ccd4" data-tip="${esc(p.tip)}"/>`).join('')}
    ${pts.filter(p => p.hi).map(p => `<circle class="pt" cx="${sx(p.x)}" cy="${sy(p.y)}" r="5.5" fill="#2a78d6" data-tip="${esc(p.tip)}"/>`).join('')}
    <line x1="${sx(fromT(lx0))}" x2="${sx(fromT(lx1))}" y1="${sy(Math.max(y0, Math.min(y1, ly(lx0))))}" y2="${sy(Math.max(y0, Math.min(y1, ly(lx1))))}" stroke="#1d2733" stroke-width="2" stroke-dasharray="6 5" opacity=".6"/>
  </svg>`;
  return { svg, r, n: base.length };
}
function dumbbell(rows, la = "'25년", lb = "'26년") { // rows: {label, a, b, na, nb}; grade 1..5 axis
  if (!rows.length) return '<div class="mute">자료가 없어요.</div>';
  const W = 560, L = 120, R = 50, rh = 26, T = 22, H = T + rows.length * rh + 6, g0 = 1, g1 = 5;
  const sx = v => L + (Math.min(g1, Math.max(g0, v)) - g0) / (g1 - g0) * (W - L - R);
  return `<svg viewBox="0 0 ${W} ${H}" class="ch">
    ${[1, 2, 3, 4, 5].map(g => `<line class="gl" x1="${sx(g)}" x2="${sx(g)}" y1="${T - 6}" y2="${H}"/><text x="${sx(g)}" y="${T - 10}" text-anchor="middle">${g}등급</text>`).join('')}
    ${rows.map((r, i) => { const y = T + i * rh + rh / 2; const tip = `${r.label}\n${la} ${f1(r.a)}등급 (${r.na}곳) → ${lb} ${f1(r.b)}등급 (${r.nb}곳)`;
      return `<g data-tip="${esc(tip)}"><rect x="0" y="${y - rh / 2}" width="${W}" height="${rh}" fill="transparent"/><text x="${L - 8}" y="${y + 4}" text-anchor="end" style="fill:var(--ink)">${esc(r.label)}</text>
      ${r.a != null && r.b != null ? `<line x1="${sx(r.a)}" x2="${sx(r.b)}" y1="${y}" y2="${y}" stroke="#c5ccd4" stroke-width="2"/>` : ''}
      ${r.a != null ? `<circle cx="${sx(r.a)}" cy="${y}" r="5.5" fill="#98a2ad" stroke="#fff" stroke-width="1.5"/>` : ''}
      ${r.b != null ? `<circle cx="${sx(r.b)}" cy="${y}" r="6" fill="#2a78d6" stroke="#fff" stroke-width="1.5"/>` : ''}
      <text x="${W - 4}" y="${y + 4}" text-anchor="end">${r.b != null ? f1(r.b) : '-'}</text></g>`; }).join('')}</svg>`;
}
function gradeStack(counts, total) {
  return `<div class="stk">${counts.map((c, i) => c ? `<span class="g${i + 1}" style="width:${c / total * 100}%" data-tip="${i + 1}등급 ${c}곳 (${f1(c / total * 100, 0)}%)"></span>` : '').join('')}</div>`;
}
const heat = (v, lo, hi) => { if (v == null || hi === lo) return ''; const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return `background:rgba(42,120,214,${0.06 + t * 0.5});${t > .75 ? 'color:#0d2b55;font-weight:bold' : ''}`; };

/* ---------- 엑셀 읽기 ---------- */
const parseXml = s => new DOMParser().parseFromString(s, 'application/xml');
const kids = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
const colName = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const colNum = s => s.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
/* ---------- 취합용 백업 ---------- */
function bk27Pack() {
  const ev27 = (store.ev27 || []).filter(e => e.saved);
  const by = store.me || '';
  return { app: 'impl27', kind: 'ev27', at: new Date().toLocaleString('ko-KR'), by, ev27, contacts: store.contacts || {}, sched: store.sched || [] };
}
const bkTs = s => { const m = String(s || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})\D+(오전|오후)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/); if (!m) return 0; let h = +m[5]; if (m[4] === '오후' && h < 12) h += 12; if (m[4] === '오전' && h === 12) h = 0; return +new Date(+m[1], m[2] - 1, +m[3], h, +m[6], +(m[7] || 0)); };
function bkParse(text) {
  text = String(text || '').trim();
  if (!text) throw new Error('내용이 비어 있어요');
  const objs = [];
  if (text.includes('IMPL27:')) { for (const part of text.split('IMPL27:').slice(1)) { const t = part.trim(); try { objs.push(JSON.parse(t)); } catch (e) { const end = t.lastIndexOf('}'); objs.push(JSON.parse(t.slice(0, end + 1))); } } }
  else { if (!/^[\[{]/.test(text)) throw new Error('백업 파일이 아니거나 회사 보안(DRM)이 걸려 있어 읽을 수 없어요. 보낸 사람에게 [내용 복사]로 받아 [붙여넣어 합치기]를 해 보세요.');
    try { objs.push(JSON.parse(text)); } catch (e) { throw new Error('백업 내용이 잘렸거나 손상됐어요. 다시 받아 주세요.'); } }
  return objs;
}
function bkMerge(objs, name) {
  const r = { name, a: 0, u: 0, k: 0, old: 0, by: [] };
  for (const o of objs) {
    if (o && o.by) r.by.push(o.by);
    if (!o || !(o.ev27 || o.evals)) throw new Error('이행수준평가 백업 형식이 아니에요');
    if (o.companies) for (const [k, c] of Object.entries(o.companies)) store.companies[k] = Object.assign(store.companies[k] || {}, c);
    for (const e of (o.evals || [])) { const i = store.evals.findIndex(x => x.id === e.id || (x.key === e.key && x.date === e.date)); if (i >= 0) { store.evals[i] = Object.assign(store.evals[i], e); } else store.evals.push(e); }
    if (o.contacts) { store.contacts = store.contacts || {}; for (const [k, c] of Object.entries(o.contacts)) { const cur = store.contacts[k] || {}; store.contacts[k] = bkTs(c.upd) >= bkTs(cur.upd) ? Object.assign(cur, Object.fromEntries(Object.entries(c).filter(([, v]) => v !== ''))) : Object.assign({}, Object.fromEntries(Object.entries(c).filter(([, v]) => v !== '')), cur); } }
    for (const x of (o.sched || [])) { const all = schAll(), i = all.findIndex(v => v.id === x.id); if (i < 0) all.push(x); else if (bkTs(x.upd) > bkTs(all[i].upd)) all[i] = x; }
    for (const e of (o.ev27 || [])) {
      const kb = digits((e.gap || {}).biz), i = store.ev27.findIndex(x => x.id === e.id || (kb && digits((x.gap || {}).biz) === kb && x.date === e.date));
      if (i < 0) { store.ev27.push(e); r.a++; continue; }
      const cur = store.ev27[i], tn = bkTs(e.updated || (e.saved || {}).savedAt), tc = bkTs(cur.updated || (cur.saved || {}).savedAt);
      if (tn > tc || (!cur.saved && e.saved)) { store.ev27[i] = e; r.u++; } else if (tn === tc && cur.id === e.id) r.k++; else r.old++;
    }
  }
  return r;
}
function bkReport(res, bad) {
  if (res.length) { saveStore(); rerender(); }
  const A = res.reduce((s, r) => s + r.a, 0), U = res.reduce((s, r) => s + r.u, 0), O = res.reduce((s, r) => s + r.old, 0);
  const lines = res.map(r => `· ${r.name}${r.by.length ? ` (${r.by.join(', ')})` : ''}: 추가 ${r.a}건, 갱신 ${r.u}건${r.k ? `, 이미 있음 ${r.k}건` : ''}${r.old ? `, 더 예전 것이라 건너뜀 ${r.old}건` : ''}`);
  if (res.length) toast(`합치기 완료 · 추가 ${A}건, 갱신 ${U}건${O ? ` · 건너뜀 ${O}건` : ''}`);
  if (bad.length || res.length > 1 || O) alert((res.length ? `합치기 결과\n${lines.join('\n')}` : '') + (bad.length ? `\n\n합치지 못한 것\n${bad.join('\n')}` : ''));
}
function bkTextBox(msg, text, copyMode) {
  $('#mbox').innerHTML = `<div class="bar" style="margin-bottom:6px"><h2 class="grow">${copyMode ? '평가 결과 복사' : '붙여넣어 합치기'}</h2><button type="button" id="bkX">✕</button></div>
    <p class="desc">${esc(msg)}</p><textarea id="bkTa" style="width:100%;height:46vh;font-family:Consolas,monospace;font-size:12px" ${copyMode ? 'readonly' : 'placeholder="IMPL27:{…} 로 시작하는 내용을 붙여넣으세요"'}>${esc(text)}</textarea>
    <div class="bar" style="margin-top:10px"><span class="grow sub" id="bkInfo"></span>${copyMode ? '' : '<button type="button" class="pri" id="bkGo">합치기</button>'}</div>`;
  $('#modal').hidden = false; const ta = $('#bkTa'); ta.focus(); if (copyMode) ta.select();
  ta.oninput = () => { $('#bkInfo').textContent = ta.value ? `${(ta.value.length / 1024).toFixed(0)} KB` : ''; };
  $('#bkX').onclick = () => $('#modal').hidden = true;
  if (!copyMode) $('#bkGo').onclick = () => { try { const r = bkMerge(bkParse(ta.value), '붙여넣은 내용'); $('#modal').hidden = true; bkReport([r], []); } catch (e) { alert('합치지 못했어요: ' + e.message); } };
}
async function openXlsx(buf) {
  { const b = new Uint8Array(buf instanceof ArrayBuffer ? buf.slice(0, 4) : buf.buffer.slice(buf.byteOffset, buf.byteOffset + 4));
    if (!(b[0] === 0x50 && b[1] === 0x4B)) throw new Error(b[0] === 0xD0 && b[1] === 0xCF
      ? '암호가 걸렸거나 회사 보안(DRM)이 적용된 파일, 또는 예전 형식(.xls)이라 읽을 수 없어요. 암호를 지우거나 보안이 풀린 .xlsx 파일만 넣을 수 있어요.'
      : '회사 보안(DRM)이 걸린 파일이라 읽을 수 없어요. 보안이 풀린 .xlsx 파일만 넣을 수 있어요.'); }
  const zip = await JSZip.loadAsync(buf);
  const wbXml = parseXml(await zip.file('xl/workbook.xml').async('string'));
  const relsXml = parseXml(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const rels = {};
  for (const r of kids(relsXml, 'Relationship')) { let t = r.getAttribute('Target'); t = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); rels[r.getAttribute('Id')] = t; }
  const sheets = {};
  for (const s of kids(wbXml, 'sheet')) { const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'); sheets[s.getAttribute('name')] = rels[rid]; }
  let sst = []; const sf = zip.file('xl/sharedStrings.xml');
  if (sf) { const d = parseXml(await sf.async('string')); sst = kids(d, 'si').map(si => kids(si, 't').map(t => t.textContent).join('')); }
  return { zip, sheets, sst };
}
async function readSheet(x, name) {
  const doc = parseXml(await x.zip.file(x.sheets[name]).async('string'));
  const cells = {}; let maxR = 0, maxC = 0;
  for (const c of kids(doc, 'c')) {
    const t = c.getAttribute('t'), v = kids(c, 'v')[0]; let val = null;
    if (t === 's') val = v ? x.sst[+v.textContent] : null;
    else if (t === 'inlineStr') val = kids(c, 't').map(e => e.textContent).join('');
    else if (t === 'str') val = v ? v.textContent : null;
    else if (t === 'e') val = null;
    else if (t === 'b') val = v ? v.textContent === '1' : null;
    else val = v ? Number(v.textContent) : null;
    if (typeof val === 'string') { val = val.replace(/\r/g, '').trim(); if (val === '') val = null; }
    const ref = c.getAttribute('r'); cells[ref] = val;
    const m = ref.match(/^([A-Z]+)(\d+)$/); if (m && val != null) { maxR = Math.max(maxR, +m[2]); maxC = Math.max(maxC, colNum(m[1])); }
  }
  return { cells, maxR, maxC, get: (c, r) => cells[(typeof c === 'number' ? colName(c) : c) + r] ?? null };
}
const lnorm = s => String(s ?? '').replace(/\([^)]*\)/g, '').replace(/[^가-힣A-Za-z0-9]/g, '');

/* ---------- 평가표 파싱 ---------- */
async function parseReport(buf, fname) {
  const x = await openXlsx(buf);
  const names = Object.keys(x.sheets);
  const gname = names.find(n => n.includes('갑지')), cname = names.find(n => n.includes('체크리스트'));
  if (!gname) throw new Error("'갑지' 시트가 없어요. 이행수준평가 평가표가 맞는지 확인해 주세요.");
  const g = await readSheet(x, gname);
  const find = (label, from = 1) => { for (let r = from; r <= Math.min(g.maxR, 80); r++) for (let c = 1; c <= Math.min(g.maxC, 20); c++) { const v = g.get(c, r); if (typeof v === 'string' && lnorm(v).startsWith(label)) return { r, c }; } return null; };
  const right = (label, nth = 1, from) => { const p = find(label, from); if (!p) return null; let k = 0; for (let c = p.c + 1; c <= p.c + 6; c++) { const v = g.get(c, p.r); if (v != null) { if (++k === nth) return v; } } return null; };
  const R = {};
  R.name = right('회사명'); R.biz = right('사업자등록번호'); R.rep = right('대표자'); R.addr = right('소재지');
  R.cert = right('안전보건인증'); R.trade = right('주요공정'); R.revText = right('연간매출액'); R.sitesText = right('사업장개수');
  R.accident = right('재해현황'); R.staff = right('본사안전직원'); R.emp = right('직원수'); R.siteList = right('현장수'); R.safeMgr = right('안전담당자');
  R.siteName = right('현장명'); R.siteAmt = right('공사금액'); R.progress = right('공정율'); R.siteBoss = right('현장소장');
  { const p = find('안전전담부서'); if (p) { const v2 = g.get(p.c + 3, p.r), v1 = g.get(p.c + 2, p.r); R.dept = v2 ?? v1; } }
  R.date = xlDate(right('평가일'));
  R.opinion = right('종합의견');
  // 점수표
  const items = Array(11).fill(null); let total = null, gradeTxt = null;
  const hp = find('항목', 15);
  if (hp) {
    let sc = null; for (let c = hp.c + 1; c <= hp.c + 8; c++) if (lnorm(g.get(c, hp.r)) === '점수') { sc = c; break; }
    if (!sc) sc = 6;
    for (let r = hp.r + 1; r <= hp.r + 16; r++) {
      const lb = g.get(hp.c, r); if (lb == null) continue; const s = String(lb);
      const m = s.match(/^\s*(\d{1,2})\s*\./);
      if (m && +m[1] >= 1 && +m[1] <= 11) { items[+m[1] - 1] = num(g.get(sc, r)); if (+m[1] === 11) gradeTxt = g.get(sc + 1, r); }
      else if (lnorm(s) === '합계') { total = num(g.get(sc, r)); }
    }
  }
  // 체크리스트
  const subs = {};
  if (cname) {
    const ck = await readSheet(x, cname); const LV = ['상', '중', '하', 'N/A'];
    if (lnorm(ck.get('F', 2)) === '결과') throw new Error("'27 평가표예요. [✎ '27 평가하기] 탭의 [작성된 '27 평가표 엑셀 불러오기]로 넣어 주세요.");
    let ec = 5, lc = 9, mc = 10, sc = 13;
    for (let c = 1; c <= 20; c++) { const v = lnorm(ck.get(c, 2)); if (v === '진단세부항목') ec = c; if (v === '수준') lc = c + 1; if (v === '진단내용') mc = c; if (v.startsWith('개별')) sc = c; }
    for (let r = 3; r <= ck.maxR; r++) {
      const v = ck.get(ec, r); if (typeof v !== 'string') continue;
      const m = v.match(/^\s*(\d{1,2}-\d)\s*\./); if (!m) continue;
      let lv = ck.get(lc, r); if (!LV.includes(lv)) lv = null;
      subs[m[1]] = { lv: lv || null, memo: ck.get(mc, r) ? String(ck.get(mc, r)) : '', sc: num(ck.get(sc, r)) };
    }
  }
  const rv = parseRev(R.revText); const st = parseStaff(R.staff);
  const sitesN = num(R.sitesText);
  const lm = String(R.sitesText || '').match(/롯데\D{0,3}(\d+)/) || String(R.siteList || '').match(/롯데(?:건설)?\D{0,3}(\d+)/);
  return { fname, ...R, items, total: total ?? (items.some(v => v != null) ? Math.round(sum(items) * 100) / 100 : null), gradeTxt,
    rev: rv.rev, lrev: rv.lrev, ded: st.ded, dual: st.dual, sites: sitesN, lsites: lm ? +lm[1] : null, subs, nsub: Object.keys(subs).length };
}

/* ---------- ① 평가표 넣기 ---------- */
let pending = [];
function matchCompany(p) {
  const d = digits(p.biz);
  if (d && store.companies[d]) return { key: d, how: '사업자번호' };
  if (d) { const hit = Object.values(store.companies).find(c => digits(c.biz) === d); if (hit) return { key: hit.key, how: '사업자번호' }; }
  const n = norm(p.name); let best = null, bs = 0;
  if (n) for (const c of Object.values(store.companies)) { const s = norm(c.name) === n ? 1 : dice(n, norm(c.name)); if (s > bs) { bs = s; best = c; } }
  if (best && bs >= 0.86) return { key: best.key, how: bs === 1 ? '업체명' : `업체명 비슷(${Math.round(bs * 100)}%)`, warn: bs < 1 };
  return { key: '__new', how: '신규 업체' };
}
function suggestRound(p) {
  const list = store.evals.filter(e => e.key === p.target).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const same = list.find(e => e.date && e.date === p.date);
  if (same) return { round: same.round || 1, overwrite: same.id };
  const before = list.filter(e => !p.date || !e.date || e.date < p.date);
  return { round: Math.min(9, (Math.max(0, ...before.map(e => e.round || 1)) + 1)), overwrite: null };
}
async function addReports(files) {
  const bz = $('#busy'); bz.hidden = false; let n27 = 0, u27 = 0;
  for (const [i, f] of [...files].entries()) {
    bz.textContent = `읽는 중… (${i + 1}/${files.length}) ${f.name}`;
    try { const r27 = await import27(f, { quiet: true }); n27++; if (r27.dup) u27++; continue; } catch (e) { if (!e.not27) { pending.push({ fname: f.name, error: e.message || String(e) }); continue; } }
    try {
      const p = await parseReport(await f.arrayBuffer(), f.name);
      const m = matchCompany(p); p.target = m.key; p.how = m.how; p.matchWarn = m.warn;
      if (p.target !== '__new') { const s = suggestRound(p); p.round = s.round; p.overwrite = s.overwrite; } else { p.round = 1; p.overwrite = null; }
      p.tradeN = normTrade(p.trade);
      pending = pending.filter(x => !(x.fname === p.fname && x.size === f.size)); p.size = f.size;
      pending.push(p);
    } catch (e) { pending.push({ fname: f.name, error: e.message || String(e) }); }
  }
  bz.hidden = true; renderInput();
  if (n27) toast(`'27 평가표 ${n27}건을 '27 평가 목록·관리대장에 바로 저장했어요${u27 ? ` (덮어씀 ${u27}건)` : ''}`);
}
function checksOf(p) {
  const w = [], er = [];
  if (p.error) { er.push(p.error); return { w, er }; }
  if (!p.name) er.push('회사명을 못 읽었어요');
  if (p.total == null) er.push('점수를 못 읽었어요');
  if (!p.date) w.push('평가일이 없어요 (오늘 날짜로 넣어요)');
  if (!digits(p.biz)) w.push('사업자번호가 없어요');
  if (p.items.some(v => v == null)) w.push('비어 있는 항목 점수가 있어요');
  const s = sum(p.items); if (p.total != null && Math.abs(s - p.total) > 0.05) w.push(`항목 합계(${f1(s)})와 총점(${f1(p.total)})이 달라요`);
  if (p.matchWarn) w.push(`업체명이 비슷해서 연결했어요 — 맞는지 확인`);
  if (p.target === '__new') w.push('관리대장에 없는 업체 → 신규 등록');
  if (!TRADES.includes(p.tradeN)) w.push(`공종 '${p.trade || ''}' 확인 필요`);
  if (p.overwrite && !p.applied) w.push('같은 날 평가가 이미 있어요 → 덮어써요');
  if (!p.nsub) w.push('체크리스트 세부항목이 없어요');
  return { w, er };
}
function renderInput() {
  $('#resultWrap').hidden = !pending.length; if (!pending.length) return;
  const comps = Object.values(store.companies).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const opts = sel => `<option value="__new" ${sel === '__new' ? 'selected' : ''}>＋ 신규 업체로 등록</option>` + comps.map(c => `<option value="${esc(c.key)}" ${c.key === sel ? 'selected' : ''}>${esc(c.name)} (${esc(bizFmt(c.biz))})</option>`).join('');
  let ok = 0, warn = 0, bad = 0;
  $('#inRows').innerHTML = pending.map((p, i) => {
    const { w, er } = checksOf(p); const cls = p.applied ? 'done' : er.length ? 'err' : w.some(x => !/신규 등록|덮어써요/.test(x)) ? 'warn' : '';
    if (er.length) bad++; else if (cls === 'warn') warn++; else ok++;
    if (p.error) return `<tr class="err"><td class="fn"><span class="dot"></span><b>${esc(p.fname)}</b></td><td colspan="10">${esc(p.error)}</td><td></td></tr>`;
    return `<tr class="${cls}" data-i="${i}">
      <td class="fn"><span class="dot"></span><b>${esc(p.fname)}</b><small>${esc(p.name || '')} · ${esc(bizFmt(p.biz))}${p.siteName ? ' · ' + esc(String(p.siteName).replace(/\n/g, ' ')) : ''}</small></td>
      <td><select class="inT" ${p.applied ? 'disabled' : ''} style="max-width:230px">${opts(p.target)}</select><div class="sub">${esc(p.how || '')}</div></td>
      <td><select class="inTr" ${p.applied ? 'disabled' : ''}>${[...TRADES, ...(TRADES.includes(p.tradeN) ? [] : [p.tradeN || ''])].map(t => `<option ${t === p.tradeN ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><div class="sub">${esc(p.trade || '')}</div></td>
      <td>${esc(p.date || '-')}</td>
      <td><select class="inR" ${p.applied ? 'disabled' : ''}>${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === p.round ? 'selected' : ''}>${n}차</option>`).join('')}</select>${p.overwrite ? '<div class="sub">덮어쓰기</div>' : ''}</td>
      <td class="n strong">${f1(p.total)}</td><td class="c">${grTag(gradeOf(p.total))}</td>
      <td class="n">${f1(p.rev)}</td><td class="n">${f1(p.lrev)}</td>
      <td class="sub">${esc(String(p.staff || '-').replace(/\n/g, ' '))}<br>전담 ${p.ded ?? '-'} · 겸직 ${p.dual ?? '-'}</td>
      <td class="c">${p.nsub ? p.nsub + '개' : '-'}</td>
      <td class="chk">${p.applied ? '<b style="color:var(--pri)">반영 완료</b>' : [...er, ...w].map(esc).join('<br>') || '<span style="color:var(--good)">이상 없음</span>'}</td></tr>`;
  }).join('');
  const todo = pending.filter(p => !p.applied && !p.error && !checksOf(p).er.length).length;
  $('#inSummary').textContent = `${pending.length}개 파일 · 반영 가능 ${todo}건${warn ? ` · 확인 필요 ${warn}건` : ''}${bad ? ` · 반영 불가 ${bad}건` : ''}`;
  $('#inApply').disabled = !todo;
  $$('#inRows tr[data-i]').forEach(tr => {
    const p = pending[+tr.dataset.i];
    tr.querySelector('.inT')?.addEventListener('change', e => { p.target = e.target.value; p.how = p.target === '__new' ? '신규 업체' : '직접 선택'; p.matchWarn = false; if (p.target !== '__new') Object.assign(p, suggestRound(p)); else { p.round = 1; p.overwrite = null; } renderInput(); });
    tr.querySelector('.inTr')?.addEventListener('change', e => { p.tradeN = e.target.value; renderInput(); });
    tr.querySelector('.inR')?.addEventListener('change', e => { p.round = +e.target.value; renderInput(); });
  });
}
function applyReports() {
  let n = 0; const touched = new Set();
  for (const p of pending) {
    if (p.applied || p.error || checksOf(p).er.length) continue;
    let key = p.target;
    if (key === '__new') {
      key = digits(p.biz) || ('N:' + p.name);
      if (!store.companies[key]) store.companies[key] = { key, name: p.name, biz: bizFmt(p.biz), trade: p.tradeN, status: '평가완료', ord: nextOrd() };
    }
    const c = store.companies[key];
    c.trade = p.tradeN || c.trade; c.status = '평가완료'; if (!c.biz && p.biz) c.biz = bizFmt(p.biz);
    const ev = {
      id: p.overwrite || uid(), key, round: p.round, date: p.date || today(), final: false, total: p.total, items: p.items,
      cert: p.cert ? String(p.cert).replace(/\n/g, ' ') : null, accident: p.accident != null ? String(p.accident) : null, rev: p.rev, lrev: p.lrev,
      dept: p.dept, staff: p.staff ? String(p.staff).replace(/\n/g, ' ') : null, ded: p.ded, dual: p.dual, sites: p.sites, lsites: p.lsites,
      note: null, opinion: p.opinion || null, subs: p.nsub ? p.subs : null,
      info: { rep: p.rep, siteName: p.siteName, siteAmt: p.siteAmt, progress: p.progress, siteBoss: p.siteBoss, safeMgr: p.safeMgr, emp: p.emp, siteList: p.siteList, trade원문: p.trade },
      src: '평가표', file: p.fname, addedAt: new Date().toLocaleString('ko-KR') };
    const old = store.evals.findIndex(e => e.id === ev.id);
    if (old >= 0) { const o = store.evals[old]; ev.final = o.final; ev.note = o.note; for (const k of ['rev', 'lrev', 'ded', 'dual', 'sites', 'lsites', 'cert', 'accident', 'dept', 'staff']) if (ev[k] == null || ev[k] === '-') ev[k] = o[k]; store.evals[old] = ev; } else store.evals.push(ev);
    p.applied = true; touched.add(key); n++;
  }
  if ($('#autoFinal').checked) for (const k of touched) {
    const list = store.evals.filter(e => e.key === k).sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.round || 1) - (b.round || 1));
    list.forEach((e, i) => e.final = i === list.length - 1);
  }
  saveStore(); renderInput(); toast(`${n}건을 관리대장에 반영했어요`);
  lastApplied = touched;
}
let lastApplied = null;

/* ---------- ② 관리대장 ---------- */
const lSort = { k: 'no', d: 1 };
const L_COLS = [
  ['no', 'No', 'n'], ['name', '파트너사명'], ['biz', '사업자번호'], ['trade', '공종'], ['date', '평가일'], ['final', '반영', 'c'],
  ['prev25', "'25 점수", 'n'], ['prev25g', "'25 등급", 'c'], ['total', "'26 점수", 'n'], ['grade', "'26 등급", 'c'],
  ['cert', '안전보건인증'], ['accident', '재해'], ['rev', '연매출(억)', 'n'], ['lrev', '당사매출(억)', 'n'], ['dept', '전담부서', 'c'],
  ['ded', '전담', 'n'], ['dual', '겸직', 'n'], ['sites', '현장(전체)', 'n'], ['lsites', '현장(롯데)', 'n'],
  ...ITEMS.map((it, i) => ['i' + i, `${i + 1}`, 'n', it.n + ` (${it.bonus ? '±5' : it.max}점)`]),
  ['esg', 'ESG', 'c'], ['reg25', "정기 '25下", 'n'], ['reg26', "정기 '26上", 'n'], ['regG', '정기등급', 'c'], ['comp', '종합', 'n'], ['compG', '종합등급', 'c'],
  ['note', '특이사항'], ['src', '출처']];
function listData() {
  const by = evalsByKey(); const firstDate = k => (by[k] && by[k][0] && by[k][0].date) || '9999';
  const ordOf = k => store.companies[k].ord ?? 1e6;
  const keys = Object.keys(store.companies).filter(k => by[k]).sort((a, b) => ordOf(a) - ordOf(b) || firstDate(a).localeCompare(firstDate(b)) || store.companies[a].name.localeCompare(store.companies[b].name, 'ko'));
  const rows = []; keys.forEach((k, i) => by[k].forEach(e => { const r = deriveRow(e); r.no = i + 1; r.seq = rows.length; rows.push(r); }));
  return rows;
}
const L_DESC26 = '머리글을 누르면 정렬돼요. 줄을 누르면 업체·평가 정보를 보고 고칠 수 있어요(ESG·정기평가 점수도 여기서). 종합등급 = ESG안전 30% + 정기평가 30% + 이행수준 40%.';
function renderList() {
  const y27 = $('#lYear').value === '27'; $('#lNew').hidden = y27; syncShow(y27); $('#lExport').textContent = y27 ? "'27 관리대장 엑셀로 저장" : '관리대장 엑셀로 저장';
  $('#lDesc').textContent = y27 ? "'27 평가하기에서 [저장하기]한 평가가 자동으로 기록돼요. 머리글을 누르면 정렬되고, 줄을 누르면 평가표로 볼 수 있어요. ('26 평가·분석과는 따로 관리돼요)" : L_DESC26;
  if (y27) return renderList27();
  const tSel = $('#lTrade'); const cur = tSel.value;
  tSel.innerHTML = `<option value="">공종 전체</option>` + allTrades().map(t => `<option ${t === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const show = $('#lShow').value, q = norm($('#lQ').value), qd = digits($('#lQ').value), tr = tSel.value, gr = $('#lGrade').value;
  if (show === 'none') return renderNone(q, tr);
  let rows = listData().filter(r => (show !== 'final' || r.final) && (!tr || r.trade === tr) && (!gr || String(r.grade) === gr) &&
    (!q || norm(r.name).includes(q) || (qd.length >= 3 && digits(r.biz).includes(qd))));
  const hl = lastApplied;
  const val = r => { const k = lSort.k; if (k === 'no') return r.seq; if (k[0] === 'i' && /^i\d+$/.test(k)) return r.items[+k.slice(1)] ?? -1e9; const v = r[k]; return v == null ? (typeof v === 'string' ? '' : -1e9) : v; };
  rows.sort((a, b) => { const x = val(a), y = val(b); return (typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y), 'ko') : x - y) * lSort.d; });
  $('#lHead').innerHTML = `<tr>${L_COLS.map(([k, lb, cl, tip]) => `<th class="sortable ${cl || ''}" data-k="${k}" ${tip ? `data-tip="${esc(tip)}"` : ''}>${esc(lb)}<i class="ar">${lSort.k === k ? (lSort.d > 0 ? '▲' : '▼') : ''}</i></th>`).join('')}</tr>`;
  const cell = (r, k) => {
    switch (k) {
      case 'no': return r.round > 1 ? `<span class="sub">${r.round}차</span>` : r.no;
      case 'name': return `${esc(r.name)}${hl && hl.has(r.key) ? ' <span class="badge new">NEW</span>' : ''}`;
      case 'biz': return esc(bizFmt(r.biz));
      case 'final': return r.final ? '<b style="color:var(--pri)">O</b>' : '';
      case 'grade': case 'prev25g': case 'regG': case 'compG': case 'esg': return grTag(r[k]);
      case 'total': return `<b>${f1(r.total)}</b>`;
      case 'comp': case 'reg25': case 'reg26': case 'rev': case 'lrev': case 'prev25': return f1(r[k]);
      case 'cert': return esc(r.certRaw || '');
      case 'src': return r.src === '평가표' ? `<span class="badge" data-tip="${esc(r.e.file || '')}">평가표</span>` : '<span class="badge gray">관리대장</span>';
      case 'note': return r.note ? `<div class="clamp" data-tip="${esc(r.note)}">${esc(r.note)}</div>` : '';
      case 'accident': return esc(r.e.accident ?? '');
      default: if (/^i\d+$/.test(k)) return f1(r.items[+k.slice(1)]); return esc(r[k] ?? '');
    }
  };
  $('#lRows').innerHTML = rows.map(r => `<tr class="click ${r.round > 1 && lSort.k === 'no' ? 're' : ''}" data-id="${r.id}">${L_COLS.map(([k, , cl]) => `<td class="${cl || ''} ${k === 'name' ? 'nm' : ''} ${k === 'note' ? 'note' : ''}">${cell(r, k)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${L_COLS.length}" class="mute">조건에 맞는 평가가 없어요.</td></tr>`;
  const ncomp = uniq(rows.map(r => r.key)).length;
  $('#lCount').textContent = `${ncomp}개 업체 · ${rows.length}건`;
}
function renderNone(q, tr) {
  const by = evalsByKey();
  const cs = Object.values(store.companies).filter(c => !by[c.key] && (!tr || normTrade(c.trade) === tr) && (!q || norm(c.name).includes(q)));
  $('#lHead').innerHTML = `<tr><th>파트너사명</th><th>사업자번호</th><th>공종</th><th>상태</th><th class="c">ESG</th><th class="n">정기 '25下</th><th class="n">정기 '26上</th><th class="c">'25 이행등급</th></tr>`;
  $('#lRows').innerHTML = cs.map(c => `<tr class="click" data-key="${esc(c.key)}"><td>${esc(c.name)}</td><td>${esc(bizFmt(c.biz))}</td><td>${esc(normTrade(c.trade))}</td><td>${esc(c.status || '미평가')}</td><td class="c">${grTag(c.esg)}</td><td class="n">${f1(c.reg25)}</td><td class="n">${f1(c.reg26)}</td><td class="c">${grTag(c.prev25g)}</td></tr>`).join('') || '<tr><td colspan="8" class="mute">미평가 업체가 없어요.</td></tr>';
  $('#lCount').textContent = `미평가 ${cs.length}곳`;
}

/* ---------- 상세/편집 ---------- */
function openDetail(id, key) {
  let e = id ? store.evals.find(x => x.id === id) : null;
  const isNew = !e;
  const k = e ? e.key : key;
  const c = k ? store.companies[k] : null;
  if (isNew) e = { id: uid(), key: k || '', round: 1, date: today(), final: true, total: null, items: Array(11).fill(null), src: '직접 입력' };
  const others = c ? store.evals.filter(x => x.key === c.key && x.id !== e.id).sort((a, b) => (a.date || '').localeCompare(b.date || '')) : [];
  const comps = Object.values(store.companies).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const iv = (n, v, t = 'text', ex = '') => `<input name="${n}" type="${t}" value="${esc(v ?? '')}" ${t === 'number' ? 'step="any"' : ''} ${ex}>`;
  const subsHtml = e.subs ? `<div class="sect">체크리스트 세부항목 (평가표에서 읽음)</div><div class="memo-list">${SUBS.map(([code, nm]) => { const s = e.subs[code]; if (!s) return ''; return `<div><b><span class="lv lv-${s.lv === 'N/A' ? 'NA' : s.lv || 'NA'}">${esc(s.lv || '-')}</span></b> <b>${code}</b> ${esc(nm)}${s.memo ? `\n<span class="sub">${esc(s.memo)}</span>` : ''}</div>`; }).join('')}</div>` : '';
  const info = e.info ? `<div class="sub" style="margin:4px 0 8px">대표자 ${esc(e.info.rep || '-')} · 평가 현장 ${esc(String(e.info.siteName || '-').replace(/\n/g, ' '))} · 공사금액 ${esc(e.info.siteAmt || '-')} · 직원수 ${esc(e.info.emp || '-')} · 현장수 ${esc(String(e.info.siteList || '-'))}${e.file ? ` · 파일 ${esc(e.file)}` : ''}</div>` : '';
  $('#mbox').innerHTML = `<form id="dForm">
    <div class="bar"><h2>${isNew ? '평가 결과 직접 입력' : esc(c?.name || '')}</h2><span class="grow sub">${isNew ? '' : `${e.round || 1}차 · ${esc(e.date || '')} · 출처 ${esc(e.src || '')}`}</span><button type="button" id="dClose">닫기</button></div>
    ${info}
    <div class="sect">업체 정보 (모든 평가 공통)</div>
    <div class="fgrid">
      ${isNew && !c ? `<label class="w2">업체 선택<select name="ckey"><option value="__new">＋ 신규 업체</option>${comps.map(x => `<option value="${esc(x.key)}">${esc(x.name)} (${esc(bizFmt(x.biz))})</option>`).join('')}</select></label>` : ''}
      <label>파트너사명${iv('cname', c?.name)}</label><label>사업자번호${iv('cbiz', c ? bizFmt(c.biz) : '')}</label>
      <label>공종<select name="ctrade">${uniq([...TRADES, normTrade(c?.trade)]).map(t => `<option ${t === normTrade(c?.trade) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <label>ESG 안전등급${iv('cesg', c?.esg, 'number')}</label>
      <label>정기평가 '25년 下 (점수)${iv('creg25', c?.reg25, 'number')}</label><label>정기평가 '26년 上 (점수)${iv('creg26', c?.reg26, 'number')}</label>
      <label>'25년 이행수준 점수${iv('cprev25', c?.prev25, 'number')}</label><label>'25년 이행수준 등급${iv('cprev25g', c?.prev25g, 'number')}</label>
    </div>
    <div class="sect">이번 평가</div>
    <div class="fgrid">
      <label>평가일${iv('date', e.date, 'date')}</label><label>차수<select name="round">${[1, 2, 3, 4, 5].map(n => `<option value="${n}" ${n === (e.round || 1) ? 'selected' : ''}>${n}차</option>`).join('')}</select></label>
      <label>반영 여부<select name="final"><option value="1" ${e.final ? 'selected' : ''}>O (이 평가를 최종 결과로)</option><option value="0" ${e.final ? '' : 'selected'}>-</option></select></label>
      <label>총점 (비우면 항목 합계)${iv('total', e.total, 'number')}</label>
      <label>안전보건인증${iv('cert', e.cert)}</label><label>재해 현황${iv('accident', e.accident)}</label>
      <label>연간 매출액(억)${iv('rev', e.rev, 'number')}</label><label>당사 매출액(억)${iv('lrev', e.lrev, 'number')}</label>
      <label>전담부서${iv('dept', e.dept)}</label><label>본사 안전인력(원문)${iv('staff', e.staff)}</label>
      <label>전담 인원${iv('ded', e.ded, 'number')}</label><label>겸직 인원${iv('dual', e.dual, 'number')}</label>
      <label>현장수(전체)${iv('sites', e.sites, 'number')}</label><label>현장수(롯데)${iv('lsites', e.lsites, 'number')}</label>
      <label class="w2">특이사항${iv('note', e.note)}</label>
    </div>
    <div class="igrid">${ITEMS.map((it, i) => `<label>${esc(it.n)}<small>(${it.bonus ? '±5' : it.max})</small><input name="i${i}" type="number" step="any" value="${e.items?.[i] ?? ''}"></label>`).join('')}</div>
    <label class="sub">종합의견<textarea name="opinion">${esc(e.opinion || '')}</textarea></label>
    ${subsHtml}
    ${others.length ? `<div class="sect">이 업체의 다른 평가</div><div class="sub">${others.map(o => `${o.round || 1}차 ${o.date} · ${f1(evalTotal(o))}점 ${o.final ? '(반영 O)' : ''}`).join('<br>')}</div>` : ''}
    <div class="bar" style="margin-top:14px"><span class="grow"></span>${isNew ? '' : '<button type="button" class="danger" id="dDel">이 평가 삭제</button>'}<button type="submit" class="pri">저장</button></div>
  </form>`;
  $('#modal').hidden = false;
  $('#dClose').onclick = () => $('#modal').hidden = true;
  const fm = $('#dForm');
  if (fm.ckey) fm.ckey.onchange = () => { const x = store.companies[fm.ckey.value]; if (x) { fm.cname.value = x.name; fm.cbiz.value = bizFmt(x.biz); fm.ctrade.value = normTrade(x.trade); fm.cesg.value = x.esg ?? ''; fm.creg25.value = x.reg25 ?? ''; fm.creg26.value = x.reg26 ?? ''; fm.cprev25.value = x.prev25 ?? ''; fm.cprev25g.value = x.prev25g ?? ''; const s = suggestRound({ target: x.key, date: fm.date.value }); fm.round.value = s.round; } };
  if ($('#dDel')) $('#dDel').onclick = () => { if (!confirm('이 평가 기록을 삭제할까요?')) return; store.evals = store.evals.filter(x => x.id !== e.id); saveStore(); $('#modal').hidden = true; rerender(); toast('삭제했어요'); };
  fm.onsubmit = ev => {
    ev.preventDefault(); const g = n => fm[n].value.trim(), gn = n => num(fm[n].value);
    let ck = c ? c.key : (fm.ckey && fm.ckey.value !== '__new' ? fm.ckey.value : null);
    if (!ck) { if (!g('cname')) { alert('파트너사명을 넣어 주세요'); return; } ck = digits(g('cbiz')) || 'N:' + g('cname'); if (!store.companies[ck]) store.companies[ck] = { key: ck, status: '평가완료', ord: nextOrd() }; }
    const C = store.companies[ck];
    Object.assign(C, { name: g('cname') || C.name, biz: g('cbiz') || C.biz, trade: g('ctrade'), esg: gn('cesg'), reg25: gn('creg25'), reg26: gn('creg26'), prev25: gn('cprev25'), prev25g: gn('cprev25g'), status: '평가완료' });
    const items = ITEMS.map((_, i) => gn('i' + i));
    Object.assign(e, { key: ck, date: g('date') || today(), round: +g('round'), final: g('final') === '1', total: gn('total') ?? (items.some(v => v != null) ? Math.round(sum(items) * 100) / 100 : null), items,
      cert: g('cert') || null, accident: g('accident') || null, rev: gn('rev'), lrev: gn('lrev'), dept: g('dept') || null, staff: g('staff') || null, ded: gn('ded'), dual: gn('dual'),
      sites: gn('sites'), lsites: gn('lsites'), note: g('note') || null, opinion: fm.opinion.value.trim() || null });
    if (!store.evals.includes(e)) store.evals.push(e);
    if (e.final) store.evals.forEach(x => { if (x.key === ck && x.id !== e.id) x.final = false; });
    saveStore(); $('#modal').hidden = true; rerender(); toast('저장했어요');
  };
}
$('#modal').addEventListener('mousedown', ev => { if (ev.target.id === 'modal') $('#modal').hidden = true; });

/* ---------- ③ 공종별 ---------- */
function tradeStats(rows) {
  const n = rows.length, cnt = [0, 0, 0, 0, 0, 0, 0]; rows.forEach(r => r.grade && cnt[Math.min(7, r.grade) - 1]++);
  return { n, cnt, avgS: avg(rows.map(r => r.total)), avgG: avg(rows.map(r => r.grade)), low4: rows.filter(r => r.grade >= 4).length, low5: rows.filter(r => r.grade >= 5).length,
    items: IT().map((_, i) => avg(rows.map(r => r.items[i]))) };
}
let tradeTableRows = [];
function renderTrade() {
  const rows = fRows(); const trades = allTrades().filter(t => !F.trades.size || F.trades.has(t));
  const comps = planList().filter(c => !F.trades.size || F.trades.has(normTrade(c.trade)));
  const S = tradeStats(rows);
  $('#tKpi').innerHTML = [
    ['평가 실시', `${S.n}${F.basis === 'all' ? '건' : '곳'}`, `계획 ${comps.length}곳 중 ${F.basis === 'all' ? uniq(rows.map(r => r.key)).length : S.n}곳 (${f1(pct(uniq(rows.map(r => r.key)).length, comps.length), 0)}%)`],
    ['평균 점수', f1(S.avgS), `평균 ${f1(S.avgG)}등급`],
    ['1~2등급 (우수)', `${S.cnt[0] + S.cnt[1]}곳`, `${f1(pct(S.cnt[0] + S.cnt[1], S.n), 0)}%`],
    ['4등급 이하 (저조)', `${S.low4}곳`, `${f1(pct(S.low4, S.n), 0)}% · 5등급 이하 ${S.low5}곳`]].map(([t, v, s]) => `<div class="tile"><div class="tt">${t}</div><div class="tv">${v}</div><div class="ts">${s}</div></div>`).join('');
  const basisLb = { final: '업체별 최종(반영) 결과', first: '업체별 1차 결과', all: '모든 평가 건' }[F.basis];
  $('#tNote').textContent = `기준: ${basisLb}`;
  tradeTableRows = trades.map(t => { const rr = rows.filter(r => r.trade === t); return { t, plan: comps.filter(c => normTrade(c.trade) === t).length, ...tradeStats(rr) }; });
  const head = `<thead><tr><th>공종</th><th class="n">계획</th><th class="n">평가</th>${[1, 2, 3, 4, 5, 6, 7].map(g => `<th class="c">${g}등급</th>`).join('')}<th class="n">평균점수</th><th class="c">평균등급</th><th class="n">4등급↓</th><th style="min-width:160px">등급 분포</th></tr></thead>`;
  const line = (lb, s, plan, cls = '', t = '') => `<tr class="${cls} ${t ? 'click' : ''}" ${t ? `data-trade="${esc(t)}"` : ''}><td>${esc(lb)}</td><td class="n">${plan}</td><td class="n">${s.n}</td>${s.cnt.map(c => `<td class="c">${c || '<span class="mute">-</span>'}</td>`).join('')}<td class="n strong">${f1(s.avgS)}</td><td class="c">${s.avgG == null ? '-' : f1(s.avgG)}</td><td class="n">${s.low4 || '-'}</td><td>${s.n ? gradeStack(s.cnt, s.n) : ''}</td></tr>`;
  $('#tTable').innerHTML = head + '<tbody>' + tradeTableRows.map(x => line(x.t, x, x.plan, '', x.t)).join('') + line('총계', S, comps.length, 'tot') + '</tbody>';
  // 평균 점수 bar
  const tr2 = tradeTableRows.filter(x => x.n).sort((a, b) => b.avgS - a.avgS);
  $('#tAvg').innerHTML = hbars(tr2.map(x => ({ label: x.t, sub: `${x.n}곳 · 평균 ${f1(x.avgG)}등급`, value: x.avgS, tip: `${x.t}\n평균 ${f1(x.avgS)}점 · ${f1(x.avgG)}등급 (${x.n}곳)` })), { max: 100, ref: S.avgS });
  $('#gLegend').innerHTML = [1, 2, 3, 4, 5, 6, 7].map(g => `<span><i style="background:var(--g${g})"></i>${g}등급</span>`).join('');
  $('#tDist').innerHTML = tr2.map(x => `<div class="stkr"><span>${esc(x.t)}</span>${gradeStack(x.cnt, x.n)}<span class="sub" style="text-align:right">${x.n}곳</span></div>`).join('');
  // 항목별 비교
  const cmpSel = $('#tCmp'), cv = cmpSel.value;
  cmpSel.innerHTML = `<option value="">비교할 공종 선택 (기본: 위 필터)</option>` + allTrades().map(t => `<option ${t === cv ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const base = basisRows().filter(r => !F.cert || r.cert === F.cert);
  const selRows = cv ? base.filter(r => r.trade === cv) : rows;
  $('#tCmpLb').textContent = cv || (F.trades.size ? [...F.trades].join(', ') : '전체 공종');
  const IT_ = IT(); const A = IT_.map((_, i) => avg(selRows.map(r => r.items[i]))), Bv = IT_.map((_, i) => avg(base.map(r => r.items[i])));
  $('#tItems').innerHTML = hbars(IT_.slice(0, 10).map((it, i) => ({ label: it.n, sub: `${it.max}점 만점 · 평균 ${f1(A[i])}점`, value: A[i] == null ? null : A[i] / it.max * 10, value2: Bv[i] == null ? null : Bv[i] / it.max * 10,
    tip: `${it.n}\n선택: ${f1(A[i])}점 (환산 ${f1(A[i] / it.max * 10)})\n전체: ${f1(Bv[i])}점 (환산 ${f1(Bv[i] / it.max * 10)})` })), { max: 10 }) +
    (F.year === '27' ? `<div class="sub" style="margin-top:8px">선택 ${selRows.length}건 · 전체 ${base.length}건</div>` : `<div class="sub" style="margin-top:8px">11.가·감점 평균: 선택 ${f1(A[10])}점 · 전체 ${f1(Bv[10])}점 (선택 ${selRows.length}건)</div>`);
  // 25 vs 26
  const ya = F.year === '27' ? "'26년" : "'25년", yb = F.year === '27' ? "'27년" : "'26년";
  $('#tYoYh').textContent = `${ya} → ${yb} 공종별 평균 이행수준 등급`; $('#tYa').textContent = ya; $('#tYb').textContent = yb;
  $('#tYoY').innerHTML = dumbbell(trades.map(t => { const rr = rows.filter(r => r.trade === t); const p = rr.filter(r => r.prevG != null); return { label: t, a: avg(p.map(r => r.prevG)), b: avg(rr.map(r => r.grade)), na: p.length, nb: rr.length }; }).filter(x => x.nb), ya, yb) +
    `<div class="sub">${F.year === '27' ? "'26년 등급은 '26 관리대장 최종 결과(없으면 '27 평가대상 리스트의 최근 등급) 기준이에요." : "'25년 등급은 관리대장의 '25년 이행수준 결과 열 기준이에요."}</div>`;
  // 재평가
  const re = reGroups().filter(x => !F.trades.size || F.trades.has(x.a.trade));
  const reT = allTrades().map(t => { const x = re.filter(r => r.a.trade === t); return x.length ? { t, n: x.length, s1: avg(x.map(r => r.a.total)), s2: avg(x.map(r => r.b.total)), g1: avg(x.map(r => r.a.grade)), g2: avg(x.map(r => r.b.grade)), up: x.filter(r => r.b.grade < r.a.grade).length } : null; }).filter(Boolean);
  const all = { t: '총계', n: re.length, s1: avg(re.map(r => r.a.total)), s2: avg(re.map(r => r.b.total)), g1: avg(re.map(r => r.a.grade)), g2: avg(re.map(r => r.b.grade)), up: re.filter(r => r.b.grade < r.a.grade).length };
  $('#tRe').innerHTML = `<thead><tr><th>공종</th><th class="n">재평가 업체</th><th class="n">1차 평균점수</th><th class="n">최종 평균점수</th><th class="n">변화</th><th class="c">1차 평균등급</th><th class="c">최종 평균등급</th><th class="n">등급 상승</th></tr></thead><tbody>` +
    [...reT, all].map(x => `<tr class="${x.t === '총계' ? 'tot' : ''}"><td>${esc(x.t)}</td><td class="n">${x.n}</td><td class="n">${f1(x.s1)}</td><td class="n">${f1(x.s2)}</td><td class="n" style="color:${x.s2 - x.s1 >= 0 ? 'var(--g1)' : 'var(--crit)'}">${x.s2 - x.s1 >= 0 ? '+' : ''}${f1(x.s2 - x.s1)}</td><td class="c">${f1(x.g1)}</td><td class="c">${f1(x.g2)}</td><td class="n">${x.up}곳</td></tr>`).join('') + '</tbody>';
}

/* ---------- ④ 매출액 ---------- */
function buckets(edges, unit = '억') {
  const fm = v => v.toLocaleString('ko-KR');
  const b = [{ lo: -Infinity, hi: edges[0], lb: `${fm(edges[0])}${unit} 미만` }];
  for (let i = 0; i < edges.length - 1; i++) b.push({ lo: edges[i], hi: edges[i + 1], lb: `${fm(edges[i])}~${fm(edges[i + 1])}${unit}` });
  b.push({ lo: edges[edges.length - 1], hi: Infinity, lb: `${fm(edges[edges.length - 1])}${unit} 이상` });
  return b;
}
const bucketOf = (v, B) => v == null ? null : B.find(b => v >= b.lo && v < b.hi)?.lb;
const DED_GROUPS = ['미운영(겸직만)', '1명', '2명', '3명', '4명', '5명', '6명 이상', '정보 없음'];
const dedGroup = r => r.ded == null && r.dual == null ? '정보 없음' : !r.ded ? '미운영(겸직만)' : r.ded >= 6 ? '6명 이상' : `${r.ded}명`;
const Y_OPTS = () => [['total', '이행수준 점수'], ...IT().slice(0, 10).map((it, i) => ['i' + i, `${it.n} (환산 10점)`])];
const yVal = (r, k) => k === 'total' ? r.total : (r.items[+k.slice(1)] == null ? null : r.items[+k.slice(1)] / IT()[+k.slice(1)].max * 10);
let revTables = {};
function groupTable(rows, keyFn, order, label) {
  return order.map(g => { const x = rows.filter(r => keyFn(r) === g); const s = tradeStats(x); return { g, ...s, ded: avg(x.map(r => r.ded)), good: pct(s.cnt[0] + s.cnt[1], s.n) }; }).filter(x => x.n);
}
function gtHtml(list, first) {
  const tot = list.reduce((s, x) => s + x.n, 0);
  return `<thead><tr><th>${first}</th><th class="n">업체수</th><th class="n">평균점수</th><th class="c">평균등급</th><th class="n">평균 전담인력</th><th class="n">1~2등급 비율</th><th class="n">4등급↓</th><th style="min-width:130px">등급 분포</th></tr></thead><tbody>` +
    list.map(x => `<tr><td>${esc(x.g)}</td><td class="n">${x.n}<span class="sub"> (${f1(pct(x.n, tot), 0)}%)</span></td><td class="n strong">${f1(x.avgS)}</td><td class="c">${f1(x.avgG)}</td><td class="n">${x.ded == null ? '-' : f1(x.ded) + '명'}</td><td class="n">${f1(x.good, 0)}%</td><td class="n">${x.low4 || '-'}</td><td>${gradeStack(x.cnt, x.n)}</td></tr>`).join('') + '</tbody>';
}
function renderRev() {
  const ySel = $('#rY'); const yv = ySel.value || 'total';
  ySel.innerHTML = Y_OPTS().map(([k, lb]) => `<option value="${k}" ${k === yv ? 'selected' : ''}>${esc(lb)}</option>`).join('');
  const xk = $('#rX').value, base = basisRows().filter(r => !F.cert || r.cert === F.cert), hiSet = F.trades;
  const xLab = { rev: '연간 매출액(억)', lrev: '당사 매출액(억)', lshare: '당사 매출 비중(%)', ded: '본사 안전 전담인력(명)', sites: '현장수(전체)' }[xk];
  const logOk = ['rev', 'lrev', 'sites'].includes(xk); $('#rLog').disabled = !logOk;
  const pts = base.filter(r => r[xk] != null && yVal(r, yv) != null && (!$('#rLog').checked || !logOk || r[xk] > 0)).map(r => ({ x: r[xk], y: yVal(r, yv), hi: !hiSet.size || hiSet.has(r.trade),
    tip: `${r.name} (${r.trade})\n${xLab}: ${f1(r[xk])}\n${yv === 'total' ? '점수' : '환산'}: ${f1(yVal(r, yv))}${yv === 'total' ? ` · ${r.grade}등급` : ''}\n연매출 ${f1(r.rev)}억 · 당사 ${f1(r.lrev)}억` }));
  const sc = scatter(pts, { xLabel: xLab, yLabel: Y_OPTS().find(o => o[0] === yv)[1], log: logOk && $('#rLog').checked, yMax: yv === 'total' ? 100 : 10 });
  $('#rScatter').innerHTML = typeof sc === 'string' ? sc : sc.svg;
  if (typeof sc !== 'string') { const a = Math.abs(sc.r); $('#rCorr').textContent = `상관계수 r = ${sc.r.toFixed(2)} (${a < .2 ? '거의 관계 없음' : a < .4 ? '약한 ' + (sc.r > 0 ? '양의' : '음의') + ' 관계' : a < .7 ? '뚜렷한 ' + (sc.r > 0 ? '양의' : '음의') + ' 관계' : '강한 ' + (sc.r > 0 ? '양의' : '음의') + ' 관계'}) · ${sc.n}곳`; } else $('#rCorr').textContent = '';
  const rows = fRows(); const bk = $('#rBk').value; const B = buckets(store.set[bk]);
  const g = groupTable(rows, r => bucketOf(r[bk], B), [...B.map(b => b.lb)]);
  const noRev = rows.filter(r => r[bk] == null).length;
  revTables.bucket = { title: `${bk === 'rev' ? '연간' : '당사'} 매출액 구간별`, list: g, first: '매출액 구간' };
  $('#rTable').innerHTML = gtHtml(g, bk === 'rev' ? '연간 매출액' : '당사 매출액') + (noRev ? `<tfoot><tr><td colspan="8" class="sub">매출액 정보 없는 업체 ${noRev}곳 제외</td></tr></tfoot>` : '');
  $('#rBars').innerHTML = hbars(g.map(x => ({ label: x.g, sub: `${x.n}곳`, value: x.avgS, tip: `${x.g}\n평균 ${f1(x.avgS)}점 · ${f1(x.avgG)}등급 (${x.n}곳)` })), { max: 100, ref: avg(rows.map(r => r.total)) });
  // 구간 × 공종
  const trades = allTrades().filter(t => rows.some(r => r.trade === t));
  const cells = B.map(b => trades.map(t => { const x = rows.filter(r => r.trade === t && bucketOf(r[bk], B) === b.lb); return { n: x.length, v: avg(x.map(r => r.total)) }; }));
  const vals = cells.flat().filter(c => c.n).map(c => c.v), lo = Math.min(...vals, 100), hi = Math.max(...vals, 0);
  $('#rCross').innerHTML = `<thead><tr><th>구간 \\ 공종</th>${trades.map(t => `<th class="n">${esc(t)}</th>`).join('')}<th class="n">전체</th></tr></thead><tbody>` +
    B.map((b, i) => { const x = rows.filter(r => bucketOf(r[bk], B) === b.lb); if (!x.length) return ''; return `<tr><td>${esc(b.lb)}</td>${cells[i].map((c, j) => `<td class="hm" style="${c.n ? heat(c.v, lo, hi) : ''}" data-tip="${esc(`${b.lb} · ${trades[j]}\n평균 ${f1(c.v)}점 (${c.n}곳)`)}">${c.n ? `${f1(c.v)}<span class="sub"> (${c.n})</span>` : '<span class="mute">·</span>'}</td>`).join('')}<td class="hm strong">${f1(avg(x.map(r => r.total)))}<span class="sub"> (${x.length})</span></td></tr>`; }).join('') + '</tbody>';
  revTables.cross = { B, trades, cells };
  const gd = groupTable(rows, dedGroup, DED_GROUPS); revTables.ded = { title: '전담인력별', list: gd, first: '본사 안전 전담인력' };
  $('#rDed').innerHTML = gtHtml(gd, '전담인력');
  const certs = ['KOSHA-MS + ISO45001', 'KOSHA-MS', 'ISO45001', '미인증']; const gc = groupTable(rows, r => r.cert, certs); revTables.cert = { title: '인증별', list: gc, first: '안전보건 인증' };
  $('#rCert').innerHTML = gtHtml(gc, '인증');
}

/* ---------- ⑤ 맞춤 분석 ---------- */
const DIMS = {
  trade: { lb: '공종', f: r => r.trade, order: () => allTrades() },
  revB: { lb: '연간 매출액 구간', f: r => bucketOf(r.rev, buckets(store.set.rev)), order: () => buckets(store.set.rev).map(b => b.lb) },
  lrevB: { lb: '당사 매출액 구간', f: r => bucketOf(r.lrev, buckets(store.set.lrev)), order: () => buckets(store.set.lrev).map(b => b.lb) },
  grade: { get lb() { return `${YLB()} 이행수준 등급`; }, f: r => r.grade && r.grade + '등급', order: () => [1, 2, 3, 4, 5, 6, 7].map(g => g + '등급') },
  prev: { get lb() { return F.year === '27' ? "'26 이행수준 등급" : "'25 이행수준 등급"; }, f: r => r.prevG && r.prevG + '등급', order: () => [1, 2, 3, 4, 5, 6, 7].map(g => g + '등급') },
  cat: { lb: "'27 대상 구분(기존/신규)", f: r => r.cat || null, order: () => ["'25년,'26년 평가대상", "'26년 평가대상", "'25년 평가대상", '신규업체'] },
  esg: { lb: 'ESG 안전등급', f: r => r.esg != null ? r.esg + '등급' : null, order: () => [0, 1, 2, 3, 4, 5, 6, 7].map(g => g + '등급') },
  regG: { lb: '정기평가 등급', f: r => r.regG && r.regG + '등급', order: () => [1, 2, 3, 4, 5, 6, 7].map(g => g + '등급') },
  compG: { lb: '종합등급', f: r => r.compG && r.compG + '등급', order: () => [1, 2, 3, 4, 5, 6, 7].map(g => g + '등급') },
  cert: { lb: '안전보건 인증', f: r => r.cert, order: () => ['KOSHA-MS + ISO45001', 'KOSHA-MS', 'ISO45001', '미인증'] },
  ded: { lb: '본사 전담인력', f: dedGroup, order: () => DED_GROUPS },
  dept: { lb: '전담부서', f: r => r.dept, order: () => ['O', 'X', '비대상', '대상'] },
  round: { lb: '평가 차수', f: r => r.round + '차', order: () => ['1차', '2차', '3차', '4차', '5차'] },
  month: { lb: '평가 월', f: r => r.month && r.month + '월', order: () => Array.from({ length: 12 }, (_, i) => i + 1 + '월') },
  group: { lb: '건축/토목/플랜트', f: r => /플랜트/.test(r.trade) ? '플랜트' : /토목/.test(r.trade) ? '토목' : '건축', order: () => ['건축', '토목', '플랜트'] }
};
const VALS0 = {
  n: { lb: '업체(건) 수', f: rs => rs.length, d: 0 },
  avg: { lb: '평균 점수', f: rs => avg(rs.map(r => r.total)), d: 1 },
  avgG: { lb: '평균 등급', f: rs => avg(rs.map(r => r.grade)), d: 2, inv: true },
  good: { lb: '1~2등급 비율(%)', f: rs => rs.length ? pct(rs.filter(r => r.grade <= 2).length, rs.length) : null, d: 0 },
  low4: { lb: '4등급 이하 수', f: rs => rs.filter(r => r.grade >= 4).length, d: 0, inv: true },
  low4p: { lb: '4등급 이하 비율(%)', f: rs => rs.length ? pct(rs.filter(r => r.grade >= 4).length, rs.length) : null, d: 0, inv: true },
  rev: { lb: '평균 연매출(억)', f: rs => avg(rs.map(r => r.rev)), d: 0 },
  ded: { lb: '평균 전담인력(명)', f: rs => avg(rs.map(r => r.ded)), d: 1 },
  comp: { lb: '평균 종합등급', f: rs => avg(rs.map(r => r.comp)), d: 2, inv: true },
};
const VALSF = () => Object.assign({}, VALS0, Object.fromEntries(IT().map((it, i) => ['i' + i, { lb: `평균 ${it.n}`, f: rs => avg(rs.map(r => r.items[i])), d: 1 }])));
let pvLast = null;
function renderPivot() {
  const sel = (el, obj, cur, none) => { el.innerHTML = (none ? `<option value="">(없음)</option>` : '') + Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === cur ? 'selected' : ''}>${esc(v.lb)}</option>`).join(''); };
  const rk = $('#pvR').value || 'trade', ck = $('#pvC').value ?? '', vk = $('#pvV').value || 'avg';
  const VALS = VALSF(); sel($('#pvR'), DIMS, rk); sel($('#pvC'), DIMS, $('#pvC').dataset.init ? ck : 'revB', true); $('#pvC').dataset.init = 1; sel($('#pvV'), VALS, VALS[vk] ? vk : 'avg');
  const ckk = $('#pvC').value;
  const mn = num($('#pvMin').value), mx = num($('#pvMax').value);
  const rows = fRows().filter(r => (mn == null || (r.rev != null && r.rev >= mn)) && (mx == null || (r.rev != null && r.rev <= mx)));
  const R = DIMS[rk], C = ckk ? DIMS[ckk] : null, V = VALS[$('#pvV').value] || VALS.avg;
  const rKeys = R.order().filter(k => rows.some(r => R.f(r) === k)); const extraR = uniq(rows.map(R.f)).filter(k => !rKeys.includes(k)); rKeys.push(...extraR);
  const cKeys = C ? [...C.order().filter(k => rows.some(r => C.f(r) === k)), ...uniq(rows.map(C.f)).filter(k => !C.order().includes(k))] : [];
  const fmt = v => v == null ? '-' : f1(v, V.d);
  const grid = rKeys.map(rv => { const rr = rows.filter(r => R.f(r) === rv); return { rv, n: rr.length, tot: V.f(rr), cells: cKeys.map(cv => { const x = rr.filter(r => C.f(r) === cv); return { n: x.length, v: x.length ? V.f(x) : null }; }) }; });
  const noR = rows.filter(r => R.f(r) == null).length;
  const vals = grid.flatMap(g => C ? g.cells.filter(c => c.n).map(c => c.v) : [g.tot]).filter(v => v != null);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const hs = v => V.inv ? heat(v == null ? null : hi - v + lo, lo, hi) : heat(v, lo, hi);
  const totAll = V.f(rows);
  $('#pvTable').innerHTML = `<thead><tr><th>${esc(R.lb)}${C ? ' \\ ' + esc(C.lb) : ''}</th>${cKeys.map(c => `<th class="n">${esc(c)}</th>`).join('')}<th class="n">${C ? '전체' : esc(V.lb)}</th><th class="n">업체(건)</th></tr></thead><tbody>` +
    grid.map(g => `<tr class="click" data-pv="${esc(g.rv)}"><td>${esc(g.rv)}</td>${g.cells.map((c, j) => `<td class="hm" style="${c.n ? hs(c.v) : ''}" data-tip="${esc(`${g.rv} · ${cKeys[j]}\n${V.lb}: ${fmt(c.v)} (${c.n}건)`)}">${c.n ? fmt(c.v) + (vk !== 'n' ? `<span class="sub"> (${c.n})</span>` : '') : '<span class="mute">·</span>'}</td>`).join('')}<td class="hm strong" style="${C ? '' : hs(g.tot)}">${fmt(g.tot)}</td><td class="n">${g.n}</td></tr>`).join('') +
    `<tr class="tot"><td>전체</td>${cKeys.map(cv => { const x = rows.filter(r => C.f(r) === cv); return `<td class="n">${x.length ? fmt(V.f(x)) : '-'}</td>`; }).join('')}<td class="n">${fmt(totAll)}</td><td class="n">${rows.length}</td></tr></tbody>` +
    (noR ? `<tfoot><tr><td colspan="${cKeys.length + 3}" class="sub">${esc(R.lb)} 정보가 없는 ${noR}건은 제외했어요.</td></tr></tfoot>` : '');
  pvLast = { R, C, V, rKeys, cKeys, grid, rows, totAll, fmt };
  $('#pvChart').innerHTML = !C && vk !== 'n' ? hbars(grid.map(g => ({ label: g.rv, sub: `${g.n}건`, value: g.tot })), { max: vk === 'avg' ? 100 : undefined, ref: totAll, fmt }) : '';
  renderPvList(null);
}
function renderPvList(rv) {
  if (!pvLast) return; const { R, rows } = pvLast; const list = rv ? rows.filter(r => R.f(r) === rv) : rows;
  $('#pvList').innerHTML = `<thead><tr><th>파트너사명</th><th>공종</th><th>평가일</th><th class="c">차수</th><th class="n">점수</th><th class="c">등급</th><th class="n">연매출(억)</th><th class="n">당사매출(억)</th><th class="n">전담</th><th>인증</th><th class="c">ESG</th><th class="c">정기</th><th class="c">종합</th></tr></thead><tbody>` +
    list.sort((a, b) => b.total - a.total).map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.name)}</td><td>${esc(r.trade)}</td><td>${esc(r.date)}</td><td class="c">${r.round}차</td><td class="n strong">${f1(r.total)}</td><td class="c">${grTag(r.grade)}</td><td class="n">${f1(r.rev)}</td><td class="n">${f1(r.lrev)}</td><td class="n">${r.ded ?? '-'}</td><td>${esc(r.cert)}</td><td class="c">${grTag(r.esg)}</td><td class="c">${grTag(r.regG)}</td><td class="c">${grTag(r.compG)}</td></tr>`).join('') + '</tbody>';
  $('#pvList').closest('.card').querySelector('h3').textContent = rv ? `해당 업체 목록 — ${R.lb}: ${rv} (${list.length}건)` : `해당 업체 목록 (${list.length}건) · 표의 줄을 누르면 그 줄만 보여요`;
}

/* ---------- ⑥ 세부항목 ---------- */
function renderSub() {
  if (F.year === '27') return renderSub27();
  $('#sLegend').innerHTML = '<span><i style="background:#a52a2a"></i>하</span><span><i style="background:#eda100"></i>중</span><span><i style="background:#1c5cab"></i>상</span><span>N/A 제외 비율 · 하+중 비율 높은 순으로 정렬돼요</span>';
  if ($('#sLvBox').dataset.y !== '26') { $('#sLvBox').dataset.y = '26'; $('#sLvBox').innerHTML = ['하', '중', '상'].map(v => `<label class="ck"><input type="checkbox" class="sLv" value="${v}" ${v !== '상' ? 'checked' : ''}>${v}</label>`).join(''); }
  const rows = fRows().filter(r => r.subs);
  const allSub = store.evals.filter(e => e.subs).length;
  $('#sNote').innerHTML = allSub ? `세부항목(체크리스트 상·중·하)은 <b>평가표 파일을 넣은 평가</b>에만 있어요. 지금 ${allSub}건 중 필터에 맞는 ${rows.length}건을 보여줘요. 기존 관리대장에서 불러온 평가는 항목 점수만 있어요.`
    : `아직 평가표 파일로 넣은 평가가 없어요. [① 평가표 넣기]에서 평가표 엑셀을 넣으면 체크리스트 세부항목(상·중·하)과 진단내용이 여기에 모여요.`;
  const st = SUBS.map(([code, nm]) => { const c = { '상': 0, '중': 0, '하': 0, 'N/A': 0 }; rows.forEach(r => { const v = r.subs[code]?.lv; if (c[v] != null) c[v]++; }); const ev = c['상'] + c['중'] + c['하']; return { code, nm, ...c, ev, bad: ev ? (c['하'] + c['중'] * 0.5) / ev : null, weak: ev ? (c['하'] + c['중']) / ev : null }; });
  const shown = st.filter(s => s.ev).sort((a, b) => b.weak - a.weak || b['하'] - a['하']);
  $('#sWeak').innerHTML = shown.length ? `<div class="hb">${shown.map(s => `<div class="stkr" style="grid-template-columns:260px 1fr 90px" data-tip="${esc(`${s.code} ${s.nm}\n하 ${s['하']} · 중 ${s['중']} · 상 ${s['상']} · N/A ${s['N/A']}`)}"><span>${s.code} ${esc(s.nm)}</span>
    <div class="stk">${s['하'] ? `<span style="width:${s['하'] / s.ev * 100}%;background:#a52a2a"></span>` : ''}${s['중'] ? `<span style="width:${s['중'] / s.ev * 100}%;background:#eda100"></span>` : ''}${s['상'] ? `<span style="width:${s['상'] / s.ev * 100}%;background:#1c5cab"></span>` : ''}</div>
    <span class="sub" style="text-align:right">하+중 ${f1(s.weak * 100, 0)}%</span></div>`).join('')}</div>` : '<div class="mute">자료가 없어요.</div>';
  $('#sGrid').innerHTML = `<thead><tr><th>파트너사명</th><th>공종</th><th class="n">점수</th>${SUBS.map(([c, nm]) => `<th class="c" data-tip="${esc(c + ' ' + nm)}">${c}</th>`).join('')}</tr></thead><tbody>` +
    rows.map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.name)} <span class="sub">${r.round}차</span></td><td>${esc(r.trade)}</td><td class="n strong">${f1(r.total)}</td>${SUBS.map(([c, nm]) => { const s = r.subs[c] || {}; const lv = s.lv || '-'; return `<td class="lvc ${s.memo ? 'memo' : ''}" data-tip="${esc(`${c} ${nm}\n수준: ${lv}${s.memo ? '\n' + s.memo : ''}`)}"><span class="lv lv-${lv === 'N/A' || lv === '-' ? 'NA' : lv}">${lv === 'N/A' ? 'NA' : esc(lv)}</span></td>`; }).join('')}</tr>`).join('') + '</tbody>';
  const is = $('#sItem'), iv = is.value; is.innerHTML = `<option value="">세부항목 전체</option>` + SUBS.map(([c, nm]) => `<option value="${c}" ${c === iv ? 'selected' : ''}>${c} ${esc(nm)}</option>`).join('');
  const q = $('#sQ').value.trim(), lvs = $$('.sLv').filter(x => x.checked).map(x => x.value);
  const memos = []; rows.forEach(r => SUBS.forEach(([c, nm]) => { const s = r.subs[c]; if (!s || !s.memo) return; if (iv && c !== iv) return; if (!lvs.includes(s.lv)) return; if (q && !s.memo.includes(q) && !r.name.includes(q)) return; memos.push({ r, c, nm, s }); }));
  const hlq = t => q ? esc(t).split(esc(q)).join(`<mark>${esc(q)}</mark>`) : esc(t);
  $('#sMemo').innerHTML = `<thead><tr><th>파트너사명</th><th>공종</th><th>세부항목</th><th class="c">수준</th><th>진단내용</th></tr></thead><tbody>` + memos.map(m => `<tr><td style="white-space:nowrap">${esc(m.r.name)}</td><td style="white-space:nowrap">${esc(m.r.trade)}</td><td style="min-width:180px">${m.c} ${esc(m.nm)}</td><td class="c"><span class="lv lv-${m.s.lv === 'N/A' ? 'NA' : m.s.lv}">${esc(m.s.lv)}</span></td><td style="white-space:pre-line;font-size:12.5px">${hlq(m.s.memo)}</td></tr>`).join('') + '</tbody>';
  $('#sCnt').textContent = `${memos.length}건`;
  subStats = st;
}
let subStats = [];

/* ---------- 엑셀 쓰기 ---------- */
function buildXlsx(sheets) {
  const z = new JSZip(), xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  // styles: 0 기본, 1 머리글, 2 테두리, 3 숫자(0.0) 테두리, 4 제목, 5 줄바꿈 테두리, 6 가운데 테두리
  z.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0#"/></numFmts><fonts count="3"><font><sz val="10"/><name val="한컴 고딕"/></font><font><b/><sz val="10"/><name val="한컴 고딕"/></font><font><b/><sz val="14"/><name val="한컴 고딕"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F1"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  sheets.forEach((s, i) => {
    const hr = s.headerRow || 1, startTitle = s.title ? 1 : 0;
    const allRows = s.title ? [[{ v: s.title, st: 4 }], ...(s.subtitle ? [[s.subtitle]] : []), [], ...s.rows] : s.rows;
    const hdrIdx = (s.title ? (s.subtitle ? 3 : 2) : 0) + (hr - 1);
    const xml = allRows.map((row, ri) => `<row r="${ri + 1}">${row.map((cell, ci) => {
      if (cell == null || cell === '') return ri >= hdrIdx && ri > hdrIdx ? `<c r="${colName(ci + 1)}${ri + 1}" s="2"/>` : '';
      const o = typeof cell === 'object' ? cell : { v: cell }; const ref = colName(ci + 1) + (ri + 1);
      const stl = o.st ?? (ri === hdrIdx ? 1 : ri > hdrIdx ? (typeof o.v === 'number' ? 3 : (s.wrapCols || []).includes(ci) ? 5 : (s.centerCols || []).includes(ci) ? 6 : 2) : 0);
      if (typeof o.v === 'number' && isFinite(o.v)) return `<c r="${ref}" s="${stl}"><v>${o.v}</v></c>`;
      return `<c r="${ref}" s="${stl}" t="inlineStr"><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const cols = s.widths ? `<cols>${s.widths.map((w, ci) => `<col min="${ci + 1}" max="${ci + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
    const frz = `<sheetViews><sheetView workbookViewId="0"><pane ${s.freezeCol ? `xSplit="${s.freezeCol}" ` : ''}ySplit="${hdrIdx + 1}" topLeftCell="${colName((s.freezeCol || 0) + 1)}${hdrIdx + 2}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>`;
    const af = s.autoFilter && s.rows[hr - 1] ? `<autoFilter ref="A${hdrIdx + 1}:${colName(s.rows[hr - 1].length)}${allRows.length}"/>` : '';
    z.file(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${frz}${cols}<sheetData>${xml}</sheetData>${af}</worksheet>`);
  });
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const nv = v => v == null || v === '' ? '' : v;
const EXP_HEAD = ['No', '차수', '파트너사명', '사업자번호', '공종명', '평가일', '반영여부', "25년 결과 점수", "25년 결과 등급", 'ESG 등급', '26년도 점수', '26년도 등급', '안전보건인증', '재해 현황', '연간매출액(억)', '당사 매출액(억)', '전담부서 보유', '인력배치', '전담 인원', '겸직 인원', '현장수(전체)', '현장수(롯데)',
  ...ITEMS.map(it => it.n), "정기평가 25下", "정기평가 26上", '정기평가 평균', '정기평가 등급', '종합(소수)', '종합등급', '특이사항', '종합의견', '출처'];
function mgmtSheet() {
  const rows = listData();
  return { name: '평가결과', title: "'26년 파트너사 이행수준평가 실시결과", subtitle: `저장일 ${today()} · 종합등급 = ESG ${Math.round(store.set.w[0] * 100)}% + 정기평가 ${Math.round(store.set.w[1] * 100)}% + 이행수준 ${Math.round(store.set.w[2] * 100)}%`, autoFilter: true, freezeCol: 3,
    widths: [5, 5, 24, 14, 13, 11, 6, 7, 7, 6, 8, 7, 16, 10, 10, 10, 8, 16, 6, 6, 7, 7, ...ITEMS.map(() => 7), 8, 8, 8, 7, 7, 7, 40, 50, 9], centerCols: [0, 1, 5, 6, 8, 9, 11, 16],
    wrapCols: [EXP_HEAD.indexOf('특이사항')],
    rows: [EXP_HEAD, ...rows.map(r => [r.round > 1 ? '' : r.no, `${r.round}차`, r.name, bizFmt(r.biz), r.trade, r.date, r.final ? 'O' : '', nv(r.prev25), nv(r.prev25g), nv(r.esg), nv(r.total), nv(r.grade), nv(r.certRaw), nv(r.e.accident), nv(r.rev), nv(r.lrev), nv(r.dept), nv(r.e.staff), nv(r.ded), nv(r.dual), nv(r.sites), nv(r.lsites),
      ...ITEMS.map((_, i) => nv(r.items[i])), nv(r.reg25), nv(r.reg26), r.regAvg == null ? '' : Math.round(r.regAvg * 100) / 100, nv(r.regG), nv(r.comp), nv(r.compG), nv(r.note), nv(r.opinion), r.src === '평가표' ? `평가표 (${r.e.file || ''})` : nv(r.src)]),
      ...noneRows(rows.length ? Math.max(...rows.map(r => r.no)) : 0)] };
}
function noneRows(start) {
  const by = evalsByKey();
  return Object.values(store.companies).filter(c => !by[c.key]).sort((a, b) => (a.ord ?? 1e6) - (b.ord ?? 1e6)).map((c, i) => {
    const ra = avg([c.reg25, c.reg26]); const row = EXP_HEAD.map(() => '');
    const set = (h, v) => row[EXP_HEAD.indexOf(h)] = nv(v);
    set('No', start + i + 1); set('파트너사명', c.name); set('사업자번호', bizFmt(c.biz)); set('공종명', normTrade(c.trade)); set('평가일', c.status || '미평가');
    set("25년 결과 점수", c.prev25); set("25년 결과 등급", c.prev25g); set('ESG 등급', c.esg); set("정기평가 25下", c.reg25); set("정기평가 26上", c.reg26);
    set('정기평가 평균', ra == null ? '' : Math.round(ra * 100) / 100); set('정기평가 등급', regGradeOf(ra));
    return row;
  });
}
function gtSheet(name, title, list, first) {
  return { name, title, rows: [[first, '업체수', '평균점수', '평균등급', '평균 전담인력', '1~2등급 비율(%)', '4등급 이하', '1등급', '2등급', '3등급', '4등급', '5등급', '6등급', '7등급'],
    ...list.map(x => [x.g || x.t, x.n, r1(x.avgS), r2(x.avgG), r1(x.ded), x.good == null ? '' : Math.round(x.good), x.low4, ...x.cnt])], widths: [24, 8, 9, 9, 11, 13, 9, 7, 7, 7, 7, 7, 7, 7] };
}
const r1 = v => v == null ? '' : Math.round(v * 10) / 10, r2 = v => v == null ? '' : Math.round(v * 100) / 100;
function analysisSheets(year = '26') {
  const keep = { ...F, trades: new Set(F.trades) }; F.trades = new Set(); F.cert = ''; F.year = year; const ITEMS = IT();
  const rows = fRows(); const comps = planList();
  const tl = allTrades().map(t => { const rr = rows.filter(r => r.trade === t); return { t, plan: comps.filter(c => normTrade(c.trade) === t).length, ...tradeStats(rr) }; });
  const S = tradeStats(rows);
  const basisLb = { final: '업체별 최종(반영) 결과', first: '업체별 1차 결과', all: '모든 평가 건' }[F.basis];
  const t1 = { name: '공종별 현황', title: '공종별 평가 현황', subtitle: `기준: ${basisLb}`, widths: [16, 7, 7, 7, 7, 7, 7, 7, 7, 7, 9, 9, 9, 9, ...ITEMS.map(() => 9)],
    rows: [['공종', '계획', '평가', '1등급', '2등급', '3등급', '4등급', '5등급', '6등급', '7등급', '평균점수', '평균등급', '4등급 이하', '5등급 이하', ...ITEMS.map(it => it.n)],
      ...tl.map(x => [x.t, x.plan, x.n, ...x.cnt, r1(x.avgS), r2(x.avgG), x.low4, x.low5, ...x.items.map(r1)]), ['총계', comps.length, S.n, ...S.cnt, r1(S.avgS), r2(S.avgG), S.low4, S.low5, ...S.items.map(r1)]] };
  const B = buckets(store.set.rev), BL = buckets(store.set.lrev);
  const t2 = gtSheet('매출액 기준', '연간 매출액 구간별', groupTable(rows, r => bucketOf(r.rev, B), B.map(b => b.lb)), '연간 매출액');
  const lr = groupTable(rows, r => bucketOf(r.lrev, BL), BL.map(b => b.lb));
  t2.rows.push([], [{ v: '당사 매출액 구간별', st: 1 }], ...gtSheet('', '', lr, '당사 매출액').rows);
  const tr = allTrades().filter(t => rows.some(r => r.trade === t));
  t2.rows.push([], [{ v: '연간 매출액 구간 × 공종 평균 점수 (괄호 없이 점수 / 아래 표는 업체 수)', st: 1 }], ['구간', ...tr, '전체'], ...B.map(b => { const x = rows.filter(r => bucketOf(r.rev, B) === b.lb); return [b.lb, ...tr.map(t => r1(avg(x.filter(r => r.trade === t).map(r => r.total)))), r1(avg(x.map(r => r.total)))]; }),
    [], ['구간(업체 수)', ...tr, '전체'], ...B.map(b => { const x = rows.filter(r => bucketOf(r.rev, B) === b.lb); return [b.lb, ...tr.map(t => x.filter(r => r.trade === t).length), x.length]; }));
  const t3 = gtSheet('전담인력·인증', '본사 안전 전담인력별', groupTable(rows, dedGroup, DED_GROUPS), '전담인력');
  t3.rows.push([], [{ v: '안전보건 인증별', st: 1 }], ...gtSheet('', '', groupTable(rows, r => r.cert, ['KOSHA-MS + ISO45001', 'KOSHA-MS', 'ISO45001', '미인증']), '인증').rows);
  const t4 = { name: '항목별 평균', title: '평가항목별 평균 점수', subtitle: `기준: ${basisLb}`, widths: [30, 8, 10, 10],
    rows: [['평가항목', '배점', '평균 점수', '환산(10점)'], ...ITEMS.map((it, i) => [it.n, it.bonus ? '±5' : it.max, r1(S.items[i]), it.bonus ? '' : r1(S.items[i] / it.max * 10)]), ['합계', 100, r1(S.avgS), '']] };
  const subRows = year === '27' ? [] : store.evals.filter(e => e.subs).map(deriveRow);
  const out = [t1, t2, t3, t4];
  if (year === '27' && rows.length) out.push(...sub27Sheets(rows));
  if (subRows.length) {
    out.push({ name: '세부항목', title: '체크리스트 세부항목 수준 (평가표로 넣은 평가)', freezeCol: 3, widths: [24, 14, 8, ...SUBS.map(() => 6)], centerCols: SUBS.map((_, i) => i + 3),
      rows: [['파트너사명', '공종', '점수', ...SUBS.map(s => s[0])], ...subRows.map(r => [r.name + (r.round > 1 ? ` (${r.round}차)` : ''), r.trade, r.total, ...SUBS.map(([c]) => r.subs[c]?.lv || '')])] });
    out.push({ name: '진단내용', title: '세부항목별 진단내용', widths: [24, 14, 8, 36, 7, 80], wrapCols: [5], autoFilter: true,
      rows: [['파트너사명', '공종', '평가일', '세부항목', '수준', '진단내용'], ...subRows.flatMap(r => SUBS.filter(([c]) => r.subs[c]?.memo).map(([c, nm]) => [r.name, r.trade, r.date, `${c} ${nm}`, r.subs[c].lv || '', r.subs[c].memo]))] });
  }
  Object.assign(F, keep);
  return out;
}
async function exportMgmt() {
  const blob = await buildXlsx([mgmtSheet(), ...analysisSheets()]);
  download(blob, `26년_이행수준평가_관리대장_${stamp()}.xlsx`); toast('관리대장 엑셀을 저장했어요');
}

/* ---------- 관리대장 불러오기 ---------- */
async function importMgmt(file) {
  const x = await openXlsx(await file.arrayBuffer());
  const sn = Object.keys(x.sheets).find(n => n.replace(/\s/g, '') === '평가결과') || Object.keys(x.sheets).find(n => n.includes('평가결과'));
  if (!sn) throw new Error("'평가결과' 시트를 찾지 못했어요.");
  const sh = await readSheet(x, sn);
  let hr = 0; for (let r = 1; r <= 15 && !hr; r++) for (let c = 1; c <= 10; c++) if (lnorm(sh.get(c, r)) === '파트너사명') { hr = r; break; }
  if (!hr) throw new Error("'파트너사명' 머리글을 찾지 못했어요.");
  let depth = 1, nameC = 0; for (let c = 1; c <= 10; c++) if (lnorm(sh.get(c, hr)) === '파트너사명') { nameC = c; break; }
  while (depth < 4) { const v = sh.get(nameC, hr + depth); if (v == null || lnorm(v) === '파트너사명') depth++; else break; }
  const H = {}; for (let c = 1; c <= sh.maxC; c++) { H[c] = Array.from({ length: depth }, (_, k) => sh.get(c, hr + k)).filter(v => typeof v === 'string').join(' ').replace(/\s+/g, ' '); }
  const col = (re, not) => +Object.keys(H).find(c => re.test(H[c]) && !(not && not.test(H[c]))) || null;
  const C = { name: col(/파트너사명/), biz: col(/사업자번호/), trade: col(/공종/), date: col(/^평가일|^평가일 /, /일자/), final: col(/반영/), round: col(/^차수/),
    no: col(/^No/i), total: col(/26년도 ?점수|26년도.*점수|이행수준 ?점수/), prev25: col(/25년 결과.*점수|25년 결과\(이행수준\) 점수/), cert: col(/안전보건인증/), acc: col(/재해/), rev: col(/연간매출액/), lrev: col(/당사 ?매출액/),
    dept: col(/전담부서/), staff: col(/^인력배치$|^인력배치 /, /전담|겸직/), ded: col(/전담( 인원)?$|인력배치 전담/), dual: col(/겸직( 인원)?$|인력배치 겸직/), sites: col(/현장수\(전체\)/), lsites: col(/현장수\(롯데\)/),
    note: col(/특이사항/), opinion: col(/종합의견/), reg25: col(/25下/), reg26: col(/26上/), esgA: col(/^ESG$|^ESG( 등급)?$/), esgK: col(/ESG 등급/) };
  if (!C.total) C.total = col(/점수/, /25/);
  C.grade = C.total ? C.total + 1 : null; C.prevG = C.prev25 ? C.prev25 + 1 : null;
  const items = ITEMS.map((_, i) => col(new RegExp(`(^| )${i + 1}\\.`)));
  if (!C.name || !C.total) throw new Error('필요한 열(파트너사명·점수)을 찾지 못했어요.');
  const wipe = $('#dWipe').checked;
  if (wipe) { store.companies = {}; store.evals = []; }
  let nE = 0, nC = 0, nU = 0;
  let lastRoundBase = null;
  for (let r = hr + 1; r <= sh.maxR; r++) {
    const name = sh.get(C.name, r); if (!name || lnorm(name) === '파트너사명') continue;
    const bizRaw = C.biz ? sh.get(C.biz, r) : null; const key = digits(bizRaw) || 'N:' + String(name).trim();
    if (!store.companies[key]) { store.companies[key] = { key, name: String(name).trim(), biz: bizRaw ? String(bizRaw) : '', trade: C.trade ? sh.get(C.trade, r) : null, status: null, ord: nextOrd() }; nC++; }
    const c = store.companies[key]; const isFinal = C.final && String(sh.get(C.final, r) || '').trim().toUpperCase() === 'O';
    const setC = (k, v) => { if (v != null && (isFinal || c[k] == null)) c[k] = v; };
    if (C.trade && sh.get(C.trade, r)) setC('trade', sh.get(C.trade, r));
    setC('esg', num(C.esgA ? sh.get(C.esgA, r) : null) ?? num(C.esgK ? sh.get(C.esgK, r) : null));
    setC('reg25', num(C.reg25 && sh.get(C.reg25, r))); setC('reg26', num(C.reg26 && sh.get(C.reg26, r)));
    setC('prev25', num(C.prev25 && sh.get(C.prev25, r))); setC('prev25g', num(C.prevG && sh.get(C.prevG, r)));
    const dRaw = C.date ? sh.get(C.date, r) : null; const date = typeof dRaw === 'number' ? xlDate(dRaw) : xlDate(dRaw);
    const total = num(sh.get(C.total, r));
    if (!date || total == null) { if (!c.status || c.status === '미평가') c.status = typeof dRaw === 'string' ? dRaw : (c.status || '미평가'); continue; }
    c.status = '평가완료';
    let round = 1; const rv = C.round ? sh.get(C.round, r) : (C.no ? sh.get(C.no, r) : null);
    if (rv != null && /차/.test(String(rv))) round = num(rv) || 1;
    const ev = { key, round, date, final: !!isFinal, total, items: items.map(ci => ci ? num(sh.get(ci, r)) : null),
      cert: C.cert ? sh.get(C.cert, r) : null, accident: C.acc && sh.get(C.acc, r) != null ? String(sh.get(C.acc, r)) : null, rev: num(C.rev && sh.get(C.rev, r)), lrev: num(C.lrev && sh.get(C.lrev, r)),
      dept: C.dept ? sh.get(C.dept, r) : null, staff: C.staff && sh.get(C.staff, r) != null ? String(sh.get(C.staff, r)) : null, ded: num(C.ded && sh.get(C.ded, r)), dual: num(C.dual && sh.get(C.dual, r)),
      sites: num(C.sites && sh.get(C.sites, r)), lsites: num(C.lsites && sh.get(C.lsites, r)), note: C.note ? sh.get(C.note, r) : null, opinion: C.opinion ? sh.get(C.opinion, r) : null, src: '관리대장' };
    if (typeof ev.cert === 'string') ev.cert = ev.cert.replace(/\n/g, ' ');
    const old = store.evals.find(e => e.key === key && e.date === date && (e.round || 1) === round);
    if (old) { const keepSubs = old.subs, keepInfo = old.info, keepFile = old.file, keepSrc = old.src; Object.assign(old, ev); if (keepSubs) { old.subs = keepSubs; old.info = keepInfo; old.file = keepFile; old.src = keepSrc; if (!ev.opinion) old.opinion = old.opinion; } nU++; }
    else { ev.id = uid(); store.evals.push(ev); nE++; }
  }
  saveStore(); rerender();
  toast(`불러오기 완료 · 새 평가 ${nE}건, 갱신 ${nU}건, 새 업체 ${nC}곳`);
}

/* ---------- 데이터 탭 ---------- */
function renderData() {
  $('#setEx').textContent = CFG.ex;
  const s = store.set;
  $('#setGrade').value = s.grade.join(','); $('#setReg').value = s.reg.join(','); $('#setRev').value = s.rev.join(','); $('#setLrev').value = s.lrev.join(',');
  $('#setW1').value = s.w[0]; $('#setW2').value = s.w[1]; $('#setW3').value = s.w[2]; updateInfo();
}
const parseList = v => v.split(/[,\s]+/).filter(x => x !== '').map(Number).filter(n => isFinite(n)).filter((n, i, a) => a.indexOf(n) === i);

/* ---------- 기타 ---------- */
let toastT; function toast(m) { const sm = document.getElementById('stMsg'); if (sm) sm.textContent = m; const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', 2600); }
function bindDrop(zone, input, fn) {
  zone.onclick = () => input.click();
  input.onchange = () => { if (input.files.length) fn(input.files); input.value = ''; };
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('over'); };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove('over'); if (e.dataTransfer.files.length) fn(e.dataTransfer.files); };
}
function tableExport(name, sheet) { buildXlsx([sheet]).then(b => download(b, `${name}_${stamp()}.xlsx`)); }

/* ---------- ✎ '27 평가하기 ---------- */
const C27 = JSON.parse(document.getElementById('chk27').textContent);
const SUB27 = C27.groups.flatMap(g => g.subs.map(s => Object.assign(s, { gno: g.no })));
const NCRIT27 = SUB27.reduce((a, s) => a + s.crit.length, 0);
const GAP27 = [
  { h: '가. 본사' },
  ['name', '회사명', 'D5'], ['biz', '사업자등록번호', 'H5'], ['rep', '대표자', 'L5'],
  ['addr', '소재지', 'D6', 'w2'], ['cert', '안전보건인증 (KOSHA-MS/ISO45001)', 'H6'], ['trade', '주요공정', 'L6', 'trade'],
  ['rev', '연간 매출액', 'D7'], ['sites', '사업장 개수(전체)', 'H7'], ['accident', '재해 현황(최근 1년)', 'L7'], ['dept', '안전전담부서', 'D8', 'dept'],
  ['staff', '본사 안전직원 (전담/겸직)', 'H8'], ['emp', '직원 수 (본사/총)', 'L8'], ['siteCnt', '현장 수', 'D9'], ['esg', 'ESG 등급', 'H9'], ['safeMgr', '안전담당자', 'L9'],
  { h: '나. 현장' },
  ['siteName', '현장명', 'D12', 'w2'], ['siteAmt', '공사금액', 'H12'], ['progress', '공정율', 'L12'],
  ['siteAddr', '현장 소재지', 'D13', 'w2'], ['siteBoss', '현장소장', 'H13'], ['siteSafe', '안전관리자', 'L13']];
const TRADE27 = { '기계소화': '기계소화설비', '철콘(건축)': '철근콘크리트(건축)', '철콘(토목)': '철근콘크리트(토목)', '일반전기': '일반전기공사', 'PC': 'PC공사' };
const SUMROWS27 = [4, 5, 6, 7, 10, 11, 12, 13, 14, 17, 18, 19, 20, 21, 24, 25, 28, 29, 30, 31, 34, 35, 36, 39];
const MEMOROWS27 = [4, 10, 17, 24, 28, 34, 39];
let cur27 = null, save27T = null, only27 = false;

function new27() {
  return { id: 'q' + uid().slice(1), created: new Date().toLocaleString('ko-KR'), updated: null, saved: null, key: null,
    form: C27.ver, gap: {}, date: today(), att: { l: [['', PE.me.name], ['', ''], ['', '']], p: [['', ''], ['', ''], ['', '']] }, res: {}, memo: {}, opinion: '' };
}
function score27(ev) {
  const subs = {}, groups = []; let answered = 0; const R = ev.res || {};
  for (const g of C27.groups) {
    let gs = 0, gans = 0;
    for (const s of g.subs) {
      const res = R[s.code] || [], n = s.crit.length;
      let cnt = 0, ans = 0;
      for (let i = 0; i < n; i++) { const v = res[i]; if (v === '확인' || v === '미흡') { ans++; if (v === '확인') cnt++; } }
      const sc = ans === 0 ? 0 : cnt === 0 ? s.floor : s.H[n - cnt];
      const lv = ans === 0 ? '' : sc === 0 ? s.K[4] : s.K[Math.min(s.H.filter(h => h > sc + 1e-9).length + 1, 5) - 1];
      subs[s.code] = { cnt, ans, n, sc, lv, ng: ans - cnt, done: ans === n }; gs += sc; answered += ans; gans += ans;
    }
    gs = Math.round(gs * 100) / 100;
    const t = g.th, r2_ = Math.round(gs * 100) / 100;
    const lv = !gans ? '' : r2_ >= t[0] ? '탁월' : r2_ >= t[1] ? '우수' : r2_ >= t[2] ? '양호' : r2_ >= t[3] ? '보통' : '미흡';
    groups.push({ g, sc: gs, lv, ans: gans });
  }
  const total = Math.round(groups.reduce((a, x) => a + x.sc, 0) * 100) / 100;
  const gi = CFG.grade27.findIndex(x => total >= x), grade = gi < 0 ? 7 : gi + 1;
  const complete = answered === NCRIT27;
  return { subs, groups, total, grade, answered, complete, gradeTxt: complete ? grade + '등급' : '평가 미완료' };
}
const oldForm27 = ev => ev && ev.form !== C27.ver && Object.keys(ev.res || {}).length > 0;
const SNAPK27 = ['form', 'gap', 'date', 'att', 'res', 'memo', 'opinion'];
const pick27 = o => JSON.parse(JSON.stringify(Object.fromEntries(SNAPK27.map(k => [k, o[k] ?? null]))));
const dirty27 = ev => !ev.saved || JSON.stringify(pick27(ev)) !== JSON.stringify(pick27(ev.saved));
const stat27 = ev => !ev.saved ? '미저장' : dirty27(ev) ? '수정 중' : '저장됨';
const view27 = ev => Object.assign({ id: ev.id, key: ev.key }, ev.saved);   // 저장된 결과 (관리대장·평가표용)
const saved27 = () => (store.ev27 || []).filter(e => e.saved).map(view27);
function migrate27() { for (const ev of store.ev27 || []) if (!('saved' in ev)) ev.saved = ev.status === '완료' ? Object.assign(pick27(ev), { savedAt: ev.updated || ev.created }) : null; }
/* ---------- 파트너사 연락처 ---------- */
const CF27 = [['mgr', '담당자'], ['tel', '연락처'], ['email', '이메일'], ['addr', '주소']];
const contOf = biz => ((store.contacts || {})[digits(biz)] || {});
function setCont(biz, f, v) { const k = digits(biz); if (!k) return; store.contacts = store.contacts || {}; const c = store.contacts[k] || (store.contacts[k] = {}); c[f] = v; c.upd = new Date().toLocaleString('ko-KR'); }
const emailOk = s => !s || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function telFmt(s) {
  s = String(s ?? '').trim(); if (/[^\d\s()\-.]/.test(s)) return s; const d = digits(s);
  if (d.length === 11 && d.startsWith('01')) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.startsWith('02') && (d.length === 9 || d.length === 10)) return `02-${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
  if (d.length === 10 || d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return s;
}
function syncCont27(ev) { // 평가 저장 시 빈 칸만 채움
  const k = digits(ev.gap.biz); if (k.length !== 10) return; const c = contOf(k);
  if (!c.addr && (ev.gap.addr || '').trim()) setCont(k, 'addr', ev.gap.addr.trim());
  if (!c.mgr && (ev.gap.safeMgr || '').trim()) setCont(k, 'mgr', ev.gap.safeMgr.trim());
}
function contList() {
  const last = {}; for (const v of saved27()) { const k = digits(v.gap.biz); if (k && (!last[k] || (v.date || '') > (last[k].date || ''))) last[k] = v; }
  const rows = TGT27.map(t => ({ biz: t.biz, name: t.name, trade: t.trade, ev: last[t.biz] }));
  const have = new Set(TGT27.map(t => t.biz));
  for (const [k, v] of Object.entries(last)) if (!have.has(k)) rows.push({ biz: k, name: v.gap.name || '', trade: v.gap.trade || '', ev: v, extra: true });
  for (const k of Object.keys(store.contacts || {})) if (!have.has(k) && !last[k]) rows.push({ biz: k, name: store.contacts[k].name || '', trade: '', extra: true });
  return rows;
}
function renderCont() {
  const all = contList(), q = norm($('#cQ').value), qd = digits($('#cQ').value), tr = $('#cTrade').value, sh = $('#cShow').value;
  const trades = [...new Set(all.map(r => r.trade).filter(Boolean))];
  if ($('#cTrade').options.length !== trades.length + 1) $('#cTrade').innerHTML = '<option value="">공종 전체</option>' + trades.map(t => `<option>${esc(t)}</option>`).join('');
  $('#cTrade').value = tr;
  const rs = all.filter(r => { const c = contOf(r.biz), n = CF27.filter(([f]) => (c[f] || '').trim()).length;
    return (!tr || r.trade === tr) && (!sh || (sh === 'empty' ? n < 4 : n === 4)) && (!q || norm(r.name).includes(q) || norm(c.mgr || '').includes(q) || (qd.length >= 3 && r.biz.includes(qd))); });
  $('#cRows').innerHTML = rs.map((r, i) => { const c = contOf(r.biz), full = CF27.every(([f]) => (c[f] || '').trim());
    return `<tr class="${full ? 'fill' : ''}"><td>${i + 1}</td><td>${esc(r.trade || '-')}</td><td class="strong">${esc(r.name)}${r.extra ? ' <span class="badge">대상 외</span>' : ''}</td><td>${esc(bizFmt(r.biz))}</td>`
      + CF27.map(([f, l]) => `<td><input class="ci${f === 'email' && !emailOk(c[f]) ? ' bad' : ''}" data-b="${esc(r.biz)}" data-f="${f}" value="${esc(c[f] || '')}" placeholder="${l}"></td>`).join('')
      + `<td>${r.ev ? `${esc(r.ev.date || '')} · ${esc(score27(r.ev).gradeTxt)}` : '<span class="mute">미평가</span>'}</td></tr>`; }).join('')
    || '<tr><td colspan="9" class="mute" style="padding:18px">조건에 맞는 업체가 없어요.</td></tr>';
  const cnt = all.filter(r => CF27.every(([f]) => (contOf(r.biz)[f] || '').trim())).length;
  $('#cCount').textContent = `${rs.length}곳 표시 · 전체 ${all.length}곳 중 ${cnt}곳 모두 입력`;
}
function contSheet() {
  return { name: '파트너사 연락처', title: "'27 파트너사 연락처", subtitle: `저장일 기준 · ${new Date().toLocaleString('ko-KR')}`, autoFilter: true, freezeCol: 3,
    rows: [['No', '공종', '파트너사명', '사업자번호', '담당자', '연락처', '이메일', '주소', '최근 수정'],
      ...contList().map((r, i) => { const c = contOf(r.biz); return [i + 1, r.trade, r.name, bizFmt(r.biz), c.mgr || '', c.tel || '', c.email || '', c.addr || '', c.upd || '']; })],
    widths: [5, 18, 26, 14, 12, 15, 28, 50, 20] };
}
async function importCont(file) {
  const x = await openXlsx(await file.arrayBuffer());
  const names = Object.keys(x.sheets), sn = names.find(n => n.includes('연락처')) || names[0];
  const sh = await readSheet(x, sn);
  let hr = 0; for (let r = 1; r <= 15 && !hr; r++) for (let c = 1; c <= sh.maxC; c++) if (/사업자/.test(String(sh.get(c, r) ?? ''))) { hr = r; break; }
  if (!hr) throw new Error("'사업자번호' 머리글을 찾지 못했어요.");
  const H = {}; for (let c = 1; c <= sh.maxC; c++) H[c] = String(sh.get(c, hr) ?? '').replace(/\s/g, '');
  const col = re => +Object.keys(H).find(c => re.test(H[c])) || 0;
  const C = { biz: col(/사업자/), name: col(/파트너사명|업체명|회사명/), mgr: col(/담당자(명)?$|^담당$|성명/), tel: col(/연락처|전화|휴대폰|핸드폰/), email: col(/이메일|e-?mail|메일/i), addr: col(/주소|소재지/) };
  if (!C.mgr && !C.tel && !C.email && !C.addr) throw new Error('담당자·연락처·이메일·주소 열을 찾지 못했어요.');
  const byName = {}; for (const t of TGT27) byName[lnorm(t.name)] = t.biz;
  let n = 0, miss = 0;
  for (let r = hr + 1; r <= sh.maxR; r++) {
    let k = digits(C.biz ? sh.get(C.biz, r) : ''); if (k.length !== 10 && C.name) k = byName[lnorm(sh.get(C.name, r))] || '';
    if (k.length !== 10) { if (C.name && sh.get(C.name, r)) miss++; continue; }
    let ch = 0;
    for (const [f] of CF27) { if (!C[f]) continue; let v = sh.get(C[f], r); if (v == null || String(v).trim() === '') continue; v = String(v).trim(); if (f === 'tel') v = telFmt(v);
      if (contOf(k)[f] !== v) { setCont(k, f, v); ch++; } }
    if (ch) n++;
  }
  saveStore(); renderCont(); toast(`연락처 반영 ${n}곳${miss ? ` · 사업자번호를 못 찾은 줄 ${miss}개` : ''}`);
}
/* ---------- 평가 일정 ---------- */
const HOL27 = { '2026-12-25': '성탄절', '2027-01-01': '신정', '2027-02-06': '설 연휴', '2027-02-07': '설날', '2027-02-08': '설 연휴', '2027-02-09': '대체공휴일(설)', '2027-03-01': '삼일절',
  '2027-05-01': '노동절', '2027-05-03': '대체공휴일(노동절)', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절', '2027-07-19': '대체공휴일(제헌절)',
  '2027-08-15': '광복절', '2027-08-16': '대체공휴일(광복절)', '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴', '2027-10-03': '개천절', '2027-10-04': '대체공휴일(개천절)',
  '2027-10-09': '한글날', '2027-10-11': '대체공휴일(한글날)', '2027-12-25': '성탄절', '2027-12-27': '대체공휴일(성탄절)' };
const SCH_MAX = 4;
const EVALS27 = PE.evaluators;
function evPick(id, val) { // 승인된 회원 목록 + 직접 입력(제3자 등)
  const custom = val && !EVALS27.includes(val);
  return `<span class="evpick"><select id="${id}S"><option value="">평가자 미정</option>${EVALS27.map(n => `<option ${n === val ? 'selected' : ''}>${n}</option>`).join('')}<option value="__c" ${custom ? 'selected' : ''}>직접 입력 (제3자 등)</option></select><input id="${id}C" placeholder="평가자 이름 입력" value="${custom ? esc(val) : ''}" ${custom ? '' : 'hidden'}></span>`;
}
function evBind(id) { const s = $('#' + id + 'S'), c = $('#' + id + 'C'); s.onchange = () => { c.hidden = s.value !== '__c'; if (!c.hidden) c.focus(); }; }
const evVal = id => { const s = $('#' + id + 'S'); return s.value === '__c' ? $('#' + id + 'C').value.trim() : s.value; };
function prevGrade27(biz) { // '26년 1등급 (10월 8일)
  const t = TGT27.find(x => x.biz === biz); if (!t || !t.lastG) return '';
  const g = String(t.lastG).replace(/등급$/, ''), m = String(t.last || '').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? `'${m[1].slice(2)}년 ${g}등급 (${+m[2]}월 ${+m[3]}일)` : `${g}등급`;
}
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addD = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const holOf = s => (store.holidays || {})[s] || HOL27[s] || '';
const offDay = s => { const w = new Date(s + 'T00:00:00').getDay(); return w === 0 || w === 6 || !!holOf(s); };
function dayKind(s) { // off: 휴일 · pre: 공휴일 전날 · sand: 샌드위치 · '' 평가 가능
  if (offDay(s)) return 'off';
  if (holOf(addD(s, 1))) return 'pre';
  if (offDay(addD(s, -1)) && offDay(addD(s, 1))) return 'sand';
  return '';
}
const DK_TXT = { off: '휴일', pre: '공휴일 전날', sand: '샌드위치 휴일' };
const schAll = () => (store.sched = store.sched || []);
const schLive = () => schAll().filter(x => !x.del);
const schDay = s => schLive().filter(x => x.date === s);
function regionOf(addr) {
  const t = String(addr || '').replace(/특별자치시|특별자치도|특별시|광역시/g, '').replace(/^(경기|강원|충청북|충청남|전라북|전라남|경상북|경상남|제주)도?/, m => ({ 경기: '경기', 강원: '강원', 충청북: '충북', 충청남: '충남', 전라북: '전북', 전라남: '전남', 경상북: '경북', 경상남: '경남', 제주: '제주' })[m.replace(/도$/, '')] || m).trim().split(/\s+/);
  return t.slice(0, 2).join(' ');
}
function schCo(biz) { const t = TGT27.find(x => x.biz === biz) || {}, c = contOf(biz); return { biz, name: t.name || c.name || bizFmt(biz), trade: t.trade || '', grade: t.lastG || '', ...c }; }
function schState(x) {
  const evs = saved27().filter(v => digits(v.gap.biz) === x.biz);
  if (evs.some(v => v.date === x.date)) return 'done';
  if (evs.length) return 'done2';
  return x.date < today() ? 'late' : 'plan';
}
const ST_TXT = { done: '평가 완료', done2: '다른 날 평가 완료', late: '일정 지남 · 미평가', plan: '예정' };
let schMonth = null, schSel = new Set();
function schUnassigned() {
  const has = new Set(schLive().map(x => x.biz)), done = new Set(saved27().map(v => digits(v.gap.biz)));
  return TGT27.filter(t => !has.has(t.biz) && !done.has(t.biz));
}
function renderSched() {
  if (!schMonth) { const t = today(); schMonth = t < '2027-02' ? '2027-02' : t.slice(0, 7); }
  const [Y, M] = schMonth.split('-').map(Number), first = new Date(Y, M - 1, 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  $('#sMonth').textContent = `${Y}년 ${M}월`;
  if (!$('#sEvalS')) { $('#sEvalBox').innerHTML = evPick('sEval', EVALS27.includes(store.me) ? store.me : ''); evBind('sEval'); }
  let html = '<div class="cal-h">' + '월화수목금토일'.split('').map((d, i) => `<div class="${i > 4 ? 'we' : ''}">${d}</div>`).join('') + '</div><div class="cal-g">';
  const mon = { plan: 0, done: 0, late: 0, days: 0 };
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const s = ymd(d), inM = d.getMonth() === M - 1;
    if (i === 35 && !inM) break;
    const k = dayKind(s), items = schDay(s), hol = holOf(s);
    if (inM && !k) mon.days++;
    const cells = items.map(x => { const c = schCo(x.biz), st = schState(x); if (inM) mon[st === 'done2' ? 'done' : st]++;
      return `<div class="ci st-${st}" draggable="true" data-sid="${x.id}" title="${esc(c.name)} · ${esc(c.addr || '주소 미입력')} · ${esc(x.ev || '평가자 미정')}"><b>${esc(c.name.replace(/\(주\)|㈜|주식회사|\(유\)/g, '').trim())}</b><span>${esc(regionOf(c.addr) || '주소 미입력')} · ${esc(x.ev || '평가자 미정')}</span></div>`; }).join('');
    html += `<div class="cd ${inM ? '' : 'om'} ${k ? 'k-' + k : ''} ${s === today() ? 'today' : ''}" data-d="${s}"><div class="cdh"><span class="dn">${d.getDate()}</span>${hol ? `<span class="hn">${esc(hol)}</span>` : k && k !== 'off' ? `<span class="hn">${DK_TXT[k]}</span>` : ''}${items.length ? `<span class="cnt ${items.length >= SCH_MAX ? 'full' : ''}">${items.length}/${SCH_MAX}</span>` : ''}</div>${cells}</div>`;
  }
  $('#sCal').innerHTML = html + '</div>';
  const un = schUnassigned();
  $('#sSum').innerHTML = `<span>예정 <b>${mon.plan}</b></span><span>완료 <b class="ok">${mon.done}</b></span><span>지남·미평가 <b class="ng">${mon.late}</b></span><span>이달 평가 가능일 <b>${mon.days}</b>일 (최대 ${mon.days * SCH_MAX}곳)</span><span>일정 없는 대상 <b>${un.length}</b>곳</span>`;
  // 미배정 목록
  const q = norm($('#sQ').value), tr = $('#sTrade').value, rg = $('#sReg').value;
  const trades = [...new Set(TGT27.map(t => t.trade))], regs = [...new Set(un.map(t => regionOf(contOf(t.biz).addr)).filter(Boolean))].sort();
  if ($('#sTrade').options.length !== trades.length + 1) $('#sTrade').innerHTML = '<option value="">공종 전체</option>' + trades.map(t => `<option>${esc(t)}</option>`).join('');
  $('#sReg').innerHTML = '<option value="">지역 전체</option>' + regs.map(t => `<option ${t === rg ? 'selected' : ''}>${esc(t)}</option>`).join('') + `<option value="-" ${rg === '-' ? 'selected' : ''}>주소 미입력</option>`;
  $('#sTrade').value = tr;
  const list = un.filter(t => { const r = regionOf(contOf(t.biz).addr); return (!tr || t.trade === tr) && (!rg || (rg === '-' ? !r : r === rg)) && (!q || norm(t.name).includes(q)); });
  for (const b of [...schSel]) if (!un.some(t => t.biz === b)) schSel.delete(b);
  $('#sList').innerHTML = list.map(t => { const c = contOf(t.biz); return `<div class="ui ${schSel.has(t.biz) ? 'on' : ''}" draggable="true" data-biz="${t.biz}"><b>${esc(t.name)}</b><span>${esc(t.trade)} · ${esc(prevGrade27(t.biz)) || '신규'}</span><span class="sub">${esc(regionOf(c.addr) || '주소 미입력')}</span></div>`; }).join('') || '<p class="mute" style="padding:12px">조건에 맞는 업체가 없어요.</p>';
  $('#sSelN').textContent = schSel.size ? `${schSel.size}곳 선택됨 → 달력의 날짜를 누르세요` : '업체를 눌러 고른 뒤 날짜를 누르거나, 날짜로 끌어다 놓으세요';
}
function schCanPut(date, n, ignoreId) {
  const k = dayKind(date);
  if (k === 'off') { alert(`${date}은(는) ${holOf(date) || '주말'}이라 일정을 넣을 수 없어요.`); return false; }
  const cnt = schDay(date).filter(x => x.id !== ignoreId).length;
  if (cnt + n > SCH_MAX) { alert(`하루 최대 ${SCH_MAX}곳까지 넣을 수 있어요. ${date}에는 ${SCH_MAX - cnt}곳만 더 넣을 수 있어요.`); return false; }
  if (k && !confirm(`${date}은(는) ${DK_TXT[k]}이에요. 그래도 일정을 넣을까요?`)) return false;
  return true;
}
function schAdd(date, bizs) {
  const evr = evVal('sEval');
  if (!schCanPut(date, bizs.length)) return;
  const now = new Date().toLocaleString('ko-KR');
  for (const b of bizs) schAll().push({ id: 's' + uid().slice(1), date, biz: b, ev: evr, note: '', upd: now });
  bizs.forEach(b => schSel.delete(b)); saveStore(); renderSched(); toast(`${date}에 ${bizs.length}곳 일정을 넣었어요${evr ? '' : ' (평가자 미정)'}`);
}
function schMove(id, date) {
  const x = schAll().find(v => v.id === id); if (!x || x.date === date) return;
  if (!schCanPut(date, 1, id)) return;
  x.date = date; x.upd = new Date().toLocaleString('ko-KR'); saveStore(); renderSched();
}
function schOpen(id) {
  const x = schAll().find(v => v.id === id); if (!x) return; const c = schCo(x.biz), st = schState(x);
  const row = (k, v) => `<tr><th>${k}</th><td>${v || '<span class="mute">-</span>'}</td></tr>`;
  $('#mbox').innerHTML = `<div class="bar" style="margin-bottom:8px"><h2 class="grow">${esc(c.name)}</h2><span class="badge st-${st}">${ST_TXT[st]}</span><button type="button" id="sX">✕</button></div>
    <table class="kv">${row('공종', esc(c.trade))}${row('사업자번호', esc(bizFmt(x.biz)))}${row('이전 평가', esc(prevGrade27(x.biz)) || '신규 (평가 이력 없음)')}${row('주소', `<input class="kvi" id="sdAddr" value="${esc(c.addr || '')}" placeholder="주소">`)}${row('담당자', `<input class="kvi" id="sdMgr" value="${esc(c.mgr || '')}" placeholder="담당자">`)}${row('연락처', `<input class="kvi" id="sdTel" value="${esc(c.tel || '')}" placeholder="010-0000-0000">`)}${row('이메일', `<input class="kvi" id="sdMail" value="${esc(c.email || '')}" placeholder="name@company.com">`)}</table>
    <div class="fgrid" style="margin-top:12px"><label>평가일<input type="date" id="sdDate" value="${x.date}"></label><label>평가자${evPick('sdEv', x.ev || '')}</label><label class="w2">메모<input id="sdNote" value="${esc(x.note || '')}" placeholder="예) 현장 동행, 서류 미리 요청"></label></div>
    <p class="sub" style="margin-top:6px">주소·담당자·연락처·이메일을 고치면 [파트너사 연락처]에도 함께 저장돼요.</p>
    <div class="bar" style="margin-top:12px"><button type="button" class="danger" id="sdDel">일정 삭제</button><span class="grow"></span><button type="button" id="sdGo">평가하기</button><button type="button" class="pri" id="sdSave">저장</button></div>`;
  $('#modal').hidden = false; evBind('sdEv');
  $('#sX').onclick = () => $('#modal').hidden = true;
  $('#sdTel').onblur = () => { $('#sdTel').value = telFmt($('#sdTel').value); };
  $('#sdSave').onclick = () => { const d = $('#sdDate').value; if (!d) return;
    const mail = $('#sdMail').value.trim(); if (!emailOk(mail)) { alert('이메일 형식을 확인해 주세요'); $('#sdMail').focus(); return; }
    if (d !== x.date && !schCanPut(d, 1, x.id)) return;
    for (const [f, v] of [['addr', $('#sdAddr').value.trim()], ['mgr', $('#sdMgr').value.trim()], ['tel', telFmt($('#sdTel').value)], ['email', mail]]) if ((contOf(x.biz)[f] || '') !== v) setCont(x.biz, f, v);
    Object.assign(x, { date: d, ev: evVal('sdEv'), note: $('#sdNote').value.trim(), upd: new Date().toLocaleString('ko-KR') }); saveStore(); $('#modal').hidden = true; renderSched(); toast('일정을 저장했어요'); };
  $('#sdDel').onclick = () => { if (!confirm('이 일정을 삭제할까요?')) return; Object.assign(x, { del: true, upd: new Date().toLocaleString('ko-KR') }); saveStore(); $('#modal').hidden = true; renderSched(); };
  $('#sdGo').onclick = () => { $('#modal').hidden = true; const ex = store.ev27.find(v => digits(v.gap.biz) === x.biz && v.date === x.date);
    if (ex) { showTab('p27'); open27(ex); return; }
    if (TGT27.some(t => t.biz === x.biz)) { start27(x.biz); const v = cur27; if (v) { v.date = x.date; v.att.l[0][1] = v.att.l[0][1] || x.ev || ''; saveStore(); open27(v); } } };
}
function schRows(filterMonth) {
  return schLive().filter(x => !filterMonth || x.date.startsWith(filterMonth)).sort((a, b) => a.date.localeCompare(b.date) || (a.ev || '').localeCompare(b.ev || ''))
    .map((x, i) => { const c = schCo(x.biz); return [i + 1, x.date, '일월화수목금토'[new Date(x.date + 'T00:00:00').getDay()], c.name, c.trade, prevGrade27(x.biz) || '신규', c.addr || '', c.mgr || '', c.tel || '', c.email || '', x.ev || '평가자 미정', ST_TXT[schState(x)], x.note || '']; });
}
async function schExport(all) {
  const rows = schRows(all ? null : schMonth);
  if (!rows.length) { alert('내보낼 일정이 없어요'); return; }
  download(await buildXlsx([{ name: '평가 일정', title: `'27 이행수준 평가 일정${all ? '' : ` (${schMonth.replace('-', '년 ')}월)`}`, subtitle: `저장일 ${new Date().toLocaleString('ko-KR')}`, autoFilter: true,
    rows: [['No', '평가일', '요일', '파트너사명', '공종', '이전 평가', '주소', '담당자', '연락처', '이메일', '평가자', '상태', '메모'], ...rows], widths: [5, 12, 5, 24, 16, 22, 44, 10, 15, 26, 10, 16, 24] }]),
    `27_평가일정_${all ? '전체' : schMonth.replace('-', '')}_${stamp()}.xlsx`);
}
function renderWeekHome() {
  const box = $('#hWeek'); if (!box) return;
  const t = today(), d = new Date(t + 'T00:00:00'), mon = addD(t, -((d.getDay() + 6) % 7)), days = Array.from({ length: 5 }, (_, i) => addD(mon, i));
  const any = days.some(s => schDay(s).length);
  box.innerHTML = `<div class="wk">${days.map(s => { const it = schDay(s), hol = holOf(s);
    return `<div class="wkd ${s === t ? 'today' : ''}"><div class="wkh">${+s.slice(5, 7)}/${+s.slice(8)} (${'일월화수목금토'[new Date(s + 'T00:00:00').getDay()]})${hol ? ` <span class="hn">${esc(hol)}</span>` : ''}</div>${it.map(x => { const c = schCo(x.biz), st = schState(x); return `<div class="ci st-${st}" data-sid="${x.id}"><b>${esc(c.name)}</b><span>${esc(regionOf(c.addr) || '주소 미입력')} · ${esc(x.ev || '평가자 미정')}</span></div>`; }).join('') || '<div class="mute" style="font-size:12px;padding:4px 2px">-</div>'}</div>`; }).join('')}</div>${any ? '' : '<p class="sub" style="margin-top:6px">이번 주 일정이 없어요. [평가 일정]에서 일정을 넣어 보세요.</p>'}`;
}

function save27(ev, quiet) {
  const S = score27(ev);
  if (!quiet && S.answered < NCRIT27 && !confirm(`아직 선택하지 않은 진단기준(미확인)이 ${NCRIT27 - S.answered}개 있어요. 등급은 '평가 미완료'로 표시돼요. 이대로 저장할까요?`)) return false;
  ev.saved = Object.assign(pick27(ev), { savedAt: new Date().toLocaleString('ko-KR') }); ev.updated = ev.saved.savedAt;
  if (!store.ev27.includes(ev)) store.ev27.push(ev);
  syncCont27(ev);
  clearTimeout(save27T); save27T = null; saveStore(); return true;
}
const lv27 = lv => lv ? `<span class="l5 l5-${esc(lv)}">${esc(lv)}</span>` : '<span class="mute">-</span>';
const grTag27 = S => S.complete ? grTag(S.grade) : `${grTag(S.grade)} <span class="badge warn" data-tip="미확인 진단기준이 남아 있어요">미완료</span>`;

/* 목록 */
function render27() {
  $('#e27Note').textContent = CFG.note;
  migrate27();
  if (cur27) return;
  $('#e27List').hidden = false; $('#e27Edit').hidden = true;
  const list = (store.ev27 || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updated || '').localeCompare(a.updated || ''));
  $('#e27Cnt').textContent = list.length ? `${list.length}건 · 저장 ${list.filter(e => e.saved).length}건` : '';
  $('#e27Rows').innerHTML = list.map(ev => {
    const S = score27(ev); const p = Math.round(S.answered / NCRIT27 * 100);
    return `<tr data-id="${esc(ev.id)}"><td class="strong click27" data-act="open">${esc(ev.gap.name || '(업체명 미입력)')}</td><td>${esc(ev.gap.biz || '')}</td><td>${esc(ev.gap.trade || '')}</td><td>${esc(ev.date || '')}</td>
      <td><div class="pg"><i style="width:${p}%"></i></div><span class="sub">${S.answered}/${NCRIT27}</span></td><td class="n strong">${f1(S.total, 2)}</td><td class="c" style="white-space:nowrap">${grTag27(S)}</td>
      <td class="c">${(st => `<span class="badge ${st === '저장됨' ? '' : st === '수정 중' ? 'warn' : 'gray'}">${st}</span>`)(stat27(ev))}${oldForm27(ev) ? ' <span class="badge gray" data-tip="개정 전 평가표로 작성한 평가예요. 진단기준이 바뀌어 결과를 다시 확인해야 해요">구 양식</span>' : ''}</td><td class="sub">${esc(ev.saved ? ev.saved.savedAt : ev.updated || ev.created || '')}</td>
      <td style="white-space:nowrap"><button class="small" data-act="open">열기</button> ${ev.saved ? '<button class="small" data-act="sheet">평가표</button> ' : ''}<button class="small morebtn" data-more aria-expanded="false">더보기</button><span class="more"><button class="small" data-act="pdf">PDF</button> <button class="small pri" data-act="xlsx">엑셀</button> <button class="small" data-act="dup">복사</button> <button class="small danger" data-act="del">삭제</button></span></td></tr>`;
  }).join('') || `<tr><td colspan="10" class="mute" style="padding:18px">아직 작성한 '27 평가가 없어요. [＋ 새 평가 시작]을 눌러 주세요.</td></tr>`;
}

/* 좁은 화면의 [더보기] */
const closeMore = () => $$('.more.open').forEach(m => { m.classList.remove('open'); m.previousElementSibling.setAttribute('aria-expanded', 'false'); });
document.addEventListener('click', e => { const b = e.target.closest('[data-more]'), was = b && b.nextElementSibling.classList.contains('open'); closeMore(); if (!b || was) return;
  const m = b.nextElementSibling, r = b.getBoundingClientRect(); m.classList.add('open'); b.setAttribute('aria-expanded', 'true');
  m.style.left = Math.max(8, Math.min(r.right, innerWidth - 8) - m.offsetWidth) + 'px'; m.style.top = (r.bottom + m.offsetHeight + 40 > innerHeight ? r.top - m.offsetHeight - 4 : r.bottom + 4) + 'px'; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMore(); });
window.addEventListener('scroll', closeMore, { passive: true, capture: true }); window.addEventListener('resize', closeMore);

/* 편집 화면 */
function open27(ev) {
  cur27 = ev; $('#e27List').hidden = true; const box = $('#e27Edit'); box.hidden = false;
  const comps = compList27();
  const fld = f => {
    if (f.h) return `<div class="sect" style="grid-column:1/-1">${f.h}</div>`;
    const [k, lb, , kind] = f; const v = ev.gap[k] ?? '';
    if (kind === 'trade') return `<label>${lb}<select data-gap="${k}"><option value=""></option>${uniq([...C27.trades, v]).map(t => `<option ${t === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    if (kind === 'dept') return `<label>${lb}<select data-gap="${k}"><option value=""></option>${['대상', '비대상'].map(t => `<option ${t === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    return `<label class="${kind === 'w2' ? 'w2' : ''}">${lb}<input type="text" data-gap="${k}" value="${esc(v)}"></label>`;
  };
  const att = (side, lb) => { const has = i => !!(ev.att[side][i][0] || ev.att[side][i][1]); let n = 1; for (let i = 1; i < 3; i++) if (has(i)) n = i + 1;
    return `<div class="att" data-side="${side}">${[0, 1, 2].map(i => `<div class="ar" data-r="${i}" ${i < n ? '' : 'hidden'}>${i ? '<span></span>' : `<b>${lb}</b>`}<input type="text" placeholder="직책" data-att="${side}.${i}.0" value="${esc(ev.att[side][i][0])}"><input type="text" placeholder="성명" data-att="${side}.${i}.1" value="${esc(ev.att[side][i][1])}"><button type="button" class="attadd ${i === n - 1 && n < 3 ? '' : 'off'}" data-attadd="${side}" title="참석자 추가 (최대 3명)">+</button></div>`).join('')}</div>`; };
  const subHtml = s => {
    const res = ev.res[s.code] || [];
    return `<div class="s27" id="s27-${s.code}" data-code="${s.code}">
      <div class="s27h"><div><b>${s.code}. ${esc(s.name)}</b> <span class="sub">[${s.max}점]</span></div><span class="grow"></span>
        <span class="s27sc" data-sc="${s.code}"></span><button type="button" class="small" data-all="${s.code}">모두 확인</button><button type="button" class="small" data-clr="${s.code}">지우기</button></div>
      <table class="c27"><thead><tr><th class="k-cb">진단 세부항목<span class="rz" data-rz="cb" title="끌어서 너비 조절 · 두 번 누르면 기본값"></span></th><th class="k-ce">진단기준<span class="rz" data-rz="cd" title="끌어서 너비 조절 · 두 번 누르면 기본값"></span></th><th class="k-cd">확인서류</th><th class="c k-rs" title="안 누르면 미확인">결과</th></tr></thead><tbody>
      ${s.crit.map((c, i) => (i === 0 ? `<td class="cb" rowspan="${s.crit.length}">${s.bullets.length ? `<ul>${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : '<span class="mute">-</span>'}</td>` : '') + '\u0001' + (c.e ? `<tr><td class="ce">${esc(c.e)}</td><td class="cd">${esc(c.doc)}</td><td class="c"><div class="seg" data-code="${s.code}" data-i="${i}"><button type="button" data-v="확인" class="${res[i] === '확인' ? 'on ok' : ''}">확인</button><button type="button" data-v="미흡" class="${res[i] === '미흡' ? 'on ng' : ''}">미흡</button></div></td></tr>`
        : `<tr><td class="ce mute">-</td><td class="cd">${esc(c.doc)}</td><td></td></tr>`)).map(x => { const k = x.indexOf('\u0001'); return k > 0 ? x.slice(k + 1).replace('<tr>', '<tr>' + x.slice(0, k)) : x.slice(k + 1); }).join('')}
      </tbody></table>
      <label class="sub">평가 내용<textarea data-memo="${s.code}" rows="2" placeholder="미흡 사유, 확인한 서류, 개선 권고 등">${esc(ev.memo[s.code] || '')}</textarea></label></div>`;
  };
  box.innerHTML = `
    <div class="e27top">
      <div class="bar" style="margin:0"><button type="button" id="e27Back">← 목록</button><h2 style="margin:0" id="e27Title"></h2><span id="e27Prev" class="prevg"></span><span class="grow"></span>
        <span id="e27Saved" class="badge gray"></span><button type="button" id="e27Pdf">PDF 출력</button><button type="button" id="e27Xlsx">엑셀 출력</button><button type="button" id="e27Save" class="pri">저장하기</button></div>
      <div class="e27sum"><div class="stat"><span class="lb">현재 점수</span><span class="vv"><span id="e27Tot"></span> / 100점</span></div>
        <button type="button" class="stat" id="e27Next" title="아직 고르지 않은 문항으로 이동"><span class="lb">남은 문항</span><span class="vv"><span id="e27Left"></span> / ${NCRIT27}문항</span><span class="go" aria-hidden="true">↓</span></button>
        <div class="stat"><span class="lb">등급</span><span class="vv" id="e27Gr"></span></div>
        <div class="pgw"><div class="pg"><i id="e27Bar"></i></div></div></div>
      <nav class="e27nav" aria-label="평가 항목 바로가기">${C27.groups.map(g => `<button type="button" data-jump="${g.no}"><b>${g.no}</b><span class="nm">${esc(g.name)}</span><span class="lf"></span></button>`).join('')}</nav>
    </div>
    <div class="card"><h3>갑지 · 일반현황</h3>
      <div class="bar"><span class="sub">'27 평가대상에서 불러오기</span><span class="csw"><input id="e27CompQ" style="width:380px" placeholder="업체명 또는 사업자번호를 입력하면 검색돼요" value="${esc((c => c ? `${c.name} (${bizFmt(c.biz)})` : '')(comps.find(c => c.key === ev.key)))}" autocomplete="off"><div id="e27Sug" class="csug" hidden></div></span>
        <datalist id="e27CompL" hidden>${comps.map(c => `<option value="${esc(c.name)} (${esc(bizFmt(c.biz))})" label="${esc(normTrade(c.trade))}${c.cat === '대상 외' ? ' · \'27 대상 외' : ''}">`).join('')}</datalist>
        <select id="e27Comp" hidden><option value=""></option>${comps.map(c => `<option value="${esc(c.key)}" ${c.key === ev.key ? 'selected' : ''}>${esc(c.name)} (${esc(bizFmt(c.biz))})</option>`).join('')}</select><span class="sub">고르면 회사명·사업자번호·공종이 채워져요</span></div>
      <div class="fgrid">${GAP27.map(fld).join('')}</div>
      <div class="sect">평가 개요</div>
      <div class="fgrid"><label>평가일<input type="date" id="e27Date" value="${esc(ev.date || '')}"></label></div>
      <div class="sub" style="margin:-4px 0 6px">참석인원</div>
      <div class="atts">${att('l', '롯데건설')}${att('p', '파트너사')}</div>
    </div>
    <div class="colbar"><div class="colsw"><span class="lb eye" title="평가표 보기 (칸 감추기)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg></span><button type="button" data-col="cb">진단 세부항목</button><button type="button" data-col="ce">진단기준</button><button type="button" data-col="cd">확인서류</button></div></div>
    ${C27.groups.map(g => `<div class="card g27" id="g27-${g.no}"><div class="bar" style="margin-bottom:4px"><h2 style="margin:0">${g.no}. ${esc(g.name)} <span class="sub">[${g.max}점]</span></h2><span class="grow"></span><span class="g27sc" data-g="${g.no}"></span></div>
      <div class="sub" style="margin-bottom:8px">${g.law.map(esc).join(' · ')}</div>${g.subs.map(subHtml).join('')}</div>`).join('')}
    <div class="card"><h3>종합의견 / 참고사항</h3><textarea id="e27Op" rows="4">${esc(ev.opinion || '')}</textarea>
      <div class="bar" style="margin-top:12px"><button type="button" id="e27Fill">선택 안 한 진단기준 모두 '확인'으로</button><span class="grow"></span><button type="button" id="e27Pdf2">PDF 출력 (업체 발행용)</button><button type="button" id="e27Xlsx2">엑셀 출력 (전체)</button></div></div>
    <span id="e27Saved2" hidden></span>`;
  upd27(); applyOnly27(); window.scrollTo(0, 0);
}
function upd27() {
  const ev = cur27; if (!ev) return; const S = score27(ev);
  $('#e27Title').textContent = ev.gap.name || '(업체명 미입력)';
  applyCols27(); $('#e27Tot').textContent = f1(S.total, 2); $('#e27Gr').innerHTML = S.complete ? `${S.grade}등급` : '평가 중';
  $('#e27Left').textContent = NCRIT27 - S.answered;
  { const b = digits(ev.gap.biz); let pv = b ? prevGrade27(b) : ''; if (!pv && b) { const g = prevGradeOf(b); if (g != null) pv = `'26년 ${g}등급`; }
    $('#e27Prev').textContent = ev.gap.name ? (pv ? `직전 평가 ${pv}` : '직전 평가 없음 (신규)') : ''; }
  const st = stat27(ev), sb = $('#e27Saved');
  sb.textContent = st === '저장됨' ? `저장됨 · ${ev.saved.savedAt}` : st === '수정 중' ? '저장 안 된 변경 있음' : '아직 저장 안 함';
  sb.className = 'badge ' + (st === '저장됨' ? '' : st === '수정 중' ? 'warn' : 'gray');
  $('#e27Saved2').textContent = st === '저장됨' ? `마지막 저장 ${ev.saved.savedAt}` : st === '수정 중' ? '저장 안 된 변경이 있어요' : '';
  $('#e27Bar').style.width = (S.answered / NCRIT27 * 100) + '%';
  $$('#e27Edit [data-sc]').forEach(el => { const s = S.subs[el.dataset.sc], sd = SUB27.find(x => x.code === el.dataset.sc);
    el.innerHTML = `${s.done ? '' : `<span class="sub">${s.ans}/${s.n} · </span>`}<b>${f1(s.sc, 2)}</b><span class="sub">/${sd.max}점</span> ${s.ans ? lv27(s.lv) : ''}`;
    el.closest('.s27').classList.toggle('done', s.done); });
  $('#e27Next').disabled = S.answered >= NCRIT27;
  $$('#e27Edit [data-jump]').forEach(b => { const g = C27.groups.find(x => x.no === +b.dataset.jump), n = g.subs.reduce((a, s) => a + S.subs[s.code].n - S.subs[s.code].ans, 0);
    b.classList.toggle('done', !n); b.querySelector('.lf').textContent = n ? `${n}남음` : '완료'; b.title = `${g.no}. ${g.name}`; b.setAttribute('aria-label', `${g.no}. ${g.name}, ${n ? `${n}문항 남음` : '완료'}`); });
  $$('#e27Edit [data-g]').forEach(el => { const x = S.groups[+el.dataset.g - 1]; el.innerHTML = `<b>${f1(x.sc, 2)}</b><span class="sub">/${x.g.max}점</span> ${lv27(x.lv)}`; });
}
document.addEventListener('click', e => { const b = e.target.closest('[data-attadd]'); if (!b || b.classList.contains('off')) return; const box = b.closest('.att');
  const nx = box.querySelector('.ar[hidden]'); if (!nx) return; nx.hidden = false; b.classList.add('off');
  if (+nx.dataset.r < 2) nx.querySelector('.attadd').classList.remove('off'); nx.querySelector('input').focus(); });
const W27 = { cb: 27, cd: 25 };
function applyW27() { const w = (store.ui27 || {}).w || {}; for (const k of ['cb', 'cd']) document.documentElement.style.setProperty('--w27' + k, (w[k] || W27[k]) + '%'); }
(() => { let drag = null;
  document.addEventListener('mousedown', e => { const r = e.target.closest('.rz'); if (!r) return; e.preventDefault();
    const tb = r.closest('table'), k = r.dataset.rz, w = ((store.ui27 || {}).w || {})[k] || W27[k];
    drag = { k, x: e.clientX, tw: tb.getBoundingClientRect().width, w0: w }; document.body.classList.add('rzing'); });
  document.addEventListener('mousemove', e => { if (!drag) return; const d = (e.clientX - drag.x) / drag.tw * 100 * (drag.k === 'cd' ? -1 : 1);
    const v = Math.max(12, Math.min(55, drag.w0 + d)); store.ui27 = store.ui27 || {}; (store.ui27.w = store.ui27.w || {})[drag.k] = Math.round(v * 10) / 10; applyW27(); });
  document.addEventListener('mouseup', () => { if (!drag) return; drag = null; document.body.classList.remove('rzing'); saveStore(); });
  document.addEventListener('dblclick', e => { const r = e.target.closest('.rz'); if (!r) return; store.ui27 = store.ui27 || {}; (store.ui27.w = store.ui27.w || {})[r.dataset.rz] = W27[r.dataset.rz]; applyW27(); saveStore(); });
})();
function applyCols27() {
  applyW27();
  const h = (store.ui27 || {}).hide || {};
  for (const k of ['cb', 'ce', 'cd']) { document.body.classList.toggle('h27-' + k, !!h[k]); $$(`.colsw [data-col="${k}"]`).forEach(b => b.classList.toggle('on', !h[k])); }
}
document.addEventListener('click', e => { const b = e.target.closest('.colsw [data-col]'); if (!b) return;
  store.ui27 = store.ui27 || {}; const h = store.ui27.hide = store.ui27.hide || {}; const k = b.dataset.col;
  if (!h[k] && ['cb', 'ce', 'cd'].filter(x => !h[x]).length === 1) { toast('한 칸은 남겨 두어야 해요'); return; }
  h[k] = !h[k]; saveStore(); applyCols27(); });
function applyOnly27() { $$('#e27Edit .s27').forEach(el => el.classList.toggle('hide', only27 && el.classList.contains('done'))); }
function touch27() {
  if (!cur27) return; cur27.updated = new Date().toLocaleString('ko-KR');
  if (!store.ev27.includes(cur27)) store.ev27.push(cur27);
  clearTimeout(save27T); save27T = setTimeout(saveStore, 400); upd27();
}
/* 항목 이동 */
const top27 = () => $('#e27Edit .e27top').getBoundingClientRect().bottom + 10;
const goTo27 = el => window.scrollTo({ top: scrollY + el.getBoundingClientRect().top - (48 + $('#e27Edit .e27top').offsetHeight + 10), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
function nextLeft27() {
  const left = $$('#e27Edit table.c27 .seg').filter(x => !x.querySelector('.on')); if (!left.length) return;
  const seen = $('#e27Edit .leftnow'), y = top27(), rows = left.map(x => x.closest('tr'));
  const el = rows.find(x => x !== seen && x.getBoundingClientRect().top > y + (seen ? 4 : -4)) || rows[0];
  $$('#e27Edit .leftnow').forEach(x => x.classList.remove('leftnow')); el.classList.add('leftnow'); goTo27(el);
}
function mark27() {
  if (!cur27 || curTab !== 'p27' || !$('#e27Edit .e27nav')) return; const y = top27() + 30; let on = 0;
  $$('#e27Edit .g27').forEach(g => { if (g.getBoundingClientRect().top <= y) on = +g.id.slice(4); });
  $$('#e27Edit [data-jump]').forEach(b => { const a = +b.dataset.jump === on; b.classList.toggle('on', a); if (a) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
}
window.addEventListener('scroll', mark27, { passive: true });
/* 한꺼번에 바꾼 답 되돌리기: 그 뒤에 직접 다시 고른 칸은 건드리지 않음 */
function bulk27(codes, fn, msg) {
  const ev = cur27, ch = [];
  for (const code of codes) { const s = SUB27.find(x => x.code === code), r = ev.res[code] = ev.res[code] || [];
    s.crit.forEach((c, i) => { const was = r[i] || null, now = c.e ? fn(was) : null; r[i] = now; if (was !== now) ch.push([code, i, was, now]); }); }
  if (!ch.length) return; refreshSegs(); touch27(); applyOnly27();
  toast(msg); const t = $('#toast'), b = document.createElement('button'); b.type = 'button'; b.textContent = '되돌리기'; t.append(b);
  clearTimeout(toastT); toastT = setTimeout(() => t.style.display = 'none', 10000);
  b.onclick = () => { if (cur27 !== ev) return; for (const [code, i, was, now] of ch) { const r = ev.res[code] = ev.res[code] || []; if ((r[i] || null) === now) r[i] = was; } refreshSegs(); touch27(); applyOnly27(); toast('이전 답으로 되돌렸어요'); };
}
function bind27() {
  const box = $('#e27Edit');
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) { const a = e.target.closest('[data-go]'); if (a) { e.preventDefault(); $('#g27-' + a.dataset.go).scrollIntoView({ behavior: 'smooth', block: 'start' }); } return; }
    if (b.id === 'e27Next') return nextLeft27();
    if (b.dataset.jump) return goTo27($('#g27-' + b.dataset.jump));
    if (b.id === 'e27Back') { $('#toast').style.display = 'none'; flush27(); if (dirty27(cur27) && confirm('저장하지 않은 변경사항이 있어요. 지금 저장할까요?\n(취소를 누르면 저장하지 않고 목록으로 가요. 작성 내용은 임시 보관돼요)')) { if (!save27(cur27)) return; toast("저장했어요 · '27 관리대장에 반영"); } cur27 = null; render27(); return; }
    if (b.id === 'e27Save' || b.id === 'e27Save2') { if (save27(cur27)) { upd27(); toast("저장했어요 · '27 평가결과 관리대장에 반영됐어요"); } return; }
    if (b.id === 'e27Xlsx' || b.id === 'e27Xlsx2') { flush27(); export27(cur27); return; }
    if (b.id === 'e27Pdf' || b.id === 'e27Pdf2') { flush27(); printPdf27(cur27); return; }
    if (b.id === 'e27Fill') { if (!confirm("아직 선택하지 않은 진단기준을 모두 '확인'으로 채울까요? (이미 고른 결과는 그대로예요)")) return;
      bulk27(SUB27.map(s => s.code), was => was || '확인', "선택 안 한 문항을 '확인'으로 채웠어요"); return; }
    const seg = b.closest('.seg');
    if (seg) { const code = seg.dataset.code, i = +seg.dataset.i, v = b.dataset.v; const r = cur27.res[code] = cur27.res[code] || [];
      r[i] = r[i] === v ? null : v; seg.querySelectorAll('button').forEach(x => x.className = r[i] === x.dataset.v ? 'on ' + (x.dataset.v === '확인' ? 'ok' : 'ng') : ''); touch27(); return; }
    if (b.dataset.all || b.dataset.clr) { const code = b.dataset.all || b.dataset.clr;
      bulk27([code], () => b.dataset.all ? '확인' : null, b.dataset.all ? `${code} 문항을 모두 '확인'으로 바꿨어요` : `${code} 답을 지웠어요`); }
  });
  box.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.gap) { cur27.gap[t.dataset.gap] = t.value; }
    else if (t.dataset.att) { const [sd, i, j] = t.dataset.att.split('.'); cur27.att[sd][+i][+j] = t.value; }
    else if (t.dataset.memo) cur27.memo[t.dataset.memo] = t.value;
    else if (t.id === 'e27Op') cur27.opinion = t.value;
    else if (t.id === 'e27Date') cur27.date = t.value;
    else return;
    touch27();
  });
  const sug = () => box.querySelector('#e27Sug');
  const pickComp = key => { const sel = box.querySelector('#e27Comp'), c = compList27().find(x => x.key === key); if (!c) return;
    box.querySelector('#e27CompQ').value = `${c.name} (${bizFmt(c.biz)})`; sug().hidden = true;
    sel.value = key; sel.dispatchEvent(new Event('change', { bubbles: true })); };
  const showSug = () => { const q = box.querySelector('#e27CompQ').value.trim(), qn = norm(q).replace(/\(주\)|㈜|주식회사/g, ''), qd = digits(q);
    if (!qn && qd.length < 3) { sug().hidden = true; return; }
    const hit = compList27().filter(c => (qn && norm(c.name).replace(/\(주\)|㈜|주식회사/g, '').includes(qn)) || (qd.length >= 3 && String(c.biz).includes(qd))).slice(0, 40);
    sug().innerHTML = hit.length ? hit.map((c, i) => `<div class="si ${i ? '' : 'on'}" data-k="${esc(c.key)}"><b>${esc(c.name)}</b><span>${esc(bizFmt(c.biz))} · ${esc(normTrade(c.trade))}${c.cat === '대상 외' ? ' · \'27 대상 외' : ''}${prevGrade27(digits(c.biz)) ? ' · ' + esc(prevGrade27(digits(c.biz))) : ''}</span></div>`).join('') : '<div class="si none">맞는 업체가 없어요</div>';
    sug().hidden = false; };
  box.addEventListener('input', e => { if (e.target.id === 'e27CompQ') showSug(); });
  box.addEventListener('focusin', e => { if (e.target.id === 'e27CompQ' && e.target.value.trim()) { e.target.select(); showSug(); } });
  box.addEventListener('focusout', e => { if (e.target.id === 'e27CompQ') setTimeout(() => { if (sug()) sug().hidden = true; }, 180); });
  box.addEventListener('mousedown', e => { const it = e.target.closest('#e27Sug .si[data-k]'); if (it) { e.preventDefault(); pickComp(it.dataset.k); } });
  box.addEventListener('keydown', e => { if (e.target.id !== 'e27CompQ' || sug().hidden || e.isComposing) return;
    const its = [...sug().querySelectorAll('.si[data-k]')], i = its.findIndex(x => x.classList.contains('on'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const j = Math.max(0, Math.min(its.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); its.forEach((x, k) => x.classList.toggle('on', k === j)); its[j] && its[j].scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = its[i >= 0 ? i : 0]; if (it) pickComp(it.dataset.k); }
    else if (e.key === 'Escape') sug().hidden = true; });
  box.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'e27Only') { only27 = t.checked; applyOnly27(); }
    if (t.id === 'e27Comp' && t.value) { const c = compList27().find(x => x.key === t.value); if (!c) return; cur27.key = c.key;
      cur27.gap.name = c.name; cur27.gap.biz = bizFmt(c.biz); const tr = normTrade(c.trade); cur27.gap.trade = TRADE27[tr] || (C27.trades.includes(tr) ? tr : cur27.gap.trade || '');
      const old = store.companies[c.key]; if (old && old.esg != null && !cur27.gap.esg) { cur27.gap.esg = String(old.esg); const el = box.querySelector('[data-gap="esg"]'); if (el) el.value = cur27.gap.esg; }
      { const ct = contOf(c.biz); if (ct.addr && !cur27.gap.addr) cur27.gap.addr = ct.addr; if (ct.mgr && !cur27.gap.safeMgr) cur27.gap.safeMgr = ct.mgr; }
      ['name', 'biz', 'trade', 'addr', 'safeMgr'].forEach(k => { const el = box.querySelector(`[data-gap="${k}"]`); if (el) { if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === cur27.gap[k])) el.add(new Option(cur27.gap[k], cur27.gap[k])); el.value = cur27.gap[k]; } });
      touch27(); }
    if (t.dataset.gap && t.tagName === 'SELECT') { cur27.gap[t.dataset.gap] = t.value; touch27(); }
  });
}
function refreshSegs(code) {
  $$(`#e27Edit .seg${code ? `[data-code="${code}"]` : ''}`).forEach(seg => { const r = cur27.res[seg.dataset.code] || [], v = r[+seg.dataset.i];
    seg.querySelectorAll('button').forEach(x => x.className = v === x.dataset.v ? 'on ' + (x.dataset.v === '확인' ? 'ok' : 'ng') : ''); });
}
function flush27() { if (save27T) { clearTimeout(save27T); save27T = null; saveStore(); } }

/* ---------- '27 엑셀 (양식 그대로) ---------- */
class SheetX {
  constructor(xml) {
    const a = xml.indexOf('<sheetData'), close = xml.indexOf('>', a);
    this.rows = [];
    if (xml[close - 1] === '/') { this.pre = xml.slice(0, a) + '<sheetData>'; this.post = '</sheetData>' + xml.slice(close + 1); return; }
    const b = xml.indexOf('</sheetData>'); this.pre = xml.slice(0, close + 1); this.post = xml.slice(b);
    const body = xml.slice(close + 1, b), re = /<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g; let m;
    while ((m = re.exec(body))) this.rows.push({ r: +m[0].match(/\sr="(\d+)"/)[1], x: m[0] });
  }
  set(ref, v, formula) {
    const [, col, rs] = ref.match(/^([A-Z]+)(\d+)$/), rn = +rs;
    let row = this.rows.find(r => r.r === rn);
    if (!row) { if (formula) return false; row = { r: rn, x: `<row r="${rn}"></row>` }; const i = this.rows.findIndex(r => r.r > rn); i < 0 ? this.rows.push(row) : this.rows.splice(i, 0, row); }
    if (!/<\/row>$/.test(row.x)) row.x = row.x.replace(/\s*\/>$/, '></row>');
    const m = row.x.match(new RegExp(`<c r="${ref}"(?=[\\s>/])([^>]*?)(\\/>|>([\\s\\S]*?)<\\/c>)`));
    const attrs = m ? m[1].replace(/\/$/, '') : '', inner = m ? (m[3] || '') : '';
    const keep = (attrs.match(/\s(?:s|cm|vm)="\d+"/g) || []).join('');
    const f = (inner.match(/<f\b[^>]*\/>|<f\b[^>]*>[\s\S]*?<\/f>/) || [''])[0];
    let cell;
    if (formula) {
      if (!f) return false;
      cell = typeof v === 'number' ? `<c r="${ref}"${keep}>${f}<v>${v}</v></c>` : `<c r="${ref}"${keep} t="str">${f}<v>${xmlEsc(v ?? '')}</v></c>`;
    } else if (v == null || v === '') cell = `<c r="${ref}"${keep}/>`;
    else if (typeof v === 'number') cell = `<c r="${ref}"${keep}><v>${v}</v></c>`;
    else cell = `<c r="${ref}"${keep} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
    if (m) row.x = row.x.slice(0, m.index) + cell + row.x.slice(m.index + m[0].length);
    else {
      const target = colNum(col), cre = /<c r="([A-Z]+)\d+"/g; let mm, pos = -1;
      while ((mm = cre.exec(row.x))) if (colNum(mm[1]) > target) { pos = mm.index; break; }
      if (pos < 0) pos = row.x.lastIndexOf('</row>');
      row.x = row.x.slice(0, pos) + cell + row.x.slice(pos);
    }
    return true;
  }
  toString() { return this.pre + this.rows.map(r => r.x).join('') + this.post; }
}
const xmlEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
const dateSerial = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5 : null; };
function chartCache(xml, ref, vals) {
  const i = xml.indexOf(`<c:f>${ref}</c:f>`); if (i < 0) return xml;
  const a = xml.indexOf('<c:numCache>', i), b = xml.indexOf('</c:numCache>', a); if (a < 0 || b < 0) return xml;
  const old = xml.slice(a, b), fc = (old.match(/<c:formatCode>[\s\S]*?<\/c:formatCode>/) || [''])[0];
  const body = `<c:numCache>${fc}<c:ptCount val="${vals.length}"/>${vals.map((v, k) => `<c:pt idx="${k}"><c:v>${v}</c:v></c:pt>`).join('')}`;
  return xml.slice(0, a) + body + xml.slice(b);
}
async function build27(ev, opt = {}) {
  const S = score27(ev);
  const zip = await JSZip.loadAsync(document.getElementById('tpl27').textContent.trim(), { base64: true });
  const wbXml = parseXml(await zip.file('xl/workbook.xml').async('string')), relsXml = parseXml(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
  const rels = {}; for (const r of kids(relsXml, 'Relationship')) rels[r.getAttribute('Id')] = 'xl/' + r.getAttribute('Target').replace(/^\.?\//, '').replace(/^xl\//, '');
  const path = {}; for (const s of kids(wbXml, 'sheet')) path[s.getAttribute('name')] = rels[s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')];
  const open = async n => ({ p: path[n], x: new SheetX(await zip.file(path[n]).async('string')) });
  const ck = await open('체크리스트'), gp = await open('갑지(작성O)'), sm = await open('평가요약(작성X)'), cv = await open('표지'), cf = await open('심사 확인서');
  const pr = path['출력용'] ? await open('출력용') : null; // 출력용 = 체크리스트와 같은 배치의 인쇄용 사본
  const cks = pr ? [ck, pr] : [ck];
  // 체크리스트 (+ 출력용)
  for (const c of cks) {
    for (const s of SUB27) {
      const res = ev.res[s.code] || [], r0 = s.row, st = S.subs[s.code];
      for (let i = 0; i < s.crit.length; i++) c.x.set('F' + (r0 + i), res[i] === '확인' || res[i] === '미흡' ? res[i] : '미확인');
      c.x.set('M' + r0, ev.memo[s.code] || '');
      c.x.set('I' + r0, st.sc, true); c.x.set('L' + r0, st.lv, true);
    }
    S.groups.forEach(x => { c.x.set('I' + x.g.lvRow, x.sc, true); c.x.set('K' + x.g.lvRow, x.lv, true); });
  }
  S.groups.forEach((x, i) => {
    gp.x.set('F' + (25 + i), x.sc, true); gp.x.set('G' + (25 + i), x.lv, true); gp.x.set('P' + (25 + i), x.sc / x.g.max * 10, true);
    const Sx = x.g.max ? Math.floor(Math.round(x.sc / x.g.max * 100 * 1e6) / 1e6) : 0;
    sm.x.set('Q' + (8 + i), x.g.max, true); sm.x.set('R' + (8 + i), x.sc, true); sm.x.set('S' + (8 + i), Sx, true); sm.x.set('T' + (8 + i), 100 - Sx, true); sm.x.set('V' + (8 + i), Sx + '%', true);
    sm.x.set('G' + MEMOROWS27[i], x.g.subs.map(s => ev.memo[s.code]).filter(v => v && String(v).trim()).join('\n'), true);
  });
  SUB27.forEach((s, i) => sm.x.set('D' + SUMROWS27[i], S.subs[s.code].lv, true));
  gp.x.set('F32', S.total, true); gp.x.set('G32', S.gradeTxt, true);
  for (const c of cks) c.x.set('K130', S.total, true);
  // 갑지 입력값
  const g = ev.gap;
  for (const f of GAP27) { if (f.h || f[3] === 'dept') continue; gp.x.set(f[2], g[f[0]] || ''); }
  gp.x.set('D8', g.dept === '대상' ? '■ 대상' : '□ 대상'); gp.x.set('E8', g.dept === '비대상' ? '■ 비대상' : '□ 비대상');
  const ds = dateSerial(ev.date); gp.x.set('F16', ds ?? '');
  [0, 1, 2].forEach(i => { gp.x.set('G' + (18 + i), ev.att.l[i][0]); gp.x.set('I' + (18 + i), ev.att.l[i][1]); gp.x.set('K' + (18 + i), ev.att.p[i][0]); gp.x.set('M' + (18 + i), ev.att.p[i][1]); });
  gp.x.set('E34', ev.opinion || '');
  cv.x.set('C22', '파트너사명 : ' + (g.name || ''), true);
  if (ds != null) cf.x.set('D15', ds, true); cf.x.set('D19', String(g.siteName || '').replace(/\n/g, ''), true);
  cf.x.set('G53', g.name || '', true); cf.x.set('G55', g.safeMgr || '', true); cf.x.set('G57', g.rep || '', true);
  if (opt.vals) return { cover: xlsxVals(cv.x.toString()), gap: xlsxVals(gp.x.toString()), sum: xlsxVals(sm.x.toString()), chk: xlsxVals(ck.x.toString()), conf: xlsxVals(cf.x.toString()) };
  for (const s of [...cks, gp, sm, cv, cf]) zip.file(s.p, s.x.toString());
  // 차트 캐시
  for (const f of Object.keys(zip.files).filter(n => /^xl\/charts\/chart\d+\.xml$/.test(n))) {
    let x = await zip.file(f).async('string'), o = x;
    x = chartCache(x, "'갑지(작성O)'!$P$25:$P$31", S.groups.map(q => Math.round(q.sc / q.g.max * 10 * 1e6) / 1e6));
    S.groups.forEach((q, i) => { const Sx = Math.floor(Math.round(q.sc / q.g.max * 100 * 1e6) / 1e6); x = chartCache(x, `'평가요약(작성X)'!$S$${8 + i}:$T$${8 + i}`, [Sx, 100 - Sx]); });
    if (x !== o) zip.file(f, x);
  }
  // 평가요약 도넛 가운데 % 글상자 (V8:V14 연결)
  const pctOf = {}; S.groups.forEach((q, i) => pctOf[8 + i] = Math.floor(Math.round(q.sc / q.g.max * 100 * 1e6) / 1e6) + '%');
  for (const f of Object.keys(zip.files).filter(n => /^xl\/drawings\/drawing\d+\.xml$/.test(n))) {
    const x = await zip.file(f).async('string');
    const y = x.replace(/<xdr:sp\b[^>]*textlink="\$?V\$?(\d+)"[\s\S]*?<\/xdr:sp>/g, (sp, r) => pctOf[r] == null ? sp :
      sp.replace(/(<a:fld\b[^>]*type="TxLink"[^>]*>[\s\S]*?<a:t>)[^<]*(<\/a:t>)/, `$1${pctOf[r]}$2`));
    if (y !== x) zip.file(f, y);
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function export27(ev) {
  const S = score27(ev);
  if (S.answered < NCRIT27 && !confirm(`아직 선택하지 않은 진단기준(미확인)이 ${NCRIT27 - S.answered}개 있어요. 엑셀 갑지 등급은 '평가 미완료'로 표시돼요. 그대로 내려받을까요?`)) return;
  toast('엑셀 만드는 중…');
  try {
    const blob = await build27(ev);
    const nm = String(ev.gap.name || '업체명미입력').replace(/[\\/:*?"<>|\s]+/g, '');
    download(blob, `'27_이행수준평가_${nm}_${(ev.date || today()).replace(/-/g, '')}.xlsx`); toast('평가표 엑셀을 내려받았어요');
  } catch (e) { alert('엑셀을 만들지 못했어요: ' + (e.message || e)); }
}

/* '27 평가표 엑셀 불러오기 (작성된 파일 → 목록 · 관리대장) */
async function import27(file, opt = {}) {
  const x = await openXlsx(await file.arrayBuffer());
  const cn = Object.keys(x.sheets).find(n => n.includes('체크리스트')), gn = Object.keys(x.sheets).find(n => n.includes('갑지'));
  const not27 = m => { const e = new Error(m); e.not27 = true; return e; };
  if (!cn || !gn) throw not27("'갑지'·'체크리스트' 시트가 있는 '27 평가표가 아니에요.");
  const ck = await readSheet(x, cn), g = await readSheet(x, gn);
  if (lnorm(ck.get('F', 2)) !== '결과') throw not27("'27 평가표 양식(결과 열)이 아니에요. '26 평가표는 [평가표 넣기]에서 넣어 주세요.");
  const ev = new27();
  for (const f of GAP27) { if (f.h || f[3] === 'dept') continue; const v = g.get(f[2].replace(/\d+/, ''), +f[2].replace(/\D+/, '')); if (v != null) ev.gap[f[0]] = String(v); }
  const d8 = String(g.get('D', 8) || ''), e8 = String(g.get('E', 8) || ''); ev.gap.dept = /■|●|v|√|O/i.test(d8.replace('대상', '')) ? '대상' : /■|●|v|√|O/i.test(e8.replace('비대상', '')) ? '비대상' : '';
  const dv = g.get('F', 16); ev.date = xlDate(dv) || today();
  [0, 1, 2].forEach(i => { ev.att.l[i] = [String(g.get('G', 18 + i) ?? ''), String(g.get('I', 18 + i) ?? '')]; ev.att.p[i] = [String(g.get('K', 18 + i) ?? ''), String(g.get('M', 18 + i) ?? '')]; });
  ev.opinion = g.get('E', 34) != null ? String(g.get('E', 34)) : '';
  // 양식 판별: 세부항목 시작 행의 제목이 개정판과 같은지
  const sameForm = SUB27.every(s => String(ck.get('D', s.row) || '').startsWith(s.code + '.'));
  if (!sameForm) throw new Error("개정 전 '27 평가표 양식이에요. 개정된 평가표(24개 세부항목)로 작성한 파일만 넣을 수 있어요.");
  for (const s of SUB27) {
    ev.res[s.code] = s.crit.map((c, i) => { const v = ck.get('F', s.row + i); return v === '확인' || v === '미흡' ? v : null; });
    const m = ck.get('M', s.row); if (m) ev.memo[s.code] = String(m);
  }
  const d = digits(ev.gap.biz); if (d) ev.key = d;
  ev.src = file.name;
  const dup = store.ev27.find(o => d && digits(o.gap.biz) === d && o.date === ev.date);
  let tgt = ev;
  if (dup) { Object.assign(dup, { form: ev.form, gap: ev.gap, date: ev.date, att: ev.att, res: ev.res, memo: ev.memo, opinion: ev.opinion, src: ev.src, key: ev.key }); tgt = dup; }
  else store.ev27.push(ev);
  save27(tgt, true);
  if (!opt.quiet) { open27(tgt); toast(`'${file.name}' 을 불러와 저장했어요${dup ? ' (같은 업체·평가일 덮어씀)' : ''}`); }
  return { ev: tgt, dup: !!dup };
}
async function import27Many(files) {
  let ok = 0, up = 0; const bad = [];
  for (const f of files) { try { const r = await import27(f, { quiet: true }); r.dup ? up++ : ok++; } catch (e) { bad.push(`${f.name}: ${e.message}`); } }
  render27(); toast(`'27 평가표 ${ok + up}건 취합 (새로 ${ok} · 덮어씀 ${up})${bad.length ? ` · 실패 ${bad.length}건` : ''}`);
  if (bad.length) alert('불러오지 못한 파일\n\n' + bad.join('\n'));
}

/* ---------- ② 관리대장 : '27 이행수준평가 ---------- */
const l27Sort = { k: 'date', d: -1 };
const L27_COLS = () => [
  ['no', 'No', 'n'], ['name', '파트너사명'], ['biz', '사업자번호'], ['trade', '주요공정'], ['esg', 'ESG 등급', 'c'], ['date', '평가일'],
  ...C27.groups.map((g, i) => ['g' + i, `${g.no}`, 'n', `${g.no}. ${g.name} (${g.max}점)`]),
  ['total', '총점', 'n'], ['grade', '등급', 'c'], ['prevG', "'26 등급", 'c'], ['cat', '구분'], ['rater', '평가자(롯데건설)'], ['savedAt', '저장일'], ['act', '']];
function rows27() {
  return saved27().map(v => {
    const S = score27(v);
    return { v, S, id: v.id, name: v.gap.name || '(업체명 미입력)', biz: v.gap.biz || '', trade: v.gap.trade || '', esg: v.gap.esg || '', date: v.date || '',
      total: S.total, grade: S.grade, rater: (v.att.l || []).filter(a => a[1]).map(a => a[1]).join(', '), savedAt: v.savedAt || '',
      prevG: prevGradeOf(v.gap.biz), cat: (TGT27.find(t => t.biz === digits(v.gap.biz)) || {}).cat || '대상 외',
      ...Object.fromEntries(S.groups.map((x, i) => ['g' + i, x.sc])) };
  });
}
function renderList27() {
  const tSel = $('#lTrade'), cur = tSel.value, all = rows27();
  tSel.innerHTML = `<option value="">공정 전체</option>` + uniq(all.map(r => r.trade).filter(Boolean)).sort((a, b) => a.localeCompare(b, 'ko')).map(t => `<option ${t === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const q = norm($('#lQ').value), qd = digits($('#lQ').value), tr = tSel.value, gr = $('#lGrade').value, show = $('#lShow').value;
  if (show === 'none') return renderNone27(q, tr);
  const lastOf = {}; all.forEach(r => { const k = digits(r.biz) || r.name; if (!lastOf[k] || (r.date || '') >= (lastOf[k].date || '')) lastOf[k] = r; });
  const rows = all.filter(r => (show !== 'final' || lastOf[digits(r.biz) || r.name] === r) && (!tr || r.trade === tr) && (!gr || String(r.grade) === gr) && (!q || norm(r.name).includes(q) || (qd.length >= 3 && digits(r.biz).includes(qd))));
  const k = l27Sort.k;
  rows.sort((a, b) => { const x = a[k] ?? '', y = b[k] ?? ''; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko')) * l27Sort.d; });
  const cols = L27_COLS();
  $('#lHead').innerHTML = `<tr>${cols.map(([c, lb, cl, tip]) => `<th class="${c === 'act' || c === 'no' ? '' : 'sortable'} ${cl || ''}" ${c === 'act' || c === 'no' ? '' : `data-k27="${c}"`} ${tip ? `data-tip="${esc(tip)}"` : ''}>${esc(lb)}<i class="ar">${l27Sort.k === c ? (l27Sort.d > 0 ? '▲' : '▼') : ''}</i></th>`).join('')}</tr>`;
  $('#lRows').innerHTML = rows.map((r, i) => `<tr class="click" data-q27="${esc(r.id)}">${cols.map(([c, , cl]) => {
    let h;
    if (c === 'no') h = i + 1; else if (c === 'grade') h = grTag27(r.S); else if (c === 'prevG') h = grTag(r.prevG); else if (c === 'total') h = `<b>${f1(r.total, 2)}</b>`;
    else if (c === 'biz') h = esc(bizFmt(r.biz)); else if (/^g\d$/.test(c)) h = f1(r[c], 2);
    else if (c === 'act') h = `<span style="white-space:nowrap"><button class="small" data-a27="sheet">평가표</button> <button class="small" data-a27="pdf">PDF</button> <button class="small" data-a27="xlsx">엑셀</button> <button class="small" data-a27="edit">수정</button></span>`;
    else h = esc(r[c] ?? '');
    return `<td class="${cl || ''} ${c === 'name' ? 'nm' : ''} ${c === 'savedAt' ? 'sub' : ''}">${h}</td>`;
  }).join('')}</tr>`).join('') || `<tr><td colspan="${cols.length}" class="mute" style="padding:18px">${all.length ? '조건에 맞는 평가가 없어요.' : "아직 저장된 '27 평가가 없어요. [✎ '27 평가하기]에서 평가 후 [저장하기]를 누르면 여기에 기록돼요."}</td></tr>`;
  const doneT = TGT27.filter(t => all.some(r => digits(r.biz) === t.biz)).length;
  $('#lCount').textContent = `${uniq(rows.map(r => r.biz || r.name)).length}개 업체 · ${rows.length}건 · 평가대상 ${TGT27.length}곳 중 ${doneT}곳 평가 (${f1(pct(doneT, TGT27.length), 0)}%)`;
}
function syncShow(y27) {
  const el = $('#lShow'), cur = el.value, want = y27 ? '27' : '26';
  if (el.dataset.y === want) return; el.dataset.y = want;
  el.innerHTML = y27 ? `<option value="all">저장된 모든 평가</option><option value="final">업체별 최종 평가만</option><option value="none">미평가 대상 ('27 대상 리스트)</option>`
    : `<option value="all">모든 평가(1~3차)</option><option value="final">반영(O)된 평가만</option><option value="none">미평가 업체(현장종료·예정)</option>`;
  el.value = [...el.options].some(o => o.value === cur) ? cur : 'all';
}
function renderNone27(q, tr) {
  const done = new Set(saved27().map(v => digits(v.gap.biz)).filter(Boolean));
  const cs = TGT27.filter(t => !done.has(t.biz) && (!tr || normTrade(t.trade) === normTrade(tr) || t.trade === tr) && (!q || norm(t.name).includes(q) || t.biz.includes(digits($('#lQ').value) || '@')));
  $('#lHead').innerHTML = `<tr><th>No</th><th>파트너사명</th><th>사업자번호</th><th>공종</th><th>구분</th><th>최근 평가일</th><th class="c">최근 등급</th><th>담당자 · 연락처</th><th></th></tr>`;
  $('#lRows').innerHTML = cs.map((t, i) => `<tr><td>${i + 1}</td><td class="strong">${esc(t.name)}</td><td>${esc(bizFmt(t.biz))}</td><td>${esc(t.trade)}</td><td>${t.cat === '신규업체' ? '<span class="badge new">신규</span>' : esc(t.cat)}</td><td>${esc(t.last || '-')}</td><td class="c">${t.lastG ? grTag(num(t.lastG)) : '<span class="mute">-</span>'}</td><td>${(c => [c.mgr, c.tel].filter(Boolean).map(esc).join(' · ') || '<span class="mute">-</span>')(contOf(t.biz))}</td><td><button class="small pri" data-start27="${esc(t.biz)}">평가 시작</button></td></tr>`).join('')
    || `<tr><td colspan="8" class="mute" style="padding:18px">조건에 맞는 미평가 대상이 없어요.</td></tr>`;
  $('#lCount').textContent = `미평가 ${cs.length}곳 · 평가대상 ${TGT27.length}곳 중 ${done.size}곳 평가`;
}
function start27(biz) {
  const t = TGT27.find(x => x.biz === biz); if (!t) return; const ev = new27(); ev.key = t.biz;
  ev.gap.name = t.name; ev.gap.biz = bizFmt(t.biz); const tr = normTrade(t.trade); ev.gap.trade = TRADE27[tr] || (C27.trades.includes(tr) ? tr : t.trade);
  const old = store.companies[t.biz]; if (old && old.esg != null) ev.gap.esg = String(old.esg);
  { const ct = contOf(t.biz); if (ct.addr) ev.gap.addr = ct.addr; if (ct.mgr) ev.gap.safeMgr = ct.mgr; }
  store.ev27.push(ev); saveStore(); showTab('p27'); open27(ev);
}
async function exportLedger27() {
  const rs = rows27().sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.name.localeCompare(b.name, 'ko'));
  if (!rs.length) { alert("저장된 '27 평가가 없어요."); return; }
  const G = C27.groups;
  const main = { name: "'27 평가결과", title: "'27년 파트너사 이행수준평가 실시결과", subtitle: `저장일 기준 · ${new Date().toLocaleString('ko-KR')}`, autoFilter: true, freezeCol: 2,
    rows: [['No', '파트너사명', '사업자번호', '주요공정', 'ESG 등급', '평가일', ...G.map(g => `${g.no}. ${g.name}\n(${g.max}점)`), '총점', '등급', ...G.map(g => `${g.no}. 수준`), '평가자(롯데건설)', '평가자(파트너사)', '종합의견', '저장일'],
      ...rs.map((r, i) => [i + 1, r.name, r.biz, r.trade, r.esg, r.date, ...r.S.groups.map(x => x.sc), r.total, r.S.gradeTxt, ...r.S.groups.map(x => x.lv), r.rater,
        (r.v.att.p || []).filter(a => a[1]).map(a => a[1]).join(', '), r.v.opinion || '', r.savedAt])],
    widths: [5, 22, 14, 16, 9, 11, ...G.map(() => 10), 8, 8, ...G.map(() => 8), 14, 14, 40, 20], wrapCols: [6 + 2 * G.length + 4] };
  const subs = { name: '세부항목', autoFilter: true, freezeCol: 2,
    rows: [['파트너사명', '평가일', '항목', '세부항목', '배점', '점수', '수준', '확인', '미흡', '미선택', '평가 내용'],
      ...rs.flatMap(r => SUB27.map(s => { const x = r.S.subs[s.code], res = r.v.res[s.code] || []; const ng = s.crit.filter((c, i) => c.e && res[i] === '미흡').length;
        return [r.name, r.date, `${s.gno}. ${C27.groups[s.gno - 1].name}`, `${s.code}. ${s.name}`, s.max, x.sc, x.ans ? x.lv : '', x.cnt, ng, x.n - x.ans, r.v.memo[s.code] || '']; }))],
    widths: [22, 11, 24, 44, 6, 6, 7, 6, 6, 7, 50], wrapCols: [10] };
  const done = new Set(rs.map(r => digits(r.biz)).filter(Boolean));
  const none = { name: '미평가 대상', title: "'27 평가대상 중 미평가 업체", autoFilter: true, widths: [5, 26, 14, 22, 20, 12, 10, 12, 15, 28],
    rows: [['No', '파트너사명', '사업자번호', '공종', '구분', '최근 평가일', '최근 등급', '담당자', '연락처', '이메일'], ...TGT27.filter(t => !done.has(t.biz)).map((t, i) => { const c = contOf(t.biz); return [i + 1, t.name, bizFmt(t.biz), t.trade, t.cat, t.last, t.lastG, c.mgr || '', c.tel || '', c.email || '']; })] };
  download(await buildXlsx([main, subs, none, contSheet(), ...analysisSheets('27')]), `27년_이행수준평가_관리대장_${stamp()}.xlsx`); toast("'27 관리대장 엑셀을 저장했어요");
}

/* ---------- 평가표 보기 ---------- */
let sheetId = null;
function radar27(S) {
  const n = S.groups.length, cx = 230, cy = 150, R = 100, ang = i => -Math.PI / 2 + i * 2 * Math.PI / n;
  const pt = (i, r) => [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))];
  const ring = k => S.groups.map((_, i) => pt(i, R * k / 10).map(v => v.toFixed(1)).join(',')).join(' ');
  const poly = S.groups.map((x, i) => pt(i, R * Math.max(0, Math.min(10, x.sc / x.g.max * 10)) / 10).map(v => v.toFixed(1)).join(',')).join(' ');
  const lab = S.groups.map((x, i) => { const [lx, ly] = pt(i, R + 22); const a = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
    return `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${a}" font-size="10.5" fill="#333">${x.g.no}. ${esc(x.g.name)}</text>`; }).join('');
  return `<svg viewBox="0 0 460 300" width="400" height="261" role="img" aria-label="항목별 달성률(환산 10점)">
    ${[2, 4, 6, 8, 10].map(k => `<polygon points="${ring(k)}" fill="none" stroke="#d5dbe2" stroke-width="1"/>`).join('')}
    ${S.groups.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#d5dbe2"/>`; }).join('')}
    <polygon points="${poly}" fill="rgba(32,82,149,.25)" stroke="#205295" stroke-width="2"/>${lab}</svg>`;
}
function pdf27Html(v) {
  const S = score27(v), g = v.gap || {}, e = x => esc(x ?? '') || '&nbsp;';
  const r3 = (a, b, c, d, f, h) => `<tr><th>${a}</th><td>${e(b)}</td><th>${c}</th><td>${e(d)}</td><th>${f}</th><td>${e(h)}</td></tr>`;
  const pct = x => x.g.max ? Math.floor(Math.round(x.sc / x.g.max * 100 * 1e6) / 1e6) : 0;
  const lvT = lv => lv ? `<b>${esc(lv)}</b>` : '-';
  const dateK = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[1]}년 ${+m[2]}월 ${+m[3]}일` : (d || ''); };
  const cols6 = '<colgroup><col style="width:13%"><col style="width:20%"><col style="width:13%"><col style="width:20%"><col style="width:13%"><col style="width:21%"></colgroup>';
  // 1. 갑지
  const p1 = `<section class="pg">
    <h1>파트너사 안전보건관리체계 이행수준 평가표</h1>
    <h2>▣ 파트너사 일반현황</h2><h3>가. 본사</h3>
    <table>${cols6}<tbody>
      ${r3('회 사 명', g.name, '사업자등록번호', g.biz, '대 표 자', g.rep)}
      ${r3('소 재 지', g.addr, '안전보건인증 여부<br>(KOSHA-MS/ISO45001)', g.cert, '주요공정', g.trade)}
      ${r3('연간 매출액', g.rev, '사업장 개수<br>(전체)', g.sites, '재해 현황<br>(최근 1년)', g.accident)}
      ${r3('안전전담부서 대상', g.dept, '본사 안전직원<br>(전담 / 겸직)', g.staff, '직원 수<br>(본사 / 총)', g.emp)}
      ${r3('현 장 수', g.siteCnt, 'ESG 등급', g.esg, '안전담당자', g.safeMgr)}</tbody></table>
    <h3>나. 현장</h3>
    <table>${cols6}<tbody>${r3('현 장 명', g.siteName, '공사금액', g.siteAmt, '공정율', g.progress)}${r3('소 재 지', g.siteAddr, '현장소장', g.siteBoss, '안전관리자', g.siteSafe)}</tbody></table>
    <h2>▣ 평가개요</h2>
    <table><colgroup><col style="width:13%"><col style="width:12%"><col style="width:13%"><col style="width:12%"><col style="width:12%"><col style="width:13%"><col style="width:12%"></colgroup><tbody>
      <tr><th>평 가 일</th><td colspan="6">${e(dateK(v.date))}</td></tr>
      <tr><th rowspan="4">참석인원</th><th>구 분</th><th>직 책</th><th>성 명</th><th>구 분</th><th>직 책</th><th>성 명</th></tr>
      ${[0, 1, 2].map(i => `<tr>${i === 0 ? '<td rowspan="3" class="c">롯데건설</td>' : ''}<td class="c">${e(v.att.l[i][0])}</td><td class="c">${e(v.att.l[i][1])}</td>${i === 0 ? '<td rowspan="3" class="c">파트너사</td>' : ''}<td class="c">${e(v.att.p[i][0])}</td><td class="c">${e(v.att.p[i][1])}</td></tr>`).join('')}
    </tbody></table>
    <h2>▣ 평가 결과</h2>
    <div class="res2"><table><colgroup><col style="width:52%"><col style="width:14%"><col style="width:16%"><col style="width:18%"></colgroup><thead><tr><th>항 목</th><th>배 점</th><th>점 수</th><th>수 준</th></tr></thead><tbody>
      ${S.groups.map(x => `<tr><td>${x.g.no}. ${esc(x.g.name)}</td><td class="c">${x.g.max}</td><td class="c">${f1(x.sc, 2)}</td><td class="c">${lvT(x.lv)}</td></tr>`).join('')}
      <tr class="tot"><th>합 계</th><th>100</th><th>${f1(S.total, 2)}</th><th>${esc(S.gradeTxt)}</th></tr></tbody></table>
      <div><div class="sub c" style="text-align:center;font-size:11px">항목별 달성률 (환산 10점)</div>${radar27(S)}</div></div>
    <table><colgroup><col style="width:16%"><col></colgroup><tbody><tr><th>종합의견 /<br>참고사항</th><td class="pre" style="height:80px;vertical-align:top">${e(v.opinion)}</td></tr></tbody></table>
  </section>`;
  // 2. 평가요약
  const p2 = `<section class="pg"><h1>이행수준평가 종합의견</h1>
    ${S.groups.map(x => { const memos = x.g.subs.map(s => (v.memo || {})[s.code]).filter(m => m && String(m).trim()).join('\n');
      return `<div style="break-inside:avoid"><h3>${x.g.no}. ${esc(x.g.name)} <span style="font-weight:normal;font-size:12px">— 달성률 ${pct(x)}% · 수준 ${x.lv || '-'}</span></h3>
      <table><colgroup><col style="width:38%"><col style="width:12%"><col></colgroup><thead><tr><th>구 분</th><th>현 황</th><th>내 용</th></tr></thead><tbody>
      ${x.g.subs.map((s, i) => `<tr><td>${s.code}. ${esc(s.name)}</td><td class="c">${lvT(S.subs[s.code].lv)}</td>${i === 0 ? `<td class="pre" rowspan="${x.g.subs.length}" style="vertical-align:top">${e(memos)}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>`; }).join('')}
  </section>`;
  // 3. 체크리스트 (진단기준·결과·배점기준·세부점수 숨김)
  const p3 = `<section class="pg"><h1>안전보건관리체계 체크리스트</h1>
    <table><colgroup><col style="width:15%"><col style="width:37%"><col style="width:26%"><col style="width:8%"><col style="width:14%"></colgroup>
    <thead><tr><th>항 목</th><th>진단 세부항목</th><th>확인서류</th><th>수 준</th><th>평가 내용</th></tr></thead><tbody>
    ${S.groups.map(x => x.g.subs.map((s, i) => `<tr>${i === 0 ? `<td class="grp" rowspan="${x.g.subs.length + 1}">${x.g.no}. ${esc(x.g.name)}<br>[${x.g.max}점]<small>${x.g.law.map(esc).join('<br>')}</small></td>` : ''}
        <td class="q"><b>${s.code}. ${esc(s.name)} [${s.max}점]</b>${s.bullets.map(b => '□ ' + esc(b)).join('\n')}</td>
        <td class="doc">${esc(s.crit.map(c => c.doc).filter(Boolean).join('\n'))}</td>
        <td class="c">${lvT(S.subs[s.code].lv)}</td><td class="pre" style="font-size:11px">${e((v.memo || {})[s.code])}</td></tr>`).join('') +
      `<tr class="lvr"><td colspan="2" style="text-align:right">항목수준</td><td class="c">${x.lv || '-'}</td><td></td></tr>`).join('')}
    </tbody></table></section>`;
  // 4. 심사 확인서
  const p4 = `<section class="pg"><div class="cfm">
    <div class="t">평가 결과 확인서</div>
    <div>1. 평가 종류 : 파트너사 안전보건관리체계 이행수준평가</div>
    <div>2. 실사 일자 : ${e(dateK(v.date))}</div>
    <div>3. 심 사 자 : 롯데건설 안전보건관리본부 안전보건기획팀</div>
    <div>4. 심사 장소 : ${e(String(g.siteName || '').replace(/\n/g, ' '))}</div>
    <div>5. 심사 결과 : "파트너사 안전보건관리체계 이행수준 평가표" 참고</div>
    <div>6. 이의 신청 : 결과서 수령 후 7일 이내</div>
    <div style="margin-top:70px">귀 사에서 실시한 2027년 파트너사 안전보건관리체계 이행수준평가 결과를 확인하였기에<br>본 확인서에 서명합니다.</div>
    <div class="sig">파트너사명 : ${e(g.name)}<br>안전담당 : ${e(g.safeMgr)} &nbsp;&nbsp;(인)<br>대표이사 : ${e(g.rep)} &nbsp;&nbsp;(인)</div>
  </div></section>`;
  return p1 + p2 + p3 + p4;
}
/* ===== '27 평가표 PDF: 사용자 엑셀(v7) 인쇄 배치 그대로 ===== */
let PT27 = null;
const pt27 = () => PT27 || (PT27 = JSON.parse(document.getElementById('pdftpl27').textContent));
const SHKEY27 = { '표지': 'cover', '갑지(작성O)': 'gap', '평가요약(작성X)': 'sum', '체크리스트': 'chk', '심사 확인서': 'conf' };
const xmlUnesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
function xlsxVals(xml) {
  const out = {}, re = /<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let m;
  while ((m = re.exec(xml))) {
    const t = (m[2].match(/\st="(\w+)"/) || [])[1], inner = m[3] || '';
    if (t === 's') continue;
    let v = '';
    if (t === 'inlineStr') v = xmlUnesc([...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
    else { const vm = inner.match(/<v>([\s\S]*?)<\/v>/); if (vm) v = t === 'e' ? '' : t === 'str' ? xmlUnesc(vm[1]) : t === 'b' ? (vm[1] === '1' ? 'TRUE' : 'FALSE') : +vm[1]; }
    out[m[1]] = v;
  }
  return out;
}
function fmt27(v, nf) {
  if (typeof v !== 'number') return v == null ? '' : String(v);
  nf = nf || 'General';
  const gen = x => Number.isInteger(x) ? String(x) : String(+x.toPrecision(10));
  if (/[ymd]/.test(nf.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '')) && !v) return '';
  if (/[ymd]/.test(nf.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, ''))) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5), Y = d.getUTCFullYear(), M = d.getUTCMonth() + 1, D = d.getUTCDate();
    const W = '일월화수목금토'[d.getUTCDay()];
    if (/F800|dddd/.test(nf)) return `${Y}년 ${M}월 ${D}일 ${W}요일`;
    if (/yyyy"년"/.test(nf)) return `${Y}년 ${M}월 ${D}일`;
    if (/mm"월"/.test(nf)) return `${String(M).padStart(2, '0')}월 ${String(D).padStart(2, '0')}일`;
    return `${Y}-${String(M).padStart(2, '0')}-${String(D).padStart(2, '0')}`;
  }
  const sec = nf.split(';')[0];
  if (/General"점"/.test(sec)) return gen(v) + '점';
  if (sec === 'General' || sec === '@') return gen(v);
  if (sec === '#') return v ? String(Math.round(v)) : '';
  const pct = /%/.test(sec), x = pct ? v * 100 : v;
  const dm = sec.match(/0\.(0+)/), dp = dm ? dm[1].length : 0;
  let s = Math.abs(x).toFixed(dp);
  if (/#,##0/.test(sec)) { if (!x && /"-"/.test(nf)) return '-'; s = (+s).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  return (x < 0 ? '-' : '') + s + (pct ? '%' : '');
}
function svgDonut27(w, h, vals, colors) {
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 * 0.86, r = R * 0.75, tot = vals.reduce((a, b) => a + (+b || 0), 0) || 1;
  let a0 = -Math.PI / 2, out = '';
  vals.forEach((v, i) => {
    const frac = (+v || 0) / tot; if (frac <= 0) return;
    const [c, al] = colors[i] || colors[0] || ['999999', 1];
    if (frac >= 0.9999) { out += `<circle cx="${cx}" cy="${cy}" r="${(R + r) / 2}" fill="none" stroke="#${c}" stroke-opacity="${al}" stroke-width="${R - r}"/>`; a0 += 2 * Math.PI; return; }
    const a1 = a0 + frac * 2 * Math.PI, lg = frac > 0.5 ? 1 : 0, P = (rad, a) => `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
    out += `<path d="M${P(R, a0)} A${R} ${R} 0 ${lg} 1 ${P(R, a1)} L${P(r, a1)} A${r} ${r} 0 ${lg} 0 ${P(r, a0)}Z" fill="#${c}" fill-opacity="${al}" stroke="#fff" stroke-width="2"/>`;
    a0 = a1;
  });
  if (vals.length > 1) out += `<line x1="${cx}" y1="${cy - r - 1}" x2="${cx}" y2="${cy - R - 1}" stroke="#fff" stroke-width="2.5"/>`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${out}</svg>`;
}
function svgRadar27(w, h, cats, vals, lay) {
  const pw = lay[2] * w, ph = lay[3] * h, R = Math.min(pw, ph) / 2, cx = lay[0] * w + pw / 2, cy = lay[1] * h + ph / 2, n = cats.length;
  const P = (i, rr) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
  const poly = rr => cats.map((_, i) => P(i, rr).map(v => v.toFixed(1)).join(',')).join(' ');
  let s = '';
  for (let k = 2; k <= 10; k += 2) s += `<polygon points="${poly(R * k / 10)}" fill="none" stroke="#BFBFBF" stroke-width="1"/>`;
  cats.forEach((_, i) => { const [x, y] = P(i, R); s += `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#D9D9D9" stroke-width="1"/>`; });
  for (let k = 0; k <= 10; k += 2) s += `<text x="${cx - 4}" y="${(cy - R * k / 10 + 4).toFixed(1)}" font-size="10.7" text-anchor="end" fill="#595959">${k}</text>`;
  const pts = cats.map((_, i) => P(i, R * Math.max(0, Math.min(10, +vals[i] || 0)) / 10).map(v => v.toFixed(1)).join(',')).join(' ');
  s += `<polygon points="${pts}" fill="#2E75B6" fill-opacity=".3" stroke="#1F4E79" stroke-width="3" stroke-linejoin="round"/>`;
  const FS = 15, tw = t => [...t].reduce((a, ch) => a + (/[가-힣·]/.test(ch) ? FS * 1.0 : /[ .]/.test(ch) ? FS * 0.3 : FS * 0.58), 0);
  cats.forEach((c, i) => {
    const [x, y] = P(i, R + 12), a = -Math.PI / 2 + i * 2 * Math.PI / n, cs = Math.cos(a), sn = Math.sin(a);
    const anc = Math.abs(cs) < 0.15 ? 'middle' : cs > 0 ? 'start' : 'end';
    const room = anc === 'start' ? w - x - 2 : anc === 'end' ? x - 2 : w;
    let lines = [c];
    if (tw(c) > room) { const sp = [...c.matchAll(/ /g)].map(m => m.index); if (sp.length) { const mid = c.length / 2, k = sp.reduce((b, q) => Math.abs(q - mid) < Math.abs(b - mid) ? q : b); lines = [c.slice(0, k), c.slice(k + 1)]; } }
    const lh = FS * 1.15, y0 = y + (sn > 0.5 ? FS : sn < -0.5 ? -(lines.length - 1) * lh - 3 : FS * 0.35 - (lines.length - 1) * lh / 2);
    s += `<text font-size="${FS}" font-weight="bold" text-anchor="${anc}" fill="#000">` + lines.map((l, q) => `<tspan x="${x.toFixed(1)}" y="${(y0 + q * lh).toFixed(1)}">${esc(l)}</tspan>`).join('') + '</text>';
  });
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="font-family:'맑은 고딕','Malgun Gothic',sans-serif">${s}</svg>`;
}
function refCells27(ref) { // "'평가요약(작성X)'!$S$8:$T$8" → [key, [cells]]
  const m = ref.match(/^'?(.+?)'?!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/); if (!m) return [null, []];
  const key = SHKEY27[m[1]], c1 = colNum(m[2]), r1 = +m[3], c2 = m[4] ? colNum(m[4]) : c1, r2 = m[5] ? +m[5] : r1, out = [];
  for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) out.push(colName27(c) + r);
  return [key, out];
}
const colName27 = c => { let s = ''; while (c) { const r = (c - 1) % 26; s = String.fromCharCode(65 + r) + s; c = (c - 1 - r) / 26; } return s; };
/* vals: {cover:{A1:v}, gap:{}, …} (엑셀에 써 넣은 값). null 이면 양식 그대로 */
function pdfPages27(vals) {
  const T = pt27(), host = document.createElement('div');
  const sizes = new Set();
  host.innerHTML = T.pages.map((p, i) => {
    const [pw, ph] = p.paper, [mt, mr, mb, ml] = p.margin;
    const avW = (pw - ml - mr) / 25.4 * 96, avH = (ph - mt - mb) / 25.4 * 96;
    const z = Math.min(p.scale, avW / p.W, avH / p.H);
    sizes.add(`${pw}x${ph}`);
    const draws = p.draws.map((d, j) => `<div class="xd" data-d="${j}" style="left:${d.x.toFixed(1)}px;top:${d.y.toFixed(1)}px;width:${d.w.toFixed(1)}px;height:${d.h.toFixed(1)}px">${d.t === 'img' ? `<img src="${d.src}" alt="">` : ''}</div>`).join('');
    return `<div class="xpage" data-p="${i}" style="width:${pw}mm;height:${ph}mm;page:x${pw}x${ph}"><div class="xin" style="padding:${mt}mm ${mr}mm 0 ${ml}mm;justify-content:${p.hcenter ? 'center' : 'flex-start'}"><div class="xg" style="zoom:${z.toFixed(4)};width:${p.W}px;height:${p.H}px">${p.html}${draws}</div></div></div>`;
  }).join('');
  const V = vals || {};
  host.querySelectorAll('.xpage').forEach(pg => {
    const p = T.pages[+pg.dataset.p], S = V[p.key];
    if (S) pg.querySelectorAll('.xc[c]').forEach(el => {
      const k = el.getAttribute('c'); if (!(k in S)) return;
      const val = S[k], txt = fmt27(val, el.getAttribute('nf'));
      const orig = el.hasAttribute('pt') ? el.getAttribute('pt') : el.textContent;
      if (txt !== orig) el.textContent = txt;
      const cf = el.getAttribute('cf'); if (cf) { const [eq, css] = JSON.parse(cf); if (String(val) === eq) el.style.cssText += css; }
    });
    pg.querySelectorAll('.xd').forEach(el => {
      const d = p.draws[+el.dataset.d];
      if (d.t === 'chart') {
        const [k, cs] = refCells27(d.ref), src = (V[k]) || {}, nums = cs.map(c => +src[c] || 0);
        el.innerHTML = d.kind === 'radar' ? svgRadar27(d.w, d.h, d.cats, nums, d.layout) : d.kind === 'donut' ? svgDonut27(d.w, d.h, vals ? nums : [0, 100], d.colors) : '';
      } else if (d.t === 'text') {
        const t = d.link && S && d.link in S ? fmt27(S[d.link]) : d.text;
        el.innerHTML = `<div class="xtx" style="font-size:${d.sz}pt;color:#${d.color};${d.b ? 'font-weight:bold;' : ''}">${esc(t)}</div>`;
      }
    });
  });
  const css = [...sizes].map(s => { const [w, h] = s.split('x'); return `@page x${s}{size:${w}mm ${h}mm;margin:0}`; }).join('');
  return `<style>${T.css}${css}</style>` + host.innerHTML;
}
function fit27(root) { // 글꼴 차이로 칸을 넘치는 줄바꿈 셀은 글자를 조금 줄임
  root.querySelectorAll('.xc').forEach(el => {
    if (!el.textContent.trim() || getComputedStyle(el).whiteSpace !== 'pre-wrap') return;
    const kids = [el, ...el.querySelectorAll('[style*="font-size"]')], base = kids.map(k => parseFloat(getComputedStyle(k).fontSize));
    for (let f = 0.95; el.scrollHeight > el.clientHeight + 1 && f >= 0.7; f -= 0.05) kids.forEach((k, i) => k.style.fontSize = (base[i] * f).toFixed(2) + 'px');
  });
}
function pdfMount27(target, html) { // 측정 가능한 곳에 그린 뒤 넘침 보정
  const tmp = document.createElement('div'); tmp.style.cssText = 'position:fixed;left:-30000px;top:0;visibility:hidden';
  document.body.appendChild(tmp); tmp.innerHTML = html; fit27(tmp);
  target.innerHTML = ''; while (tmp.firstChild) target.appendChild(tmp.firstChild); tmp.remove();
}
async function pdfVals27(v) { return build27(v, { vals: true }); }

async function printPdf27(ev) {
  const v = ev.saved && !dirty27(ev) ? view27(ev) : Object.assign({ id: ev.id }, pick27(ev));
  const S = score27(v);
  if (!S.complete && !confirm(`아직 선택하지 않은 진단기준(미확인)이 ${NCRIT27 - S.answered}개 있어요. 등급이 '평가 미완료'로 출력돼요. 그대로 출력할까요?`)) return;
  let html; try { html = pdfPages27(await pdfVals27(v)); } catch (e) { alert('PDF를 만들지 못했어요: ' + (e.message || e)); return; }
  const area = $('#pdfArea'); pdfMount27(area, html);
  const t0 = document.title; const nm = String(v.gap.name || '업체명미입력').replace(/[\\/:*?"<>|\s]+/g, '');
  document.title = `27_이행수준평가_${nm}_${(v.date || today()).replace(/-/g, '')}`;
  const done = () => { document.title = t0; area.innerHTML = ''; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 60);
  toast("인쇄 창에서 대상을 'PDF로 저장'으로 고르면 PDF 파일이 만들어져요");
}
function sheetHtml(v) {
  const S = score27(v), g = v.gap, e = x => esc(x ?? '') || '&nbsp;';
  const row3 = (a, b, c, d, f, h) => `<tr><th>${a}</th><td>${e(b)}</td><th>${c}</th><td>${e(d)}</td><th>${f}</th><td>${e(h)}</td></tr>`;
  const att = side => [0, 1, 2].map(i => `<td>${e(v.att[side][i][0])}</td><td>${e(v.att[side][i][1])}</td>`);
  const pct = x => Math.floor(Math.round(x.sc / x.g.max * 100 * 1e6) / 1e6);
  const resB = r => r === '확인' ? '<span class="rb ok">확인</span>' : r === '미흡' ? '<span class="rb ng">미흡</span>' : '<span class="rb na">미확인</span>';
  return `<div class="sh">
    <h1 class="shTitle">파트너사 안전보건관리체계 이행수준 평가표</h1>
    <div class="shH">▣ 파트너사 일반현황</div><div class="shS">가. 본사</div>
    <table class="shT g6"><tbody>
      ${row3('회 사 명', g.name, '사업자등록번호', g.biz, '대 표 자', g.rep)}
      ${row3('소 재 지', g.addr, '안전보건인증 여부<br>(KOSHA-MS/ISO45001)', g.cert, '주요공정', g.trade)}
      ${row3('연간 매출액', g.rev, '사업장 개수<br>(전체)', g.sites, '재해 현황<br>(최근 1년)', g.accident)}
      ${row3('안전전담부서 대상', g.dept, '본사 안전직원<br>(전담 / 겸직)', g.staff, '직원 수<br>(본사 / 총)', g.emp)}
      ${row3('현 장 수', g.siteCnt, 'ESG 등급', g.esg, '안전담당자', g.safeMgr)}
    </tbody></table>
    <div class="shS">나. 현장</div>
    <table class="shT g6"><tbody>${row3('현 장 명', g.siteName, '공사금액', g.siteAmt, '공정율', g.progress)}${row3('소 재 지', g.siteAddr, '현장소장', g.siteBoss, '안전관리자', g.siteSafe)}</tbody></table>
    <div class="shH">▣ 평가개요</div>
    <table class="shT"><tbody>
      <tr><th style="width:16%">평 가 일</th><td colspan="6">${e(v.date)}</td></tr>
      <tr><th rowspan="4">참석인원</th><th>구분</th><th>직책</th><th>성명</th><th>구분</th><th>직책</th><th>성명</th></tr>
      ${[0, 1, 2].map(i => `<tr>${i === 0 ? '<td rowspan="3" class="c">롯데건설</td>' : ''}${att('l')[i]}${i === 0 ? '<td rowspan="3" class="c">파트너사</td>' : ''}${att('p')[i]}</tr>`).join('')}
    </tbody></table>
    <div class="shH">▣ 평가 결과</div>
    <div class="shRes"><table class="shT"><thead><tr><th>항 목</th><th>배 점</th><th>점 수</th><th>수 준</th></tr></thead><tbody>
      ${S.groups.map(x => `<tr><td>${x.g.no}. ${esc(x.g.name)}</td><td class="c">${x.g.max}</td><td class="c"><b>${f1(x.sc, 2)}</b></td><td class="c">${lv27(x.lv)}</td></tr>`).join('')}
      <tr class="tot"><th>합 계</th><th>100</th><th>${f1(S.total, 2)}</th><th>${esc(S.gradeTxt)}</th></tr></tbody></table>
      <div class="shRadar"><div class="sub c">항목별 달성률 (환산 10점)</div>${radar27(S)}</div></div>
    <table class="shT"><tbody><tr><th style="width:16%">종합의견 /<br>참고사항</th><td class="pre" style="height:70px">${e(v.opinion)}</td></tr></tbody></table>

    <div class="pb"></div><div class="shH">▣ 이행수준평가 종합의견 (항목별)</div>
    ${S.groups.map(x => `<div class="shG"><div class="shGh"><b>${x.g.no}. ${esc(x.g.name)}</b><span>${f1(x.sc, 2)} / ${x.g.max}점 · 달성률 ${pct(x)}% ${lv27(x.lv)}</span></div>
      <table class="shT"><thead><tr><th>세부항목</th><th style="width:7%">배점</th><th style="width:7%">점수</th><th style="width:8%">수준</th><th style="width:36%">평가 내용</th></tr></thead><tbody>
      ${x.g.subs.map(s => { const t = S.subs[s.code]; return `<tr><td>${s.code}. ${esc(s.name)}</td><td class="c">${s.max}</td><td class="c">${f1(t.sc, 2)}</td><td class="c">${t.ans ? lv27(t.lv) : '-'}</td><td class="pre">${esc(v.memo[s.code] || '')}</td></tr>`; }).join('')}
      </tbody></table></div>`).join('')}

    <div class="pb"></div><div class="shH">▣ 안전보건관리체계 체크리스트</div>
    ${SUB27.map(s => { const t = S.subs[s.code], res = v.res[s.code] || [];
      return `<div class="shC"><div class="shGh"><b>${s.code}. ${esc(s.name)} [${s.max}점]</b><span>확인 ${t.cnt}/${t.n} · ${f1(t.sc, 2)}점 ${t.ans ? lv27(t.lv) : ''}</span></div>
        <table class="shT"><tbody>${s.crit.map((c, i) => c.e ? `<tr><td class="pre">${esc(c.e)}</td><td class="pre doc" style="width:30%">${esc(c.doc)}</td><td class="c" style="width:9%">${resB(res[i])}</td></tr>` : '').join('')}
        ${v.memo[s.code] ? `<tr><td colspan="3" class="pre memo"><b>평가 내용</b> ${esc(v.memo[s.code])}</td></tr>` : ''}</tbody></table></div>`; }).join('')}
  </div>`;
}
function renderSheet() {
  migrate27();
  const list = saved27().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (a.gap.name || '').localeCompare(b.gap.name || '', 'ko'));
  if (!list.find(v => v.id === sheetId)) sheetId = list[0] ? list[0].id : null;
  $('#shSel').innerHTML = list.map(v => { const S = score27(v); return `<option value="${esc(v.id)}" ${v.id === sheetId ? 'selected' : ''}>${esc(v.gap.name || '(업체명 미입력)')} · ${esc(v.date || '')} · ${f1(S.total, 2)}점 ${S.gradeTxt}</option>`; }).join('') || '<option>저장된 평가가 없어요</option>';
  ['#shEdit', '#shXlsx', '#shPrint'].forEach(s => $(s).disabled = !sheetId);
  const ev = store.ev27.find(x => x.id === sheetId);
  $('#shNote').innerHTML = ev && dirty27(ev) ? '<span class="badge warn">저장 후 수정 중인 내용이 있어요 · 평가표는 마지막으로 저장한 결과예요</span>' : '';
  const v = list.find(x => x.id === sheetId);
  $('#shBody').innerHTML = !v ? `<div class="card mute" style="padding:24px">아직 저장된 '27 평가가 없어요. [평가하기]에서 평가 후 [저장하기]를 누르면 여기서 평가표로 보고 PDF·엑셀로 출력할 수 있어요.</div>`
    : $('#shFull').checked ? sheetHtml(v) : '<div class="xprev mute" style="padding:30px">평가표를 그리는 중…</div>';
  if (v && !$('#shFull').checked) { const id = v.id; pdfVals27(v).then(vals => { if (sheetId !== id || $('#shFull').checked) return; const box = document.createElement('div'); box.className = 'xprev'; pdfMount27(box, pdfPages27(vals)); $('#shBody').innerHTML = ''; $('#shBody').appendChild(box); }).catch(e => { $('#shBody').innerHTML = `<div class="card">미리보기를 만들지 못했어요: ${esc(e.message || e)}</div>`; }); }
}
function openSheet(id) { sheetId = id; showTab('pSheet'); }
function edit27(id) { const ev = store.ev27.find(x => x.id === id); if (!ev) return; showTab('p27'); open27(ev); }

function init() {
  store = loadStore(); updateInfo(); F.year = '27';
  $$('.topnav button').forEach(b => b.onclick = () => showTab(b.dataset.go));
  $('#railMenu').onclick = () => { document.body.classList.toggle('navoff'); $('#railMenu').classList.toggle('on', !document.body.classList.contains('navoff')); };
  setTimeout(() => updHead(curTab), 0);
  $$('.tab').forEach(t => t.onclick = () => showTab(t.dataset.tab));
  bindDrop($('#repZone'), $('#repInput'), addReports);
  bindDrop($('#mgmtZone'), $('#mgmtInput'), fs => importMgmt(fs[0]).catch(e => alert('불러오지 못했어요: ' + e.message)));
  bind27();
  $('#e27New').onclick = () => { const ev = new27(); store.ev27.push(ev); saveStore(); open27(ev); };
  $('#e27Imp').onclick = () => $('#e27ImpIn').click();
  $('#e27ImpIn').onchange = () => { const fs = [...$('#e27ImpIn').files]; $('#e27ImpIn').value = ''; if (!fs.length) return; if (fs.length === 1) import27(fs[0]).catch(e => alert('불러오지 못했어요: ' + e.message)); else import27Many(fs); };
  $('#e27Rows').onclick = e => { const b = e.target.closest('[data-act]'); if (!b) return; const id = b.closest('tr').dataset.id, ev = store.ev27.find(x => x.id === id); if (!ev) return;
    const a = b.dataset.act;
    if (a === 'open') open27(ev);
    else if (a === 'sheet') openSheet(ev.id);
    else if (a === 'xlsx') export27(ev);
    else if (a === 'pdf') printPdf27(ev);
    else if (a === 'dup') { const c = JSON.parse(JSON.stringify(ev)); c.id = new27().id; c.created = new Date().toLocaleString('ko-KR'); c.updated = null; c.saved = null; c.date = today(); store.ev27.push(c); saveStore(); render27(); toast('복사본을 만들었어요 (평가일은 오늘로)'); }
    else if (a === 'del') { if (!confirm(`'${ev.gap.name || '업체명 미입력'}' 평가를 삭제할까요?${ev.saved ? "\n('27 관리대장 기록과 평가표도 함께 지워져요)" : ''}`)) return; store.ev27 = store.ev27.filter(x => x !== ev); saveStore(); render27(); toast('삭제했어요'); } };
  window.addEventListener('beforeunload', flush27);
  $('#lYear').onchange = () => { $('#lTrade').value = ''; renderList(); };
  $('#shSel').onchange = () => { sheetId = $('#shSel').value; renderSheet(); };
  $('#shEdit').onclick = () => sheetId && edit27(sheetId);
  $('#shXlsx').onclick = () => { const ev = store.ev27.find(x => x.id === sheetId); if (ev && ev.saved) export27(view27(ev)); };
  $('#shPrint').onclick = () => { const ev = store.ev27.find(x => x.id === sheetId); if (ev && ev.saved) printPdf27(Object.assign({}, ev, { saved: ev.saved })); };
  $('#shFull').onchange = renderSheet;
  $('#inClear').onclick = () => { pending = []; renderInput(); };
  $('#inApply').onclick = applyReports;
  $('#newManual').onclick = $('#lNew').onclick = () => openDetail(null, null);
  ['#lQ', '#lTrade', '#lShow', '#lGrade'].forEach(s => $(s).addEventListener('input', renderList));
  $('#lHead').onclick = e => { const t27 = e.target.closest('th[data-k27]'); if (t27) { const k = t27.dataset.k27; l27Sort.d = l27Sort.k === k ? -l27Sort.d : (/^g\\d$|total|date|savedAt/.test(k) ? -1 : 1); l27Sort.k = k; renderList(); return; }
    const th = e.target.closest('th[data-k]'); if (!th) return; const k = th.dataset.k; lSort.d = lSort.k === k ? -lSort.d : (['total', 'rev', 'lrev', 'comp', 'ded', 'sites'].includes(k) || /^i\d/.test(k) ? -1 : 1); lSort.k = k; renderList(); };
  $('#lRows').onclick = e => { const st = e.target.closest('[data-start27]'); if (st) { start27(st.dataset.start27); return; } const tr = e.target.closest('tr'); if (!tr) return;
    if (tr.dataset.q27) { const b = e.target.closest('[data-a27]'), a = b ? b.dataset.a27 : 'sheet', id = tr.dataset.q27;
      if (a === 'edit') edit27(id); else if (a === 'xlsx') { const ev = store.ev27.find(x => x.id === id); if (ev && ev.saved) export27(view27(ev)); } else if (a === 'pdf') { const ev = store.ev27.find(x => x.id === id); if (ev && ev.saved) printPdf27(ev); } else openSheet(id); return; }
    if (tr.dataset.id) openDetail(tr.dataset.id); else if (tr.dataset.key) openDetail(null, tr.dataset.key); };
  $('#sPrev').onclick = () => { const [y, m] = schMonth.split('-').map(Number), d = new Date(y, m - 2, 1); schMonth = ymd(d).slice(0, 7); renderSched(); };
  $('#sNext').onclick = () => { const [y, m] = schMonth.split('-').map(Number), d = new Date(y, m, 1); schMonth = ymd(d).slice(0, 7); renderSched(); };
  $('#sToday').onclick = () => { schMonth = today().slice(0, 7); renderSched(); };
  $('#sQ').oninput = renderSched; $('#sTrade').onchange = renderSched; $('#sReg').onchange = renderSched;
  $('#sExpM').onclick = () => schExport(false); $('#sExpA').onclick = () => schExport(true);
  $('#sList').onclick = e => { const u = e.target.closest('.ui'); if (!u) return; const b = u.dataset.biz; schSel.has(b) ? schSel.delete(b) : schSel.add(b); renderSched(); };
  $('#sCal').onclick = e => { const it = e.target.closest('.ci'); if (it) { schOpen(it.dataset.sid); return; } const cd = e.target.closest('.cd'); if (!cd) return;
    if (!schSel.size) { if (!cd.classList.contains('k-off')) toast('오른쪽 목록에서 업체를 먼저 골라 주세요'); return; } schAdd(cd.dataset.d, [...schSel]); };
  document.addEventListener('dragstart', e => { const it = e.target.closest && e.target.closest('#sCal .ci, #sList .ui'); if (!it) return;
    e.dataTransfer.setData('text/plain', it.dataset.sid ? 'S:' + it.dataset.sid : 'B:' + it.dataset.biz); e.dataTransfer.effectAllowed = 'move'; });
  $('#sCal').addEventListener('dragover', e => { const cd = e.target.closest('.cd'); if (!cd || cd.classList.contains('k-off')) return; e.preventDefault(); $('#sCal').querySelectorAll('.drop').forEach(x => x !== cd && x.classList.remove('drop')); cd.classList.add('drop'); });
  $('#sCal').addEventListener('dragleave', e => { const cd = e.target.closest('.cd'); if (cd && !cd.contains(e.relatedTarget)) cd.classList.remove('drop'); });
  $('#sCal').addEventListener('drop', e => { const cd = e.target.closest('.cd'); if (!cd) return; e.preventDefault(); cd.classList.remove('drop'); const v = e.dataTransfer.getData('text/plain');
    if (v.startsWith('S:')) schMove(v.slice(2), cd.dataset.d); else if (v.startsWith('B:')) { const b = v.slice(2); schAdd(cd.dataset.d, schSel.has(b) ? [...schSel] : [b]); } });
  $('#hWeek').onclick = e => { const it = e.target.closest('.ci'); if (it) { showTab('pSched'); schOpen(it.dataset.sid); } };
  $('#cQ').oninput = renderCont; $('#cTrade').onchange = renderCont; $('#cShow').onchange = renderCont;
  $('#cRows').onchange = e => { const el = e.target.closest('input.ci'); if (!el) return; let v = el.value.trim(); if (el.dataset.f === 'tel') v = telFmt(v); el.value = v;
    if (el.dataset.f === 'email') el.classList.toggle('bad', !emailOk(v)); setCont(el.dataset.b, el.dataset.f, v); saveStore();
    const tr = el.closest('tr'); tr.classList.toggle('fill', [...tr.querySelectorAll('input.ci')].every(i => i.value.trim())); $('#stMsg').textContent = '연락처를 저장했어요'; };
  $('#cRows').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input.ci')) { const ins = [...$('#cRows').querySelectorAll(`input[data-f="${e.target.dataset.f}"]`)], i = ins.indexOf(e.target); e.target.blur(); if (ins[i + 1]) ins[i + 1].focus(); } };
  $('#cExp').onclick = async () => { download(await buildXlsx([contSheet()]), `27년_파트너사_연락처_${stamp()}.xlsx`); toast('연락처 엑셀을 저장했어요'); };
  $('#cImp').onclick = () => $('#cFile').click();
  $('#cFile').onchange = async () => { const f = $('#cFile').files[0]; $('#cFile').value = ''; if (!f) return; try { await importCont(f); } catch (e) { alert('불러오지 못했어요: ' + e.message); } };
  $('#lExport').onclick = () => ($('#lYear').value === '27' ? exportLedger27() : exportMgmt()).catch(e => alert(e.message));
  $('#dExport').onclick = () => exportMgmt().catch(e => alert(e.message));
  $('#tTable').onclick = e => { const tr = e.target.closest('tr[data-trade]'); if (!tr) return; $('#lShow').value = F.basis === 'all' ? 'all' : 'final'; showTab('pList'); $('#lTrade').value = tr.dataset.trade; renderList(); };
  $('#tCmp').onchange = renderTrade;
  $('#tExport').onclick = () => tableExport('공종별현황', { name: '공종별 현황', rows: [['공종', '계획', '평가', '1등급', '2등급', '3등급', '4등급', '5등급', '6등급', '7등급', '평균점수', '평균등급', '4등급 이하'], ...tradeTableRows.map(x => [x.t, x.plan, x.n, ...x.cnt, r1(x.avgS), r2(x.avgG), x.low4])], widths: [16, 7, 7, 7, 7, 7, 7, 7, 7, 7, 9, 9, 9] });
  ['#rX', '#rY', '#rLog', '#rBk'].forEach(s => $(s).addEventListener('change', renderRev));
  $('#rExport').onclick = () => { const s = [gtSheet('구간별', revTables.bucket.title, revTables.bucket.list, '매출액 구간'), gtSheet('전담인력별', '전담인력별', revTables.ded.list, '전담인력'), gtSheet('인증별', '인증별', revTables.cert.list, '인증')];
    const { B, trades, cells } = revTables.cross; s.push({ name: '구간x공종', rows: [['구간', ...trades], ...B.map((b, i) => [b.lb, ...cells[i].map(c => c.n ? `${f1(c.v)} (${c.n})` : '')])], widths: [16, ...trades.map(() => 11)] });
    buildXlsx(s).then(b => download(b, `매출액대비분석_${stamp()}.xlsx`)); };
  ['#pvR', '#pvC', '#pvV', '#pvMin', '#pvMax'].forEach(s => $(s).addEventListener('change', renderPivot));
  $('#pvTable').onclick = e => { const tr = e.target.closest('tr[data-pv]'); if (tr) renderPvList(tr.dataset.pv); };
  $('#pvList').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) openRow(tr.dataset.id); };
  $('#sGrid').onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) openRow(tr.dataset.id); };
  $('#pvExport').onclick = () => { if (!pvLast) return; const { R, C, V, cKeys, grid, rows, totAll } = pvLast; const rr = x => x == null ? '' : Math.round(x * 100) / 100;
    buildXlsx([{ name: '맞춤분석', title: `맞춤 분석 — ${R.lb}${C ? ' × ' + C.lb : ''} · ${V.lb}`, subtitle: `기준: ${{ final: '최종(반영)', first: '1차', all: '모든 평가' }[F.basis]} · 공종: ${F.trades.size ? [...F.trades].join(', ') : '전체'}`, widths: [22, ...cKeys.map(() => 12), 12, 10],
      rows: [[R.lb, ...cKeys, C ? '전체' : V.lb, '업체(건)'], ...grid.map(g => [g.rv, ...g.cells.map(c => rr(c.v)), rr(g.tot), g.n]), ['전체', ...cKeys.map(cv => { const x = rows.filter(r => C.f(r) === cv); return x.length ? rr(V.f(x)) : ''; }), rr(totAll), rows.length]] },
      { name: '업체목록', autoFilter: true, widths: [24, 14, 11, 6, 8, 6, 10, 10, 6, 18], rows: [['파트너사명', '공종', '평가일', '차수', '점수', '등급', '연매출(억)', '당사매출(억)', '전담', '인증'], ...rows.map(r => [r.name, r.trade, r.date, r.round + '차', r.total, r.grade, nv(r.rev), nv(r.lrev), nv(r.ded), r.cert])] }]).then(b => download(b, `맞춤분석_${stamp()}.xlsx`)); };
  ['#sItem', '#sQ'].forEach(s => $(s).addEventListener('input', renderSub)); $('#sLvBox').addEventListener('change', renderSub);
  $('#sExport').onclick = () => { if (F.year === '27') { const rs = fRows(); if (!rs.length) { toast("저장된 '27 평가가 없어요"); return; } buildXlsx(sub27Sheets(rs)).then(b => download(b, `27_세부항목_평가내용_${stamp()}.xlsx`)); return; }
    const sh = analysisSheets().filter(s => ['세부항목', '진단내용'].includes(s.name)); if (!sh.length) { toast('평가표로 넣은 평가가 아직 없어요'); return; }
    sh.unshift({ name: '취약도', title: '세부항목 취약도', widths: [8, 36, 6, 6, 6, 6, 10], rows: [['코드', '세부항목', '하', '중', '상', 'N/A', '하+중(%)'], ...subStats.map(s => [s.code, s.nm, s['하'], s['중'], s['상'], s['N/A'], s.weak == null ? '' : Math.round(s.weak * 100)])] });
    buildXlsx(sh).then(b => download(b, `세부항목_진단내용_${stamp()}.xlsx`)); };
  $('#bkOut').onclick = () => download(new Blob([JSON.stringify({ app: 'implEval26', ...store, ui27: undefined }, null, 1)], { type: 'application/json' }), `이행수준평가_백업_${stamp()}.json`);
  const askMe = () => { const w = prompt('보내는 사람(평가자) 이름을 적어 주세요. 취합할 때 누구 것인지 표시돼요.', store.me || ''); if (w === null) return false; store.me = w.trim(); saveStore(); return true; };
  $('#bk27Out').onclick = () => { if (!askMe()) return; const o = bk27Pack(); if (!o.ev27.length && !o.sched.length) { alert('보낼 \'27 평가·일정이 없어요'); return; }
    download(new Blob([JSON.stringify(o)], { type: 'application/json' }), `27_평가결과_${(o.by || '평가자').replace(/[^0-9A-Za-z가-힣 _-]/g, '')}_${stamp()}.json`); toast(`'27 평가 ${o.ev27.length}건을 파일로 저장했어요`); };
  $('#bk27Copy').onclick = async () => { if (!askMe()) return; const o = bk27Pack(); if (!o.ev27.length && !o.sched.length) { alert('보낼 \'27 평가·일정이 없어요'); return; }
    const t = 'IMPL27:' + JSON.stringify(o);
    try { await navigator.clipboard.writeText(t); toast(`'27 평가 ${o.ev27.length}건을 복사했어요 · 메일·메신저에 붙여넣어 보내세요`); }
    catch (e) { bkTextBox('아래 내용을 모두 선택(Ctrl+A)해서 복사(Ctrl+C)하세요', t, true); } };
  $('#bkPaste').onclick = () => bkTextBox('받은 내용을 아래 칸에 붙여넣고(Ctrl+V) [합치기]를 누르세요. 여러 사람 것을 이어서 붙여넣어도 돼요.', '', false);
  $('#bkIn').onclick = () => $('#bkInput').click();
  $('#bkInput').onchange = async () => { const fs = [...$('#bkInput').files]; $('#bkInput').value = ''; if (!fs.length) return;
    const res = [], bad = [];
    for (const f of fs) { try { res.push(bkMerge(bkParse(await f.text()), f.name)); } catch (e) { bad.push(`${f.name}: ${e.message}`); } }
    bkReport(res, bad); };
  $('#setSave').onclick = () => { const g = parseList($('#setGrade').value), rg = parseList($('#setReg').value), rv = parseList($('#setRev').value).sort((a, b) => a - b), lr = parseList($('#setLrev').value).sort((a, b) => a - b);
    if (g.length < 2 || rg.length < 2 || rv.length < 1 || lr.length < 1) { alert('기준 값을 확인해 주세요'); return; }
    store.set = { grade: g.sort((a, b) => b - a), reg: rg.sort((a, b) => b - a), rev: rv, lrev: lr, w: [num($('#setW1').value) ?? .3, num($('#setW2').value) ?? .3, num($('#setW3').value) ?? .4] }; saveStore(); rerender(); toast('설정을 저장했어요'); };
  // 툴팁
  const tip = $('#tip');
  document.addEventListener('mousemove', e => { const el = e.target.closest('[data-tip]'); if (!el) { tip.style.display = 'none'; return; } tip.textContent = el.dataset.tip; tip.style.display = 'block';
    const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.min(window.innerWidth - w - 8, e.clientX + 14) + 'px'; tip.style.top = (e.clientY + h + 20 > window.innerHeight ? e.clientY - h - 10 : e.clientY + 16) + 'px'; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#modal').hidden = true; });
  renderFbar(); renderInput(); render27(); renderHome();
  document.addEventListener('click', e => { const g = e.target.closest('[data-go2]'); if (g) showTab(g.dataset.go2);
    const tr = e.target.closest('#hTrade tr[data-trade]'); if (tr) { showTab('pList'); $('#lYear').value = '27'; renderList(); $('#lShow').value = 'none'; renderList(); $('#lTrade').value = ''; renderNone27('', tr.dataset.trade); }
    const rc = e.target.closest('#hRecent tr[data-id]'); if (rc) openSheet(rc.dataset.id); });
  $('#hExport').onclick = () => { if (!homeRows.length) return; buildXlsx([{ name: '공종별 진행', title: "'27 공종별 진행 현황", widths: [18, 8, 8, 8, 9, 10, 10, 9, 8, 8, 8, 8, 8], rows: [['공종', '대상', '실시', '남음', '실시율(%)', '평균점수', '평균등급', '4등급 이하', '1등급', '2등급', '3등급', '4등급', '5등급 이하'], ...homeRows.map(x => [x.t, x.plan, x.done, x.plan - x.done, x.plan ? Math.round(x.done / x.plan * 100) : '', x.avgS == null ? '' : Math.round(x.avgS * 10) / 10, x.avgG == null ? '' : Math.round(x.avgG * 100) / 100, x.low4, x.cnt[0], x.cnt[1], x.cnt[2], x.cnt[3], x.cnt[4] + x.cnt[5] + x.cnt[6]])] }]).then(b => download(b, `27_공종별진행현황_${stamp()}.xlsx`)); };
}
/* ---------- '27 분석 연동 ---------- */
const TGT27 = JSON.parse(document.getElementById('tgt27').textContent);
const ITEMS27 = C27.groups.map(g => ({ s: g.name, max: g.max, n: `${g.no}.${g.name}` }));
const IT = () => F.year === '27' ? ITEMS27 : ITEMS;
const YLB = () => F.year === '27' ? "'27" : "'26";
function planList() { return F.year === '27' ? TGT27.map(t => ({ key: t.biz, biz: t.biz, name: t.name, trade: t.trade, cat: t.cat })) : Object.values(store.companies); }
function compList27() {
  const seen = new Set(TGT27.map(t => t.biz));
  return [...TGT27.map(t => ({ key: t.biz, biz: t.biz, name: t.name, trade: t.trade, cat: t.cat })),
    ...Object.values(store.companies).filter(c => !seen.has(digits(c.biz))).map(c => ({ key: c.key, biz: c.biz, name: c.name, trade: c.trade, cat: '대상 외' }))]
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
function prevGradeOf(biz) {
  const d = digits(biz); if (!d) return null;
  const list = evalsByKey()[d]; if (list) { const g = deriveRow(finalEval(list)).grade; if (g != null) return g; }
  const t = TGT27.find(x => x.biz === d); return t && t.lastG ? num(t.lastG) : null;
}
function derive27(v, round, final) {
  const S = score27(v), g = v.gap || {}, d = digits(g.biz), key = d || 'n:' + norm(g.name);
  const c = store.companies[d] || {}, t = TGT27.find(x => x.biz === d);
  const plist = d ? evalsByKey()[d] : null, prev = plist ? deriveRow(finalEval(plist)) : null;
  const rv = parseRev(g.rev), st = parseStaff(g.staff);
  const rev = rv.rev ?? (prev ? prev.rev : null), lrev = rv.lrev ?? (prev ? prev.lrev : null);
  const ded = st.ded ?? (prev ? prev.ded : null), dual = st.dual ?? (prev ? prev.dual : null);
  const esg = num(g.esg) ?? c.esg ?? null, regAvg = avg([c.reg25, c.reg26]), regG = regGradeOf(regAvg), [w1, w2, w3] = store.set.w;
  const comp = esg != null && regG != null ? Math.round((esg * w1 + regG * w2 + S.grade * w3) * 10) / 10 : null;
  const subs = Object.fromEntries(SUB27.map(s => [s.code, { lv: S.subs[s.code].lv || null, memo: (v.memo || {})[s.code] || '', ng: S.subs[s.code].ng, ans: S.subs[s.code].ans }]));
  return { e: v, v, S, c, id: v.id, key, name: g.name || '(업체명 미입력)', biz: g.biz, trade: normTrade(g.trade) || normTrade(c.trade) || (t ? normTrade(t.trade) : '미지정'),
    round, date: v.date, final, total: S.total, grade: S.grade, complete: S.complete, items: S.groups.map(x => x.sc), cert: certCat(g.cert || (prev ? prev.certRaw : '')), certRaw: g.cert,
    rev, lrev, lshare: rev && lrev != null ? lrev / rev * 100 : null, ded, dual, dept: g.dept || null, sites: num(g.sites) ?? (prev ? prev.sites : null),
    esg, reg25: c.reg25, reg26: c.reg26, regAvg, regG, comp, compG: comp == null ? null : Math.round(comp),
    prevG: prev ? prev.grade : (t && t.lastG ? num(t.lastG) : null), prev25g: c.prev25g, subs, month: v.date ? +v.date.slice(5, 7) : null, cat: t ? t.cat : '대상 외', y27: true };
}
function groups27() {
  const by = {}; saved27().forEach(v => { const k = digits(v.gap.biz) || 'n:' + norm(v.gap.name); (by[k] = by[k] || []).push(v); });
  return Object.values(by).map(list => { list.sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.savedAt || '').localeCompare(b.savedAt || '')); return list.map((v, i) => derive27(v, i + 1, i === list.length - 1)); });
}
function rows27all() { const out = []; for (const rs of groups27()) { if (F.basis === 'all') out.push(...rs); else if (F.basis === 'first') out.push(rs[0]); else out.push(rs[rs.length - 1]); } return out; }
function reGroups() {
  if (F.year === '27') return groups27().filter(rs => rs.length > 1).map(rs => ({ a: rs[0], b: rs[rs.length - 1], n: rs.length }));
  const by = evalsByKey(), re = [];
  for (const list of Object.values(by)) if (list.length > 1) re.push({ a: deriveRow(list[0]), b: deriveRow(finalEval(list)), n: list.length });
  return re;
}
function updHead(id) {
  const tb = document.querySelector(`.tab[data-tab='${id}']`); if (!tb) return; const d = tb.closest('details');
  const g = d ? d.querySelector('summary').textContent.trim() : '';
  $('#crumb').textContent = `이행수준평가 > ${g} >`; $('#ptitle').textContent = tb.firstChild.textContent.trim();
  $$('.topnav button').forEach(b => b.classList.toggle('on', d && b.dataset.grp === d.id));
}
let homeRows = [];
function renderHome() {
  renderWeekHome();
  const keep = F.year; F.year = '27';
  const fin = groups27().map(rs => rs[rs.length - 1]);           // 업체별 최종
  const all = saved27();
  const inT = fin.filter(r => TGT27.some(t => t.biz === digits(r.biz)));
  const done = new Set(inT.map(r => digits(r.biz)));
  const N = TGT27.length, D = done.size, S = tradeStats(fin);
  const oldT = TGT27.filter(t => t.cat !== '신규업체'), newT = TGT27.filter(t => t.cat === '신규업체');
  const oldD = oldT.filter(t => done.has(t.biz)).length, newD = newT.filter(t => done.has(t.biz)).length;
  const incomplete = fin.filter(r => !r.complete).length, drafts = (store.ev27 || []).filter(e => !e.saved || dirty27(e)).length;
  const tile = (t, v, sub, cls = '') => `<div class="tile ${cls}"><div class="tt">${t}</div><div class="tv">${v}</div><div class="ts">${sub}</div></div>`;
  $('#hKpi').innerHTML = [
    tile('평가 대상', `${N}<small>곳</small>`, `기존 ${oldT.length} · 신규 ${newT.length}`),
    tile('평가 실시', `${D}<small>곳</small>`, `저장 ${all.length}건 (재평가 포함)`),
    tile('실시율', `${f1(pct(D, N), 1)}<small>%</small>`, `남은 업체 ${N - D}곳`, 'acc'),
    tile('평균 점수 · 등급', fin.length ? `${f1(S.avgS, 1)}<small>점</small> · ${f1(S.avgG, 1)}<small>등급</small>` : '-', fin.length ? `1~2등급 ${S.cnt[0] + S.cnt[1]}곳 · 4등급 이하 ${S.low4}곳` : '아직 저장된 평가가 없어요')].join('');
  $('#hAsOf').textContent = `기준 ${new Date().toLocaleDateString('ko-KR')}`;
  const bar = (lb, d, n, col) => `<div class="hprog"><div class="hpl"><b>${lb}</b><span>${d} / ${n}곳 · <b>${f1(pct(d, n), 0)}%</b></span></div><div class="hpt"><i style="width:${n ? d / n * 100 : 0}%;background:${col}"></i></div></div>`;
  $('#hProg').innerHTML = bar('전체', D, N, '#c8102e') + bar("기존 평가사 ('25·'26 평가 이력)", oldD, oldT.length, '#3b3d40') + bar('신규 업체', newD, newT.length, '#2a78d6') +
    `<div class="hnote">${incomplete ? `<span class="badge warn">평가 미완료 ${incomplete}건</span> 미확인 진단기준이 남은 평가가 있어요. ` : ''}${drafts ? `<span class="badge gray">작성 중 ${drafts}건</span> 저장하지 않았거나 저장 후 수정 중인 평가가 있어요.` : ''}${!incomplete && !drafts ? '<span class="sub">미완료·작성 중인 평가가 없어요.</span>' : ''}</div>`;
  // 등급 분포
  const ups = fin.filter(r => r.prevG != null);
  const up = ups.filter(r => r.grade < r.prevG).length, same = ups.filter(r => r.grade === r.prevG).length, dn = ups.filter(r => r.grade > r.prevG).length;
  $('#hGrade').innerHTML = fin.length ? `${gradeStack(S.cnt, S.n)}<div class="legend" style="margin-top:8px">${S.cnt.map((c, i) => `<span><i style="background:var(--g${i + 1})"></i>${i + 1}등급 <b>${c}</b>곳</span>`).join('')}</div>
    <table style="margin-top:8px"><thead><tr><th>'26 대비 등급 변화 (기존 평가사 ${ups.length}곳)</th><th>상승</th><th>유지</th><th>하락</th></tr></thead><tbody><tr><td class="sub">'26 최종 등급(없으면 '27 대상 리스트 최근 등급)과 비교</td><td class="c strong" style="color:#2f5f9e">${up}곳</td><td class="c strong">${same}곳</td><td class="c strong" style="color:var(--red)">${dn}곳</td></tr></tbody></table>`
    : '<div class="mute" style="padding:14px">아직 저장된 평가가 없어요.</div>';
  // 공종별
  const tl = uniq([...TRADES, ...TGT27.map(t => normTrade(t.trade)), ...fin.map(r => r.trade)]).filter(t => TGT27.some(x => normTrade(x.trade) === t) || fin.some(r => r.trade === t));
  homeRows = tl.map(t => { const tg = TGT27.filter(x => normTrade(x.trade) === t), rr = fin.filter(r => r.trade === t); const st = tradeStats(rr);
    return { t, plan: tg.length, done: tg.filter(x => done.has(x.biz)).length, extra: rr.filter(r => !tg.some(x => x.biz === digits(r.biz))).length, ...st }; });
  const tot = { t: '합계', plan: N, done: D, extra: fin.length - inT.length, ...S };
  const line = (x, cls = '') => `<tr class="${cls} ${cls ? '' : 'click'}" ${cls ? '' : `data-trade="${esc(x.t)}"`}><td>${esc(x.t)}</td><td class="n">${x.plan}</td><td class="n strong">${x.done}${x.extra ? `<span class="sub" data-tip="대상 리스트 밖 업체"> +${x.extra}</span>` : ''}</td><td class="n" style="color:${x.plan - x.done ? 'var(--red)' : 'inherit'}">${x.plan - x.done}</td>
    <td><div class="hpt sm"><i style="width:${x.plan ? x.done / x.plan * 100 : 0}%"></i></div></td><td class="n">${x.plan ? f1(pct(x.done, x.plan), 0) + '%' : '-'}</td><td class="n strong">${f1(x.avgS, 1)}</td><td class="c">${x.avgG == null ? '-' : f1(x.avgG, 1)}</td><td class="n">${x.n ? x.low4 : '-'}</td><td style="min-width:150px">${x.n ? gradeStack(x.cnt, x.n) : ''}</td></tr>`;
  $('#hTrade').innerHTML = `<thead><tr><th>공종</th><th>대상</th><th>실시</th><th>남음</th><th style="min-width:140px">진행</th><th>실시율</th><th>평균점수</th><th>평균등급</th><th>4등급↓</th><th>등급 분포</th></tr></thead><tbody>${homeRows.map(x => line(x)).join('')}${line(tot, 'tot')}</tbody>`;
  // 월별
  const months = [2, 3, 4, 5, 6, 7, 8, 9, 10]; const byM = {}; all.forEach(v => { const m = v.date ? +v.date.slice(5, 7) : null; if (v.date && v.date.startsWith('2027')) byM[m] = (byM[m] || 0) + 1; });
  const mx = Math.max(33, ...months.map(m => byM[m] || 0)); let cum = 0;
  $('#hMonth').innerHTML = `<div class="hmon">${months.map((m, i) => { cum += byM[m] || 0; const plan = Math.min(N, 33 * (i + 1));
    return `<div class="hm" data-tip="${m}월 실시 ${byM[m] || 0}건 · 누적 ${cum}건 / 계획 누적 ${plan}건"><div class="hmb"><i style="height:${(byM[m] || 0) / mx * 100}%"></i><span class="pl" style="bottom:100%"></span></div><b>${byM[m] || 0}</b><span>${m}월</span><small>누적 ${cum}/${plan}</small></div>`; }).join('')}</div>`;
  // 항목별
  $('#hItems').innerHTML = fin.length ? hbars(ITEMS27.map((it, i) => ({ label: it.n, sub: `${it.max}점 만점 · 평균 ${f1(S.items[i], 1)}점`, value: S.items[i] == null ? null : S.items[i] / it.max * 10 })), { max: 10 }) : '<div class="mute">자료가 없어요.</div>';
  // 취약 세부항목
  const LVs = ['탁월', '우수', '양호', '보통', '미흡'];
  const wk = SUB27.map(s => { let ev = 0, w = 0, ng = 0, an = 0; fin.forEach(r => { const x = r.subs[s.code]; if (x && x.lv) { ev++; if (x.lv === '보통' || x.lv === '미흡') w++; } if (x) { ng += x.ng || 0; an += x.ans || 0; } }); return { s, ev, w, r: ev ? w / ev : null, ngr: an ? ng / an : 0 }; })
    .filter(x => x.ev).sort((a, b) => b.ngr - a.ngr || b.r - a.r).slice(0, 5);
  $('#hWeak').innerHTML = wk.length ? `<table><thead><tr><th>세부항목</th><th>진단기준 미흡률</th><th>보통·미흡 업체</th></tr></thead><tbody>${wk.map(x => `<tr><td>${x.s.code}. ${esc(x.s.name)}</td><td class="n strong" style="color:var(--red)">${f1(x.ngr * 100, 0)}%</td><td class="n">${x.w}곳 / ${x.ev}곳</td></tr>`).join('')}</tbody></table>
    <div class="sub" style="margin-top:6px">더 보기: [분석 > 세부항목 · 평가내용]</div>` : '<div class="mute">자료가 없어요.</div>';
  // 최근 평가
  const rec = all.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.savedAt || '').localeCompare(a.savedAt || '')).slice(0, 8);
  $('#hRecent').innerHTML = `<thead><tr><th>평가일</th><th>파트너사</th><th>공종</th><th>점수</th><th>등급</th></tr></thead><tbody>${rec.map(v => { const S2 = score27(v); return `<tr class="click" data-id="${esc(v.id)}"><td class="c">${esc(v.date || '')}</td><td>${esc(v.gap.name || '')}</td><td>${esc(normTrade(v.gap.trade))}</td><td class="n strong">${f1(S2.total, 1)}</td><td class="c">${grTag27(S2)}</td></tr>`; }).join('') || '<tr><td colspan="5" class="mute" style="padding:14px">아직 저장된 평가가 없어요. [평가하기]에서 시작하세요.</td></tr>'}</tbody>`;
  F.year = keep;
}
function openRow(id) { if (String(id).startsWith('q')) openSheet(id); else openDetail(id); }
const LV5 = ['탁월', '우수', '양호', '보통', '미흡'], LVC = { '탁월': '#1c5cab', '우수': '#3987e5', '양호': '#a9b4bf', '보통': '#eda100', '미흡': '#a52a2a' };
function renderSub27() {
  const rows = fRows();
  $('#sNote').innerHTML = rows.length ? `'27 평가표 세부항목(24개)의 수준(탁월~미흡)과 진단기준 미흡 비율, 평가 내용을 모아 보여줘요. 지금 ${rows.length}건 (위 필터 적용).`
    : `아직 저장된 '27 평가가 없어요. [평가하기]에서 평가 후 [저장하기]를 누르거나, [평가표 넣기]로 작성된 '27 평가표를 취합하면 여기에 모여요.`;
  $('#sLegend').innerHTML = LV5.map(l => `<span><i style="background:${LVC[l]}"></i>${l}</span>`).join('') + '<span>보통+미흡 비율이 높은 순 · 오른쪽 = 진단기준 미흡 비율</span>';
  if ($('#sLvBox').dataset.y !== '27') { $('#sLvBox').dataset.y = '27'; $('#sLvBox').innerHTML = LV5.map(v => `<label class="ck"><input type="checkbox" class="sLv" value="${v}" ${['보통', '미흡'].includes(v) ? 'checked' : ''}>${v}</label>`).join(''); }
  const st = SUB27.map(s => { const c = Object.fromEntries(LV5.map(l => [l, 0])); let ng = 0, an = 0;
    rows.forEach(r => { const x = r.subs[s.code]; if (x && x.lv) c[x.lv]++; if (x) { ng += x.ng || 0; an += x.ans || 0; } });
    const ev = LV5.reduce((a, l) => a + c[l], 0); return { code: s.code, nm: s.name, ...c, ev, weak: ev ? (c['보통'] + c['미흡']) / ev : null, ngr: an ? ng / an : null }; });
  const shown = st.filter(x => x.ev).sort((a, b) => b.weak - a.weak || b['미흡'] - a['미흡']);
  $('#sWeak').innerHTML = shown.length ? `<div class="hb">${shown.map(x => `<div class="stkr" style="grid-template-columns:300px 1fr 210px" data-tip="${esc(`${x.code} ${x.nm}\n${LV5.map(l => `${l} ${x[l]}`).join(' · ')}\n진단기준 미흡 ${f1(x.ngr * 100, 0)}%`)}"><span>${x.code} ${esc(x.nm)}</span>
    <div class="stk">${['미흡', '보통', '양호', '우수', '탁월'].map(l => x[l] ? `<span style="width:${x[l] / x.ev * 100}%;background:${LVC[l]}"></span>` : '').join('')}</div>
    <span class="sub" style="text-align:right">보통+미흡 ${f1(x.weak * 100, 0)}% · 기준미흡 ${f1(x.ngr * 100, 0)}%</span></div>`).join('')}</div>` : '<div class="mute">자료가 없어요.</div>';
  const ab = { '탁월': '탁', '우수': '우', '양호': '양', '보통': '보', '미흡': '미' };
  $('#sGrid').innerHTML = `<thead><tr><th>파트너사명</th><th>공종</th><th class="n">점수</th>${SUB27.map(s => `<th class="c" data-tip="${esc(s.code + ' ' + s.name)}">${s.code}</th>`).join('')}</tr></thead><tbody>` +
    rows.map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.name)} <span class="sub">${esc(r.date || '')}</span></td><td>${esc(r.trade)}</td><td class="n strong">${f1(r.total, 1)}</td>${SUB27.map(s => { const x = r.subs[s.code] || {}; const lv = x.lv;
      return `<td class="lvc ${x.memo ? 'memo' : ''}" data-tip="${esc(`${s.code} ${s.name}\n수준: ${lv || '미확인'}${x.memo ? '\n' + x.memo : ''}`)}">${lv ? `<span class="l5 l5-${lv}" style="padding:0 4px">${ab[lv]}</span>` : '<span class="mute">-</span>'}</td>`; }).join('')}</tr>`).join('') + '</tbody>';
  const is = $('#sItem'), iv = is.value; is.innerHTML = `<option value="">세부항목 전체</option>` + SUB27.map(s => `<option value="${s.code}" ${s.code === iv ? 'selected' : ''}>${s.code} ${esc(s.name)}</option>`).join('');
  const q = $('#sQ').value.trim(), lvs = $$('.sLv').filter(x => x.checked).map(x => x.value);
  const memos = []; rows.forEach(r => SUB27.forEach(s => { const x = r.subs[s.code]; if (!x || !x.memo) return; if (iv && s.code !== iv) return; if (lvs.length && !lvs.includes(x.lv)) return; if (q && !x.memo.includes(q) && !r.name.includes(q)) return; memos.push({ r, s, x }); }));
  const hlq = t => q ? esc(t).split(esc(q)).join(`<mark>${esc(q)}</mark>`) : esc(t);
  $('#sMemo').innerHTML = `<thead><tr><th>파트너사명</th><th>공종</th><th>세부항목</th><th class="c">수준</th><th>평가 내용</th></tr></thead><tbody>` + memos.map(m => `<tr><td style="white-space:nowrap">${esc(m.r.name)}</td><td style="white-space:nowrap">${esc(m.r.trade)}</td><td style="min-width:180px">${m.s.code} ${esc(m.s.name)}</td><td class="c">${lv27(m.x.lv)}</td><td style="white-space:pre-line;font-size:12.5px">${hlq(m.x.memo)}</td></tr>`).join('') + '</tbody>';
  $('#sCnt').textContent = `${memos.length}건`;
  subStats = st;
}
function sub27Sheets(rows) {
  const st = SUB27.map(s => { const c = Object.fromEntries(LV5.map(l => [l, 0])); let ng = 0, an = 0; rows.forEach(r => { const x = r.subs[s.code]; if (x && x.lv) c[x.lv]++; if (x) { ng += x.ng || 0; an += x.ans || 0; } }); const ev = LV5.reduce((a, l) => a + c[l], 0); return [s.code, s.name, ...LV5.map(l => c[l]), ev ? Math.round((c['보통'] + c['미흡']) / ev * 100) : '', an ? Math.round(ng / an * 100) : '']; });
  return [{ name: '세부항목 취약도', title: "'27 세부항목 취약도", widths: [7, 44, 6, 6, 6, 6, 6, 11, 12], rows: [['코드', '세부항목', ...LV5, '보통+미흡(%)', '기준 미흡(%)'], ...st] },
    { name: '세부항목 수준', title: "'27 업체별 세부항목 수준", freezeCol: 3, widths: [24, 14, 8, ...SUB27.map(() => 6)], centerCols: SUB27.map((_, i) => i + 3),
      rows: [['파트너사명', '공종', '점수', ...SUB27.map(s => s.code)], ...rows.map(r => [r.name, r.trade, r.total, ...SUB27.map(s => (r.subs[s.code] || {}).lv || '')])] },
    { name: '평가내용', title: "'27 세부항목별 평가 내용", widths: [24, 14, 11, 40, 7, 80], wrapCols: [5], autoFilter: true,
      rows: [['파트너사명', '공종', '평가일', '세부항목', '수준', '평가 내용'], ...rows.flatMap(r => SUB27.filter(s => (r.subs[s.code] || {}).memo).map(s => [r.name, r.trade, r.date, `${s.code} ${s.name}`, r.subs[s.code].lv || '', r.subs[s.code].memo]))] }];
}
init();
PE.ready();
