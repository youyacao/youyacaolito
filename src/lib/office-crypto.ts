/*
 * Copyright (c) 2026 成都市一颗优雅草科技有限公司
 * 官方网站: www.youyacao.com
 *
 * 作者: 成都市一颗优雅草科技有限公司
 * 本项目参与组员: 卓伊凡
 * 卓伊凡抖音号：zhuoivan
 * 联系邮箱: 422108995@qq.com
 * 所属企业: 成都市一颗优雅草科技有限公司
 * 优雅草开源QQ交流群：929353806
 */

import { Buffer } from 'buffer'
import CFB from 'cfb'
import CryptoJS from 'crypto-js'

const AES_128 = 0x660e
const AES_192 = 0x660f
const AES_256 = 0x6610

export class WorkbookPasswordError extends Error {
  readonly kind: 'required' | 'incorrect'

  constructor(kind: 'required' | 'incorrect') {
    super(kind === 'required' ? '这个表格有密码。' : '密码不对，请重新输入。')
    this.name = 'WorkbookPasswordError'
    this.kind = kind
  }
}

export function isEncryptedXlsx(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer)
  return bytes.length >= 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0
}

export function decryptXlsx(buffer: ArrayBuffer, password?: string): ArrayBuffer {
  if (password == null) throw new WorkbookPasswordError('required')
  const container = CFB.read(new Uint8Array(buffer), { type: 'array' })
  const infoEntry = CFB.find(container, '/EncryptionInfo')
  const packageEntry = CFB.find(container, '/EncryptedPackage')
  if (!infoEntry || !packageEntry) throw new Error('这个加密表格不完整，可能已损坏。')
  const info = toBytes(infoEntry.content)
  const minor = readU16(info, 2)
  if (minor !== 2) throw new Error('这种加密方式还不能打开。请在 Excel 中取消密码后再试。')
  const parsed = parseStandard(info)
  const key = convertPasswordToKey(password, parsed.keyBytes, parsed.salt)
  if (!verifyKey(key, parsed.verifier, parsed.verifierHash)) throw new WorkbookPasswordError('incorrect')
  const plain = decryptPackage(key, toBytes(packageEntry.content))
  if (plain.length < 2 || plain[0] !== 0x50 || plain[1] !== 0x4b) throw new WorkbookPasswordError('incorrect')
  return copyBuffer(plain)
}

export function encryptXlsx(buffer: ArrayBuffer, password: string): ArrayBuffer {
  const input = toBytes(buffer)
  const salt = randomBytes(16)
  const key = convertPasswordToKey(password, 16, salt)
  const info = buildEncryptionInfo(key, salt)
  const packed = encryptPackage(key, input)
  const container = CFB.utils.cfb_new()
  CFB.utils.cfb_add(container, 'EncryptionInfo', Buffer.from(info))
  CFB.utils.cfb_add(container, 'EncryptedPackage', Buffer.from(packed))
  CFB.utils.cfb_del(container, '\u0001Sh33tJ5')
  const written = CFB.write(container) as Uint8Array | number[]
  return copyBuffer(toBytes(written))
}

function parseStandard(info: Uint8Array): {
  keyBytes: number
  salt: Uint8Array
  verifier: Uint8Array
  verifierHash: Uint8Array
} {
  const flags = readU32(info, 4)
  if ((flags & 0x3f) !== 0x24) throw new Error('这种加密方式还不能打开。请在 Excel 中取消密码后再试。')
  const headerSize = readU32(info, 8)
  const algId = readU32(info, 12 + 8)
  const keyBits = readU32(info, 12 + 16)
  const keyBytes = expectedKeyBytes(algId, keyBits)
  let pos = 12 + headerSize
  if (readU32(info, pos) !== 16) throw new Error('这种加密方式还不能打开。请在 Excel 中取消密码后再试。')
  pos += 4
  const salt = info.slice(pos, pos + 16)
  pos += 16
  const verifier = info.slice(pos, pos + 16)
  pos += 16
  pos += 4
  const verifierHash = info.slice(pos, pos + 32)
  if (salt.length !== 16 || verifier.length !== 16 || verifierHash.length !== 32) {
    throw new Error('这个加密表格不完整，可能已损坏。')
  }
  return { keyBytes, salt, verifier, verifierHash }
}

function expectedKeyBytes(algId: number, keyBits: number): number {
  if (algId !== AES_128 && algId !== AES_192 && algId !== AES_256) {
    throw new Error('这种加密方式还不能打开。请在 Excel 中取消密码后再试。')
  }
  if (keyBits === 128 || keyBits === 192 || keyBits === 256) return keyBits / 8
  if (algId === AES_128) return 16
  if (algId === AES_192) return 24
  return 32
}

function convertPasswordToKey(password: string, keyBytes: number, salt: Uint8Array): Uint8Array {
  const passwordBytes = utf16le(password)
  let hash = sha1([salt, passwordBytes])
  const counter = new Uint8Array(4)
  for (let i = 0; i < 50000; i++) {
    counter[0] = i & 0xff
    counter[1] = (i >>> 8) & 0xff
    counter[2] = (i >>> 16) & 0xff
    counter[3] = (i >>> 24) & 0xff
    hash = sha1([counter, hash])
  }
  const hfinal = sha1([hash, new Uint8Array(4)])
  const left = new Uint8Array(64).fill(0x36)
  const right = new Uint8Array(64).fill(0x5c)
  for (let i = 0; i < hfinal.length; i++) {
    left[i] ^= hfinal[i]
    right[i] ^= hfinal[i]
  }
  const mixed = concat([sha1([left]), sha1([right])])
  return mixed.slice(0, keyBytes)
}

