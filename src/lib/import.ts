import { splitStem, withMap } from './points.ts'
import { type OptionDraft, type QType, type QuestionDraft, TYPES } from './types.ts'

export type Row = { line: number; q: QuestionDraft; error: string | null }
const L = 'ABCDEFGH'
const asType = (s: string): QType | null => {
  const k = s.trim().toLowerCase()
  return k in TYPES ? (k as QType) : /^(multiple choice|choice)$/.test(k) ? 'mcq' : null
}

export function problem(q: QuestionDraft): string | null {
  if (!q.stem.trim()) return 'The question is empty'
  if ((q.images?.length ?? 0) > 6) return 'It has more than 6 pictures'
  if (q.type !== 'mcq') return q.model_answer.trim() ? null : 'The model answer is missing'
  if (q.options.length < 2) return 'It needs at least two options'
  if (q.options.length > 8) return 'It has more than 8 options'
  if (q.options.some((o) => !o.body.trim())) return 'One option is empty'
  const right = q.options.filter((o) => o.is_correct).length
  return right === 1 ? null : right ? 'More than one option is marked correct' : 'No option is marked correct'
}

/**
 * Text format, one question after another:
 *   # Topic name          (applies to the questions below it)
 *   Q: The question
 *   Type: compare         (only for written questions)
 *   A) An option >> why it is wrong   (the note is optional)
 *   *B) The correct option
 *   Explanation: ...
 *   Model answer: ...     (written questions, one key point on each line)
 *                         (a map starts its lines with > for the title, >> and >>> for the branches)
 *   Image: heart.png      (a picture chosen together with the text)
 */
export function parseText(src: string): Row[] {
  const rows: Row[] = []
  let topic = '', cur: Row | null = null, add: ((s: string) => void) | null = null
  const bad = (r: Row, m: string) => { r.error ??= m }
  src.replace(/\r\n?/g, '\n').split('\n').forEach((raw, i) => {
    const s = raw.trim()
    let m: RegExpMatchArray | null
    if ((m = s.match(/^#+\s*(?:topic\s*:)?\s*(.+)$/i))) { topic = m[1].trim(); cur = null; add = null; return }
    if ((m = s.match(/^(?:Q|Question)\s*\d*\s*[:.)]\s*(.*)$/i))) {
      const row: Row = { line: i + 1, error: null, q: { type: 'mcq', stem: m[1], topic, options: [], model_answer: '', explanation: '' } }
      rows.push(row); cur = row; add = (t) => { row.q.stem += `\n${t}` }
      return
    }
    if (/^-{3,}$/.test(s)) { cur = null; add = null; return }
    if (!cur) { if (s) rows.push({ line: i + 1, error: `Line ${i + 1} is outside a question. Start each question with "Q:"`, q: { type: 'mcq', stem: s, topic, options: [], model_answer: '', explanation: '' } }); return }
    const row: Row = cur
    if ((m = s.match(/^type\s*:\s*(.+)$/i))) { const t = asType(m[1]); if (t) row.q.type = t; else bad(row, `"${m[1]}" is not a question type`); return }
    if ((m = s.match(/^(?:image|picture)\s*:\s*(.+\.(?:png|jpe?g|webp|gif))$/i))) { row.q.images = [...(row.q.images ?? []), m[1]]; return }
    if ((m = s.match(/^explanation\s*:\s*(.*)$/i))) { row.q.explanation = m[1]; add = (t) => { row.q.explanation += `\n${t}` }; return }
    if ((m = s.match(/^(?:model\s+)?answer\s*:\s*(.*)$/i))) {
      if (/^[A-H]\.?$/i.test(m[1].trim()) && row.q.options.length) { // "Answer: C" also marks the correct option
        const o = row.q.options[L.indexOf(m[1].trim()[0].toUpperCase())]
        if (o) o.is_correct = true; else bad(row, `There is no option ${m[1]}`)
        add = null; return
      }
      row.q.model_answer = m[1]; add = (t) => { row.q.model_answer += `\n${t}` }; return
    }
    if (row.q.type === 'mcq' && !row.q.explanation && (m = s.match(/^(\*)?\s*([A-H])\s*[).]\s*(\*)?\s*(.+)$/)) && m[2] === L[row.q.options.length]) {
      const [body, ...note] = m[4].split('>>')
      const o: OptionDraft = { body: body.trim(), is_correct: Boolean(m[1] || m[3]), wrong_note: note.join('>>').trim() }
      row.q.options.push(o); add = (t) => { if (t) o.body += `\n${t}` }
      return
    }
    add?.(s)
  })
  return rows.map(done)
}
const done = (r: Row): Row => {
  const t = (s: string) => s.replace(/\n{3,}/g, '\n\n').trim()
  const q = { ...r.q, stem: t(r.q.stem), explanation: t(r.q.explanation), model_answer: t(r.q.model_answer), options: r.q.type === 'mcq' ? r.q.options : [] }
  return { ...r, q: { ...q, stem: withMap(q.type, q.stem, q.model_answer) }, error: r.error ?? problem(q) }
}

export function csvRows(src: string): string[][] {
  const first = src.slice(0, src.indexOf('\n') < 0 ? undefined : src.indexOf('\n'))
  const sep = [',', ';', '\t'].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const out: string[][] = []; let row: string[] = [], cell = '', quoted = false
  const s = src.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++ } else quoted = false }
    else if (c === '"' && !cell) quoted = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); out.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); out.push(row) }
  return out.filter((r) => r.some((x) => x.trim()))
}

