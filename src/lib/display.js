/**
 * 報到時顯示的資料
 * sessions.display_fields = [{ key: 'field:<欄位id>' | 'phone' | 'email' | 'notes', label }]
 */
export const BUILTIN_DISPLAY = [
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
    label,
    value: key.startsWith('field:')
      ? person.registrant_field_values?.find(v => v.field_id === key.slice(6))?.value
      : person[key],
  })).filter(l => l.value)
}
