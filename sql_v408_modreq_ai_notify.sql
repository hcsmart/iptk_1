-- v408 : 수정요청게시판 [🤖 수정] 을 누르면(ai_state → '요청') 바로 알림을 보낸다.
--   알림등록의 「수정요청 새 글」 규칙(종 알림·휴대폰 ntfy)을 그대로 쓴다. 정기 확인은 하지 않는다 —
--   알림을 받은 관리자가 개발 담당에게 "수정요청 확인해줘" 라고 하면 그때 검토한다.
create or replace function public.trg_modreq_ai_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ai_state = '요청' and (tg_op = 'INSERT' or old.ai_state is distinct from '요청') then
    begin
      perform public.fn_alert_push(
        'mod_request',
        '🤖 [수정요청] #' || new.req_id || ' ' || coalesce(nullif(trim(new.title),''),'(제목 없음)'),
        concat_ws(' · ', '요청 ' || coalesce(new.ai_requested_by,''), nullif(trim(coalesce(new.module,'')||' '||coalesce(new.screen,'')),''), nullif(trim(new.category),''))
          || E'\n개발 담당에게 "수정요청 확인해줘" 라고 하면 검토를 시작합니다.',
        null, null, 'mod_ai:' || new.req_id || ':' || extract(epoch from clock_timestamp())::bigint, 'robot');
    exception when others then null;
    end;
  end if;
  return new;
end $$;
drop trigger if exists trg_modreq_ai_notify on public.mod_requests;
create trigger trg_modreq_ai_notify after insert or update on public.mod_requests
  for each row execute function public.trg_modreq_ai_notify();
