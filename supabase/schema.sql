-- 파트너사 이행수준평가 홈페이지 · DB 구조와 권한 규칙
-- Supabase [SQL Editor]에 전체를 붙여넣고 [Run]. 여러 번 실행해도 안전해요(데이터는 지워지지 않아요).

create sequence if not exists public.record_rev;

-- ── 회원 ─────────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  dept text not null default '',
  role text not null default 'evaluator' check (role in ('admin','evaluator')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','blocked')),
  must_change boolean not null default false,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

-- 가입하면 항상 '승인 대기 · 평가자'로만 등록 (가입자가 권한을 정할 수 없음)
create or replace function public.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, dept)
  values (new.id, coalesce(new.email,''), left(coalesce(new.raw_user_meta_data->>'name',''),40), left(coalesce(new.raw_user_meta_data->>'dept',''),60))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_signup on auth.users;
create trigger on_signup after insert on auth.users for each row execute function public.on_signup();

create or replace function public.is_approved() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved') $$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved' and role = 'admin') $$;
create or replace function public.my_name() returns text
language sql stable security definer set search_path = '' as
$$ select coalesce((select name from public.profiles where id = auth.uid()), '') $$;

-- 관리자 지정: SQL Editor에서만 실행 가능 →  select make_admin('내이메일');
create or replace function public.make_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set role = 'admin', status = 'approved', decided_at = now() where lower(email) = lower(trim(p_email));
  if not found then return '그 이메일로 가입한 사람이 없어요. 홈페이지에서 먼저 가입해 주세요.'; end if;
  return p_email || ' 님을 관리자로 지정했어요.';
end $$;

create or replace function public.set_member_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_status not in ('approved','rejected','blocked') then raise exception '잘못된 상태예요'; end if;
  if exists (select 1 from public.profiles where id = p_id and role = 'admin') then raise exception '관리자 계정의 상태는 바꿀 수 없어요'; end if;
  update public.profiles set status = p_status, decided_at = now() where id = p_id;
end $$;

create or replace function public.password_changed() returns void
language sql security definer set search_path = '' as
$$ update public.profiles set must_change = false where id = auth.uid() $$;

-- ── 평가 데이터 ───────────────────────────────────────
create table if not exists public.records (
  coll text not null, id text not null,
  data jsonb not null, deleted boolean not null default false,
  ver int not null default 1, rev bigint not null default nextval('public.record_rev'),
  updated_by uuid, updated_name text not null default '', updated_at timestamptz not null default now(),
  primary key (coll, id)
);
create index if not exists records_rev on public.records (rev);

create table if not exists public.record_history (
  id bigint generated always as identity primary key,
  coll text not null, rid text not null, ver int not null, data jsonb not null, deleted boolean not null,
  updated_name text not null default '', updated_at timestamptz, kind text not null, changed_name text not null default '', changed_at timestamptz not null default now()
);
create index if not exists record_history_rec on public.record_history (coll, rid, changed_at desc);

