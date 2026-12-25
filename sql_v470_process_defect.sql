-- v470 : 공정 불량 등록 (사내외가공 발주 부품 줄의 [불량])
--   부적합(nonconformances)에 차수·공정 순번과 그때까지 든 돈(재료비·외주가공비·사내 인건비)을 함께 남긴다.
--   금형원가내역은 이 금액을 「불량 손실」로 따로 보여 준다 (이미 재료비·가공비에 들어 있어 총원가에 다시 더하지 않는다).
alter table public.nonconformances
  add column if not exists cycle_no integer,
  add column if not exists step_no integer,
  add column if not exists loss_material numeric,
  add column if not exists loss_machining numeric,
  add column if not exists loss_labor numeric;
create index if not exists nonconformances_job_part_idx on public.nonconformances(job_no, part_no);
