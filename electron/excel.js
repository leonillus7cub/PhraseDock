// Spreadsheet layout (one phrase per row):
//   A = category name   B = title (optional)   C = content text   D = colour (optional, e.g. #3b82f6)
// A header row is optional. If the first row has column names (Category / Title / Content|Phrase|Text|Value / Color)
// the columns are matched by name instead, so older exports and re-ordered sheets still import correctly.
const fs = require('fs')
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

// CSV files are decoded here (UTF-8, UTF-8 with BOM from "CSV UTF-8", or UTF-16 from "Unicode Text")
// so emoji survive; xlsx/xls are read by the xlsx library, which already returns proper Unicode strings.
function readCsvText(file) {
  const buf = fs.readFileSync(file)
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le').slice(1)
  if (buf[0] === 0xfe && buf[1] === 0xff) return Buffer.from(buf.subarray(2)).swap16().toString('utf16le')
  const text = buf.toString('utf8')
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

function readSheet(file) {
  const isCsv = /.(csv|txt)$/i.test(file)
  const wb = isCsv ? XLSX.read(readCsvText(file), { type: 'string', raw: true }) : XLSX.readFile(file)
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
