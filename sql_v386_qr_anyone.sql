-- v386 : QR 작업완료(qr_work.html)를 로그인 없이 누구나 — 「실패: IPTK 사용자만 사용할 수 있습니다.」 고침
--   원인: fn_osp_receive(입고 처리)·fn_alert_push(알림)에 「IPTK 로그인 사용자만」 검사가 들어가면서
--         로그인 없이(anon) 부르는 QR 경로(fn_qr_done_c → fn_qr_done → fn_osp_receive)까지 막힘. QR 입고 알림도 조용히 빠졌음.
--   고침: fn_qr_done_c 가 시작할 때 이 요청(트랜잭션) 안에서만 유효한 표시 mes.qr_call = '1' 을 켜고,
--         두 함수는 그 표시가 있으면 로그인 검사를 건너뛴다.
--         다른 화면·직접 호출은 그대로 IPTK 로그인 사용자만. (set_config 는 웹 API 로 직접 부를 수 없음)
--   QR 쪽 보호는 그대로: 도면 QR 키 · 차수 · 발주라인 일치 확인, 작업 PIN(설정에서 켤 때).
do $$
declare
  f text; d text; n text;
begin
  -- 1) 입고 처리 · 알림: QR 표시가 있으면 로그인 검사 건너뜀
  foreach f in array array['public.fn_osp_receive(bigint,numeric,date,numeric,text,text,text,text)',
                           'public.fn_alert_push(text,text,text,text,text,text,text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('mes.qr_call' in d) > 0 then continue; end if;     -- 이미 고침
    n := replace(d, 'and not public.mes_is_iptk_user()',
                    'and not public.mes_is_iptk_user() and coalesce(current_setting(''mes.qr_call'', true), '''') <> ''1''');
    if n = d then raise exception '% 에서 로그인 검사 문장을 찾지 못했습니다.', f; end if;
    execute n;
  end loop;

  -- 2) QR 작업완료 입구(fn_qr_done_c): 시작할 때 표시 켜기 (이 요청 안에서만)
  d := pg_get_functiondef('public.fn_qr_done_c(text,text,text,bigint,numeric,text,text,numeric)'::regprocedure);
  if position('mes.qr_call' in d) = 0 then
    n := regexp_replace(d, '(\nbegin\s*\n)', E'\\1  perform set_config(''mes.qr_call'', ''1'', true);   -- v386: QR 경로 표시 (로그인 없이 입고·알림)\n');
    if n = d then raise exception 'fn_qr_done_c 시작 위치를 찾지 못했습니다.'; end if;
    execute n;
  end if;
end $$;
