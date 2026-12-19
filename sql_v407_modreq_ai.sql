-- v407 : 수정요청게시판 [🤖 수정] — 글을 개발 담당에게 넘기는 표시 칸
--   ai_state : null(안 넘김) → '요청'(마스터·관리자가 버튼 누름) → '승인대기'(개발 담당이 검토·계획 작성, 사용자 승인 기다림)
--              → '완료'(수정 반영) / '반려'
--   '요청'으로 바꾸거나 되돌리는 것은 마스터·관리자만 (DB 에서도 막는다). 그 뒤 단계는 개발 담당(서버 권한)만 바꾼다.
alter table public.mod_requests
  add column if not exists ai_state text,
  add column if not exists ai_requested_by text,
  add column if not exists ai_requested_at timestamptz;

create or replace function public.mes_modreq_ai_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare u record; o text;
begin
  o := case when tg_op = 'UPDATE' then old.ai_state else null end;
  if new.ai_state is distinct from o and coalesce(auth.role(), '') = 'authenticated' then
    select name, role into u from public.users where auth_email = auth.jwt()->>'email' limit 1;
    if coalesce(u.role, '') not in ('master', 'admin') then
      raise exception '개발 담당 수정 요청은 마스터·관리자만 할 수 있습니다.';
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
end $$;

drop trigger if exists trg_modreq_ai_guard on public.mod_requests;
create trigger trg_modreq_ai_guard before insert or update on public.mod_requests
  for each row execute function public.mes_modreq_ai_guard();
