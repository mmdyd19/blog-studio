-- 리뷰 글공방: Supabase SQL Editor 에서 한 번 실행 (블로그 전용 프로젝트 naownlpqpqeaywgsfvrd, 서울)
-- 로그인 없는 앱이라 글·사진은 서버에 저장하지 않는다 (보관함은 각 기기 안).
-- 서버에는 하루 전체 사용 횟수만 남긴다 (무료 한도 보호용, 서버 함수에서만 사용).

create table if not exists public.blog_usage (
  day   date primary key default current_date,
  count int  not null default 0
);
alter table public.blog_usage enable row level security;
revoke all on public.blog_usage from anon, authenticated;
grant select, insert, update on public.blog_usage to service_role;

create or replace function public.bump_blog_usage(lim int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.blog_usage (day, count) values (current_date, 1)
  on conflict (day) do update set count = public.blog_usage.count + 1
  returning count into n;
  if n > lim then
    update public.blog_usage set count = count - 1 where day = current_date;
    return -1;
  end if;
  return n;
end $$;
revoke all on function public.bump_blog_usage(int) from public, anon, authenticated;
grant execute on function public.bump_blog_usage(int) to service_role;
