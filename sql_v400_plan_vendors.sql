-- v400: 가공계획 공정별 계획 업체
alter table public.machining_plan_parts add column if not exists vendors jsonb not null default '[]'::jsonb;
comment on column public.machining_plan_parts.vendors is '공정별 계획 업체 (steps 와 같은 순서, 빈 문자열=미정) — v400';
notify pgrst, 'reload schema';
