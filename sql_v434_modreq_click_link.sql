-- v434 : 수정요청 알림(ntfy)을 누르면 개발 담당 작업 화면이 요청문이 채워진 채 열리게 한다.
--   · 누르면 열 주소의 앞부분은 알림 규칙 표(mes_alert_rules.click_base)에 둔다 — 비워 두면 링크 없이 종전대로 간다.
--   · 자동 실행은 아니다 — 열린 화면에서 [보내기]를 눌러야 시작한다.
--   · 한때 넣었던 「새 글 저장 시 자동 시작 호출」(trg_mod_request_fire)은 쓰지 않기로 해 없앤다.
drop trigger if exists trg_mod_request_fire on public.mod_requests;
drop function if exists public.trg_mod_request_fire();
delete from vault.secrets where name in ('modreq_fire_headers','modreq_fire_url','modreq_fire_token');

alter table public.mes_alert_rules add column if not exists click_base text;

create or replace function public.mes_urlencode(t text) returns text language sql immutable as $$
  select coalesce(string_agg(
    case when ch ~ '^[A-Za-z0-9_.~-]$' then ch
         else (select string_agg('%' || upper(lpad(to_hex(get_byte(b, i)), 2, '0')), '' order by i)
                 from (select convert_to(ch, 'UTF8') b) x, generate_series(0, length(convert_to(ch, 'UTF8')) - 1) i) end,
    '' order by n), '')
  from regexp_split_to_table(coalesce(t, ''), '') with ordinality as s(ch, n)
$$;

-- 알림 보내는 함수: 「이번 알림을 누르면 열 주소」(mes.ntfy_click)가 정해져 있으면 함께 보낸다
do $do$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.fn_alert_push(text,text,text,text,text,text,text)'::regprocedure);
  if d like '%mes.ntfy_click%' then return; end if;
  d2 := replace(d, $q$'priority', 3)$q$,
    $q$'priority', 3) || case when coalesce(current_setting('mes.ntfy_click', true), '') ~ '^https://' then jsonb_build_object('click', current_setting('mes.ntfy_click', true)) else '{}'::jsonb end$q$);
  if d2 = d then raise exception 'fn_alert_push 를 고치지 못했습니다'; end if;
  execute d2;
end $do$;

create or replace function public.trg_mod_request_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare m text; base text;
begin
  begin
    m := 'IPTK MES 수정요청 #' || new.req_id || ' 처리해줘.'
      || E'\n- 먼저 이 글을 다른 사람이 이미 처리 중인지 확인하고, 처리 중이면 손대지 말고 알려줘.'
      || E'\n- 수정요청게시판(mod_requests) req_id=' || new.req_id || ' 글의 제목·내용을 읽고, 첨부(images 칸의 그림·파일 주소)를 직접 열어 보고 참고해.'
      || E'\n- 무엇을 어떻게 고칠지 계획을 먼저 보여 주고, 내가 승인하면 수정·확인 후 main 에 올리고 게시판을 완료 처리해.';
    select click_base into base from public.mes_alert_rules where kind = 'mod_request';
    perform set_config('mes.ntfy_click', case when coalesce(base, '') <> '' then base || public.mes_urlencode(m) else '' end, true);
    perform public.fn_alert_push(
      'mod_request',
      '[수정요청] #' || new.req_id || ' ' || coalesce(nullif(trim(new.title),''),'(제목 없음)'),
      m || E'\n(' || concat_ws(' · ', nullif(trim(new.requester),''), nullif(trim(coalesce(new.module,'')||' '||coalesce(new.screen,'')),''), nullif(trim(new.category),''), nullif(trim(new.priority),''),
             case when coalesce(new.images,'') not in ('','[]') then '첨부 있음' end) || ')',
      null, null, 'mod_request:' || new.req_id, 'memo');
    perform set_config('mes.ntfy_click', '', true);
  exception when others then null;   -- 알림이 실패해도 글 저장은 막지 않는다
  end;
  return new;
end $$;
