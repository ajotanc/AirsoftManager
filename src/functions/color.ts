/** Separa `#rrggbb` ou `#rrggbbaa` em cor opaca e opacidade (0–1). */
export function splitColor(color: string): { hex: string; alpha: number } {
  const hex = color.slice(0, 7).toLowerCase()
  const alpha = color.length === 9 ? Number.parseInt(color.slice(7, 9), 16) / 255 : 1
  return { hex, alpha }
}

/** Junta cor e opacidade; opacidade total volta ao formato `#rrggbb`. */
export function joinColor(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
  return a === 255 ? hex : `${hex}${a.toString(16).padStart(2, '0')}`
}

/** `#rrggbb` para matiz (0–360), saturação e brilho (0–1). */
export function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = (h * 60 + 360) % 360
  }
  return { h, s: max ? d / max : 0, v: max }
}

/** Matiz (0–360), saturação e brilho (0–1) para `#rrggbb`. */
export function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return `#${[5, 3, 1]
    .map((n) =>
      Math.round(f(n) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}
