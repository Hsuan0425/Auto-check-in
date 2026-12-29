/**
 * 場次名單規則
 * registrants.session_id 有值 = 只屬於該場次；空白 = 所有場次共用
 */
export const SHARED = 'shared'

// 手機端：本場次名單 + 共用名單
export function rosterFilter(sessionId) {
  return `session_id.eq.${sessionId},session_id.is.null`
}

export function isInRoster(registrant, session) {
  if (registrant.event_id !== session.eventId) return false
  return !registrant.session_id || registrant.session_id === session.sessionId
}

// 後台：只看單一份名單
export function onlyRoster(query, rosterId) {
  return rosterId === SHARED ? query.is('session_id', null) : query.eq('session_id', rosterId)
}

/** 報到編號統一格式：全形轉半形、去空白、英文轉大寫 */
export function normalizeCheckinNo(v) {
  return String(v ?? '').normalize('NFKC').replace(/\s+/g, '').toUpperCase()
}

/** 現場使用的編號：有報到編號就用報到編號，沒有才用系統編號 */
export const numberOf = r => r?.checkin_no || r?.serial_no || ''

const padSerial = s => (/^\d{1,3}$/.test(s) ? s.padStart(4, '0') : s)

export function matchesNumber(r, input) {
  const no = normalizeCheckinNo(input)
  return r.checkin_no ? r.checkin_no === no : r.serial_no === padSerial(no)
}

// 與 matchesNumber 相同規則的 Supabase 查詢條件
export function numberFilter(input) {
  const no = normalizeCheckinNo(input).replace(/["\\]/g, '')
  return `checkin_no.eq."${no}",and(checkin_no.is.null,serial_no.eq."${padSerial(no)}")`
}
