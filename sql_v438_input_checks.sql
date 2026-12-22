-- v438 : 전체 점검에서 나온 DB 쪽 문제 고침 (저장돼 있는 자료는 바꾸지 않는다)

-- 1) 로그인하지 않은 접속(anon)이 조회용 뷰를 읽지 못하게 한다.
--    이 뷰들은 만든 사람 권한으로 돌아 표의 접근 규칙이 적용되지 않으므로 뷰 권한 자체를 거둔다.
--    로그인한 사용자(authenticated) 권한은 그대로. QR 화면은 함수(fn_qr_*)만 쓰므로 영향 없음.
revoke all on
  public.sq_alert_view, public.mes_gap_view, public.status_board_pool, public.quality_audit_status_view,
  public.audit_finding_view, public.vendor_certificate_view, public.vendor_grade_view, public.control_plan_view,
  public.employee_qualification_view, public.qualified_inspector_view, public.employee_competency_view,
  public.quality_kpi_monthly_view, public.quality_kpi_summary_view, public.gauge_status_view, public.document_view,
  public.nonconformance_status_view, public.change_request_status_view, public.v_outsourcing_position,
  public.job_progress_view, public.customer_requirement_view, public.manufacturing_cost_view,
  public.ki_v_mold_due, public.ki_v_wash_status
from anon;

-- 2) 공정카테고리·작업지시 : 접근 규칙이 하나도 없어 마스터도 조회·저장이 안 됐다 → 다른 표와 같은 규칙
drop policy if exists auth_all on public.process_categories;
create policy auth_all on public.process_categories for all to authenticated
  using ((select public.mes_is_iptk_user())) with check ((select public.mes_is_iptk_user()));
drop policy if exists auth_all on public.work_order_details;
create policy auth_all on public.work_order_details for all to authenticated
  using ((select public.mes_is_iptk_user())) with check ((select public.mes_is_iptk_user()));

-- 3) QR 차수 : 사내가공 완료를 도면의 차수로 저장하고, QR 화면에도 그 차수의 사내 실적만 보인다
do $$
declare d text; n text;
begin
  d := pg_get_functiondef('public.fn_qr_done_c'::regproc);
  if position('v438' in d) = 0 then
    n := replace(d, 'into res;', 'into res;
  /* v438: 사내가공 실적에 차수를 남긴다 */
  if p_kind = ''in'' and coalesce((res->>''ok'')::boolean, false) and res->>''row_no'' is not null then
    update public.design_results set cycle_no = cyc where row_no = (res->>''row_no'')::bigint;
  end if;');
    if n = d then raise exception 'fn_qr_done_c 를 고치지 못했습니다'; end if;
    execute n;
  end if;
  d := pg_get_functiondef('public.fn_qr_part_c'::regproc);
  if position('v438' in d) = 0 then
    n := replace(d, '''lines'', ls,', '''lines'', ls,
    /* v438: 그 차수의 사내 실적만 (차수 없는 옛 실적은 1차) */
    ''results'', (select coalesce(jsonb_agg(to_jsonb(r) order by r.work_date, r.row_no), ''[]''::jsonb)
       from (select row_no, machining_process_code, work_date, work_minutes, worker_name, equipment_code
               from public.design_results
              where job_no = k.job_no and part_no = k.part_no and work_type = ''가공'' and coalesce(cycle_no, 1) = cyc) r),');
    if n = d then raise exception 'fn_qr_part_c 를 고치지 못했습니다'; end if;
    execute n;
  end if;
end $$;
