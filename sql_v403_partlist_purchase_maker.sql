-- v403: 구매품 PartList 에 MAKER(제조사)·비고 칸 추가
alter table public.partlist_purchases add column if not exists maker text;
alter table public.partlist_purchases add column if not exists remark text;
comment on column public.partlist_purchases.maker is '제조사(MAKER) — v403';
comment on column public.partlist_purchases.remark is '비고 — v403';
