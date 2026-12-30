-- v499 : T/O(트라이아웃) 실적 — 조립관리 › T/O › T/O실적등록
--   T/O 실적은 검사·조립과 같은 표(design_results)에 work_type = 'T/O' 로 저장됩니다. 표 구조는 바뀌지 않습니다.
--   이 파일이 하는 일
--     1) 작업단가에 T/O 공통 단가(TO) 한 줄 추가 — 이미 있으면 그대로 둡니다. 금액은 화면(기준정보 › 작업단가)에서 고치세요.
--     2) 제조원가 조회 목록(manufacturing_cost_view) 에 T/O비 칸(tryout_cost_internal) 추가
--        — 실행 전에는 목록에서 T/O비가 설계비 칸에 섞여 보입니다 (제조원가 합계는 실행 전에도 맞습니다).
-- Supabase SQL Editor 에서 실행하세요. 두 번 실행해도 안전합니다.

insert into public.labor_rates (rate_code, rate_name, rate_type, rate_per_hour)
values ('TO', 'T/O 공통', 'T/O', 30000)
on conflict (rate_code) do nothing;

create or replace view public.manufacturing_cost_view as
with act as (
  select l.job_no,
    sum(case when l.category = '원재료'   then mes_confirmed_amount(l.category, l.quote_price, l.confirm_price, l.nego_rate) else 0 end) as raw_material_cost,
    sum(case when l.category = '구매품'   then mes_confirmed_amount(l.category, l.quote_price, l.confirm_price, l.nego_rate) else 0 end) as purchase_item_cost,
    sum(case when l.category = '외주가공' then mes_confirmed_amount(l.category, l.quote_price, l.confirm_price, l.nego_rate) else 0 end) as machining_cost_external,
    sum(case when l.category = '외주설계' then mes_confirmed_amount(l.category, l.quote_price, l.confirm_price, l.nego_rate) else 0 end) as design_cost_external
  from order_lines l where l.status = '입고확정' group by l.job_no
), setx as (
  select s.job_no, sum(coalesce(nullif(s.nego_price, 0), s.quote_price, 0)) as set_outsourcing_cost
  from set_order_lines s where s.status = any (array['입고','입고확정']) group by s.job_no
), lab as (
  select d.job_no,
    sum(case when coalesce(d.work_type,'') not in ('조립','검사','가공','T/O') then d.amt else 0 end) as design_cost_internal,
    sum(case when d.work_type = '가공' then d.amt else 0 end) as machining_cost_internal,
    sum(case when d.work_type = '조립' then d.amt else 0 end) as assembly_cost_internal,
    sum(case when d.work_type = '검사' then d.amt else 0 end) as inspection_cost_internal,
    sum(case when d.work_type = 'T/O' then d.amt else 0 end) as tryout_cost_internal
  from (select job_no, work_type,
               coalesce(round(labor_cost), round(coalesce(work_minutes,0) / 60.0 * 30000)) as amt
          from design_results) d
  group by d.job_no
), exp as (
  select e.job_no, sum(coalesce(e.amount, 0)) as expense_cost from expenses e group by e.job_no
), calc as (
  select p.job_no, p.item_name, p.model, p.order_date, p.completion_date, p.plant_name, p.order_price,
    so.order_type, so.drawing_no, so.process_set_qty, so.development_type, sp.target_price,
    coalesce(a.raw_material_cost, 0) as rm, coalesce(a.purchase_item_cost, 0) as pi,
    coalesce(a.machining_cost_external, 0) as mex, coalesce(a.design_cost_external, 0) as dex,
    coalesce(b.design_cost_internal, 0) as din, coalesce(b.machining_cost_internal, 0) as min_,
    coalesce(x.expense_cost, 0) as exp_, coalesce(t.set_outsourcing_cost, 0) as setx_,
    coalesce(b.assembly_cost_internal, 0) as asm_, coalesce(b.inspection_cost_internal, 0) as insp_, coalesce(b.tryout_cost_internal, 0) as to_
  from job_pool p
    left join sale_orders so on so.job_no = p.job_no
    left join sales_plans sp on sp.job_no = p.job_no
    left join act a on a.job_no = p.job_no
    left join lab b on b.job_no = p.job_no
    left join exp x on x.job_no = p.job_no
    left join setx t on t.job_no = p.job_no
)
select row_number() over (order by order_date desc nulls last, job_no) as row_no,
  order_type, completion_date, job_no, model, item_name, drawing_no,
  process_set_qty as set_qty, development_type,
  coalesce(order_price, 0) as order_price, coalesce(target_price, 0) as target_price,
  case when coalesce(order_price, 0) > 0 then round(coalesce(target_price, 0) * 100.0 / order_price, 1) else null end as target_ratio_pct,
  rm + pi + mex + dex + din + min_ + asm_ + insp_ + to_ + exp_ + setx_ as manufacturing_cost,
  coalesce(order_price, 0) - (rm + pi + mex + dex + din + min_ + asm_ + insp_ + to_ + exp_ + setx_) as profit,
  case when coalesce(order_price, 0) > 0 then round((order_price - (rm + pi + mex + dex + din + min_ + asm_ + insp_ + to_ + exp_ + setx_)) * 100.0 / order_price, 1) else null end as profit_rate_pct,
  rm as raw_material_cost, pi as purchase_item_cost, mex as machining_cost_external, dex as design_cost_external,
  din as design_cost_internal, min_ as machining_cost_internal,
  rm + pi as material_cost_subtotal, din + dex as design_cost_subtotal, min_ + mex as machining_cost_subtotal,
  plant_name, exp_ as expense_cost, setx_ as set_outsourcing_cost,
  asm_ as assembly_cost_internal, insp_ as inspection_cost_internal,
  to_ as tryout_cost_internal
from calc;
