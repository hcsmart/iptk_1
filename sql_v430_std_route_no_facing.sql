-- v430: 기준공정(가공 기준공정관리)에서 면삭(ML) 빼기
--  원자재 업체가 면삭까지 해서 납품하므로 기본 가공공정 순서를 밀링부터 시작하게 한다.
--  · 공정 목록(processes)의 「면삭」 자체는 남겨 둔다 → 필요한 부품에는 공정편집에서 따로 넣을 수 있다.
--  · 이미 부품별로 공정을 따로 짜 둔 것(machining_plan_parts)은 건드리지 않는다.
--  · 면삭으로 이미 발주한 부품은 sql_v431 로 발주 당시 순서를 묶어 둔다 (이 파일 다음에 꼭 실행).
begin;
update machining_standard_routes r set
  inhouse = coalesce((select jsonb_agg(e.v order by e.o) from jsonb_array_elements(r.inhouse) with ordinality e(v,o)
                      where e.o <> (select min(s.o) from jsonb_array_elements_text(r.steps) with ordinality s(v,o) where s.v='ML')), '[]'::jsonb),
  steps = (select jsonb_agg(s.v order by s.o) from jsonb_array_elements_text(r.steps) with ordinality s(v,o) where s.v<>'ML')
where r.steps ? 'ML';
delete from standard_process_steps where process_code='ML';
update standard_process_steps s set sequence = x.n
from (select standard_process_id, process_code, sequence,
             row_number() over (partition by standard_process_id order by sequence) n from standard_process_steps) x
where x.standard_process_id=s.standard_process_id and x.sequence=s.sequence and x.process_code=s.process_code and s.sequence<>x.n;
commit;
