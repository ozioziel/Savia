import { readFileSync } from 'node:fs'
import { build, context } from 'esbuild'

/*
  Empaqueta la API en un solo módulo ESM. Las dependencias npm quedan externas (se instalan en la
  imagen); @savia/domain se incluye porque se publica como TypeScript de origen. esbuild compila
  los decoradores de Nest (experimentalDecorators); la inyección usa tokens explícitos con @Inject,
  así que no hace falta emitDecoratorMetadata.
*/

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const external = Object.keys(pkg.dependencies).filter((d) => d !== '@savia/domain')

const options = {
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  external: [...external, ...external.map((d) => `${d}/*`)],
  banner: { js: "import 'reflect-metadata';" },
  logLevel: 'info',
}

if (process.argv.includes('--watch')) {
  const ctx = await context(options)
  await ctx.watch()
} else {
  await build(options)
}
