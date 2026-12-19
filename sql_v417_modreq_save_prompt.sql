-- v417 : 수정요청게시판 — [🤖 수정] 버튼 없이, 새 글을 [저장]하면 가는 알림의 본문을 "개발 담당에 붙여 넣는 요청문"으로 한다.
--   본문에는 글 번호와 고정 문구만 넣는다 (글 내용은 넣지 않는다 — 개발 담당이 게시판에서 직접 읽고 첨부 이미지도 열어 본다).
--   v408·v416 의 [🤖 수정] 알림 트리거는 없앤다. (ai_state 칸과 잠금 트리거는 그대로 — 개발 담당이 승인대기·완료·반려를 적는 데 쓴다)
create or replace function public.trg_mod_request_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.fn_alert_push(
      'mod_request',
      '[수정요청] #' || new.req_id || ' ' || coalesce(nullif(trim(new.title),''),'(제목 없음)'),
      'IPTK MES 수정요청 #' || new.req_id || ' 처리해줘.'
        || E'\n- 수정요청게시판(mod_requests) req_id=' || new.req_id || ' 글의 제목·내용을 읽고, 첨부 이미지(images 칸의 그림 주소)를 직접 열어 보고 참고해.'
        || E'\n- 무엇을 어떻게 고칠지 계획을 먼저 보여 주고, 내가 승인하면 수정·확인 후 main 에 올리고 게시판을 완료 처리해.'
        || E'\n(' || concat_ws(' · ', nullif(trim(new.requester),''), nullif(trim(coalesce(new.module,'')||' '||coalesce(new.screen,'')),''), nullif(trim(new.category),''), nullif(trim(new.priority),''),
             case when coalesce(new.images,'') not in ('','[]') then '이미지 첨부' end) || ')',
      null, null, 'mod_request:' || new.req_id, 'memo');
  exception when others then null;   -- 알림이 실패해도 글 저장은 막지 않는다
  end;
  return new;
end $$;
drop trigger if exists trg_modreq_ai_notify on public.mod_requests;
drop function if exists public.trg_modreq_ai_notify();
