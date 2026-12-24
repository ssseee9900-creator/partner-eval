'use strict';
/* AI 자동평가 · 평가자 비교 · 관리자 화면 (app.js의 함수들을 함께 써요) */
(() => {
  if (!PE.be) return;
  const be = PE.be, S = { runs: [], cases: [], cfg: null, people: [], open: null, cmp: null, flt: 'ng', draft: null, aiKey: null, hist: null, loaded: false };
  const isAdmin = () => PE.me.role === 'admin', when = t => t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
  const won = usd => '약 ' + (Math.max(usd > 0 ? 10 : 0, Math.round(usd * (S.cfg ? +S.cfg.krw_rate : 1500) / 10) * 10)).toLocaleString('ko-KR') + '원';
  const PRICE = { 'claude-opus-5-6': { n: 'Claude Opus 5.6', i: 2, o: 10 }, 'claude-sonnet-5-6': { n: 'Claude Sonnet 5.6', i: 1, o: 5 } };
  const say = e => alert(e.message || e);

  /* ── 계산 ── */
  const critOf = id => { const [c, i] = id.split('#'), s = SUB27.find(x => x.code === c); return s && s.crit[+i - 1] ? { s, i: +i - 1, c: s.crit[+i - 1] } : null; };
  const scoreOf = f => { const res = {}; for (const s of SUB27) res[s.code] = s.crit.map((c, i) => f(s.code, i)); return score27({ res }); };
  function calc(run, ev) {
    const v = {}; for (const r of run.result.results) v[r.id] = r;
    const ai = (c, i) => (v[`${c}#${i + 1}`] || {}).verdict, hu = (c, i) => ev ? ((ev.res || {})[c] || [])[i] || null : null, firm = x => x === '확인' || x === '미흡';
    const o = { v, ai, hu, lo: scoreOf((c, i) => ai(c, i) === '확인' ? '확인' : '미흡'), hi: scoreOf((c, i) => ai(c, i) === '미흡' ? '미흡' : '확인'), cnt: { 확인: 0, 미흡: 0, 현장확인: 0 } };
    run.result.results.forEach(r => o.cnt[r.verdict]++);
    if (ev) {
      o.H = score27(ev); o.A = scoreOf((c, i) => firm(ai(c, i)) ? ai(c, i) : hu(c, i)); o.both = 0; o.same = 0; o.diff = [];
      for (const s of SUB27) s.crit.forEach((c, i) => { const a = ai(s.code, i), h = hu(s.code, i); if (!firm(a) || !firm(h)) return; o.both++; if (a === h) o.same++; else o.diff.push({ id: `${s.code}#${i + 1}`, s, i, c, a, h, r: v[`${s.code}#${i + 1}`] }); });
      o.rate = o.both ? o.same / o.both * 100 : null; o.gap = o.A.total - o.H.total;
    }
    return o;
  }
  const evalsFor = biz => (store.ev27 || []).filter(e => e.saved && digits((e.saved.gap || {}).biz) === digits(biz)).map(view27).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const evalOf = run => { const l = evalsFor(run.biz); return l.find(e => e.id === run.eval_id) || l[0] || null; };
  const monthKey = t => new Date(new Date(t).getTime() + 9 * 36e5).toISOString().slice(0, 7);
  const used = () => S.runs.filter(r => r.started_at && monthKey(r.started_at) === monthKey(Date.now())).reduce((a, r) => a + +r.spent_usd + (r.status === 'running' ? +r.est_usd : 0), 0);
  const plus = v => (v > 0 ? '+' : '') + f1(v, 1);

  /* ── 자료 읽기 (브라우저에서) ── */
  const TXT_MAX = 1500000;
  async function zipText(file, ext) {
    const z = await JSZip.loadAsync(file), P = s => new DOMParser().parseFromString(s, 'application/xml'), T = (el, t) => [...el.getElementsByTagNameNS('*', t)], names = re => Object.keys(z.files).filter(n => re.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const paras = async (re, p, t, lb) => { const out = []; let k = 0; for (const n of names(re)) { k++; if (lb) out.push(`[${lb} ${k}]`); for (const x of T(P(await z.file(n).async('string')), p)) { const s = T(x, t).map(e => e.textContent).join(''); if (s.trim()) out.push(s); } } return out.join('\n'); };
    if (ext === 'docx') return paras(/^word\/document\.xml$/, 'p', 't');
    if (ext === 'pptx') return paras(/^ppt\/slides\/slide\d+\.xml$/, 'p', 't', '슬라이드');
    if (ext === 'hwpx') return paras(/^Contents\/section\d+\.xml$/, 'p', 't');
    const ss = z.file('xl/sharedStrings.xml') ? T(P(await z.file('xl/sharedStrings.xml').async('string')), 'si').map(si => T(si, 't').map(t => t.textContent).join('')) : [];
    const wb = P(await z.file('xl/workbook.xml').async('string')), rel = Object.fromEntries(T(P(await z.file('xl/_rels/workbook.xml.rels').async('string')), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')])), out = [];
    for (const sh of T(wb, 'sheet')) { const tg = rel[sh.getAttribute('r:id')] || '', f = z.file(tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg); if (!f) continue; out.push(`[시트: ${sh.getAttribute('name')}]`);
      for (const row of T(P(await f.async('string')), 'row')) { const cs = T(row, 'c').map(c => { const v = T(c, 'v')[0], t = c.getAttribute('t'); return t === 's' ? ss[+(v || {}).textContent] || '' : t === 'inlineStr' ? T(c, 't').map(x => x.textContent).join('') : v ? v.textContent : ''; }); if (cs.some(x => x.trim())) out.push(cs.join(' | ')); } }
    return out.join('\n');
  }
  async function readFile(f) {
    const ext = (f.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase(), head = new Uint8Array(await f.slice(0, 5).arrayBuffer()), sig = String.fromCharCode(...head);
    const drm = new Error('회사 보안(DRM)이 걸렸거나 손상된 파일이에요. 보안을 푼 파일을 넣어 주세요');
    if (f.size > 50 * 1048576) throw new Error('파일 하나는 50MB까지 넣을 수 있어요. 나눠서 저장해 주세요');
    if (ext === 'pdf') { if (!sig.startsWith('%PDF')) throw drm; if (!window.PDFLib) await PE.script('vendor/pdf-lib.min.js');
      let d; try { d = await PDFLib.PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false }); } catch (e) { throw /encrypt/i.test(e.message + e.name) ? new Error('암호가 걸린 PDF예요. 암호를 푼 파일을 넣어 주세요') : drm; }
      return { name: f.name, kind: 'pdf', pages: d.getPageCount(), size: f.size, blob: new Blob([f], { type: 'application/pdf' }), tok: d.getPageCount() * 4000 }; }
    if (/^(jpe?g|png|webp|bmp|gif)$/.test(ext)) { let bm; try { bm = await createImageBitmap(f); } catch (e) { throw drm; } const k = Math.min(1, 2000 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); return { name: f.name, kind: 'image', pages: 1, size: blob.size, blob, tok: 2500 }; }
    let text; if (/^(xlsx|xlsm|docx|pptx|hwpx)$/.test(ext)) { if (!sig.startsWith('PK')) throw drm; try { text = await zipText(f, ext === 'xlsm' ? 'xlsx' : ext); } catch (e) { console.error(e); throw drm; } if (!text.trim()) throw new Error('글자가 없는 문서예요. PDF로 저장해서 넣어 주세요'); }
    else if (/^(txt|csv)$/.test(ext)) text = await f.text(); else throw new Error(/^(hwp|doc|xls|ppt)$/.test(ext) ? `.${ext} 파일은 읽을 수 없어요. PDF로 저장해서 넣어 주세요` : '지원하지 않는 형식이에요. PDF로 저장해서 넣어 주세요');
    if (text.length > TXT_MAX) throw new Error('글자가 너무 많은 문서예요. 필요한 부분만 남겨 주세요');
    const blob = new Blob([text], { type: 'text/plain' }); return { name: f.name, kind: 'text', pages: 0, size: blob.size, blob, tok: Math.round(text.length * 1.1) };
  }

  /* ── 자동평가 실행 ── */
  const ST = { draft: ['시작 전', 'gray'], preparing: ['자료 보내는 중', 'warn'], running: ['AI 분석 중', 'warn'], done: ['완료', ''], failed: ['실패', 'bad'] };
  const estUsd = d => { const p = PRICE[(S.cfg || {}).ai_model] || PRICE['claude-opus-5-6'], tok = d.files.reduce((a, f) => a + f.tok, 0) + 25000; return { tok, usd: (tok * p.i + 32000 * p.o) / 1e6 }; };
  function renderAuto() {
    const box = $('#pAuto'); if (S.open) return renderRun(box); S.draft = S.draft || { files: [], bad: [], key: null, q: '' };
    if (!$('#auNew')) { box.innerHTML = `<div class="card" id="auNew"><h2>업체 자료로 자동평가</h2>
        <p class="desc">업체가 제출한 자료를 넣으면 AI가 '27 평가표의 진단기준 ${NCRIT27}개를 하나씩 판정하고 근거를 남겨요. 현장에서만 확인할 수 있는 문항은 '현장확인'으로 표시해요.</p>
        <div class="bar"><label class="lbl" for="auQ">평가 업체</label><span class="csw"><input id="auQ" style="width:360px;max-width:100%" placeholder="업체명 또는 사업자번호" autocomplete="off"><div id="auSug" class="csug" hidden></div></span><span id="auCo" class="sub"></span></div>
        <div id="auZone" class="zone" tabindex="0" role="button"><b>제출자료를 끌어다 놓거나 클릭</b>PDF, 사진, 엑셀, 워드, 파워포인트, 한글(.hwpx) · 여러 개 가능</div><input id="auIn" type="file" multiple hidden accept=".pdf,.jpg,.jpeg,.png,.webp,.bmp,.gif,.xlsx,.xlsm,.docx,.pptx,.hwpx,.txt,.csv,.hwp,.doc,.xls,.ppt">
        <div id="auFiles"></div></div><div class="card" id="auList"></div>`;
      bindDrop($('#auZone'), $('#auIn'), addFiles); $('#auZone').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#auIn').click(); } };
      const pick = k => { const c = compList27().find(x => x.key === k); if (!c) return; S.draft.key = k; $('#auQ').value = `${c.name} (${bizFmt(c.biz)})`; $('#auSug').hidden = true; drawDraft(); };
      $('#auQ').oninput = () => { S.draft.key = null; const t = $('#auQ').value, n = norm(t), d = digits(t); const hit = !n ? [] : compList27().filter(c => (norm(c.name).includes(n)) || (d.length >= 3 && String(c.biz).includes(d))).slice(0, 30);
        $('#auSug').innerHTML = hit.map(c => `<div class="si" data-k="${esc(c.key)}"><b>${esc(c.name)}</b><span>${esc(bizFmt(c.biz))} · ${esc(normTrade(c.trade))}</span></div>`).join('') || '<div class="si none">맞는 업체가 없어요</div>'; $('#auSug').hidden = !n; drawDraft(); };
      $('#auQ').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { const x = $('#auSug .si[data-k]'); if (x) pick(x.dataset.k); } };
      $('#auSug').onmousedown = e => { const x = e.target.closest('[data-k]'); if (x) { e.preventDefault(); pick(x.dataset.k); } }; $('#auQ').onblur = () => setTimeout(() => $('#auSug') && ($('#auSug').hidden = true), 150);
    }
    drawDraft(); drawRuns();
  }
  async function addFiles(fs) {
    const d = S.draft; d.reading = true; drawDraft();
    for (const f of [...fs]) { if (d.files.some(x => x.name === f.name)) { d.bad.push(`${f.name}: 같은 이름의 파일이 이미 있어요`); continue; } if (d.files.length >= 60) { d.bad.push(`${f.name}: 한 번에 60개까지 넣을 수 있어요`); continue; } try { d.files.push(await readFile(f)); } catch (e) { d.bad.push(`${f.name}: ${e.message}`); } drawDraft(); }
    d.reading = false; drawDraft();
  }
  function drawDraft() {
    const el = $('#auFiles'); if (!el) return; const d = S.draft, c = d.key && compList27().find(x => x.key === d.key), e = estUsd(d), cap = S.cfg ? +S.cfg.ai_month_cap_usd : 0, u = used(), pg = d.files.reduce((a, f) => a + f.pages, 0), big = e.tok > 900000 || pg > 600, over = u + e.usd > cap;
    $('#auCo').textContent = c ? `${normTrade(c.trade)}${prevGrade27(digits(c.biz)) ? ' · ' + prevGrade27(digits(c.biz)) : ''}` : '';
    el.innerHTML = (d.bad.length ? `<div class="errbox"><b>넣지 못한 파일</b>${d.bad.map(x => `<div>${esc(x)}</div>`).join('')}</div>` : '') + (d.reading ? '<p class="sub">파일을 읽는 중…</p>' : '') + (!d.files.length ? '' : `<table class="ftab"><thead><tr><th>파일</th><th>종류</th><th class="n">쪽수</th><th class="n">크기</th><th></th></tr></thead><tbody>${d.files.map((f, i) => `<tr><td>${esc(f.name)}</td><td>${{ pdf: 'PDF', image: '사진', text: '문서' }[f.kind]}</td><td class="n">${f.pages || '-'}</td><td class="n">${f.size > 1048576 ? f1(f.size / 1048576) + 'MB' : Math.ceil(f.size / 1024) + 'KB'}</td><td class="c"><button class="small" data-rm="${i}">빼기</button></td></tr>`).join('')}</tbody></table>
      <div class="costbar"><div><span class="lb">예상 비용</span><b>${won(e.usd)}</b></div><div><span class="lb">이번 달 사용</span><b>${won(u)}</b> / 한도 ${won(cap)}</div><span class="grow"></span><button id="auGo" class="pri big" ${!c || big || over || d.reading || d.busy || !(S.cfg || {}).ai_enabled ? 'disabled' : ''}>${d.busy ? esc(d.busy) : '자동평가 시작'}</button></div>
      <p class="${big || over ? 'warnt' : 'sub'}">${big ? '자료가 너무 많아요. 한 번에 대략 200쪽(글자가 적은 스캔본은 더 많이)까지 분석할 수 있으니 꼭 필요한 자료만 남겨 주세요.' : over ? '이번 달 AI 한도를 넘어요. 관리자가 한도를 올리거나 자료를 줄여야 해요.' : !c ? '평가 업체를 골라 주세요.' : S.cfg && !S.cfg.ai_enabled ? '관리자가 자동평가를 꺼 두었어요.' : be.demo ? '체험판이라 자료를 어디에도 보내지 않고, 비용 없이 예시 결과를 만들어요.' : '시작하면 자료가 Anthropic(Claude) 서버로 전송돼 분석돼요. 보통 1시간 안에 끝나고, 창을 닫아도 계속 진행돼요.'}</p>`);
    el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { d.files.splice(+b.dataset.rm, 1); drawDraft(); }); if ($('#auGo')) $('#auGo').onclick = go;
  }
  async function go() {
    const d = S.draft, c = compList27().find(x => x.key === d.key), e = estUsd(d); if (!confirm(`${c.name} 자료 ${d.files.length}개로 자동평가를 시작할까요?\n\n예상 비용: ${won(e.usd)}\n${be.demo ? '체험판이라 실제 비용은 나오지 않아요.' : '실제 비용은 분석이 끝나면 표시돼요.'}`)) return;
    const id = crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, x => (+x ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +x / 4).toString(16));
    const EXT = { pdf: 'pdf', image: 'jpg', text: 'txt' }, files = d.files.map((f, i) => ({ name: f.name, path: `${id}/${i}.${EXT[f.kind]}`, kind: f.kind, pages: f.pages, size: f.size }));
    try { await be.createRun({ id, biz: digits(c.biz), company: c.name, trade: normTrade(c.trade), files }, d.files.map(f => f.blob), i => { d.busy = `자료 올리는 중 ${i + 1}/${files.length}`; drawDraft(); });
      d.busy = 'AI에 보내는 중'; drawDraft(); await be.fn('start', { run_id: id }); S.draft = null; $('#auQ').value = ''; toast('자동평가를 시작했어요'); }
    catch (x) { say(x); if (S.draft) S.draft.busy = ''; }
    await load(); if (curTab === 'pAuto') renderAuto();
  }
  function drawRuns() {
    const el = $('#auList'); if (!el) return;
    el.innerHTML = `<h2>자동평가 기록</h2><div class="tablewrap" style="max-height:none"><table><thead><tr><th>업체</th><th>공종</th><th>실행</th><th class="n">자료</th><th class="c">상태</th><th class="n">서류 확인 점수</th><th class="n">평가자 점수</th><th class="n">비용</th><th></th></tr></thead><tbody>${S.runs.map(r => { const ok = r.status === 'done', k = ok ? calc(r, evalOf(r)) : null, s = ST[r.status];
      return `<tr data-run="${r.id}"><td class="strong">${esc(r.company)}</td><td>${esc(r.trade)}</td><td>${when(r.started_at || r.created_at)} · ${esc(r.created_name)}</td><td class="n">${r.files.length}개</td><td class="c"><span class="badge ${s[1]}">${s[0]}</span>${r.error ? `<div class="warnt" style="white-space:normal;max-width:320px">${esc(r.error)}</div>` : ''}</td><td class="n">${k ? `<b>${f1(k.lo.total)}</b>` : '-'}</td><td class="n">${k && k.H ? f1(k.H.total) : '<span class="mute">평가 전</span>'}</td><td class="n">${+r.spent_usd ? won(+r.spent_usd) : r.status === 'running' ? `<span class="mute">예상 ${won(+r.est_usd)}</span>` : '-'}</td><td class="nw">${ok ? '<button class="small pri" data-a="open">결과 보기</button>' : r.status === 'failed' || r.status === 'draft' ? '<button class="small" data-a="retry">다시 시도</button>' : r.status === 'running' ? '<button class="small" data-a="check">지금 확인</button>' : ''}${(isAdmin() || r.created_by === PE.me.id) && /done|failed|draft/.test(r.status) ? ' <button class="small danger" data-a="del">삭제</button>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="mute" style="padding:18px">아직 실행한 자동평가가 없어요.</td></tr>'}</tbody></table></div>`;
    el.onclick = async e => { const b = e.target.closest('[data-a]'); if (!b) return; const id = b.closest('tr').dataset.run, r = S.runs.find(x => x.id === id), a = b.dataset.a; if (a === 'open') { S.open = id; S.flt = 'ng'; renderAuto(); scrollTo(0, 0); return; }
      if (a === 'del' && !confirm(`${r.company} 자동평가 기록과 제출자료를 삭제할까요? 되돌릴 수 없어요.`)) return; b.disabled = true;
      try { if (a === 'check') { const x = await be.fn('check', { run_id: id }); toast(x.status === 'running' ? '아직 분석 중이에요' : '분석이 끝났어요'); } else if (a === 'retry') { await be.fn('start', { run_id: id }); toast('자동평가를 다시 시작했어요'); } else await be.fn('delete', { run_id: id }); } catch (x) { say(x); }
      await load(); renderAuto(); };
  }
  const VB = v => `<span class="vd vd-${v === '확인' ? 'ok' : v === '미흡' ? 'ng' : 'st'}">${v || '-'}</span>`;
  function renderRun(box) {
    const r = S.runs.find(x => x.id === S.open); if (!r || !r.result) { S.open = null; box.innerHTML = ''; return renderAuto(); }
    const R = r.result, k = calc(r, null), old = R.form !== C27.ver, F2 = { all: '전체', ng: '미흡', st: '현장확인', ok: '확인' }, f = S.flt, pass = v => f === 'all' || v === { ng: '미흡', st: '현장확인', ok: '확인' }[f];
    box.innerHTML = `<div class="bar"><button id="rnBack">← 목록</button><h2 style="margin:0;font-size:18px">${esc(r.company)}</h2><span class="sub">${when(r.finished_at)} 분석 · ${esc((PRICE[r.model] || {}).n || r.model || '')} · ${won(+r.spent_usd)}</span><span class="grow"></span><button id="rnXl">엑셀로</button><button id="rnCmp" class="pri">평가자와 비교</button></div>
      ${R.company_match === '불일치' ? `<div class="errbox"><b>제출자료의 회사명이 달라요.</b> 자료에는 '${esc(R.doc_company)}'(으)로 적혀 있어요. 다른 업체 자료가 섞였는지 확인해 주세요.</div>` : ''}${old ? '<div class="errbox">개정 전 평가표로 분석한 결과예요.</div>' : ''}
      <div class="kpi"><div class="tile"><div class="k">서류 확인 점수</div><div class="big">${f1(k.lo.total)}<small> / 100</small></div><div class="sub">현장확인 문항은 0으로 계산</div></div><div class="tile"><div class="k">현장확인을 모두 통과하면</div><div class="big">${f1(k.hi.total)}<small> / 100</small></div><div class="sub">받을 수 있는 최고 점수</div></div>
        <div class="tile"><div class="k">미흡</div><div class="big">${k.cnt.미흡}<small> 문항</small></div><div class="sub">확인 ${k.cnt.확인}문항</div></div><div class="tile"><div class="k">현장확인 필요</div><div class="big">${k.cnt.현장확인}<small> 문항</small></div><div class="sub">방문 때 확인할 항목</div></div></div>
      <div class="grid2"><div class="card"><h2>AI 의견</h2><p style="white-space:pre-line">${esc(R.summary)}</p>${R.missing_docs.length ? `<b>없는 것으로 보이는 서류</b><ul class="ml">${R.missing_docs.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
        <div class="card"><h2>항목별 점수</h2><table><thead><tr><th>항목</th><th class="n">배점</th><th class="n">서류 확인</th><th class="n">최고</th></tr></thead><tbody>${k.lo.groups.map((g, i) => `<tr><td>${g.g.no}. ${esc(g.g.name)}</td><td class="n">${g.g.max}</td><td class="n"><b>${f1(g.sc, 2)}</b></td><td class="n">${f1(k.hi.groups[i].sc, 2)}</td></tr>`).join('')}</tbody></table>
        <h3 style="margin-top:14px">분석한 자료</h3><div class="flist">${r.files.map((x, i) => x.gone ? `<span class="mute">${esc(x.name)} (삭제됨)</span>` : `<button class="lnk" data-f="${i}">${esc(x.name)}</button>`).join('')}</div>${r.files.some(x => !x.gone) && (isAdmin() || r.created_by === PE.me.id) ? '<button class="small danger" id="rnDel">제출자료만 삭제</button>' : ''}</div></div>
      <div class="card"><div class="bar"><h2 style="margin:0">문항별 판정</h2><div class="seg fseg">${Object.entries(F2).map(([a, b]) => `<button data-flt="${a}" class="${a === f ? 'on ok' : ''}">${b}</button>`).join('')}</div></div><table class="vt"><thead><tr><th>번호</th><th>진단기준</th><th class="c">판정</th><th>근거와 이유</th></tr></thead><tbody>${SUB27.map(s => { const l = s.crit.map((c, i) => ({ c, i, v: k.v[`${s.code}#${i + 1}`] })).filter(x => x.v && pass(x.v.verdict)); return l.length ? `<tr class="sh"><td colspan="4">${s.code}. ${esc(s.name)} <span class="sub">[${s.max}점]</span></td></tr>` + l.map(x => `<tr><td class="c nw">${s.code}#${x.i + 1}</td><td class="ce">${esc(x.c.e)}</td><td class="c">${VB(x.v.verdict)}</td><td>${x.v.evidence ? `<div>${esc(x.v.evidence)}</div>` : ''}${x.v.source ? `<div class="src">${esc(x.v.source)}</div>` : ''}<div class="sub">${esc(x.v.reason)}</div></td></tr>`).join('') : ''; }).join('') || '<tr><td colspan="4" class="mute">해당하는 문항이 없어요.</td></tr>'}</tbody></table></div>`;
    $('#rnBack').onclick = () => { S.open = null; box.innerHTML = ''; renderAuto(); }; $('#rnCmp').onclick = () => { S.cmp = r.id; showTab('pCmp'); };
    box.querySelectorAll('[data-flt]').forEach(b => b.onclick = () => { S.flt = b.dataset.flt; const y = scrollY; renderAuto(); scrollTo(0, y); });
    box.querySelectorAll('[data-f]').forEach(b => b.onclick = async () => { const w = window.open('', '_blank'); try { const u = await be.fileUrl(r.files[+b.dataset.f].path); if (w) { w.opener = null; w.location = u; } } catch (e) { if (w) w.close(); say(e); } });
    if ($('#rnDel')) $('#rnDel').onclick = async () => { if (!confirm('서버에 보관 중인 제출자료 원본을 삭제할까요? 분석 결과는 남아요.')) return; try { await be.fn('delete_files', { run_id: r.id }); toast('제출자료를 삭제했어요'); } catch (e) { say(e); } await load(); renderAuto(); };
    $('#rnXl').onclick = () => buildXlsx([{ name: 'AI 자동평가', title: `${r.company} AI 자동평가`, subtitle: `서류 확인 점수 ${f1(k.lo.total)} · 최고 ${f1(k.hi.total)}`, widths: [8, 26, 60, 10, 60, 30, 50], wrapCols: [2, 4, 6], rows: [['번호', '세부항목', '진단기준', '판정', '근거', '출처', '이유'], ...R.results.map(v => { const c = critOf(v.id); return [v.id, c ? c.s.name : '', c ? c.c.e : '', v.verdict, v.evidence, v.source, v.reason]; })] }]).then(b => download(b, `AI자동평가_${r.company}_${stamp()}.xlsx`));
  }

  /* ── 평가자 비교 ── */
  function renderCmp() {
    const box = $('#pCmp'), done = S.runs.filter(r => r.status === 'done' && r.result.form === C27.ver); if (S.cmp) { const r = done.find(x => x.id === S.cmp); if (r) return renderCmp1(box, r); S.cmp = null; }
    const L = done.map(r => ({ r, ev: evalOf(r) })), P = L.filter(x => x.ev).map(x => ({ ...x, k: calc(x.r, x.ev) })), wait = L.filter(x => !x.ev), by = {};
    P.forEach(p => p.k.diff.forEach(d => { const b = by[d.s.code] = by[d.s.code] || { s: d.s, n: 0, up: 0 }; b.n++; if (d.a === '확인') b.up++; })); const top = Object.values(by).sort((a, b) => b.n - a.n).slice(0, 5), same = sum(P.map(p => p.k.same)), both = sum(P.map(p => p.k.both));
    box.innerHTML = `<div class="kpi"><div class="tile"><div class="k">비교한 평가</div><div class="big">${P.length}<small> 건</small></div><div class="sub">평가자 결과 대기 ${wait.length}건</div></div><div class="tile"><div class="k">판정 일치율</div><div class="big">${both ? f1(same / both * 100) : '-'}<small>%</small></div><div class="sub">${both}문항 중 ${same}문항 일치</div></div>
        <div class="tile"><div class="k">평균 점수 차이</div><div class="big">${P.length ? f1(avg(P.map(p => Math.abs(p.k.gap)))) : '-'}<small>점</small></div><div class="sub">차이의 크기 평균</div></div><div class="tile"><div class="k">AI 점수 성향</div><div class="big">${P.length ? plus(avg(P.map(p => p.k.gap))) : '-'}<small>점</small></div><div class="sub">+ 이면 AI가 더 후함</div></div></div>
      <div class="note-box">AI 점수는 서류로 판정한 문항만 AI 판정을 쓰고, '현장확인' 문항은 평가자 판정을 그대로 넣어 계산해요. 그래서 점수 차이는 서류 판정의 차이만 보여줘요.</div>
      <div class="card"><div class="bar"><h2 style="margin:0">업체별 비교</h2><span class="grow"></span><button id="cmXl" class="small">엑셀로</button></div><div class="tablewrap" style="max-height:none"><table><thead><tr><th>업체</th><th>공종</th><th>평가일</th><th class="n">평가자</th><th class="n">AI</th><th class="n">차이</th><th class="n">일치율</th><th class="n">다른 문항</th><th></th></tr></thead><tbody>${P.map(({ r, ev, k }) => `<tr><td class="strong">${esc(r.company)}</td><td>${esc(r.trade)}</td><td>${esc(ev.date)}</td><td class="n">${f1(k.H.total)}</td><td class="n">${f1(k.A.total)}</td><td class="n ${Math.abs(k.gap) >= 10 ? 'bigd' : ''}">${plus(k.gap)}</td><td class="n">${k.rate == null ? '-' : f1(k.rate) + '%'}</td><td class="n">${k.diff.length}</td><td><button class="small pri" data-c="${r.id}">자세히</button></td></tr>`).join('')}${wait.map(({ r }) => `<tr><td class="strong">${esc(r.company)}</td><td>${esc(r.trade)}</td><td colspan="6" class="mute">'27 평가를 저장하면 자동으로 비교돼요</td><td><button class="small" data-s="${esc(r.biz)}">평가하기</button></td></tr>`).join('')}${L.length ? '' : '<tr><td colspan="9" class="mute" style="padding:18px">완료된 자동평가가 없어요. [자동평가 실행]에서 업체 자료를 먼저 분석해 주세요.</td></tr>'}</tbody></table></div></div>
      <div class="grid2"><div class="card"><h2>자주 엇갈리는 세부항목</h2>${top.length ? `<table><thead><tr><th>세부항목</th><th class="n">다른 문항</th><th class="n">AI만 확인</th><th class="n">평가자만 확인</th></tr></thead><tbody>${top.map(t => `<tr><td>${t.s.code}. ${esc(t.s.name)}</td><td class="n strong">${t.n}</td><td class="n">${t.up}</td><td class="n">${t.n - t.up}</td></tr>`).join('')}</tbody></table>` : '<p class="mute">비교 결과가 쌓이면 보여줘요.</p>'}</div>
      <div class="card"><h2>AI에 알려준 판정 사례 (${S.cases.length})</h2><p class="desc">비교 화면에서 등록한 사례예요. 최근 80건을 다음 자동평가 때 기준으로 함께 보내요.</p><div class="cases">${S.cases.map(c => `<div><b>${esc(c.crit)}</b> ${VB(c.human)} ${esc(c.reason)} <span class="mute">${esc(c.created_name)}</span>${isAdmin() || c.created_by === PE.me.id ? ` <button class="lnk" data-dc="${c.id}">삭제</button>` : ''}</div>`).join('') || '<span class="mute">아직 없어요.</span>'}</div></div></div>`;
    box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { S.cmp = b.dataset.c; renderCmp(); scrollTo(0, 0); }); box.querySelectorAll('[data-s]').forEach(b => b.onclick = () => start27(b.dataset.s));
    box.querySelectorAll('[data-dc]').forEach(b => b.onclick = async () => { if (!confirm('이 판정 사례를 삭제할까요?')) return; try { await be.delCase(+b.dataset.dc); } catch (e) { say(e); } await load(); renderCmp(); });
    $('#cmXl').onclick = () => { if (!P.length) return toast('비교할 결과가 없어요'); buildXlsx([{ name: '업체별 비교', autoFilter: true, widths: [26, 16, 12, 10, 10, 10, 10, 10], rows: [['업체', '공종', '평가일', '평가자 점수', 'AI 점수', '차이', '일치율(%)', '다른 문항'], ...P.map(({ r, ev, k }) => [r.company, r.trade, ev.date, k.H.total, k.A.total, r1(k.gap), r1(k.rate), k.diff.length])] }, { name: '다른 문항', autoFilter: true, widths: [26, 8, 26, 60, 9, 9, 60, 60], wrapCols: [3, 6, 7], rows: [['업체', '번호', '세부항목', '진단기준', '평가자', 'AI', 'AI 근거', '평가자 메모'], ...P.flatMap(({ r, ev, k }) => k.diff.map(d => [r.company, d.id, d.s.name, d.c.e, d.h, d.a, `${d.r.evidence} ${d.r.reason}`.trim(), (ev.memo || {})[d.s.code] || '']))] }]).then(b => download(b, `평가자_AI_비교_${stamp()}.xlsx`)); };
  }
  function renderCmp1(box, r) {
    const l = evalsFor(r.biz), ev = evalOf(r); if (!ev) { S.cmp = null; toast("이 업체의 저장된 '27 평가가 아직 없어요"); return renderCmp(); }
    const k = calc(r, ev), t = TGT27.find(x => x.biz === digits(r.biz)) || {};
    box.innerHTML = `<div class="bar"><button id="cBack">← 목록</button><h2 style="margin:0;font-size:18px">${esc(r.company)}</h2><span class="sub">직전 평가 ${esc(prevGrade27(digits(r.biz)) || '없음')}</span><span class="grow"></span><label class="sub">비교할 평가 <select id="cSel">${l.map(e => `<option value="${esc(e.id)}" ${e.id === ev.id ? 'selected' : ''}>${esc(e.date)} · ${esc(((e.att || {}).l || [['', '']])[0][1] || '평가자 미기재')}</option>`).join('')}</select></label><button id="cAi">AI 결과 전체</button><button id="cHu">평가표 보기</button></div>
      <div class="kpi"><div class="tile"><div class="k">평가자 점수</div><div class="big">${f1(k.H.total)}<small>점</small></div><div class="sub">${esc(k.H.gradeTxt)}</div></div><div class="tile"><div class="k">AI 점수</div><div class="big">${f1(k.A.total)}<small>점</small></div><div class="sub">현장확인 ${k.cnt.현장확인}문항은 평가자 판정 사용</div></div><div class="tile"><div class="k">차이</div><div class="big">${plus(k.gap)}<small>점</small></div><div class="sub">AI − 평가자</div></div><div class="tile"><div class="k">판정 일치율</div><div class="big">${k.rate == null ? '-' : f1(k.rate)}<small>%</small></div><div class="sub">${k.both}문항 중 ${k.same}문항 일치</div></div></div>
      <div class="card"><h2>항목별 점수</h2><table><thead><tr><th>항목</th><th class="n">배점</th><th class="n">평가자</th><th class="n">AI</th><th class="n">차이</th></tr></thead><tbody>${k.H.groups.map((g, i) => { const d = k.A.groups[i].sc - g.sc; return `<tr><td>${g.g.no}. ${esc(g.g.name)}</td><td class="n">${g.g.max}</td><td class="n">${f1(g.sc, 2)}</td><td class="n">${f1(k.A.groups[i].sc, 2)}</td><td class="n ${Math.abs(d) >= g.g.max * .2 ? 'bigd' : ''}">${d ? (d > 0 ? '+' : '') + f1(d, 2) : '0'}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="card"><h2>판정이 다른 문항 (${k.diff.length})</h2><p class="desc">평가자 판정이 맞고 앞으로도 같은 기준을 적용해야 하면 [사례로 등록]으로 AI에 이유를 알려주세요.</p><table class="vt"><thead><tr><th>번호</th><th>진단기준</th><th class="c">평가자</th><th class="c">AI</th><th>AI 근거</th><th>평가자 메모</th><th></th></tr></thead><tbody>${k.diff.map(d => `<tr><td class="c nw">${d.id}</td><td class="ce">${esc(d.c.e)}</td><td class="c">${VB(d.h)}</td><td class="c">${VB(d.a)}</td><td>${esc(d.r.evidence)}<div class="src">${esc(d.r.source)}</div><div class="sub">${esc(d.r.reason)}</div></td><td>${esc((ev.memo || {})[d.s.code] || '')}</td><td class="nw"><button class="small" data-k="${d.id}">사례로 등록</button></td></tr>`).join('') || '<tr><td colspan="7" class="mute">서류로 판정한 문항이 모두 같아요.</td></tr>'}</tbody></table></div>`;
    $('#cBack').onclick = () => { S.cmp = null; renderCmp(); }; $('#cAi').onclick = () => { S.open = r.id; S.flt = 'all'; $('#pAuto').innerHTML = ''; showTab('pAuto'); }; $('#cHu').onclick = () => openSheet(ev.id);
    $('#cSel').onchange = async e => { try { await be.linkRun(r.id, e.target.value); } catch (x) { say(x); } e.target.blur(); await load(); renderCmp(); };
    box.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const d = k.diff.find(x => x.id === b.dataset.k);
      $('#mbox').innerHTML = `<div class="bar"><h2 class="grow">판정 사례 등록</h2><button id="kX">✕</button></div><p class="ce">${esc(d.c.e)}</p><p>평가자 ${VB(d.h)} &nbsp; AI ${VB(d.a)}</p><label>왜 '${d.h}'으로 봐야 하나요?<textarea id="kR" rows="4" maxlength="1000" placeholder="예) 서명이 없어도 전자결재 화면이 있으면 확인으로 인정">${esc((ev.memo || {})[d.s.code] || '')}</textarea></label><p class="sub">업체 이름이나 개인정보는 빼고, 다른 업체에도 적용할 수 있게 적어 주세요.</p><div class="bar"><span class="grow"></span><button class="pri" id="kOk">등록</button></div>`; $('#modal').hidden = false; $('#kR').focus();
      $('#kX').onclick = () => $('#modal').hidden = true; $('#kOk').onclick = async () => { const reason = $('#kR').value.trim(); if (reason.length < 2) return alert('이유를 적어 주세요.'); try { await be.addCase({ crit: d.id, ai: d.a, human: d.h, reason }); $('#modal').hidden = true; toast('다음 자동평가부터 이 기준을 함께 보내요'); await load(); } catch (e) { say(e); } }; });
  }

  /* ── 관리자 ── */
  function renderAdmin() {
    const box = $('#pAdmin'); if (!isAdmin()) { box.innerHTML = ''; return; } const c = S.cfg || {}, pend = S.people.filter(p => p.status === 'pending'), rest = S.people.filter(p => p.status !== 'pending'), u = used(), cap = +c.ai_month_cap_usd || 0, SN = { approved: ['이용 중', ''], rejected: ['거절', 'gray'], blocked: ['이용 중지', 'bad'] };
    const who = p => `<td class="strong">${esc(p.name)}</td><td>${esc(p.dept || '-')}</td><td>${esc(p.email)}</td><td>${when(p.created_at)}</td>`;
    box.innerHTML = `<div class="card"><h2>가입 승인 대기 (${pend.length})</h2>${pend.length ? `<table><thead><tr><th>이름</th><th>소속 · 직책</th><th>이메일</th><th>신청</th><th></th></tr></thead><tbody>${pend.map(p => `<tr data-id="${p.id}">${who(p)}<td class="nw"><button class="small pri" data-m="approved">승인</button> <button class="small" data-m="rejected">거절</button></td></tr>`).join('')}</tbody></table>` : '<p class="mute">기다리는 신청이 없어요.</p>'}<p class="sub">이메일 주인이 맞는지는 자동으로 확인되지 않아요. 본인에게 직접 확인한 뒤 승인해 주세요.</p></div>
      <div class="card"><h2>회원 (${rest.length})</h2><div class="tablewrap" style="max-height:none"><table><thead><tr><th>이름</th><th>소속 · 직책</th><th>이메일</th><th>가입</th><th class="c">상태</th><th></th></tr></thead><tbody>${rest.map(p => `<tr data-id="${p.id}">${who(p)}<td class="c"><span class="badge ${SN[p.status][1]}">${p.role === 'admin' ? '관리자' : SN[p.status][0]}</span></td><td class="nw">${p.role === 'admin' ? '' : (p.status === 'approved' ? '<button class="small danger" data-m="blocked">이용 중지</button>' : '<button class="small" data-m="approved">다시 승인</button>') + ' <button class="small" data-pw>비밀번호 초기화</button>'}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h2>AI 사용과 비용</h2><div class="costbar" style="margin-top:0"><div><span class="lb">이번 달 사용</span><b>${won(u)}</b> ($${u.toFixed(2)})</div><div><span class="lb">한도</span><b>${won(cap)}</b> ($${cap})</div><div class="pgw grow"><div class="pg"><i style="width:${cap ? Math.min(100, u / cap * 100) : 0}%"></i></div></div><div>${S.aiKey === true ? '<span class="badge">AI 키 연결됨</span>' : S.aiKey === false ? '<span class="badge bad">AI 키 없음</span>' : '<span class="badge gray">서버 함수 확인 안 됨</span>'}</div></div>
        <form id="aF" class="fgrid" style="margin-top:12px"><label>자동평가<select name="on"><option value="1" ${c.ai_enabled ? 'selected' : ''}>사용</option><option value="0" ${c.ai_enabled ? '' : 'selected'}>끄기</option></select></label><label>AI 모델<select name="model">${Object.entries(PRICE).map(([k, p]) => `<option value="${k}" ${k === c.ai_model ? 'selected' : ''}>${p.n}${k.includes('sonnet') ? ' (절반 비용)' : ' (정확도 우선)'}</option>`).join('')}</select></label><label>월 한도 (달러)<input name="cap" type="number" min="0" max="5000" step="1" value="${cap}"></label><label>환율 (원/달러, 표시용)<input name="krw" type="number" min="1" step="1" value="${+c.krw_rate || 1500}"></label><label>&nbsp;<button class="pri">저장</button></label></form><p class="sub">한도를 넘는 자동평가는 서버에서 시작을 막아요. 비용은 Anthropic 요금 기준 추정이고 부가세는 빠져 있어요.</p></div>
      <div class="grid2"><div class="card"><div class="bar"><h2 style="margin:0">수정 · 삭제 기록</h2><span class="grow"></span><button id="aH" class="small">${S.hist ? '새로 고침' : '불러오기'}</button></div><p class="desc">잘못 지우거나 고친 평가를 이전 내용으로 되돌릴 수 있어요. 최근 200건을 보여줘요.</p>${S.hist ? `<div class="tablewrap"><table><thead><tr><th>시각</th><th>한 일</th><th>자료</th><th></th></tr></thead><tbody>${S.hist.map(x => `<tr><td class="nw">${when(x.changed_at)}</td><td>${esc(x.changed_name)} · ${esc(x.kind)}</td><td>${esc(hname(x))}</td><td class="nw"><button class="small" data-h="${x.id}">이전으로 되돌리기</button></td></tr>`).join('') || '<tr><td colspan="4" class="mute">기록이 없어요.</td></tr>'}</tbody></table></div>` : ''}</div>
      <div class="card"><h2>양식 · 평가대상 바꾸기</h2><p class="desc">초기데이터.json을 다시 올리면 평가표 양식, '27 평가대상, '26 자료가 파일 내용으로 바뀌어요. '27 평가 결과는 그대로 둬요.</p><button id="aI">초기데이터 파일 올리기</button><input type="file" id="aIF" accept=".json" hidden><p id="aIM" class="sub"></p></div></div>`;
    box.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => { const id = b.closest('tr').dataset.id, p = S.people.find(x => x.id === id), m = b.dataset.m; if (m === 'blocked' && !confirm(`${p.name}님의 이용을 중지할까요? 바로 접속이 막혀요.`)) return; b.disabled = true; try { await be.setStatus(id, m); toast(`${p.name}님을 ${{ approved: '승인', rejected: '거절', blocked: '이용 중지' }[m]} 처리했어요`); } catch (e) { say(e); } await load(); renderAdmin(); });
    box.querySelectorAll('[data-pw]').forEach(b => b.onclick = async () => { const id = b.closest('tr').dataset.id, p = S.people.find(x => x.id === id); if (!confirm(`${p.name}님의 비밀번호를 초기화할까요? 임시 비밀번호가 한 번만 표시돼요.`)) return; try { const r = await be.fn('reset_password', { user_id: id }); prompt(`${p.name}님에게 전달할 임시 비밀번호예요. 로그인하면 새 비밀번호를 정하게 돼요.`, r.password); } catch (e) { say(e); } });
    $('#aF').onsubmit = async e => { e.preventDefault(); const d = new FormData(e.target); try { await be.setConfig({ ai_enabled: d.get('on') === '1', ai_model: d.get('model'), ai_month_cap_usd: +d.get('cap'), krw_rate: +d.get('krw') }); toast('AI 설정을 저장했어요'); } catch (x) { say(x); } await load(); renderAdmin(); };
    $('#aH').onclick = async () => { try { S.hist = await be.history(); renderAdmin(); } catch (e) { say(e); } };
    box.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { const x = S.hist.find(y => y.id === +b.dataset.h); if (!confirm(`${hname(x)}을(를) ${when(x.changed_at)} 이전 내용으로 되돌릴까요?`)) return; try { await PE.flush(); await be.restore(x.id); await PE.sync(); S.hist = await be.history(); toast('되돌렸어요'); } catch (e) { say(e); } renderAdmin(); });
    $('#aI').onclick = () => $('#aIF').click(); $('#aIF').onchange = async e => { const f = e.target.files[0]; if (!f || !confirm("평가표 양식과 '26 자료를 이 파일 내용으로 바꿀까요?")) return; try { await PE.flush(); await PE.importInit(await f.text(), t => $('#aIM').textContent = t); location.reload(); } catch (x) { say(x); } };
  }
  const CN = { companies: '업체', evals: "'26 평가", ev27: "'27 평가", contacts: '연락처', sched: '일정', set: '기준 설정', targets: '평가대상', holidays: '휴일', meta: '기타' };
  const hname = x => { const d = x.data || {}, b = digits(d.biz || (d.gap || {}).biz || x.rid), t = TGT27.find(y => y.biz === b) || store.companies[d.key || x.rid] || {}; return `${CN[x.coll] || x.coll} · ${(d.gap || {}).name || d.name || t.name || x.rid}${d.date ? ' · ' + d.date : ''}`; };

  /* ── 불러오기 ── */
  async function load() {
    try { const [r, c, k, p] = await Promise.all([be.runs(), be.config(), be.cases(), be.profiles()]); S.runs = r; S.cfg = c; S.cases = k; S.people = p; S.loaded = true;
      PE.evaluators.splice(0, PE.evaluators.length, ...p.filter(x => x.status === 'approved').map(x => x.name)); const n = p.filter(x => x.status === 'pending').length, el = $('#pendCnt'); el.hidden = !(isAdmin() && n); el.textContent = n; } catch (e) { console.error(e); }
  }
  const idle = () => { const a = document.activeElement; return $('#modal').hidden && !(a && a.closest && a.closest('main') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  const redraw = () => { if (['pAuto', 'pCmp', 'pAdmin'].includes(curTab) && idle()) { const y = scrollY; rerender(); scrollTo(0, y); } };
  PE.onRemote = async t => { if (t === 'all' && isAdmin()) be.fn('status').then(r => { S.aiKey = r.ai_key; redraw(); }).catch(() => {}); await load(); redraw(); };
  let polling = false; const poll = async () => { if (polling || document.hidden || !S.loaded) return; const l = S.runs.filter(r => r.status === 'running'); if (!l.length) return; polling = true; let ch = false; for (const r of l) try { if ((await be.fn('check', { run_id: r.id })).status !== 'running') { ch = true; toast(`${r.company} 자동평가가 끝났어요`); } } catch (e) { console.error(e); } polling = false; if (ch) { await load(); redraw(); } };
  setInterval(poll, be.pollMs || 60000); setInterval(() => { if (!document.hidden && S.loaded) PE.onRemote('poll'); }, 60000);
  Object.assign(PE.tabs, { pAuto: renderAuto, pCmp: renderCmp, pAdmin: renderAdmin });
})();
