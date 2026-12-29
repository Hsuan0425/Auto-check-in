/**
 * 寫入報到。資料庫限制每人每場次一筆，取消過的人重新報到時，改為恢復原本那筆。
 * @returns {'ok' | 'duplicate'}；其他錯誤直接丟出（沒有 code 代表連不上伺服器）
 */
export async function saveCheckin(supabase, checkin, { fromOffline = false } = {}) {
  const { error } = await supabase.from('checkins').insert([checkin])
  if (!error) return 'ok'
  if (error.code !== '23505') throw error

  let query = supabase.from('checkins')
    .update({
      is_cancelled: false,
      checked_at: checkin.checked_at,
      operator_name: checkin.operator_name,
      device_id: checkin.device_id,
    })
    .eq('session_id', checkin.session_id)
    .eq('registrant_id', checkin.registrant_id)
    .eq('is_cancelled', true)
  // 離線補傳：比原記錄還早的掃描不能蓋掉後來的取消
  if (fromOffline) query = query.lt('checked_at', checkin.checked_at)
  const { data, error: restoreError } = await query.select('id')
  if (restoreError) throw restoreError
  return data.length > 0 ? 'ok' : 'duplicate'
}
