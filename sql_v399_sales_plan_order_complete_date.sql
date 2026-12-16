-- v399: 제작계획등록 수주완료일
alter table public.sales_plans add column if not exists order_complete_date date;
comment on column public.sales_plans.order_complete_date is '수주완료일 (v399, 제작계획등록)';
notify pgrst, 'reload schema';
