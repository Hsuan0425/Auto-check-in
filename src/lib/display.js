/**
 * 報到時顯示的資料
 * sessions.display_fields = [{ key: 'field:<欄位id>' | 'checkin_no' | 'serial_no' | 'phone' | 'email' | 'notes', label }]
 */
export const BUILTIN_DISPLAY = [
  { key: 'checkin_no', label: '報到編號' },
  { key: 'serial_no', label: '編號' },
  { key: 'phone', label: '手機' },
  { key: 'email', label: 'Email' },
  { key: 'notes', label: '備註' },
]

// 手機端查詢報名者一律用這組欄位
export const PERSON_SELECT = 'id, event_id, session_id, serial_no, checkin_no, name, phone, email, notes, registrant_field_values(field_id, value)'

export function validDisplay(list) {
  return Array.isArray(list) ? list.filter(d => d?.key) : []
}

export function displayLines(person, displayFields) {
  return validDisplay(displayFields).map(({ key, label }) => ({
    key,
    label,
    value: key.startsWith('field:')
      ? person.registrant_field_values?.find(v => v.field_id === key.slice(6))?.value
      : person[key],
  })).filter(l => l.value)
    // 編號單獨出現看不出是什麼，要帶標題；單位、職稱等直接顯示內容
    .map(l => ({ ...l, text: ['checkin_no', 'serial_no'].includes(l.key) ? `${l.label} ${l.value}` : l.value }))
}
