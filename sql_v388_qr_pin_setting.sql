-- v388 : 알림등록 화면에서 QR 작업 PIN 켜기·끄기·바꾸기
--   qr_work_settings 는 RLS 가 켜져 있고 정책이 없어 화면에서 읽고 쓸 수 없었음 (QR 함수만 security definer 로 읽음)
--   → 로그인한 IPTK 사용자만 읽기·고치기 가능 (로그인 없는 QR 화면은 여전히 PIN 값을 볼 수 없음)
drop policy if exists qr_work_settings_iptk on public.qr_work_settings;
create policy qr_work_settings_iptk on public.qr_work_settings
  for all to authenticated
  using ((select public.mes_is_iptk_user()))
  with check ((select public.mes_is_iptk_user()));

insert into public.qr_work_settings(id, require_pin) values (1, false) on conflict (id) do nothing;
