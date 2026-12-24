'use strict';
/* 로그인 · 승인 대기 · 서버 동기화 */
const PE = window.PE = { evaluators: [], tabs: {}, me: null, be: window.PE_BACKEND };
(() => {
  const q = s => document.querySelector(s), be = PE.be, SEP = '\u0001';
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── 로그인 화면 ── */
  const gate = html => { document.body.classList.add('gated'); q('#gate').hidden = false; q('#gateBox').innerHTML = html; const f = q('#gateBox input'); if (f) f.focus(); };
  const busy = async (form, fn) => { const b = form.querySelector('button.pri'), m = form.querySelector('.gmsg'), t = b.textContent; b.disabled = true; b.textContent = '처리 중…'; m.textContent = '';
    try { await fn(new FormData(form)); } catch (e) { m.textContent = e.message; } finally { b.disabled = false; b.textContent = t; } };
  const demoBox = () => be.demo ? `<div class="gdemo"><b>체험판이에요.</b> 이 PC 브라우저 안에서만 움직이고 서버로 보내지 않아요.<div class="bar">${be.demo.map(d => `<button type="button" class="small" data-demo="${h(d.email)}">${h(d.label)}</button>`).join('')}</div></div>` : '';
  function login() {
    gate(`<h1>로그인</h1><form id="gf"><label>이메일<input name="email" type="email" required autocomplete="username"></label><label>비밀번호<input name="pw" type="password" required autocomplete="current-password"></label>
      <p class="gmsg" role="alert"></p><button class="pri">로그인</button></form><p class="galt">계정이 없나요? <button type="button" class="lnk" id="gSwap">회원가입 신청</button></p><p class="gsub">비밀번호를 잊었으면 관리자에게 초기화를 요청하세요.</p>${demoBox()}`);
    q('#gf').onsubmit = e => { e.preventDefault(); busy(e.target, async d => { await be.signIn(d.get('email').trim(), d.get('pw')); await boot(); }); };
    q('#gSwap').onclick = signup;
    q('#gateBox').querySelectorAll('[data-demo]').forEach(b => b.onclick = async () => { await be.signIn(b.dataset.demo, 'demo'); await boot(); });
  }
  function signup() {
    gate(`<h1>회원가입 신청</h1><form id="gf"><label>이름<input name="name" required maxlength="40" autocomplete="name"></label><label>소속 · 직책<input name="dept" maxlength="60" placeholder="예) 안전보건기획팀 책임"></label><label>이메일<input name="email" type="email" required autocomplete="username"></label>
      <label>비밀번호 (8자 이상)<input name="pw" type="password" required minlength="8" autocomplete="new-password"></label><label>비밀번호 확인<input name="pw2" type="password" required autocomplete="new-password"></label>
      <p class="gmsg" role="alert"></p><button class="pri">가입 신청</button></form><p class="galt">이미 계정이 있나요? <button type="button" class="lnk" id="gSwap">로그인</button></p><p class="gsub">신청하면 관리자가 확인한 뒤 승인해요. 승인 전에는 자료를 볼 수 없어요.</p>`);
    q('#gf').onsubmit = e => { e.preventDefault(); busy(e.target, async d => { if (d.get('pw') !== d.get('pw2')) throw new Error('비밀번호가 서로 달라요.'); if (!d.get('name').trim()) throw new Error('이름을 적어 주세요.');
      await be.signUp({ email: d.get('email').trim(), password: d.get('pw'), name: d.get('name').trim(), dept: d.get('dept').trim() }); await boot(); }); };
    q('#gSwap').onclick = login;
  }
  function changePw(forced) {
    gate(`<h1>비밀번호 변경</h1>${forced ? '<p>관리자가 준 임시 비밀번호로 로그인했어요. 새 비밀번호를 정해 주세요.</p>' : ''}<form id="gf"><input name="u" type="text" autocomplete="username" value="${h(PE.me.email)}" hidden><label>새 비밀번호 (8자 이상)<input name="pw" type="password" required minlength="8" autocomplete="new-password"></label><label>새 비밀번호 확인<input name="pw2" type="password" required autocomplete="new-password"></label>
      <p class="gmsg" role="alert"></p><button class="pri">변경</button></form>${forced ? '' : '<p class="galt"><button type="button" class="lnk" id="gBack">취소</button></p>'}`);
    q('#gf').querySelector('[name=pw]').focus();
    q('#gf').onsubmit = e => { e.preventDefault(); busy(e.target, async d => { if (d.get('pw') !== d.get('pw2')) throw new Error('비밀번호가 서로 달라요.'); await be.setPassword(d.get('pw')); location.reload(); }); };
    if (!forced) q('#gBack').onclick = () => { q('#gate').hidden = true; document.body.classList.remove('gated'); };
  }
  const notice = (t, m, btn = '') => { gate(`<h1>${t}</h1><p>${m}</p><div class="bar">${btn}<button type="button" id="gOut">로그아웃</button></div>`); q('#gOut').onclick = async () => { await be.signOut(); location.reload(); }; const r = q('#gRe'); if (r) r.onclick = () => location.reload(); };

  /* ── 서버 자료 ↔ 화면 자료 ── */
  const snap = new Map(); let lastRev = 0, st = null, state = 'ok', lastSaved = '', timer = null, chain = Promise.resolve(), started = false;
  const ARR = ['evals', 'ev27', 'sched'], MAP = ['companies', 'contacts', 'holidays'], ONE = ['set', 'meta'];
  const canon = v => v && typeof v === 'object' ? (Array.isArray(v) ? '[' + v.map(x => canon(x ?? null)).join() + ']' : '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join() + '}') : JSON.stringify(v ?? null);
  const items = () => { const m = new Map();
    for (const c of ARR) for (const x of st[c] || []) if (x && x.id) m.set(c + SEP + x.id, x);
    for (const c of MAP) for (const [k, x] of Object.entries(st[c] || {})) m.set(c + SEP + k, x);
    for (const c of ONE) if (st[c] != null) m.set(c + SEP + c, st[c]);
    return m; };
  const put = (c, id, d) => {
    if (c === 'targets') { const i = PE.targets.findIndex(t => t.biz === id); if (i < 0) PE.targets.push(d); else PE.targets[i] = d; return; }
    if (ARR.includes(c)) { const a = st[c] = st[c] || [], o = a.find(x => x.id === id); if (o) { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, d); } else a.push(d); }
    else if (MAP.includes(c)) (st[c] = st[c] || {})[id] = d; else st[c] = d; };
  const drop = (c, id) => { if (c === 'targets') { const i = PE.targets.findIndex(t => t.biz === id); if (i >= 0) PE.targets.splice(i, 1); } else if (ARR.includes(c)) st[c] = (st[c] || []).filter(x => x.id !== id); else if (MAP.includes(c)) delete (st[c] || {})[id]; };
  const local = (c, id) => ARR.includes(c) ? (st[c] || []).find(x => x.id === id) : MAP.includes(c) ? (st[c] || {})[id] : st[c];
  // 같은 기록을 여럿이 고치면 칸 단위로 합침. 정말 같은 칸을 고쳤을 때만 내 것을 우선
  const STAMP = ['updated', 'savedAt', 'upd'];
  function merge3(b, m, t, clash, key) {
    if (canon(m) === canon(b)) return t; if (canon(t) === canon(b) || canon(t) === canon(m)) return m;
    const ob = x => x && typeof x === 'object';
    if (key !== 'saved' && ob(m) && ob(t) && Array.isArray(m) === Array.isArray(t)) { const o = Array.isArray(m) ? [] : {}, bb = ob(b) ? b : {};
      for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) { const v = merge3(bb[k], m[k], t[k], clash, k); if (v !== undefined) o[k] = v; }
      if (Array.isArray(o)) for (let i = 0; i < o.length; i++) o[i] = o[i] ?? null; return o; }
    if (!STAMP.includes(key)) clash.push(key); return m;
  }
  function applyRow(r, touched) {
    const k = r.coll + SEP + r.id, s = snap.get(k); if (s && s.ver >= r.ver) return;
    const cur = r.coll === 'targets' ? null : local(r.coll, r.id), json = cur === undefined || cur === null ? null : JSON.stringify(cur);
    const dirty = r.coll !== 'targets' && (s && !s.deleted ? json !== s.json : json !== null);
    touched.add(k);
    if (dirty && json !== null && !r.deleted) {
      const clash = [], base = s && s.json ? JSON.parse(s.json) : {}; put(r.coll, r.id, merge3(base, JSON.parse(json), r.data, clash));
      if (clash.length && r.coll === 'ev27') toast(`${r.updated_name || '다른 평가자'}님과 같은 칸을 동시에 고쳐서 내 내용으로 저장했어요`);
      snap.set(k, { json: JSON.stringify(r.data), ver: r.ver }); PE.changed(); return;
    }
    if (dirty && json !== null && r.deleted) { snap.set(k, { json: '', ver: r.ver, deleted: true }); PE.changed(); return; }   // 내가 고치는 중이면 살려 둠
    if (dirty && json === null) { snap.set(k, { json: JSON.stringify(r.data), ver: r.ver }); PE.changed(); return; }            // 내가 지운 것
    if (r.deleted) { drop(r.coll, r.id); snap.set(k, { json: '', ver: r.ver, deleted: true }); }
    else { put(r.coll, r.id, r.data); const v = r.coll === 'targets' ? r.data : local(r.coll, r.id); snap.set(k, { json: JSON.stringify(v), ver: r.ver }); }
  }
  const diff = () => { const out = [], now = items();
    for (const [k, x] of now) { const j = JSON.stringify(x), s = snap.get(k); if (!s || s.deleted || s.json !== j) { const [coll, id] = k.split(SEP); if (coll === 'set' && PE.me.role !== 'admin' || coll === 'meta' && PE.me.role !== 'admin') continue; out.push({ coll, id, data: JSON.parse(j), ver: s ? s.ver : 0, _j: j, _k: k }); } }
    for (const [k, s] of snap) if (!s.deleted && !now.has(k)) { const [coll, id] = k.split(SEP); if (coll === 'targets') continue; out.push({ coll, id, data: {}, deleted: true, ver: s.ver, _k: k }); }
    return out; };
  const serial = fn => (chain = chain.then(fn, fn));
  const setState = s => { state = s; const el = q('#stSaved'); if (el) { el.textContent = PE.syncText(); el.classList.toggle('syncbad', s === 'err'); } };
  PE.syncText = () => state === 'err' ? '서버에 저장하지 못했어요 · 자동으로 다시 시도 중' : state === 'wait' ? '저장 중…' : lastSaved ? `※서버에 저장됨 : ${lastSaved}` : '서버와 연결됨';
  const PKEY = () => 'pe_pending_' + PE.me.id;
  PE.changed = () => { if (!started) return; setState(state === 'err' ? 'err' : 'wait'); clearTimeout(timer); timer = setTimeout(() => serial(push), 600); };
  PE.pending = () => !!st && started && diff().length > 0;
  async function push() {
    const list = diff(); if (!list.length) { setState('ok'); return; }
    try {
      const touched = new Set(); let conflict = false;
      for (let i = 0; i < list.length; i += 100) {
        const part = list.slice(i, i + 100), res = await be.save(part.map(({ _j, _k, ...x }) => x));
        const by = new Map(res.map(r => [r.coll + SEP + r.id, r]));
        for (const x of part) { const r = by.get(x._k); if (!r) { if (x.deleted) snap.delete(x._k); continue; } if (r.ok) snap.set(x._k, { json: x._j || '', ver: r.ver, deleted: !!x.deleted }); else { conflict = true; applyRow(r.row, touched); } }
      }
      localDel(PKEY()); lastSaved = new Date().toLocaleString('ko-KR'); if (touched.size) refresh(touched);
      if (conflict || diff().length) PE.changed(); else setState('ok');
    } catch (e) {
      if (/승인된 회원만|JWT|로그인/.test(e.message)) { const me = await be.me().catch(() => PE.me); if (!me || me.status !== 'approved') { started = false; location.reload(); return; } }
      if (/관리자만/.test(e.message)) alert('관리자만 바꿀 수 있는 자료가 섞여 있어 저장하지 못했어요. 화면을 새로 고치면 서버에 저장된 내용으로 돌아가요.');
      localSet(PKEY(), JSON.stringify(list.map(x => ({ coll: x.coll, id: x.id, data: x.data, deleted: !!x.deleted, base: (snap.get(x._k) || {}).json || '' }))));
      setState('err'); console.error(e); clearTimeout(timer); timer = setTimeout(() => serial(push), 6000);
    }
  }
  const localSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, localGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, localDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
  async function pull() {
    let rows; try { rows = await be.pull(lastRev); } catch (e) { console.error(e); return; }
    if (state === 'err') { clearTimeout(timer); timer = setTimeout(() => serial(push), 100); }
    const touched = new Set(); for (const r of rows) { applyRow(r, touched); lastRev = Math.max(lastRev, r.rev); }
    if (touched.size) refresh(touched);
  }
  PE.sync = () => serial(pull);
  PE.flush = async () => { clearTimeout(timer); await serial(push); if (PE.pending()) throw new Error('저장하지 못한 내용이 있어요. 인터넷 연결을 확인해 주세요.'); };
  function refresh(touched) {
    updateInfo();
    if (curTab === 'p27' && cur27) {
      const id = cur27.id; if (!store.ev27.includes(cur27)) { cur27 = null; render27(); toast('보고 있던 평가를 다른 사람이 삭제했어요'); return; }
      if (!touched.has('ev27' + SEP + id)) return;
      cur27.res = cur27.res || {}; cur27.memo = cur27.memo || {}; cur27.gap = cur27.gap || {};
      const set = (el, v) => { if (el !== document.activeElement && el.value !== (v ?? '')) el.value = v ?? ''; };
      $$('#e27Edit [data-gap]').forEach(el => { const v = cur27.gap[el.dataset.gap] ?? ''; if (el.tagName === 'SELECT' && ![...el.options].some(o => o.value === v)) el.add(new Option(v, v)); set(el, v); });
      $$('#e27Edit [data-memo]').forEach(el => set(el, cur27.memo[el.dataset.memo]));
      $$('#e27Edit [data-att]').forEach(el => { const [a, i, j] = el.dataset.att.split('.'); const v = ((cur27.att[a] || [])[+i] || [])[+j]; set(el, v); if (v) el.closest('.ar').hidden = false; });
      set($('#e27Op'), cur27.opinion); set($('#e27Date'), cur27.date); refreshSegs(); upd27(); return;
    }
    const a = document.activeElement; if (!$('#modal').hidden || (a && a.closest && a.closest('main') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    rerender();
  }

  /* ── 시작 ── */
  PE.initialStore = def => { st.set = Object.assign(JSON.parse(JSON.stringify(def)), st.set || {}); st.companies = st.companies || {}; st.evals = st.evals || []; st.ev27 = st.ev27 || [];
    snap.has('set' + SEP + 'set') && (snap.get('set' + SEP + 'set').json = JSON.stringify(st.set)); 
    try { Object.assign(st, { ui27: JSON.parse(localGet('pe_ui27') || 'null') || {} }); } catch (e) {} st.me = PE.me.name; return st; };
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); if (window.PE_INLINE) { s.textContent = window.PE_INLINE[src]; document.body.appendChild(s); ok(); return; } s.src = src; s.onload = ok; s.onerror = () => no(new Error('화면 파일을 불러오지 못했어요. 새로 고쳐 주세요.')); document.body.appendChild(s); });
  PE.script = script;
  const inject = (id, text, type) => { const s = document.createElement('script'); s.type = type; s.id = id; s.textContent = text; document.body.appendChild(s); };
  async function boot() {
    PE.me = await be.me(); if (!PE.me) return login();
    const m = PE.me;
    if (m.status === 'pending') return notice('승인을 기다리는 중이에요', `${h(m.name)}님의 가입 신청이 접수됐어요. 관리자가 승인하면 바로 쓸 수 있어요.`, '<button type="button" class="pri" id="gRe">승인됐는지 확인</button>');
    if (m.status !== 'approved') return notice('이용할 수 없는 계정이에요', '가입이 승인되지 않았거나 이용이 중지됐어요. 관리자에게 문의해 주세요.');
    if (m.must_change) return changePw(true);
    gate('<p class="gload">평가 자료를 불러오는 중…</p>');
    const [form, rows, people] = await Promise.all([be.form(), be.pull(0), be.profiles()]);
    document.body.classList.toggle('isadmin', m.role === 'admin');
    if (!form.chk27 || !form.pdftpl27 || !form.tpl27) return m.role === 'admin' ? setup() : notice('아직 준비 중이에요', '관리자가 평가표와 업체 목록을 올리면 쓸 수 있어요.', '<button type="button" class="pri" id="gRe">다시 확인</button>');
    PE.evaluators.push(...people.filter(p => p.status === 'approved').map(p => p.name));
    st = {}; PE.targets = [];
    for (const r of rows) { applyRow(r, new Set()); lastRev = Math.max(lastRev, r.rev); }
    inject('chk27', JSON.stringify(form.chk27), 'application/json'); inject('pdftpl27', JSON.stringify(form.pdftpl27), 'application/json'); inject('tpl27', form.tpl27, 'application/octet-stream'); inject('tgt27', JSON.stringify(PE.targets), 'application/json');
    await script('app.js');
  }
  PE.ready = () => { // app.js 끝에서 호출
    TGT27.length = 0; TGT27.push(...PE.targets); PE.targets = TGT27;
    started = true;
    try { const p = JSON.parse(localGet(PKEY()) || '[]'); for (const x of p) { const cur = items().get(x.coll + SEP + x.id); if (x.deleted) { drop(x.coll, x.id); continue; } put(x.coll, x.id, cur ? merge3(x.base ? JSON.parse(x.base) : {}, x.data, JSON.parse(JSON.stringify(cur)), []) : x.data); } if (p.length) { toast('지난번에 저장하지 못한 내용을 다시 저장해요'); } } catch (e) { console.error(e); }
    PE.changed(); updateInfo(); showTab('pHome');
    if (innerWidth < 1100) $('#railMenu').click();
    $('#uName').textContent = `${PE.me.name}${PE.me.role === 'admin' ? ' · 관리자' : ''}`; $('#uName').title = '비밀번호 변경'; $('#uName').onclick = () => changePw(false);
    $('#uOut').onclick = async () => { flush27(); try { await PE.flush(); } catch (e) { if (!confirm(e.message + '\n그래도 로그아웃할까요?')) return; } started = false; await be.signOut(); location.reload(); };
    q('#gate').hidden = true; document.body.classList.remove('gated');
    window.addEventListener('beforeunload', e => { localSet('pe_ui27', JSON.stringify(store.ui27 || {})); if (PE.pending()) { serial(push); e.preventDefault(); } });
    be.watch(t => { if (t === 'records') PE.sync(); else PE.onRemote && PE.onRemote(t); });
    setInterval(() => { if (!document.hidden) PE.sync(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) PE.sync(); });
    PE.onRemote && PE.onRemote('all');
  };
  /* 처음 한 번: 관리자가 초기 데이터 올리기 */
  function setup() {
    gate(`<h1>초기 데이터 올리기</h1><p>처음 한 번만 해요. 받아 두신 <b>초기데이터.json</b>(평가표 양식, '27 평가대상, '26 평가결과)을 골라 주세요.</p><p>업체가 낸 엑셀·PDF·한글 같은 자료는 여기에 넣지 않아요. 이 단계를 마친 뒤 <b>AI 자동평가</b> 화면에 넣어 주세요.</p><form id="gf"><label>파일<input type="file" name="f" accept=".json" required></label><p class="gmsg" role="alert"></p><button class="pri">올리기</button></form>`);
    q('#gf').onsubmit = e => { e.preventDefault(); busy(e.target, async d => { await PE.importInit(await d.get('f').text(), t => { const m = q('.gmsg'); if (m) m.textContent = t; }); location.reload(); }); };
  }
  PE.importInit = async (text, step) => {
    let o; try { o = JSON.parse(text); } catch (e) { throw new Error('파일을 읽을 수 없어요. 보안(DRM)이 걸렸는지 확인해 주세요.'); }
    if (o.app !== 'partner-eval-init' || !o.form || !o.form.chk27) throw new Error('초기데이터 파일이 아니에요.');
    if (!o.form.chk27.cfg) throw new Error('예전에 받은 초기데이터 파일이에요. 새로 받은 파일을 올려 주세요.');
    const vers = new Map([...snap].map(([k, s]) => [k, s.ver])); if (!vers.size) for (const r of await be.pull(0)) vers.set(r.coll + SEP + r.id, r.ver);
    const it = [...o.targets.map(t => ['targets', t.biz, t]), ...o.companies.map(c => ['companies', c.key, c]), ...o.evals.map(e => ['evals', e.id, e]), ['meta', 'meta', o.meta || {}]].map(([coll, id, data]) => ({ coll, id, data, ver: vers.get(coll + SEP + id) || 0 }));
    for (let i = 0; i < it.length; i += 100) { step(`업체·평가 자료 올리는 중 ${Math.min(i + 100, it.length)} / ${it.length}`); const r = await be.save(it.slice(i, i + 100)); if (r.some(x => !x.ok)) throw new Error('다른 사람이 자료를 고치는 중이에요. 다시 시도해 주세요.'); }
    const fv = await be.formVers(); for (const k of ['pdftpl27', 'tpl27', 'chk27']) { step(`평가표 양식 올리는 중 (${k})`); const r = await be.save([{ coll: 'form', id: k, data: o.form[k], ver: fv[k] || 0 }]); if (!r[0].ok) throw new Error('양식을 저장하지 못했어요. 다시 시도해 주세요.'); }
  };
  window.addEventListener('DOMContentLoaded', () => { if (!be) return gate('<h1>아직 연결 전이에요</h1><p>config.js에 Supabase 주소와 공개 키를 넣으면 로그인 화면이 나와요.</p>'); boot().catch(e => { console.error(e); notice('연결하지 못했어요', h(e.message), '<button type="button" class="pri" id="gRe">다시 시도</button>'); }); });
})();
