export interface GridLines {
  vertical: { x: number; y1: number; y2: number }[]
  horizontal: { y: number; x1: number; x2: number }[]
}

export function readGridLines(el: Element): GridLines {
  const d = el.getAttribute('d') ?? ''
  const lines: GridLines = { vertical: [], horizontal: [] }
  for (const match of d.matchAll(/M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*([HV])\s*(-?[\d.]+)/g)) {
    const [, a, b, cmd, c] = match
    if (cmd === 'V') lines.vertical.push({ x: Number(a), y1: Number(b), y2: Number(c) })
    else lines.horizontal.push({ y: Number(b), x1: Number(a), x2: Number(c) })
  }
  return lines
}

export function readTranslate(el: Element): [number, number] | null {
  const match = /translate\(\s*(-?[\d.e-]+)[\s,]+(-?[\d.e-]+)\s*\)/.exec(
    el.getAttribute('transform') ?? '',
  )
  return match ? [Number(match[1]), Number(match[2])] : null
}
