// Splits a fresh Figma export of the night sky (Figma 200:624, "Night sky (haunted)") into
//  - night-sky-clouds.svg: the three cloud layers, which may stretch sideways to the window width, and
//  - src/editor/sky/skyPieces.ts: the moon, stars, sparkles and bats as data, drawn at their exact Figma size.
// Boxes come from the Figma metadata of 200:624 (copied below), the shapes from the exported file.
// The full export is not kept in the project (it stretched the moon); export it again from Figma when the sky changes.
// Run: node scripts/split-night-sky.mjs path/to/night-sky-export.svg
import { readFileSync, writeFileSync } from 'node:fs'

const src = process.argv[2]
if (!src) throw new Error('Give the Figma export of 200:624: node scripts/split-night-sky.mjs path/to/night-sky-export.svg')
const svg = readFileSync(src, 'utf8')

const paths = [...svg.matchAll(/<path id="([^"]+)" d="([^"]+)" fill="([^"]+)"(?: fill-opacity="([^"]+)")?\/>/g)].map((m) => ({
  id: m[1],
  d: m[2],
  fill: m[3],
  opacity: m[4] === undefined ? 1 : Number(m[4]),
}))

// Figma 200:624 children, in file order (x, y, width, height)
const boxes = {
  Moon: [944.929443359375, 83.03248596191406, 96.474609375, 100.458984375],
  Star: [298.3999938964844, 118.4000015258789, 3.20001220703125, 3.1999969482421875],
  Star_2: [370.79998779296875, 174.8000030517578, 2.4000244140625, 2.399993896484375],
  Star_3: [453.6000061035156, 108.5999984741211, 2.79998779296875, 2.8000030517578125],
  Star_4: [266.8999938964844, 230.89999389648438, 2.20001220703125, 2.20001220703125],
  Star_5: [486.3999938964844, 212.39999389648438, 3.20001220703125, 3.20001220703125],
  Star_6: [558.9000244140625, 126.9000015258789, 2.199951171875, 2.2000045776367188],
  Star_7: [648.5, 102.5, 3, 3],
  Star_8: [740.9000244140625, 138.89999389648438, 2.199951171875, 2.20001220703125],
  Star_9: [836.5999755859375, 110.5999984741211, 2.800048828125, 2.8000030517578125],
  Star_10: [903.9000244140625, 174.89999389648438, 2.199951171875, 2.20001220703125],
  Star_11: [952.5999755859375, 224.60000610351562, 2.800048828125, 2.79998779296875],
  Star_12: [1070.800048828125, 94.80000305175781, 2.39990234375, 2.399993896484375],
  Star_13: [1058.9000244140625, 234.89999389648438, 2.199951171875, 2.20001220703125],
  Star_14: [608.7999877929688, 198.8000030517578, 2.4000244140625, 2.399993896484375],
  Sparkle: [405, 143, 10, 10],
  Sparkle_2: [781, 186, 8, 8],
  Sparkle_3: [1075.5, 165.5, 9, 9],
  Bat: [865.7919921875, 108, 33.17558944195048, 12.962084218111158],
  Bat_2: [1046, 196, 24.53240828663911, 10.337116132896426],
}

const clouds = paths.filter((p) => p.id.startsWith('Cloud'))
const pieces = paths.filter((p) => !p.id.startsWith('Cloud'))
if (clouds.length !== 3 || pieces.length !== Object.keys(boxes).length) throw new Error(`unexpected sky file: ${clouds.length} clouds, ${pieces.length} pieces`)

const cloudSvg = `<svg preserveAspectRatio="none" width="1440" height="280" viewBox="0 0 1440 280" fill="none" xmlns="http://www.w3.org/2000/svg">
<!-- Figma "Night sky (haunted)" 200:624, cloud layers only: they may stretch sideways. Made by scripts/split-night-sky.mjs -->
${clouds.map((c) => `<path id="${c.id}" d="${c.d}" fill="${c.fill}"${c.opacity === 1 ? '' : ` fill-opacity="${c.opacity}"`}/>`).join('\n')}
</svg>
`
writeFileSync('src/editor/assets/night-sky-clouds.svg', cloudSvg)

const kind = (id) => (id === 'Moon' ? 'moon' : id.startsWith('Bat') ? 'bat' : id.startsWith('Sparkle') ? 'sparkle' : 'star')
const data = pieces.map((p) => {
  const [x, y, w, h] = boxes[p.id]
  return { id: p.id, kind: kind(p.id), x, y, w, h, d: p.d, fill: p.fill, opacity: p.opacity }
})
const ts = `// Made by scripts/split-night-sky.mjs from the Figma export of 200:624 (Figma "Night sky (haunted)" 200:624). Do not edit by hand.

export interface SkyPiece {
  id: string
  kind: 'moon' | 'star' | 'sparkle' | 'bat'
  /** Figma box in the 1440 x 280 sky. */
  x: number
  y: number
  w: number
  h: number
  /** The shape, in the sky's own coordinates (draw it with viewBox x y w h). */
  d: string
  fill: string
  opacity: number
}

export const SKY_PIECES: readonly SkyPiece[] = ${JSON.stringify(data, null, 2)}
`
writeFileSync('src/editor/sky/skyPieces.ts', ts)
console.log(`clouds: ${clouds.length}, pieces: ${pieces.length}`)
