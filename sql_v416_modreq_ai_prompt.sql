-- v416 : [🤖 수정] 알림(ntfy)의 본문을 "개발 담당에 그대로 붙여 넣는 요청문"으로 바꾼다.
--   본문에는 글 번호와 고정 문구만 넣는다 (글 내용은 넣지 않는다 — 개발 담당이 게시판에서 직접 읽고, 첨부 이미지도 열어 본다).
create or replace function public.trg_modreq_ai_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ai_state = '요청' and (tg_op = 'INSERT' or old.ai_state is distinct from '요청') then
    begin
      perform public.fn_alert_push(
        'mod_request',
        '🤖 [수정요청] #' || new.req_id || ' ' || coalesce(nullif(trim(new.title),''),'(제목 없음)'),
        'IPTK MES 수정요청 #' || new.req_id || ' 처리해줘.'
          || E'\n- 수정요청게시판(mod_requests) req_id=' || new.req_id || ' 글의 제목·내용을 읽고, 첨부 이미지(images 칸의 그림 주소)를 직접 열어 보고 참고해.'
          || E'\n- 무엇을 어떻게 고칠지 계획을 먼저 보여 주고, 내가 승인하면 수정·확인 후 main 에 올리고 게시판을 완료 처리해.'
          || E'\n(' || concat_ws(' · ', '요청 ' || coalesce(new.ai_requested_by,''), nullif(trim(coalesce(new.module,'')||' '||coalesce(new.screen,'')),''), nullif(trim(new.category),''),
               case when coalesce(new.images,'') not in ('','[]') then '이미지 첨부' end) || ')',
        null, null, 'mod_ai:' || new.req_id || ':' || extract(epoch from clock_timestamp())::bigint, 'robot');
    exception when others then null;
    end;
  end if;
  return new;
end $$;
