// Half a screen pixel puts each 1px line on exactly one device pixel instead of straddling two.
export function halfPixelShift(unitsPerPixel: number): string {
  const shift = String(unitsPerPixel / 2)
  return `translate(${shift} ${shift})`
}
