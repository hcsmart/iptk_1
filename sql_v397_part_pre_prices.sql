-- v397: 그림보드 「예비단가」 — 부품·가공공정별로 미리 적어 두는 단가
--   사내외가공 발주 › 그림보드의 공정 칸 아래 줄을 눌러 입력한다.
--   그 부품·공정을 발주할 때 단가 칸에 먼저 채워진다 (없으면 종전처럼 공정단가변동등록 자동조회).
create table if not exists public.part_pre_prices (
  job_no     text        not null,
  part_no    text        not null,
  step_code  text        not null,            -- 가공공정 코드 (processes.process_code)
  price      numeric     not null check (price > 0),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (job_no, part_no, step_code)
);
alter table public.part_pre_prices enable row level security;
drop policy if exists auth_all on public.part_pre_prices;
create policy auth_all on public.part_pre_prices for all to authenticated
  using ((select public.mes_is_iptk_user())) with check ((select public.mes_is_iptk_user()));
revoke all on public.part_pre_prices from anon;
grant select, insert, update, delete on public.part_pre_prices to authenticated;
