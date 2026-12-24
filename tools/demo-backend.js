'use strict';
/* 체험판용 가짜 서버. 자료는 브라우저 메모리(가능하면 localStorage)에만 있어요. AI 결과는 예시로 만든 가짜예요. */
(() => {
  const KEY = 'pe_demo_v1', I = window.PE_INIT, now = () => new Date().toISOString(), clone = x => JSON.parse(JSON.stringify(x)), uid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
  let D, me = null; const blobs = {};
  const crits = I.form.chk27.groups.flatMap(g => g.subs.flatMap(s => s.crit.map((c, i) => ({ id: `${s.code}#${i + 1}`, s, c, i }))));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const site = c => /게시|현장 확인|표본현장|면담|인터뷰/.test(c.c.e);
  const fake = (name, q) => ({ form: I.form.chk27.ver, doc_company: name, company_match: '일치', missing: 0, summary: '[예시 결과] 실제 AI 분석이 아니라 화면을 보여주려고 만든 가짜 결과예요.\n방침과 조직 관련 서류는 대체로 갖춰져 있고, 전년도 성과측정과 재발방지대책의 이행 근거가 부족한 것으로 가정했어요.', missing_docs: ['[예시] 하반기 안전보건목표 성과측정 자료', '[예시] 비상대응 훈련 결과보고서'],
    results: crits.map(c => { const v = site(c) ? '현장확인' : rnd() < q ? '확인' : '미흡'; return { id: c.id, verdict: v, evidence: v === '확인' ? '[예시] 요구하는 내용이 문서에 적혀 있고 승인 서명이 있어요.' : '', source: v === '확인' ? `[예시] 제출자료.pdf ${1 + (rnd() * 40 | 0)}쪽` : '', reason: v === '확인' ? '[예시] 기준의 요건을 모두 충족해요.' : v === '미흡' ? '[예시] 관련 서류는 있으나 일부 요건을 확인할 수 없어요.' : '[예시] 현장에서 직접 확인해야 하는 기준이에요.' }; }) });
  const rec = (coll, id, data) => { D.rev++; D.rec[coll + '\u0001' + id] = { coll, id, data, deleted: false, ver: 1, rev: D.rev, updated_name: '체험판' }; };
  function init() {
    const u = (email, name, dept, role, status) => ({ id: uid(), email, name, dept, role, status, must_change: false, created_at: now(), pw: 'demo' });
    D = { rev: 0, rec: {}, users: [u('admin@demo', '관리자(나)', '안전보건기획팀', 'admin', 'approved'), u('kim@demo', '김평가', '안전보건기획팀', 'evaluator', 'approved'), u('lee@demo', '이신규', '토목안전팀', 'evaluator', 'pending'), u('park@demo', '박신청', '건축안전팀', 'evaluator', 'pending')], hist: [], runs: [], cases: [], cfg: { ai_enabled: true, ai_model: 'claude-opus-5-6', ai_month_cap_usd: 20, krw_rate: 1500 } };
    I.targets.forEach(t => rec('targets', t.biz, t)); I.companies.forEach(c => rec('companies', c.key, c)); I.evals.forEach(e => rec('evals', e.id, e)); rec('meta', 'meta', I.meta || {});
    [['0000000001', '[예시] 가나건설(주)', '철콘(건축)', '철근콘크리트(건축)', .88, '2026-12-08'], ['0000000002', '[예시] 다라전기(주)', '일반전기', '일반전기공사', .72, '2026-12-10'], ['0000000003', '[예시] 마바설비(주)', '기계소화', '기계소화설비', .6, '2026-12-15'], ['0000000004', '[예시] 사아토건(주)', '토공사(건축)', '토공사(건축)', .8, '']].forEach(([biz, name, tr, trade, q, date], n) => {
      rec('targets', biz, { biz, name, trade: tr, cat: '예시 업체', last: '', lastG: '' }); const result = fake(name, q), by = Object.fromEntries(result.results.map(r => [r.id, r.verdict])), eid = 'qdemo' + n;
      if (date) { const res = {}, memo = {}; crits.forEach(c => { const a = by[c.id]; let v = a === '현장확인' ? (rnd() < q ? '확인' : '미흡') : rnd() < .11 ? (a === '확인' ? '미흡' : '확인') : a; (res[c.s.code] = res[c.s.code] || [])[c.i] = v; if (a !== '현장확인' && a !== v) memo[c.s.code] = '[예시] 담당자 면담에서 추가로 확인한 내용을 반영함'; });
        const core = { form: I.form.chk27.ver, gap: { name, biz: biz.replace(/(...)(..)(.....)/, '$1-$2-$3'), trade }, date, att: { l: [['', '김평가'], ['', ''], ['', '']], p: [['', ''], ['', ''], ['', '']] }, res, memo, opinion: '[예시] 체험용 평가예요.' };
        rec('ev27', eid, { id: eid, created: date, updated: date, key: biz, ...clone(core), saved: { ...clone(core), savedAt: date } }); }
      D.runs.push({ id: uid(), biz, company: name, trade: tr, files: [{ name: '제출자료.pdf', path: '', kind: 'pdf', pages: 40 + n * 25, size: 5e6, gone: true }], status: 'done', model: 'claude-opus-5-6', est_usd: 0, spent_usd: .66 + n * .2, result, error: null, eval_id: null, created_by: D.users[1].id, created_name: '김평가', created_at: now(), started_at: now(), finished_at: now() }); });
  }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...D, rec: Object.fromEntries(Object.entries(D.rec).filter(([, r]) => r.ver > 1 || !['companies', 'evals', 'targets', 'meta'].includes(r.coll))), base: true })); } catch (e) {} };
  init(); try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.base) D = { ...s, rec: { ...D.rec, ...s.rec } }; } catch (e) {}
  const SKEY = KEY + '_me'; let sess = null; try { sess = sessionStorage.getItem(SKEY); } catch (e) {} const setS = v => { sess = v; try { v ? sessionStorage.setItem(SKEY, v) : sessionStorage.removeItem(SKEY); } catch (e) {} };
  const cur = () => D.users.find(u => u.id === sess), adm = () => { if (cur().role !== 'admin') throw new Error('관리자만 할 수 있어요'); };
  window.PE_BACKEND = {
    demo: [{ email: 'admin@demo', label: '관리자로 보기' }, { email: 'kim@demo', label: '평가자로 보기' }, { email: 'lee@demo', label: '승인 대기 회원으로 보기' }], pollMs: 3000,
    async me() { return cur() ? clone(cur()) : null; }, async signIn(e, p) { const u = D.users.find(x => x.email === e && x.pw === p); if (!u) throw new Error('이메일이나 비밀번호가 맞지 않아요.'); setS(u.id); }, async signOut() { setS(null); },
    async signUp({ email, password, name, dept }) { if (D.users.some(u => u.email === email)) throw new Error('이미 가입한 이메일이에요. 로그인해 주세요.'); const u = { id: uid(), email, name, dept, role: 'evaluator', status: 'pending', must_change: false, created_at: now(), pw: password }; D.users.push(u); keep(); setS(u.id); }, async setPassword(p) { Object.assign(cur(), { pw: p, must_change: false }); keep(); },
    async form() { return I.form; }, async formVers() { return {}; }, async pull(since) { return clone(Object.values(D.rec).filter(r => r.rev > since && r.coll !== 'form').sort((a, b) => a.rev - b.rev)); },
    async save(items) { const o = items.map(x => { const k = x.coll + '\u0001' + x.id, r = D.rec[k]; if (r && r.ver !== x.ver) return { coll: x.coll, id: x.id, ok: false, row: clone(r) }; if (r) D.hist.unshift({ id: Date.now() + Math.random(), coll: x.coll, rid: x.id, data: clone(r.data), was: r.deleted, kind: x.deleted ? '삭제' : '수정', changed_name: cur().name, changed_at: now() }); D.hist.length = Math.min(D.hist.length, 60); D.rev++; const n = D.rec[k] = { coll: x.coll, id: x.id, data: x.deleted && r ? r.data : clone(x.data), deleted: !!x.deleted, ver: r ? r.ver + 1 : 1, rev: D.rev, updated_name: cur().name }; return { coll: x.coll, id: x.id, ok: true, ver: n.ver, rev: n.rev }; }); keep(); return o; },
    watch() {}, async profiles() { return clone(D.users); }, async setStatus(id, s) { adm(); D.users.find(u => u.id === id).status = s; keep(); }, async config() { return clone(D.cfg); }, async setConfig(c) { adm(); Object.assign(D.cfg, c); keep(); }, async runs() { return clone(D.runs).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
    async createRun(run, bs, step) { bs.forEach((b, i) => { step(i); blobs[run.files[i].path] = b; }); D.runs.push({ ...run, status: 'draft', model: null, est_usd: 0, spent_usd: 0, result: null, error: null, eval_id: null, created_by: cur().id, created_name: cur().name, created_at: now() }); keep(); }, async fileUrl(p) { if (!blobs[p]) throw new Error('체험판에서는 새로 고치면 올린 파일이 사라져요.'); return URL.createObjectURL(blobs[p]); },
    async fn(a, p = {}) { const r = D.runs.find(x => x.id === p.run_id); if (a === 'status') return { ai_key: true };
      if (a === 'start') { Object.assign(r, { status: 'running', model: D.cfg.ai_model, started_at: now(), t0: Date.now(), est_usd: .4 }); keep(); return {}; }
      if (a === 'check') { if (r.status === 'running' && Date.now() - r.t0 > 4000) { Object.assign(r, { status: 'done', result: fake(r.company, .75), spent_usd: .4, finished_at: now() }); keep(); } return { status: r.status }; }
      if (a === 'delete') { D.runs = D.runs.filter(x => x !== r); keep(); return {}; } if (a === 'delete_files') { r.files.forEach(f => f.gone = true); keep(); return {}; }
      if (a === 'reset_password') { adm(); const u = D.users.find(x => x.id === p.user_id); u.pw = 'demo1234'; u.must_change = true; keep(); return { password: 'demo1234' }; } },
    async linkRun(id, e) { D.runs.find(r => r.id === id).eval_id = e; keep(); }, async cases() { return clone(D.cases); }, async addCase(c) { D.cases.unshift({ id: Date.now(), ...c, created_by: cur().id, created_name: cur().name }); keep(); }, async delCase(id) { D.cases = D.cases.filter(c => c.id !== id); keep(); }, async history() { return clone(D.hist); },
    async restore(id) { adm(); const h = D.hist.find(x => x.id === id), r = D.rec[h.coll + '\u0001' + h.rid]; D.rev++; Object.assign(r, { data: clone(h.data), deleted: h.was, ver: r.ver + 1, rev: D.rev }); keep(); }
  };
})();
