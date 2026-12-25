-- 부품 형상 자료 — 도면변환 프로그램(tools/dwg_agent)이 DWG 윗면의 외곽·구멍을 뽑아 넣고, 사내외가공 발주 「입체보기」가 읽어 실제 모양으로 그린다.
-- Supabase SQL Editor 에서 한 번만 실행 (여러 번 실행해도 안전). 새 표만 추가하고 기존 자료는 건드리지 않는다.
-- shape = {v, w, h, t, o:[[x,y]…] 또는 oc:[cx,cy,r], p:[[[x,y]…]…], c:[[cx,cy,r]…]}  — w·h 윗면 가로·세로, t 두께, o 외곽(oc 는 원 외곽), p 다각형 구멍, c 원 구멍  (단위 mm, 왼쪽 아래 원점)

create table if not exists public.part_shapes (
  job_no      text not null,                 -- 제번
  part_no     text not null,                 -- 부품번호(금형번호)
  shape       jsonb not null,                -- 윗면 외곽·구멍·두께
  updated_at  timestamptz not null default now(),
  primary key (job_no, part_no)
);

alter table public.part_shapes enable row level security;
drop policy if exists auth_all on public.part_shapes;
create policy auth_all on public.part_shapes for all to authenticated
  using ((select mes_is_iptk_user())) with check ((select mes_is_iptk_user()));

-- 확인
-- select job_no, count(*) from public.part_shapes group by 1 order by 1;
