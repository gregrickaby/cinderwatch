// Reads the HUD canvas in a page, for the browser checks that prove some text was drawn.

export interface ColorBox {
  x: number
  y: number
  w: number
  h: number
  /** The box touches no edge of the canvas. */
  inside: boolean
}

/** The box around the HUD canvas pixels of one opaque color, left of `right` and above `below`, or null when there are none. */
export const colorBox = (
  ev: (expression: string) => Promise<unknown>,
  [r, g, b]: [number, number, number],
  { right = 1e9, below = 1e9 } = {},
) =>
  ev(`(() => {
    const c = document.getElementById('hud'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
    for (let i = 0; i < d.length; i += 4)
      if (d[i] === ${r} && d[i + 1] === ${g} && d[i + 2] === ${b} && d[i + 3] === 255) {
        const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width)
        if (x >= ${right} || y >= ${below}) continue
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
      }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 + 1 - x0, h: y1 + 1 - y0, inside: x0 > 0 && y0 > 0 && x1 < c.width - 1 && y1 < c.height - 1 }
  })()`) as Promise<ColorBox | null>