-- 저장은 이 함수로만. 다른 사람이 먼저 고친 기록이면 덮어쓰지 않고 충돌로 알려줌.
create or replace function public.save_records(p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare it jsonb; cur public.records; out jsonb := '[]'; v_del boolean; v_name text := public.my_name(); adm boolean := public.is_admin(); nr public.records;
begin
  if not public.is_approved() then raise exception '승인된 회원만 저장할 수 있어요'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then raise exception '한 번에 저장할 수 있는 건수를 넘었어요'; end if;
  perform pg_advisory_xact_lock(727001);            -- rev 순서 = 확정 순서
  for it in select * from jsonb_array_elements(p_items) loop
    v_del := coalesce((it->>'deleted')::boolean, false);
    if it->>'coll' not in ('companies','evals','ev27','contacts','sched','holidays','targets','set','meta','form') or coalesce(it->>'id','') = '' then raise exception '알 수 없는 자료 종류예요'; end if;
    if not adm and (it->>'coll' in ('targets','set','meta','form') or (v_del and it->>'coll' = 'companies')) then raise exception '관리자만 바꿀 수 있는 자료예요'; end if;
    if octet_length(it::text) > 6000000 then raise exception '자료 하나의 크기가 너무 커요'; end if;
    select * into cur from public.records where coll = it->>'coll' and id = it->>'id' for update;
    if found then
      if cur.ver <> coalesce((it->>'ver')::int, 0) then
        out := out || jsonb_build_object('coll', cur.coll, 'id', cur.id, 'ok', false, 'row', to_jsonb(cur)); continue;
      end if;
      -- 자동 저장이 잦으므로 10분에 한 번만 이전 내용을 남기고, 삭제는 항상 남김
      if v_del or not exists (select 1 from public.record_history h where h.coll = cur.coll and h.rid = cur.id and h.changed_at > now() - interval '10 minutes') then
        insert into public.record_history (coll, rid, ver, data, deleted, updated_name, updated_at, kind, changed_name)
        values (cur.coll, cur.id, cur.ver, cur.data, cur.deleted, cur.updated_name, cur.updated_at, case when v_del then '삭제' else '수정' end, v_name);
      end if;
      update public.records set data = case when v_del then cur.data else it->'data' end, deleted = v_del, ver = cur.ver + 1, rev = nextval('public.record_rev'),
        updated_by = auth.uid(), updated_name = v_name, updated_at = now() where coll = cur.coll and id = cur.id returning * into nr;
    else
      if v_del then continue; end if;
      insert into public.records (coll, id, data, updated_by, updated_name) values (it->>'coll', it->>'id', it->'data', auth.uid(), v_name) returning * into nr;
    end if;
    out := out || jsonb_build_object('coll', nr.coll, 'id', nr.id, 'ok', true, 'ver', nr.ver, 'rev', nr.rev);
  end loop;
  return out;
end $$;

create or replace function public.restore_record(p_history bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.record_history; cur public.records;
begin
  if not public.is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform pg_advisory_xact_lock(727001);
  select * into h from public.record_history where id = p_history;
  if not found then raise exception '기록을 찾지 못했어요'; end if;
  select * into cur from public.records where coll = h.coll and id = h.rid for update;
  insert into public.record_history (coll, rid, ver, data, deleted, updated_name, updated_at, kind, changed_name)
  values (cur.coll, cur.id, cur.ver, cur.data, cur.deleted, cur.updated_name, cur.updated_at, '되돌림', public.my_name());
  update public.records set data = h.data, deleted = h.deleted, ver = cur.ver + 1, rev = nextval('public.record_rev'),
    updated_by = auth.uid(), updated_name = public.my_name(), updated_at = now() where coll = h.coll and id = h.rid;
end $$;

-- ── AI 자동평가 ───────────────────────────────────────
create table if not exists public.app_config (
  id int primary key default 1 check (id = 1),
  ai_enabled boolean not null default true,
  ai_model text not null default 'claude-opus-5-6' check (ai_model in ('claude-opus-5-6','claude-sonnet-5-6')),
  ai_month_cap_usd numeric not null default 20 check (ai_month_cap_usd >= 0 and ai_month_cap_usd <= 5000),
  krw_rate numeric not null default 1500 check (krw_rate > 0)
);
insert into public.app_config (id) values (1) on conflict do nothing;

create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  biz text not null, company text not null, trade text not null default '',
  files jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft','preparing','running','done','failed')),
  model text, batch_id text, api_files jsonb not null default '[]',
  est_usd numeric not null default 0, spent_usd numeric not null default 0, usage jsonb,
  result jsonb, error text, eval_id text,
  created_by uuid not null default auth.uid(), created_name text not null default public.my_name(),
  created_at timestamptz not null default now(), started_at timestamptz, finished_at timestamptz
);
create index if not exists ai_runs_started on public.ai_runs (started_at);

create or replace function public.link_run(p_run uuid, p_eval text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_approved() then raise exception '승인된 회원만 할 수 있어요'; end if;
  update public.ai_runs set eval_id = nullif(p_eval,'') where id = p_run;
end $$;

-- 아래 3개는 서버 함수(Edge Function)만 호출
create or replace function public.ai_claim(p_run uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_runs set status = 'preparing', started_at = now(), error = null, result = null, batch_id = null
  where id = p_run and (status in ('draft','failed') or (status = 'preparing' and started_at < now() - interval '5 minutes'));
  return found;
end $$;
create or replace function public.ai_reserve(p_run uuid, p_est numeric, p_model text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cfg public.app_config; used numeric;
begin
  select * into cfg from public.app_config where id = 1 for update;
  select coalesce(sum(spent_usd + case when status = 'running' or (status = 'preparing' and id <> p_run) then est_usd else 0 end), 0) into used
    from public.ai_runs where started_at >= (date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul');
  if used + p_est > cfg.ai_month_cap_usd then return jsonb_build_object('ok', false, 'used', used, 'cap', cfg.ai_month_cap_usd); end if;
  update public.ai_runs set est_usd = p_est, model = p_model where id = p_run;
  return jsonb_build_object('ok', true, 'used', used, 'cap', cfg.ai_month_cap_usd);
end $$;
create or replace function public.ai_finish(p_run uuid, p_batch text, p_status text, p_result jsonb, p_cost numeric, p_usage jsonb, p_error text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.ai_runs set status = p_status, result = p_result, spent_usd = spent_usd + coalesce(p_cost,0), usage = p_usage, error = p_error, finished_at = now()
  where id = p_run and status = 'running' and batch_id = p_batch;
  return found;
end $$;

create table if not exists public.ai_cases (
  id bigint generated always as identity primary key,
  crit text not null, ai text not null default '', human text not null check (human in ('확인','미흡')), reason text not null check (length(reason) between 2 and 1000),
  created_by uuid not null default auth.uid(), created_name text not null default public.my_name(), created_at timestamptz not null default now()
);

-- ── 접근 권한 (RLS): 로그인 + 관리자 승인을 받아야만 보임 ───────────
alter table public.profiles enable row level security;
alter table public.records enable row level security;
alter table public.record_history enable row level security;
alter table public.app_config enable row level security;
alter table public.ai_runs enable row level security;
alter table public.ai_cases enable row level security;

revoke all on public.profiles, public.records, public.record_history, public.app_config, public.ai_runs, public.ai_cases from anon, authenticated;
revoke all on sequence public.record_rev from anon, authenticated;
grant select on public.profiles, public.records, public.record_history, public.app_config, public.ai_runs, public.ai_cases to authenticated;
grant update (ai_enabled, ai_model, ai_month_cap_usd, krw_rate) on public.app_config to authenticated;
grant insert (id, biz, company, trade, files) on public.ai_runs to authenticated;
grant insert (crit, ai, human, reason) on public.ai_cases to authenticated;
grant delete on public.ai_cases to authenticated;
grant all on public.profiles, public.records, public.record_history, public.app_config, public.ai_runs, public.ai_cases to service_role;

drop policy if exists p_sel on public.profiles;
create policy p_sel on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()) or ((select public.is_approved()) and status = 'approved'));
drop policy if exists r_sel on public.records;
create policy r_sel on public.records for select to authenticated using ((select public.is_approved()));
drop policy if exists h_sel on public.record_history;
create policy h_sel on public.record_history for select to authenticated using ((select public.is_admin()));
drop policy if exists c_sel on public.app_config;
create policy c_sel on public.app_config for select to authenticated using ((select public.is_approved()));
drop policy if exists c_upd on public.app_config;
create policy c_upd on public.app_config for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists a_sel on public.ai_runs;
create policy a_sel on public.ai_runs for select to authenticated using ((select public.is_approved()));
drop policy if exists a_ins on public.ai_runs;
create policy a_ins on public.ai_runs for insert to authenticated with check ((select public.is_approved()));
drop policy if exists k_sel on public.ai_cases;
create policy k_sel on public.ai_cases for select to authenticated using ((select public.is_approved()));
drop policy if exists k_ins on public.ai_cases;
create policy k_ins on public.ai_cases for insert to authenticated with check ((select public.is_approved()));
drop policy if exists k_del on public.ai_cases;
create policy k_del on public.ai_cases for delete to authenticated using ((select public.is_admin()) or (created_by = (select auth.uid()) and (select public.is_approved())));

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_approved(), public.is_admin(), public.my_name(), public.set_member_status(uuid,text), public.password_changed(),
  public.save_records(jsonb), public.restore_record(bigint), public.link_run(uuid,text) to authenticated;
grant execute on all functions in schema public to service_role;

-- ── 업체 제출자료 보관함 (비공개) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit) values ('evidence', 'evidence', false, 52428800)
  on conflict (id) do update set public = false, file_size_limit = 52428800;
drop policy if exists evidence_sel on storage.objects;
create policy evidence_sel on storage.objects for select to authenticated using (bucket_id = 'evidence' and (select public.is_approved()));
drop policy if exists evidence_ins on storage.objects;
create policy evidence_ins on storage.objects for insert to authenticated with check (bucket_id = 'evidence' and (select public.is_approved()));

-- ── 실시간 반영 ───────────────────────────────────────
do $$ declare t text; begin
  foreach t in array array['records','ai_runs','profiles'] loop
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
