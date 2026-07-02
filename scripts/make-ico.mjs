/**
 * Wrap PNG images into a .ico container (node scripts/make-ico.mjs).
 * PNG-compressed ICO entries are valid from Windows Vista onward, so no
 * re-encoding is needed — this just writes the ICONDIR structures.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const sources = [
  { file: 'resources/icons/tray.png', size: 32 },
  { file: 'resources/icons/icon-256.png', size: 256 }
]

const images = sources.map((s) => ({ ...s, data: readFileSync(path.join(root, s.file)) }))

const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0) // reserved
header.writeUInt16LE(1, 2) // type: icon
header.writeUInt16LE(images.length, 4)

const entries = []
let offset = 6 + images.length * 16
for (const img of images) {
  const entry = Buffer.alloc(16)
  entry.writeUInt8(img.size === 256 ? 0 : img.size, 0) // width (0 = 256)
  entry.writeUInt8(img.size === 256 ? 0 : img.size, 1) // height
  entry.writeUInt8(0, 2) // palette
  entry.writeUInt8(0, 3) // reserved
  entry.writeUInt16LE(1, 4) // planes
  entry.writeUInt16LE(32, 6) // bpp
  entry.writeUInt32LE(img.data.length, 8)
  entry.writeUInt32LE(offset, 12)
  offset += img.data.length
  entries.push(entry)
}

const out = path.join(root, 'resources', 'icons', 'icon.ico')
writeFileSync(out, Buffer.concat([header, ...entries, ...images.map((i) => i.data)]))
console.log(`wrote ${out}`)
