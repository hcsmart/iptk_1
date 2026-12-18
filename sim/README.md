# 시뮬레이션 점검 (ZZ 시험 제번)

실제 화면을 자동으로 조작해서 수주 → 제작계획 → PartList → 발주·입고 → 실적 → 원가까지 한 바퀴 돌려 보고,
오류가 없는지 확인한 뒤 시험 자료를 완전히 지우는 점검이다. 운영 DB 에 실제로 저장하므로 **ZZ 로 시작하는 시험 제번만** 쓴다.

## 준비

```bash
cd <저장소>
python3 -m http.server 8765 &          # 화면을 로컬에서 띄운다 (끝나면 종료)
export SIM_ID=<마스터 아이디> SIM_PW=<비밀번호>   # 파일에 적지 말 것 (저장소 공개)
```

Playwright(크롬)가 필요하다. 시험 제번을 바꾸려면 `SIM_JOB=ZZ26SIM002` (관리제번, 공정 제번은 뒤에 A 가 붙는다).

## 순서

| 파일 | 하는 일 | 확인할 것 |
|---|---|---|
| `01_sale_order.js` | 수주등록 저장 → 다시 읽기 | 모델명/차종·제품명·도번·양산처(직접입력)·금액이 그대로인지 |
| `02_sales_plan.js` | 제작계획등록 (수주 값 자동 채움, 일정, 자동배분) | 지연 표시 0, 저장 후 값 일치. **배분율은 바꾸지 않는다** (공용 기본값이 덮어써짐) |
| `03_partlist.js` | PartList 원재료 2건·구매품 1건 (MAKER·비고 포함) | 다시 읽은 값 |
| `04_outsourcing_a.js` | 사내외가공 발주: 공정편집(사내·계획 업체) 저장 → **화면 다시 열어 유지 확인** → 발주 → 계획 업체 선발주 → 입고+확정 → 사내 완료 → 입고 → 확정 | 업체 칸 유지, 상태가 완료로 |
| `05_outsourcing_b.js` | 추가발주 → 신규발주(2차) → 2차 줄 발주·입고 → 2차 사내 완료 | 수량 합계, 이전 차수 줄 유지, 차수 번호 |
| `06_results.js` | 사내가공·조립·설계 실적 등록 | 금액 = 시간 × 인원 × 단가, 날짜가 오늘(한국 시간) |
| `07_material_purchase.js` | 원재료·구매품 발주 → 입고 | 발주일·입고일이 오늘(한국 시간), 다른 제번이 선택되지 않는지 |
| `08_cost_check.js` | 제조원가·매출현황·제작계획현황·가공진척 조회 | 제조원가 목록 합계 = 내역 합계 (아래 기대값) |
| `99_cleanup.js` | 진행현황판의 완전 삭제로 시험 제번 삭제 | 삭제 대상이 시험 제번 1건뿐인지 먼저 출력됨 |

기대값(스크립트 그대로 돌렸을 때): 외주가공 확정 275,000 + 사내가공 105,000 + 조립 180,000 + 설계 120,000 = **제조원가 680,000원**
(원재료·구매품은 입고까지만 해서 원가에 아직 안 잡힌다 — 입고확정 기준).

각 스크립트 끝에 쓰기요청 수 · 확인창 · 서버오류 · 화면오류가 출력된다. 서버오류·화면오류는 "없음"이어야 한다.

## 끝난 뒤 꼭 확인

Supabase 에서 시험 자료가 남지 않았는지 본다 (결과가 `잔여 없음` 이어야 함):

```sql
do $$ declare r record; n bigint; out text:=''; begin
 for r in select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' loop
  execute format('select count(*) from public.%I x where to_jsonb(x)::text like %L', r.table_name, '%ZZ26SIM%') into n;
  if n>0 then out:=out||r.table_name||'='||n||'; '; end if;
 end loop;
 create temp table if not exists _zz(t text); delete from _zz; insert into _zz values(coalesce(nullif(out,''),'잔여 없음'));
end $$; select t from _zz;
```

그리고 공용 설정 `page_state` 의 `cfg:sales_plan_autodist`(기본 배분율)가 바뀌지 않았는지 본다.

## 주의

- 알림: 화면에서 하는 입고는 알림이 나가지 않는다 (QR 등록만 나감). 제작계획은 목표일 = 완료일정으로 넣어 지연 알림이 생기지 않게 한다.
- 품번·재질·업체는 기준정보에 이미 있는 것(B16A, C31A, B12A, STD11, MK테크, 베스텍)을 써서 기준정보가 새로 생기지 않게 한다.
- 도중에 멈췄으면 `99_cleanup.js` 부터 실행해 지우고 처음부터 다시 한다.
