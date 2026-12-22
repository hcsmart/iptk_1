-- v448: 도면 보관소(mes-drawing) 파일 삭제 허용
-- 처음 만들 때(v160) 삭제를 막아 두어, 도면변환 기록을 지워도 보관 파일은 남아 있었다.
-- 로그인한 MES 사용자가 지울 수 있게 한다 (다른 보관소 mes-attach 와 같은 조건).
drop policy if exists "mes_drawing_delete" on storage.objects;
create policy "mes_drawing_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'mes-drawing' and (select mes_is_iptk_user()));
