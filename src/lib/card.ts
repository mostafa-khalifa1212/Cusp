export type Card =
  | { kind: 'place'; place: string; line: string; note: string }
  | { kind: 'score'; title: string; subject: string; percent: number; line: string }
  | { kind: 'streak'; days: number; best: number; week: { day: string; n: number; on: boolean }[] }

const W = 1080, H = 1920, BLUE = '#2438ff', MID = '#6f7dff', WASH = '#d9ddfb', PAPER = '#fffefa', INK = '#0e1230', SOFT = '#51566d', GOLD = '#ffd21f'
const hd = (px: number) => `800 ${px}px Anybody, "Arial Black", sans-serif`, tx = (px: number, w = 600) => `${w} ${px}px Familjen, system-ui, sans-serif`

const picture = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })

/** Draws the picture for a story, 1080 by 1920. Apps cover the top and bottom of a story, so nothing important goes there. */
export async function drawCard(card: Card, site: string): Promise<Blob> {
  const [map] = await Promise.all([picture('/art/contour.svg'), document.fonts.load(hd(80)).catch(() => {}), document.fonts.load(tx(40)).catch(() => {})])
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  g.fillStyle = BLUE; g.fillRect(0, 0, W, H)
  if (map) {
    const t = document.createElement('canvas'); t.width = W; t.height = H
    const k = t.getContext('2d')!
    for (let y = 0; y < H; y += 1080) k.drawImage(map, 0, y, 1080, 1080)
    k.globalCompositeOperation = 'source-in'; k.fillStyle = '#fff'; k.fillRect(0, 0, W, H)
    g.globalAlpha = 0.2; g.drawImage(t, 0, 0); g.globalAlpha = 1
  }

  // logo
  g.font = hd(104); g.letterSpacing = '-5px'
  const name = 'Cusp', gap = 26, mark = 132, x0 = (W - mark - gap - g.measureText(name).width) / 2
  g.save(); g.translate(x0, 262); g.scale(mark / 64, mark / 64)
  g.fillStyle = '#fff'; g.fill(new Path2D('M8 36C16.500 34 18.500 25 19.500 13c1.500 12 4 21 11.500 23zM33 36c7.500-2 10-11 11.500-23 1 12 3 21 11.500 23z'))
  g.fillStyle = GOLD; g.fill(new Path2D('M17 36C28 33 31 20 32 4c1 16 4 29 15 32z'))
  g.strokeStyle = '#fff'; g.lineWidth = 4.2; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D('M10 40.500C5 48 8 59 15.500 59.500 22 60 26 54.500 32 54.500S42 60 48.500 59.500C56 59 59 48 54 40.500')); g.restore()
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(name, x0 + mark + gap, 366)

  // torn sheets of paper, one under the other
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const sheet = (l: number, t: number, r: number, b: number, color: string) => {
    g.beginPath(); g.moveTo(l, t)
    for (let x = l; x < r; x += 7 + rnd() * 13) g.lineTo(x, t + rnd() * 17)
    for (let y = t; y < b; y += 9 + rnd() * 16) g.lineTo(r - rnd() * 9, y)
    for (let x = r; x > l; x -= 7 + rnd() * 13) g.lineTo(x, b - rnd() * 17)
    for (let y = b; y > t; y -= 9 + rnd() * 16) g.lineTo(l + rnd() * 9, y)
    g.closePath(); g.fillStyle = color; g.fill()
  }
  const L = 84, R = W - 84, T = 480, B = 1310
  sheet(L - 10, T + 26, R + 30, B + 50, MID); sheet(L - 4, T + 12, R + 14, B + 25, WASH); sheet(L, T, R, B, PAPER)

  const mid = W / 2, room = R - L - 120
  g.textAlign = 'center'
  /** One line, smaller if it does not fit. */
  const text = (s: string, y: number, px: number, color: string, head = false, space = -0.035) => {
    for (let p = px; ; p -= 4) { g.font = head ? hd(p) : tx(p); g.letterSpacing = head ? `${space * p}px` : '0px'; if (p <= 28 || g.measureText(s).width <= room) break }
    g.fillStyle = color; g.fillText(s, mid, y)
  }
  const round = (x: number, y: number, w: number, h: number, r: number, color: string) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fillStyle = color; g.fill() }

  if (card.kind === 'score') {
    text(card.title, T + 128, 50, SOFT)
    text(card.subject, T + 212, 70, INK, true)
    text(`${card.percent}%`, T + 530, 330, BLUE, true, -0.06)
    const x = L + 110, w = R - L - 220, y = T + 606
    round(x, y, w, 34, 17, WASH); if (card.percent > 0) round(x, y, Math.max(34, (w * card.percent) / 100), 34, 17, GOLD)
    text(card.line, T + 730, 56, INK)
  } else if (card.kind === 'place') {
    text('Cusp weekly board', T + 128, 50, SOFT)
    text(card.place, T + 440, 330, BLUE, true, -0.06)
    text('place this week', T + 540, 66, INK, true)
    round(L + 110, T + 596, R - L - 220, 10, 5, GOLD)
    text(card.line, T + 682, 54, INK)
    text(card.note, T + 752, 44, SOFT)
  } else {
    text('My streak on Cusp', T + 128, 50, SOFT)
    text(String(card.days), T + 430, 330, BLUE, true, -0.06)
    text(card.days === 1 ? 'day in a row' : 'days in a row', T + 524, 66, INK, true)
    const size = 92, step = 112, x = mid - (step * 6) / 2
    card.week.forEach((d, i) => {
      const cx = x + i * step
      round(cx - size / 2, T + 580, size, size, 14, d.on ? GOLD : WASH)
      g.fillStyle = d.on ? INK : SOFT; g.font = hd(d.n > 99 ? 30 : 38); g.letterSpacing = '-1px'; g.fillText(String(d.n), cx, T + 640)
      g.font = tx(30); g.letterSpacing = '0px'; g.fillStyle = SOFT; g.fillText(d.day, cx, T + 714)
    })
    text(`Best ever: ${card.best}`, T + 784, 42, SOFT)
  }

  // the invitation
  const ask = card.kind === 'score' ? 'Can you beat it?' : card.kind === 'place' ? 'Catch me if you can' : 'Solve with me'
  g.font = hd(62); g.letterSpacing = '-2px'
  const bw = g.measureText(ask).width + 110
  round(mid - bw / 2, 1432, bw, 126, 16, '#c79c00'); round(mid - bw / 2, 1420, bw, 126, 16, GOLD)
  g.fillStyle = INK; g.fillText(ask, mid, 1504)
  g.font = tx(48, 700); g.letterSpacing = '0px'; g.fillStyle = '#fff'; g.fillText(site, mid, 1634)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/png'))
}
