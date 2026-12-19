-- v426 : DB 의 "오늘 날짜"를 모두 한국 시간 기준으로.
--   current_date 는 세계표준시라 한국 자정~오전 9시에는 하루 전 날짜가 된다.
--   public 의 함수·트리거 함수, 표의 기본 날짜, 조회용 뷰에서 current_date 를
--   ((now() at time zone 'Asia/Seoul')::date) 로 바꾼다. (그 밖의 내용은 그대로)
do $$
declare r record; d text; k constant text := '((now() AT TIME ZONE ''Asia/Seoul'')::date)';
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
            where n.nspname='public' and p.prokind='f' and p.prosrc ~* '\mcurrent_date\M' loop
    d := pg_get_functiondef(r.oid);
    d := regexp_replace(d, '\mcurrent_date\M', k, 'gi');
    execute d;
  end loop;
  for r in select table_name, column_name from information_schema.columns c
            join information_schema.tables t using (table_schema, table_name)
            where c.table_schema='public' and t.table_type='BASE TABLE' and c.column_default ~* '^\s*current_date\s*$' loop
    execute format('alter table public.%I alter column %I set default %s', r.table_name, r.column_name, k);
  end loop;
  for r in select viewname, definition from pg_views where schemaname='public' and definition ~* '\mcurrent_date\M' loop
    d := regexp_replace(r.definition, '\mcurrent_date\M', k, 'gi');
    execute format('create or replace view public.%I as %s', r.viewname, d);
  end loop;
end $$;
