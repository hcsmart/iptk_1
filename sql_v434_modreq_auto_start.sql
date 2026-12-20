-- v434 : 수정요청게시판 — 새 글이 저장되면 개발 담당 작업을 바로 시작시키는 호출 (선택 기능)
--   호출 주소·토큰은 저장소(GitHub)에 적지 않고 DB 비밀 저장소(Vault)에만 둔다.
--     modreq_fire_url     : 호출 주소
--     modreq_fire_token   : 토큰
--     modreq_fire_headers : 그 밖에 붙일 머리말(JSON) — 없어도 된다
--   주소·토큰이 없으면 아무 일도 하지 않는다 (알림은 종전대로 간다).
--   본문에는 글 번호만 보낸다 — 글 내용은 보내지 않는다 (개발 담당이 게시판에서 직접 읽는다).
create or replace function public.trg_mod_request_fire() returns trigger
language plpgsql security definer set search_path = public, vault, net as $$
declare u text; t text; h jsonb;
begin
  begin
    select decrypted_secret into u from vault.decrypted_secrets where name = 'modreq_fire_url';
    select decrypted_secret into t from vault.decrypted_secrets where name = 'modreq_fire_token';
    if coalesce(u,'') = '' or coalesce(t,'') = '' or u !~ '^https://' then return new; end if;
    begin
      select decrypted_secret::jsonb into h from vault.decrypted_secrets where name = 'modreq_fire_headers';
    exception when others then h := null; end;
    perform net.http_post(
      url     := u,
      headers := coalesce(h,'{}'::jsonb) || jsonb_build_object('Authorization','Bearer '||t,'Content-Type','application/json'),
      body    := jsonb_build_object('text','수정요청 #'||new.req_id));
  exception when others then null;   -- 호출이 실패해도 글 저장은 막지 않는다
  end;
  return new;
end $$;
revoke all on function public.trg_mod_request_fire() from public, anon, authenticated;
drop trigger if exists trg_mod_request_fire on public.mod_requests;
create trigger trg_mod_request_fire after insert on public.mod_requests
  for each row execute function public.trg_mod_request_fire();
