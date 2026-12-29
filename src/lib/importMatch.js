import { normalizeCheckinNo } from './roster.js'

/**
 * Excel 匯入比對：找出每一列是名單裡的哪個人
 * QR Code 綁在人身上，所以寧可判定為新的人，也不能把 QR Code 換給別人。
 */
const cleanName = v => String(v ?? '').replace(/\s+/g, '').toLowerCase()
const cleanEmail = v => String(v ?? '').trim().toLowerCase()
// Excel 常吃掉手機開頭的 0，所以比對時去掉 +886 與開頭的 0
const cleanPhone = v => String(v ?? '').replace(/\D/g, '').replace(/^886/, '').replace(/^0+/, '')

/** 純數字、6 碼以內（手機端鍵盤上限）才能當編號，補滿 4 碼；其他回傳空字串 */
export function normalizeSerial(v) {
  const s = String(v ?? '').trim()
  return /^\d{1,6}$/.test(s) ? s.padStart(4, '0') : ''
}

export function nextSerial(serials) {
  let max = 0
  for (const s of serials) max = Math.max(max, parseInt(s, 10) || 0)
  return String(max + 1).padStart(4, '0')
}

const keys = p => ({
  name: cleanName(p.name), phone: cleanPhone(p.phone), email: cleanEmail(p.email), serial: normalizeSerial(p.serial_no),
  checkin: normalizeCheckinNo(p.checkin_no),
})
const same = (a, b) => a !== '' && a === b
const differ = (a, b) => a !== '' && b !== '' && a !== b

/**
 * @param rows     Excel 資料 [{ name, checkin_no, phone, email, serial_no }]
 * @param existing 現有名單 [{ id, serial_no, name, phone, email }]
 * @param serialReliable Excel 的編號是否能拿來認人（單純的列數不行）
 * @returns { items: [{ row, match, serial_no }], missing, sameNameNew, duplicates }
 */
export function matchImport(rows, existing, { serialReliable = true } = {}) {
  const R = rows.map((row, i) => ({ i, k: keys(row) }))
  const P = existing.map(person => ({ person, k: keys(person) }))
  const match = new Array(rows.length).fill(null)
  const used = new Set()

  function pass(test) {
    for (const r of R) {
      if (match[r.i]) continue
      const p = P.find(x => !used.has(x) && test(r.k, x.k))
      if (p) { match[r.i] = p.person; used.add(p) }
    }
  }
  const contradicts = (a, b) => differ(a.phone, b.phone) && differ(a.email, b.email)

  pass((a, b) => same(a.name, b.name) && same(a.checkin, b.checkin))
  pass((a, b) => same(a.name, b.name) && same(a.phone, b.phone))
  pass((a, b) => same(a.name, b.name) && same(a.email, b.email))
  if (serialReliable) pass((a, b) => same(a.name, b.name) && same(a.serial, b.serial) && !contradicts(a, b))

  // 只剩姓名可比：雙方都只剩一位同名時才算同一人
  const count = (list, taken) => {
    const m = {}
    list.forEach(x => { if (!taken(x)) m[x.k.name] = (m[x.k.name] || 0) + 1 })
    return m
  }
  const rowNames = count(R, r => match[r.i])
  const personNames = count(P, p => used.has(p))
  pass((a, b) => same(a.name, b.name) && rowNames[a.name] === 1 && personNames[b.name] === 1 && !contradicts(a, b))

  // 改名（例如更正錯字）：編號相同，且手機或 Email 相同
  pass((a, b) => (same(a.checkin, b.checkin) || (serialReliable && same(a.serial, b.serial))) && (same(a.phone, b.phone) || same(a.email, b.email)))

  // 新的人：Excel 有編號且沒人用就沿用，否則接在最後
  const taken = new Set(existing.map(p => p.serial_no))
  const serials = new Array(rows.length).fill('')
  R.forEach(r => {
    if (match[r.i] || !r.k.serial || taken.has(r.k.serial)) return
    serials[r.i] = r.k.serial
    taken.add(r.k.serial)
  })
  R.forEach(r => {
    if (match[r.i] || serials[r.i]) return
    serials[r.i] = nextSerial(taken)
    taken.add(serials[r.i])
  })

  // 匯入後的報到編號不能重複；Excel 留空的人沿用原本的
  const missing = P.filter(p => !used.has(p)).map(p => p.person)
  const holders = new Map()
  const hold = (no, name) => { if (no) holders.set(no, [...(holders.get(no) || []), name]) }
  R.forEach(r => hold(r.k.checkin || normalizeCheckinNo(match[r.i]?.checkin_no), rows[r.i].name))
  missing.forEach(p => hold(normalizeCheckinNo(p.checkin_no), p.name + '（現有名單）'))
  const duplicates = [...holders].filter(([, list]) => list.length > 1).map(([no, list]) => ({ no, names: list }))

  const existingNames = new Set(P.map(p => p.k.name))
  return {
    items: rows.map((row, i) => ({ row, match: match[i], serial_no: match[i] ? match[i].serial_no : serials[i] })),
    missing,
    duplicates,
    sameNameNew: R.filter(r => !match[r.i] && existingNames.has(r.k.name)).map(r => rows[r.i]),
  }
}