export const CSV_HEAD = 'topic,type,question,a,b,c,d,e,correct,why_a,why_b,why_c,why_d,why_e,explanation,model_answer,image'
export function parseCsv(src: string): Row[] {
  const [head = [], ...body] = csvRows(src)
  const at = new Map(head.map((h, i) => [h.trim().toLowerCase().replace(/[\s-]+/g, '_').replace(/^option_/, ''), i]))
  if (!at.has('question')) return [{ line: 1, error: 'The first row must name the columns, including "question"', q: { type: 'mcq', stem: '', options: [], model_answer: '', explanation: '' } }]
  return body.map((r, i) => {
    const get = (k: string) => (r[at.get(k) ?? -1] ?? '').trim()
    const type = asType(get('type') || 'mcq'), correct = get('correct').toUpperCase()
    // letters stay tied to their columns even when a column before them is empty
    const options = [...L].map((c) => ({ body: get(c.toLowerCase()), is_correct: correct === c, wrong_note: get(`why_${c.toLowerCase()}`) })).filter((o) => o.body)
    return done({ line: i + 2, error: type ? null : `"${get('type')}" is not a question type`, q: { type: type ?? 'mcq', stem: get('question'), topic: get('topic'), options, model_answer: get('model_answer'), explanation: get('explanation'), ...(get('image') ? { images: get('image').split(/\s*;\s*/) } : {}) } })
  })
}
/** Tables pasted from Excel or saved as CSV start with a header row; anything else is the text format. */
export const parse = (src: string) => (/^\uFEFF?[^\n]*\bquestion\b[^\n]*[,;\t]/i.test(src) && !/^\s*(#|Q)/.test(src) ? parseCsv(src) : parseText(src))

/** The text format again, from saved questions. Reading it back gives the same questions. */
export const toText = (list: QuestionDraft[]) => {
  let topic: string | undefined
  return list.map((q) => [
    ...((q.topic ?? '') !== topic ? [`# ${(topic = q.topic ?? '') || 'No topic'}`, ''] : []),
    `Q: ${splitStem(q.stem).text}`, ...(q.type === 'mcq' ? [] : [`Type: ${q.type}`]), ...(q.images ?? []).map((i) => `Image: ${i}`),
    ...q.options.map((o, i) => `${o.is_correct ? '*' : ''}${L[i]}) ${o.body}${o.wrong_note ? ` >> ${o.wrong_note}` : ''}`),
    ...(q.model_answer ? [`Model answer: ${q.model_answer}`] : []), ...(q.explanation ? [`Explanation: ${q.explanation}`] : []), '',
  ].join('\n')).join('\n')
}
