-- v431: 기준공정에서 면삭을 뺀 뒤(sql_v430), 이미 면삭으로 발주·입고한 부품의 공정 순서를 그대로 묶어 둔다.
--  발주 기록(order_lines.step_no)은 "몇 번째 공정"으로 이어져 있어서, 기준공정이 바뀌면 기록과 공정이 한 칸씩 어긋난다.
--  → 외주가공 발주가 있는데 부품별 가공계획이 없는 부품은, 발주 당시의 기준공정 순서(면삭 포함)를 가공계획으로 저장한다.
--  (발주가 없는 부품과 새 제번은 바뀐 기준공정 = 밀링부터 시작)
insert into machining_plan_parts(row_no,job_no,part_no,part_name,standard_process,steps,process_code,qty,inhouse,vendors)
select (select coalesce(max(row_no),0) from machining_plan_parts)+row_number() over (order by m.job_no,m.part_no),
       m.job_no, m.part_no, m.part_name, '기준공정01',
       '["ML","MS","MC1","HQ","GS","EW","MC2"]'::jsonb, '1', coalesce(m.qty,1),
       '[false,false,false,false,false,false,false]'::jsonb, '[]'::jsonb
from partlist_materials m
where exists (select 1 from order_lines o where o.category='외주가공' and o.job_no=m.job_no and o.part_no=m.part_no
                and o.machining_process_code='ML' and o.step_no=1)
  and not exists (select 1 from machining_plan_parts p where p.job_no=m.job_no and p.part_no=m.part_no);