function verifyKey(key: Uint8Array, encryptedVerifier: Uint8Array, encryptedVerifierHash: Uint8Array): boolean {
  const verifier = aesEcb(key, encryptedVerifier, false)
  const expected = sha1([verifier])
  const actual = aesEcb(key, encryptedVerifierHash, false).slice(0, 20)
  return equalBytes(expected, actual)
}

function decryptPackage(key: Uint8Array, input: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = []
  let start = 0
  let end = 0
  while (end < input.length) {
    start = end
    end = Math.min(start + 4096, input.length)
    chunks.push(aesEcb(key, padBlock(input.slice(start + 8, end + 8)), false))
  }
  const length = readU32(input, 0)
  return concat(chunks).slice(0, length)
}

function encryptPackage(key: Uint8Array, input: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = []
  let start = 0
  let end = 0
  while (end < input.length) {
    start = end
    end = Math.min(start + 4096, input.length)
    chunks.push(aesEcb(key, padBlock(input.slice(start, end)), true))
  }
  const body = concat(chunks)
  const out = new Uint8Array(8 + body.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, input.length, true)
  out.set(body, 8)
  return out
}

function buildEncryptionInfo(key: Uint8Array, salt: Uint8Array): Uint8Array {
  const { encryptedVerifier, encryptedVerifierHash } = createVerifier(key)
  const blob = Buffer.alloc(224) as Buffer & {
    l: number
    write_shift: (size: number, value: number | string, format?: string) => void
  }
  CFB.utils.prep_blob(blob, 0)
  blob.write_shift(2, 0x0004)
  blob.write_shift(2, 0x0002)
  blob.write_shift(4, 0x24)
  blob.write_shift(4, 0x8c)
  blob.write_shift(4, 0x24)
  blob.write_shift(4, 0x00)
  blob.write_shift(4, AES_128)
  blob.write_shift(4, 0x8004)
  blob.write_shift(4, 0x80)
  blob.write_shift(4, 0x18)
  blob.write_shift(4, 0x00)
  blob.write_shift(4, 0x00)
  blob.write_shift(54, 'Microsoft Enhanced RSA and AES Cryptographic Provider (Prototype)', 'utf16le')
  blob.write_shift(4, 0x10)
  blob.write_shift(16, Buffer.from(salt).toString('hex'), 'hex')
  blob.write_shift(16, Buffer.from(encryptedVerifier).toString('hex'), 'hex')
  blob.write_shift(4, 0x14)
  blob.write_shift(32, Buffer.from(encryptedVerifierHash).toString('hex'), 'hex')
  return toBytes(blob)
}

function createVerifier(key: Uint8Array): { encryptedVerifier: Uint8Array; encryptedVerifierHash: Uint8Array } {
  const verifier = randomBytes(16)
  return {
    encryptedVerifier: aesEcb(key, verifier, true),
    encryptedVerifierHash: aesEcb(key, padBlock(sha1([verifier])), true),
  }
}

function aesEcb(key: Uint8Array, data: Uint8Array, encrypt: boolean): Uint8Array {
  const options = {
    mode: CryptoJS.mode.ECB,
    padding: CryptoJS.pad.NoPadding,
    iv: CryptoJS.lib.WordArray.create(),
  }
  const keyWords = wordArray(key)
  const dataWords = wordArray(data)
  const result = encrypt
    ? CryptoJS.AES.encrypt(dataWords, keyWords, options).ciphertext
    : CryptoJS.AES.decrypt(CryptoJS.lib.CipherParams.create({ ciphertext: dataWords }), keyWords, options)
  return bytesFromWords(result)
}

function sha1(parts: Uint8Array[]): Uint8Array {
  return bytesFromWords(CryptoJS.SHA1(wordArray(concat(parts))))
}

function wordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  const words: number[] = []
  for (let i = 0; i < bytes.length; i += 4) {
    words.push(
      (((bytes[i] ?? 0) << 24) |
        ((bytes[i + 1] ?? 0) << 16) |
        ((bytes[i + 2] ?? 0) << 8) |
        (bytes[i + 3] ?? 0)) >>>
        0,
    )
  }
  return CryptoJS.lib.WordArray.create(words, bytes.length)
}

function bytesFromWords(value: CryptoJS.lib.WordArray): Uint8Array {
  const out = new Uint8Array(value.sigBytes)
  for (let i = 0; i < value.sigBytes; i++) {
    out[i] = (value.words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff
  }
  return out
}

function padBlock(bytes: Uint8Array): Uint8Array {
  const extra = bytes.length % 16
  if (!extra) return bytes
  const padded = new Uint8Array(bytes.length + (16 - extra))
  padded.set(bytes)
  return padded
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function utf16le(value: string): Uint8Array {
  const out = new Uint8Array(value.length * 2)
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    out[i * 2] = code & 0xff
    out[i * 2 + 1] = code >> 8
  }
  return out
}

function randomBytes(size: number): Uint8Array {
  const out = new Uint8Array(size)
  crypto.getRandomValues(out)
  return out
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i]
  return diff === 0
}

function readU16(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(offset, true)
}

function readU32(bytes: Uint8Array, offset: number): number {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, true)
}

function toBytes(value: ArrayBuffer | ArrayLike<number> | Uint8Array): Uint8Array {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  return Uint8Array.from(value)
}

function copyBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
