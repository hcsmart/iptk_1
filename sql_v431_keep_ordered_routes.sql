-- v431: 기준공정에서 면삭을 뺀 뒤(sql_v430), 이미 면삭으로 발주한 부품 정리 (사용자 확인 후 진행)
--  발주 기록(order_lines.step_no)은 "몇 번째 공정"으로 이어져 있어서, 맨 앞의 면삭을 빼면 뒤 공정 번호를 한 칸씩 당겨야 한다.
--  ① 면삭(ML) 외주가공 발주를 지운다 (출고·입고 이력 outsourcing_moves 는 함께 지워진다)
--  ② 그 부품의 나머지 발주는 공정 번호를 1 씩 당긴다
--  ③ 부품별 가공계획(machining_plan_parts)의 맨 앞 면삭을 뺀다 (사내·계획 업체 칸도 같이 당김)
begin;
create temp table _ml on commit drop as
  select job_no, part_no, coalesce(cycle_no,1) cycle_no from order_lines
   where category='외주가공' and machining_process_code='ML' and step_no=1;
delete from order_lines where category='외주가공' and machining_process_code='ML' and step_no=1;
update order_lines o set step_no=o.step_no-1 from _ml m
 where o.category='외주가공' and o.step_no>1 and o.job_no=m.job_no and o.part_no=m.part_no and coalesce(o.cycle_no,1)=m.cycle_no;
update machining_plan_parts r set
  inhouse = case when jsonb_typeof(r.inhouse)='array' then coalesce((select jsonb_agg(e.v order by e.o) from jsonb_array_elements(r.inhouse) with ordinality e(v,o) where e.o<>1),'[]'::jsonb) else r.inhouse end,
  vendors = case when jsonb_typeof(r.vendors)='array' then coalesce((select jsonb_agg(e.v order by e.o) from jsonb_array_elements(r.vendors) with ordinality e(v,o) where e.o<>1),'[]'::jsonb) else r.vendors end,
  steps = (select jsonb_agg(s.v order by s.o) from jsonb_array_elements_text(r.steps) with ordinality s(v,o) where s.o<>1)
where r.steps->>0='ML';
commit;
