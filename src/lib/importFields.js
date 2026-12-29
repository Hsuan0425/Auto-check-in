/**
 * Excel 欄位偵測：標題前後的空白、全形字、（必填）都不影響判斷
 */
export const TARGETS = [
  ['name', '姓名'],
  ['checkin_no', '報到編號'],
  ['serial_no', '編號'],
  ['phone', '手機'],
  ['email', 'Email'],
  ['notes', '備註'],
  ['custom', '其他資料'],
  ['skip', '不匯入'],
]
export const MAX_DISPLAY = 3

// 同一種資料有多欄符合時，排前面的優先
const ALIASES = {
  name: ['姓名', '中文姓名', '報名人姓名', '貴賓姓名', 'name', '英文姓名'],
  checkin_no: ['報到編號', '報到號碼', '報到序號', '簽到編號', 'checkin_no'],
  serial_no: ['報名編號', 'serial_no', '編號', '序號', '序', '項次', 'no', 'no.'],
  phone: ['手機', '手機號碼', '行動電話', '聯絡手機', '電話', '聯絡電話', 'phone'],
  email: ['email', 'e-mail', '電子郵件', '信箱', '電子信箱'],
  notes: ['備註', '備注', '附註', '备注', 'notes'],
}
const IGNORED = ['報到狀態', '報到', '報到時間']

export const cleanHeader = h => String(h ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim()
const headerKey = h => cleanHeader(h).replace(/\s/g, '').replace(/\(必填\)|\*/g, '').toLowerCase()

export function detectColumns(rows, textRows = rows) {
  const headers = Object.keys(rows[0] || {})
    // 沒有標題又全空的欄位（常見於只有框線的儲存格）直接略過
    .filter(h => !h.startsWith('__EMPTY') || rows.some(r => String(r[h] ?? '').trim()))
  const targetOf = {}
  for (const [target, aliases] of Object.entries(ALIASES)) {
    const hit = aliases.map(a => headers.find(h => headerKey(h) === a)).find(Boolean)
    if (hit) targetOf[hit] = target
  }
  if (!Object.values(targetOf).includes('name')) {
    const guess = headers.find(h => !targetOf[h] && headerKey(h).includes('姓名'))
    if (guess) targetOf[guess] = 'name'
  }
  return headers.map(header => {
    const key = headerKey(header)
    const sampleRow = textRows.find(r => String(r[header] ?? '').trim())
    return {
      header,
      label: header.startsWith('__EMPTY') ? '（沒有標題）' : cleanHeader(header),
      sample: sampleRow ? String(sampleRow[header]).trim() : '',
      target: targetOf[header]
        || (IGNORED.includes(key) || ALIASES.serial_no.includes(key) || header.startsWith('__EMPTY') ? 'skip' : 'custom'),
    }
  })
}

/** 依欄位對應，把 Excel 列轉成報名者 */
export function buildPeople(rows, textRows, columns) {
  const col = Object.fromEntries(columns.filter(c => !['custom', 'skip'].includes(c.target)).map(c => [c.target, c.header]))
  const customs = columns.filter(c => c.target === 'custom')
  const raw = (i, h) => (h ? String(rows[i][h] ?? '').trim() : '')
  // 顯示文字能保留 0001 和日期格式；但太長的數字會變成 1.2E+10，這時改用原始值
  const text = (i, h) => {
    if (!h) return ''
    const t = String(textRows[i]?.[h] ?? '').trim()
    return !t || /^[\d.]+E\+\d+$/i.test(t) || /^#+$/.test(t) ? raw(i, h) : t
  }
  return rows.map((_, i) => ({
    name: raw(i, col.name),
    checkin_no: text(i, col.checkin_no),
    serial_no: raw(i, col.serial_no),
    phone: raw(i, col.phone),
    email: raw(i, col.email),
    notes: raw(i, col.notes),
    custom: Object.fromEntries(customs.map(c => [c.header, text(i, c.header)])),
  })).filter(p => p.name)
}
