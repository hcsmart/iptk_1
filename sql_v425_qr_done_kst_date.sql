-- v425 : QR 작업완료(fn_qr_done) 의 날짜를 한국 시간 기준으로.
--   current_date 는 세계표준시라, 한국 자정~오전 9시 사이에 QR 로 입고·사내가공 완료를 찍으면 하루 전 날짜로 적혔다.
--   함수 본문의 current_date 를 (now() at time zone 'Asia/Seoul')::date 로 바꾼다. (다른 내용은 그대로)
do $$
declare r record; d text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
            where n.nspname='public' and p.proname='fn_qr_done' and p.prosrc like '%current_date%' loop
    d := pg_get_functiondef(r.oid);
    d := replace(d, 'current_date::text', '((now() at time zone ''Asia/Seoul'')::date)::text');
    d := replace(d, 'current_date', '(now() at time zone ''Asia/Seoul'')::date');
    execute d;
  end loop;
end $$;
