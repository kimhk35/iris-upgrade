-- IRIS 홈페이지 방문자·다운로드 수 (Supabase 「mathmckay」 SQL Editor 에서 한 번 실행)
-- 기존 표는 건드리지 않는다. 가운데서 실패하면 전부 없던 일이 된다.
begin;

create table public.iris_home_days (
  day date primary key,
  visits bigint not null default 0,
  dl_base bigint not null default 0
);
comment on table public.iris_home_days is 'IRIS 홈페이지(iris.mathmckay.kr) 하루 방문자와, 그날 0시의 다운로드 전체 횟수. 함수로만 읽고 쓴다.';
create table public.iris_home_state (
  id boolean primary key default true check (id),
  dl_total bigint not null,
  req_id bigint,
  req_at timestamptz,
  synced_at timestamptz
);
comment on table public.iris_home_state is 'IRIS 설치 파일 다운로드 전체 횟수(GitHub 에서 10분마다 가져옴).';
alter table public.iris_home_days enable row level security;
alter table public.iris_home_state enable row level security;
revoke all on public.iris_home_days, public.iris_home_state from public, anon, authenticated;
insert into public.iris_home_state (dl_total) values (40);

-- 홈페이지가 부르는 함수: hit 이면 방문 1 더하고 네 숫자를 돌려준다
create function public.iris_home_stats(hit boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; t bigint; r json;
begin
  select dl_total into t from public.iris_home_state;
  if hit then
    insert into public.iris_home_days as x (day, visits, dl_base) values (d, 1, t)
    on conflict (day) do update set visits = x.visits + 1;
  end if;
  select json_build_object(
    'visitToday', coalesce((select visits from public.iris_home_days where day = d), 0),
    'visitTotal', coalesce((select sum(visits) from public.iris_home_days), 0),
    'downToday', greatest(t - coalesce((select dl_base from public.iris_home_days where day = d), t), 0),
    'downTotal', t) into r;
  return r;
end $$;
revoke all on function public.iris_home_stats(boolean) from public, authenticated;
grant execute on function public.iris_home_stats(boolean) to anon;

-- GitHub 에 물어보기(10분마다)
create function public.iris_home_ask() returns void
language sql security definer set search_path = '' as $$
  update public.iris_home_state set req_at = now(), req_id = net.http_get(
    url := 'https://api.github.com/repos/kimhk35/iris-upgrade/releases?per_page=100',
    headers := '{"Accept":"application/vnd.github+json","User-Agent":"release-counter"}'::jsonb,
    timeout_milliseconds := 20000);
$$;

-- 1분 뒤 답을 받아 적기. 0시에 물어본 답이 그날의 기준이 된다
create function public.iris_home_collect() returns void
language plpgsql security definer set search_path = '' as $$
declare s public.iris_home_state; body text; v bigint; d date; fresh boolean;
begin
  select * into s from public.iris_home_state;
  if s.req_id is null then return; end if;
  select h.content into body from net._http_response h where h.id = s.req_id and h.status_code = 200;
  if body is null then return; end if;
  select sum((a->>'download_count')::bigint) into v
    from jsonb_array_elements(body::jsonb) r, jsonb_array_elements(r->'assets') a
    where a->>'name' ~ '^IRIS-Setup_.*\.zip$';
  if v is null then return; end if;
  d := (s.req_at at time zone 'Asia/Seoul')::date;
  fresh := (s.req_at at time zone 'Asia/Seoul')::time < time '00:05';
  insert into public.iris_home_days as x (day, dl_base) values (d, case when fresh then v else s.dl_total end)
    on conflict (day) do update set dl_base = case when fresh then v else x.dl_base end;
  update public.iris_home_state set dl_total = v, synced_at = now(), req_id = null;
end $$;
revoke all on function public.iris_home_ask(), public.iris_home_collect() from public, anon, authenticated;

select cron.schedule('iris-home-ask', '*/10 * * * *', 'select public.iris_home_ask()');
select cron.schedule('iris-home-collect', '1-59/10 * * * *', 'select public.iris_home_collect()');
select public.iris_home_ask();

commit;
select '성공했어요' as "결과", public.iris_home_stats(false) as "지금 숫자";
