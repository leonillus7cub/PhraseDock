// Spreadsheet layout (one phrase per row):
//   A = category name   B = title (optional)   C = content text   D = colour (optional, e.g. #3b82f6)
// A header row is optional. If the first row has column names (Category / Title / Content|Phrase|Text|Value / Color)
// the columns are matched by name instead, so older exports and re-ordered sheets still import correctly.
const XLSX = require('xlsx')

const clean = (v) => (v == null ? '' : String(v))
const HEADER_WORDS = {
  category: ['category', 'categories', 'group', 'folder'],
  title: ['title', 'name', 'label'],
  text: ['content', 'phrase', 'text', 'value', 'message'],
  color: ['color', 'colour'],
}

function detectHeader(row) {
  const map = {}
  row.forEach((cell, i) => {
    const w = clean(cell).trim().toLowerCase()
    for (const [key, words] of Object.entries(HEADER_WORDS)) if (words.includes(w) && !(key in map)) map[key] = i
  })
  // a header must at least name the category and the content columns
  return 'category' in map && 'text' in map ? map : null
}

// rows: array of arrays. Returns [{ category, title, text, color }]
function parseRows(rows) {
  let cols = { category: 0, title: 1, text: 2, color: 3 }
  let start = 0
  const header = rows.length ? detectHeader(rows[0]) : null
  if (header) {
    cols = { title: -1, color: -1, ...header }
    start = 1
  }
  const out = []
  let lastCategory = ''
  for (let i = start; i < rows.length; i++) {
    const row = rows[i] || []
    const at = (k) => (cols[k] >= 0 ? clean(row[cols[k]]) : '')
    const category = at('category').trim() || lastCategory // blank category = same as the row above
    const text = at('text')
    if (!category || !text.trim()) continue
    lastCategory = category
    out.push({ category, title: at('title').trim(), text, color: /^#[0-9a-f]{6}$/i.test(at('color').trim()) ? at('color').trim().toLowerCase() : '' })
  }
  return out
}

function readSheet(file) {
  const wb = XLSX.readFile(file, { codepage: 65001 })
  // header:1 -> raw rows; raw:false -> numbers/dates come out as the text Excel shows; blankrows kept out
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, blankrows: false })
}

const HEADER_ROW = ['Category', 'Title', 'Content', 'Color']
const toRow = (cat, p) => [cat.name, p.title || '', p.text, p.color || '']
function writeSheet(file, categories) {
  const rows = [HEADER_ROW]
  categories.forEach((c) => c.phrases.forEach((p) => rows.push(toRow(c, p))))
  const wb = XLSX.utils.book_new()
  const ws = XLSX.utils.aoa_to_sheet(rows)
  ws['!cols'] = [{ wch: 20 }, { wch: 24 }, { wch: 80 }, { wch: 10 }]
  XLSX.utils.book_append_sheet(wb, ws, 'Phrases')
  XLSX.writeFile(wb, file)
  return rows.length - 1
}

module.exports = { parseRows, readSheet, writeSheet }
