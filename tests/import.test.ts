import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parse, toText } from '../src/lib/import.ts'
import { byLecture, readName } from '../src/lib/lectures.ts'
import { keyPoints, splitStem } from '../src/lib/points.ts'

test('reads topics, notes, multi-line stems and written questions', () => {
  const r = parse(`# First topic\nQ1: Which one?\nI) one\nII) two\nA) red >> not red\n*B) blue\nC. green\nExplanation: because\nA) is a trap\n\nQ: Compare x and y\nType: compare\nModel answer:\nx is\ny is\n# Second\nQ: Again?\nA) 1\nB) 2\nAnswer: A`)
  assert.deepEqual(r.map((x) => x.error), [null, null, null])
  assert.equal(r[0].q.stem, 'Which one?\nI) one\nII) two')
  assert.deepEqual(r[0].q.options, [{ body: 'red', is_correct: false, wrong_note: 'not red' }, { body: 'blue', is_correct: true, wrong_note: '' }, { body: 'green', is_correct: false, wrong_note: '' }])
  assert.equal(r[0].q.explanation, 'because\nA) is a trap')
  assert.deepEqual([r[1].q.type, r[1].q.model_answer, r[1].q.topic], ['compare', 'x is\ny is', 'First topic'])
  assert.deepEqual([r[2].q.topic, r[2].q.options[0].is_correct], ['Second', true])
})
test('explains what is wrong instead of guessing', () => {
  assert.deepEqual(parse('Q: a\nA) 1\nB) 2\nQ: b\n*A) 1\n*B) 2\nQ: c\nType: justify\nQ: d\nType: essay').map((x) => x.error), ['No option is marked correct', 'More than one option is marked correct', 'The model answer is missing', '"essay" is not a question type'])
  assert.match(parse('hello')[0].error!, /outside a question/)
})
test('reads spreadsheets with quotes, line breaks and gaps', () => {
  const r = parse('topic,question,a,b,c,correct,why_a,explanation\nT,"Say ""hi"", then\nwhat?",one,,three,C,"no, never",ok\n,Bad,x,y,,D,,\n')
  assert.equal(r[0].q.stem, 'Say "hi", then\nwhat?')
  assert.deepEqual(r[0].q.options.map((o) => [o.body, o.is_correct, o.wrong_note]), [['one', false, 'no, never'], ['three', true, '']])
  assert.deepEqual(r.map((x) => x.error), [null, 'No option is marked correct'])
  assert.equal(parse('topic\tquestion\ta\tb\tcorrect\nT\tHm?\t1\t2\tb')[0].error, null)
})
test('reads pictures and writes the same questions back', () => {
  const src = '# Lec. 1 A: b\nQ: One?\nImage: heart one.png\nA) x >> no\n*B) y\nExplanation: e\nline two\n\nQ: Two\nType: enumerate\nModel answer: a\nb\n# Second\nQ: Three?\n*A) 1\nB) 2'
  const r = parse(src).map((x) => { assert.equal(x.error, null); return x.q })
  assert.deepEqual(r[0].images, ['heart one.png'])
  assert.deepEqual(parse(toText(r)).map((x) => x.q), r)
})
test('puts topics under their lecture, in number order', () => {
  const t = ['Lec. 11 Mycology: Diagnosis', 'Lec. 9-10 Immune: Tumors', 'Lec. 4 Anticholinergics: Atropine', 'Loose', 'Lec. 4 Cholinomimetics: Effects', 'Lec. 11 Infection control: Sharps', 'Lecture 2 Genetics', 'Lecithin'].map((name, i) => ({ id: String(i), name }))
  assert.deepEqual(byLecture(t).map((l) => [l.label, l.titles, l.topics.length]), [['Lecture 2', ['Genetics'], 1], ['Lecture 4', ['Anticholinergics', 'Cholinomimetics'], 2], ['Lecture 9-10', ['Immune'], 1], ['Lecture 11', ['Mycology', 'Infection control'], 2], ['Other topics', [], 2]])
  assert.deepEqual(byLecture(['Sec. 10 Implants', 'Loose', 'Sec. 2 Matter: Bonds', 'Lec. 3 X', 'Second look'].map((name) => ({ id: name, name }))).map((l) => l.label), ['Lecture 3', 'Section 2', 'Section 10', 'Other topics'])
  assert.equal(readName('Lec. 4 Anticholinergics: Atropine').sub, 'Atropine'); assert.equal(readName('Lecture 2 Genetics').sub, 'Genetics'); assert.equal(readName('Loose').sub, 'Loose')
})
test('splits a model answer into key points', () => {
  assert.equal(keyPoints('One paragraph.').total, 1)
  assert.deepEqual(keyPoints('Advantages:\n- cheap\n2) strong\n').lines.map((l) => [l.text, l.point]), [['Advantages:', null], ['cheap', 0], ['strong', 1]])
  const k = keyPoints('Point | Gypsum | Wax\n--- | --- | ---\nSetting | chemical | thermal\nUse | casts | patterns')
  assert.equal(k.total, 2); assert.deepEqual(k.lines[0].cells, ['Point', 'Gypsum', 'Wax']); assert.equal(k.lines[0].point, null)
})
test('covers the names in the map of a classify question', () => {
  const src = '# Solids\nQ: Classify solids.\nType: classify\nModel answer: > Solids\n>> Crystalline: metals\n>>> Cubic\n>> Amorphous: glass\nExplanation: Page 1.'
  const [{ q, error }] = parse(src)
  assert.equal(error, null); assert.equal(q.stem, 'Classify solids.\n\n> Solids\n>> 1\n>>> 2\n>> 3'); assert.equal(splitStem(q.stem).text, 'Classify solids.')
  assert.deepEqual(keyPoints(q.model_answer).lines.map((l) => [l.text, l.depth, l.point]), [['Solids', 1, null], ['Crystalline: metals', 2, 0], ['Cubic', 3, 1], ['Amorphous: glass', 2, 2]])
  assert.deepEqual(parse(toText([q]))[0].q, q)
  assert.deepEqual(keyPoints('> 5 mg\ntwice').lines.map((l) => l.point), [0, 1])
})
