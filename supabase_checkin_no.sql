-- 報到編號與報到顯示欄位（2026-12-29）
-- 請先執行過 supabase_session_roster.sql。重複執行不會出錯。
begin;

-- 1. 報到編號：主辦方自訂，可為數字或英文加數字，可空白
alter table registrants add column if not exists checkin_no text;

-- 2. 手機端只能讀取「已勾選為報到時顯示」的自訂欄位，其餘欄位仍讀不到
drop policy if exists "anon_read_display_field_values" on registrant_field_values;
create policy "anon_read_display_field_values" on registrant_field_values
  for select to anon
  using (exists (
    select 1
    from sessions s
    join registrants r on r.event_id = s.event_id
    where r.id = registrant_field_values.registrant_id
      and (r.session_id is null or r.session_id = s.id)
      and s.is_active
      and s.display_fields @> jsonb_build_array(
        jsonb_build_object('key', 'field:' || registrant_field_values.field_id::text))
  ));

commit;

select count(*) as 報名者人數, count(checkin_no) as 已有報到編號 from registrants;
