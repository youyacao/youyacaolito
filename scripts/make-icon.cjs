const fs = require('fs')
const path = require('path')
const sharp = require('sharp')

const root = path.join(__dirname, '..')
const sizes = [16, 24, 32, 48, 64, 128, 256]
const icons = [
  ['src/img/logo.png', 'build/icon.ico', 'public/favicon.png'],
  ['src/img/word.png', 'build/word.ico'],
  ['src/img/excel.png', 'build/excel.ico'],
  ['src/img/ppt.png', 'build/ppt.ico'],
]

async function rgba(file, size) {
  return sharp(path.join(root, file))
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer()
}

function dib(size, pixels) {
  const header = Buffer.alloc(40)
  header.writeUInt32LE(40, 0)
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8)
  header.writeUInt16LE(1, 12)
  header.writeUInt16LE(32, 14)
  const xor = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = ((size - 1 - y) * size + x) * 4
      const dst = (y * size + x) * 4
      xor[dst] = pixels[src + 2]
      xor[dst + 1] = pixels[src + 1]
      xor[dst + 2] = pixels[src]
      xor[dst + 3] = pixels[src + 3]
    }
  }
  const maskRow = Math.ceil(size / 32) * 4
  return Buffer.concat([header, xor, Buffer.alloc(maskRow * size)])
}

function ico(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = 6 + images.length * 16
  const entries = images.map((image) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(image.size >= 256 ? 0 : image.size, 0)
    entry.writeUInt8(image.size >= 256 ? 0 : image.size, 1)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(image.data.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += image.data.length
    return entry
  })
  return Buffer.concat([header, ...entries, ...images.map((image) => image.data)])
}

async function main() {
  fs.mkdirSync(path.join(root, 'build'), { recursive: true })
  fs.mkdirSync(path.join(root, 'public'), { recursive: true })
  for (const [source, target, favicon] of icons) {
    const images = []
    for (const size of sizes) images.push({ size, data: dib(size, await rgba(source, size)) })
    const out = path.join(root, target)
    fs.writeFileSync(out, ico(images))
    if (favicon) {
      await sharp(path.join(root, source)).resize(256, 256).png().toFile(path.join(root, favicon))
    }
    console.log(out)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
