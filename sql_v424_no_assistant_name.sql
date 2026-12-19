-- v424 : 화면·알림·게시판에 개발 도구 이름이 보이지 않게 한다.
--   · 수정요청 잠금 트리거의 안내 문구
--   · 알림 설정(mes_alert_rules)의 수정자 표시
--   · 게시판 답변의 머리말은 [검토] 로 쓴다
create or replace function public.mes_modreq_ai_guard()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare u record; o text;
begin
  o := case when tg_op = 'UPDATE' then old.ai_state else null end;
  if new.ai_state is distinct from o and coalesce(auth.role(), '') = 'authenticated' then
    select name, role into u from public.users where auth_email = auth.jwt()->>'email' limit 1;
    if coalesce(u.role, '') not in ('master', 'admin') then
      raise exception '수정 요청 넘기기는 마스터·관리자만 할 수 있습니다.';
    end if;
    if new.ai_state is not null and new.ai_state <> '요청' then
      raise exception '화면에서는 수정 요청과 요청 취소만 할 수 있습니다.';
    end if;
    if new.ai_state = '요청' then
      new.ai_requested_by := u.name; new.ai_requested_at := now();
    else
      new.ai_requested_by := null; new.ai_requested_at := null;
    end if;
  end if;
  return new;
end $function$;

update public.mes_alert_rules set updated_by = 'system' where kind = 'mod_request';
update public.mod_requests set reply = regexp_replace(reply, '^\[[^\]]*검토\]', '[검토]') where reply ~ '^\[[^\]]*검토\]';
