const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const sizes = [16, 32, 48, 256]
const out = path.join(__dirname, '..', 'build', 'icon.ico')

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const name = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, crc])
}

function png(size) {
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  const radius = size * 0.22
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0
    for (let x = 0; x < size; x++) {
      const color = pixel(x + 0.5, y + 0.5, size, radius)
      const at = y * stride + 1 + x * 4
      raw[at] = color[0]
      raw[at + 1] = color[1]
      raw[at + 2] = color[2]
      raw[at + 3] = color[3]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function pixel(x, y, size, radius) {
  if (!inRoundRect(x, y, size, radius)) return [0, 0, 0, 0]
  const nx = x / size - 0.5
  const ny = y / size - 0.48
  const leaf = (nx * nx) / 0.045 + (ny * ny) / 0.11 < 1 && ny < 0.22
  const stem = Math.abs(nx + ny * 0.15) < 0.012 && ny > -0.02 && ny < 0.28
  if (leaf || stem) return [247, 241, 228, 255]
  return [31, 107, 69, 255]
}

function inRoundRect(x, y, size, radius) {
  const inset = size * 0.06
  const left = inset
  const right = size - inset
  const top = inset
  const bottom = size - inset
  if (x < left || x > right || y < top || y > bottom) return false
  const cx = x < left + radius ? left + radius : x > right - radius ? right - radius : x
  const cy = y < top + radius ? top + radius : y > bottom - radius ? bottom - radius : y
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= radius * radius
}

function ico(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + images.length * 16
  const entries = []
  const parts = [header]
  for (const image of images) {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(image.size >= 256 ? 0 : image.size, 0)
    entry.writeUInt8(image.size >= 256 ? 0 : image.size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(image.png.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += image.png.length
  }
  return Buffer.concat([...parts, ...entries, ...images.map((image) => image.png)])
}

fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(
  out,
  ico(sizes.map((size) => ({ size, png: png(size) }))),
)
console.log(out)
