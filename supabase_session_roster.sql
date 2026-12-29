-- 各場次獨立名單（2026-12-29）
-- 請到 Supabase > SQL Editor 整份貼上執行。重複執行不會出錯。
begin;

-- 1. 報名者可指定所屬場次；空白 = 所有場次共用
alter table registrants
  add column if not exists session_id uuid references sessions(id);

-- 2. 編號改為「同一份名單內不重複」，讓第一天、第二天都能有 0001
alter table registrants drop constraint if exists registrants_event_id_serial_no_key;
create unique index if not exists registrants_roster_serial_key
  on registrants (event_id, coalesce(session_id, '00000000-0000-0000-0000-000000000000'::uuid), serial_no);
create index if not exists idx_registrants_session_id on registrants(session_id);

commit;

-- 確認結果：現有名單會顯示為「所有場次共用」，人數應與原本相同
select e.name as 活動, coalesce(s.name, '所有場次共用') as 名單, count(*) as 人數
from registrants r
join events e on e.id = r.event_id
left join sessions s on s.id = r.session_id
group by 1, 2 order by 1, 2;
