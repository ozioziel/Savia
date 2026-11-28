#!/usr/bin/env node
// Crea o lee keypairs de Solana (el formato JSON de la CLI) sin instalar la CLI.
//   node scripts/solana-keypair.mjs new  <ruta>   crea un keypair nuevo (nunca sobrescribe)
//   node scripts/solana-keypair.mjs show <ruta>   muestra solo la dirección pública
// Guarda los keypairs fuera del repositorio, p. ej. ~/.config/solana/savia-deployer.json.

import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, resolve } from 'node:path'

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
const base58 = (bytes) => {
  let n = 0n
  for (const b of bytes) n = n * 256n + BigInt(b)
  let out = ''
  while (n > 0n) {
    out = ALPHABET[Number(n % 58n)] + out
    n /= 58n
  }
  for (const b of bytes) {
    if (b !== 0) break
    out = '1' + out
  }
  return out
}

// Clave pública derivada de la semilla Ed25519 (primeros 32 bytes del keypair).
const publicFromSeed = (seed) => {
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed])
  const key = createPublicKey(createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }))
  return Buffer.from(key.export({ format: 'jwk' }).x, 'base64url')
}

const fail = (msg) => {
  console.error(msg)
  process.exit(1)
}

const [cmd, file] = process.argv.slice(2)
if (!['new', 'show'].includes(cmd) || !file) fail('Uso: node scripts/solana-keypair.mjs new|show <ruta>')
const path = resolve(file.replace(/^~(?=$|[\\/])/, homedir()))

if (cmd === 'new') {
  if (existsSync(path)) fail(`Ya existe ${path}; no se sobrescribe.`)
  const { privateKey } = generateKeyPairSync('ed25519')
  const seed = Buffer.from(privateKey.export({ format: 'jwk' }).d, 'base64url')
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify([...seed, ...publicFromSeed(seed)]), { mode: 0o600, flag: 'wx' })
  console.log(`Creado ${path}`)
}

let key
try {
  key = JSON.parse(readFileSync(path, 'utf8'))
} catch {
  fail(`No se pudo leer ${path}.`)
}
if (!Array.isArray(key) || key.length !== 64) fail('No es un keypair de Solana (64 bytes).')
const seed = Buffer.from(key.slice(0, 32))
const pub = Buffer.from(key.slice(32))
if (!publicFromSeed(seed).equals(pub)) fail('El keypair está dañado: la clave pública no corresponde.')
console.log(`Dirección: ${base58(pub)}`)
