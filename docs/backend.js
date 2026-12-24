'use strict';
/* Supabase 연결부. 화면 코드는 PE.be 의 함수만 불러요. */
(() => {
  const C = window.PE_CONFIG || {};
  if (window.PE_BACKEND || !C.url || !C.key) return;
  const sb = supabase.createClient(C.url, C.key);
  const KO = [[/invalid login credentials/i, '이메일이나 비밀번호가 맞지 않아요.'], [/already registered/i, '이미 가입한 이메일이에요. 로그인해 주세요.'], [/password should be/i, '비밀번호가 너무 짧거나 단순해요.'],
    [/different from the old/i, '지금 비밀번호와 다른 비밀번호를 써 주세요.'], [/email not confirmed/i, '이메일 확인이 필요해요. 관리자에게 알려 주세요.'], [/rate limit/i, '요청이 너무 많아요. 잠시 뒤 다시 시도해 주세요.'], [/failed to fetch|network|load failed/i, '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.'],
    [/validate email|invalid format|email address.*invalid/i, '이메일 주소를 확인해 주세요.']];
  const ko = m => { const h = KO.find(([r]) => r.test(m)); return h ? h[1] : m; };
  const ok = r => { if (r.error) throw new Error(ko(r.error.message || '알 수 없는 오류')); return r.data; };
  const all = async q => { const out = []; for (let i = 0; ; i += 1000) { const d = ok(await q().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } };
  window.PE_BACKEND = {
    async me() { const { data } = await sb.auth.getSession(); if (!data.session) return null; return ok(await sb.from('profiles').select('*').eq('id', data.session.user.id).maybeSingle()); },
    async signUp({ email, password, name, dept }) { const d = ok(await sb.auth.signUp({ email, password, options: { data: { name, dept } } })); if (!d.session) throw new Error('가입 신청은 됐지만 이메일 확인 설정이 켜져 있어요. 관리자에게 알려 주세요.'); },
    async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); },
    async signOut() { await sb.auth.signOut({ scope: 'local' }); },
    async setPassword(password) { ok(await sb.auth.updateUser({ password })); ok(await sb.rpc('password_changed')); },
    async form() { const d = ok(await sb.from('records').select('id,data').eq('coll', 'form').eq('deleted', false)); return Object.fromEntries(d.map(r => [r.id, r.data])); },
    async formVers() { return Object.fromEntries(ok(await sb.from('records').select('id,ver').eq('coll', 'form')).map(r => [r.id, r.ver])); },
    async pull(since) { const out = []; let rev = since; for (;;) { const d = ok(await sb.from('records').select('coll,id,data,deleted,ver,rev,updated_name').neq('coll', 'form').gt('rev', rev).order('rev').limit(500)); out.push(...d); if (d.length < 500) return out; rev = d[d.length - 1].rev; } },
    async save(items) { return ok(await sb.rpc('save_records', { p_items: items })); },
    watch(fn) { const ch = sb.channel('pe'); for (const t of ['records', 'ai_runs', 'profiles']) ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => fn(t)); ch.subscribe(); },
    async profiles() { return all(() => sb.from('profiles').select('*').order('created_at', { ascending: false }).order('id')); },
    async setStatus(id, status) { ok(await sb.rpc('set_member_status', { p_id: id, p_status: status })); },
    async config() { return ok(await sb.from('app_config').select('*').eq('id', 1).single()); },
    async setConfig(c) { const d = ok(await sb.from('app_config').update(c).eq('id', 1).select('id')); if (!d.length) throw new Error('관리자만 바꿀 수 있어요.'); },
    async runs() { return all(() => sb.from('ai_runs').select('id,biz,company,trade,files,status,model,est_usd,spent_usd,result,error,eval_id,created_by,created_name,created_at,started_at,finished_at').order('created_at', { ascending: false }).order('id')); },
    async createRun(run, blobs, onStep) {
      for (let i = 0; i < blobs.length; i++) { onStep(i); ok(await sb.storage.from('evidence').upload(run.files[i].path, blobs[i], { contentType: blobs[i].type || 'application/octet-stream' })); }
      ok(await sb.from('ai_runs').insert(run));
    },
    async fileUrl(path) { return ok(await sb.storage.from('evidence').createSignedUrl(path, 300)).signedUrl; },
    async fn(action, p = {}) {
      const { data, error } = await sb.functions.invoke('partner-eval', { body: { action, ...p } });
      if (error) { let m = ''; try { m = (await error.context.json()).error; } catch (e) {} throw new Error(m || '서버 함수(partner-eval)에 연결하지 못했어요. 배포 여부를 확인해 주세요.'); }
      return data;
    },
    async linkRun(run, ev) { ok(await sb.rpc('link_run', { p_run: run, p_eval: ev || '' })); },
    async cases() { return all(() => sb.from('ai_cases').select('*').order('id', { ascending: false })); },
    async addCase(c) { ok(await sb.from('ai_cases').insert(c)); },
    async delCase(id) { ok(await sb.from('ai_cases').delete().eq('id', id)); },
    async history() { return ok(await sb.from('record_history').select('id,coll,rid,data,kind,updated_name,updated_at,changed_name,changed_at').neq('coll', 'form').order('id', { ascending: false }).limit(200)); },
    async restore(id) { ok(await sb.rpc('restore_record', { p_history: id })); }
  };
})();
