-- 고정 항목: 주말·공휴일이면 바로 전 근무일로 앞당기기 (월급날 등)
-- Supabase 대시보드 > SQL Editor 에서 실행 (여러 번 실행해도 안전)
alter table public.recurring_rules
  add column if not exists shift_to_workday boolean not null default false;
