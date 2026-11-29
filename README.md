# Savia

**Ahorra con calma, construye con propósito.** Incubadora financiera gamificada para jóvenes emprendedores: la IA investiga cuánto cuesta empezar un negocio, el ahorro se organiza por niveles en bóvedas de Solana Devnet, las compras pasan por un mercado híbrido con pago protegido (escrow) y un jardín zen en 3D crece con cada compra confirmada.

Proyecto para Dev3pack Global Hackathon 2026. Estado detallado: [docs/ESTADO.md](docs/ESTADO.md).

## Flujo principal

Emprendedor y proveedor, de punta a punta:

1. **Crear negocio**: entrevista breve → la IA (Groq) propone niveles y objetos → Firecrawl busca precios reales con su fuente → el plan se edita y se acepta.
2. **Ahorrar**: depósitos a la bóveda del negocio (programa Anchor en Devnet o modo demo marcado).
3. **Compartir una necesidad**: el proveedor la ve sin saldos ni datos personales.
4. **Oferta y negociación**: oferta → contraoferta → aceptación, en la conversación.
5. **Pago protegido**: el dinero sale de la bóveda y queda retenido en escrow.
6. **Envío**: el proveedor registra el envío con su referencia.
7. **Recepción**: el emprendedor confirma, el pago se libera y el objeto aparece en su negocio 3D.

## Pagos con QR (Pollar)

Empezar un negocio ya es bastante difícil; la blockchain no debería ser otro obstáculo. Savia integra el SDK de React de Pollar para que crear una wallet sea tan simple como entrar con Google: el emprendedor recibe una wallet de Solana embebida, sin extensiones ni frases secretas.

- **Cobrar con QR**: el proveedor (o el emprendedor que vende) muestra un QR de [Solana Pay](https://docs.solanapay.com/spec) con el monto y el concepto en USDC de Devnet. Lo lee Savia o cualquier wallet compatible (Phantom, Solflare).
- **Pagar con QR**: se escanea con la cámara (o una foto, o el enlace pegado), se confirma y se paga en USDC desde la wallet de Google con `sendPayment` de Pollar.
- Dónde está: menú de cuenta, panel de cada negocio y la franja «Cobra en persona con un QR» del proveedor.

El escrow de los pedidos sigue firmándose con una wallet de navegador (Phantom/Solflare), porque una wallet embebida no firma instrucciones del programa de Savia.

## Monorepo

| Carpeta | Qué es |
| --- | --- |
| `apps/web` | React 19 + Vite 8 + Tailwind 4, escenas R3F, Motion, i18n (es/en) |
| `apps/api` | NestJS 12 (empaquetado con esbuild): estado, auth, verificación on-chain, IA |
| `packages/domain` | Reglas de negocio compartidas (web y API): ahorro, niveles, ofertas, escrow, privacidad por rol |
| `contracts` | Programa Anchor `savia`: bóvedas, pedidos y escrow en SPL Token |
| `supabase/migrations` | Esquema Postgres, invariantes, RLS, Realtime y Storage |
| `deploy` | Nginx (contenedor y servidor) y ejemplos de variables |

## Desarrollo local

Requisitos: Node 22+ (probado con 24) y pnpm 12.

```bash
pnpm install
pnpm --filter @savia/web dev            # demo local en http://localhost:5173 (sin servidor)
```

Con la API (estado compartido entre dos navegadores, una para cada rol):

```bash
pnpm --filter @savia/api build
node apps/api/dist/main.js              # http://localhost:3000/api/health
pnpm --filter @savia/web exec vite --mode api --port 5174   # usa apps/web/.env.api
```

Sin `DATABASE_URL` la API guarda en memoria. Sin claves de Groq, Firecrawl o Solana, cada integración funciona en modo demo y la interfaz lo dice. Variables: `apps/api/.env.example`, `apps/web/.env.example`.

## Pruebas

```bash
pnpm --filter @savia/domain test        # reglas del dominio
pnpm --filter @savia/api test           # repositorio SQL sobre Postgres (PGlite) con la migración + E2E HTTP
pnpm --filter @savia/web build          # typecheck + build de producción
```

El programa Anchor se compila en GitHub Actions (`anchor.yml`) o en WSL: `scripts/setup-wsl.sh` y luego `anchor build` en `contracts/`.

## CI/CD

GitHub Actions comprueba cada push (tipos, pruebas, build e imágenes Docker), compila el programa Anchor, lo despliega en Devnet a mano y actualiza el servidor cuando la CI pasa en `main`. Secretos y activación: [docs/DEPLOY.md](docs/DEPLOY.md#7-cicd-con-github-actions).

## Despliegue

Docker Compose detrás del Nginx del servidor, sin tocar otros sitios: [docs/DEPLOY.md](docs/DEPLOY.md). Supabase: [docs/SUPABASE.md](docs/SUPABASE.md).

## Seguridad y honestidad de datos

- La web nunca es fuente de verdad financiera: la API valida con el dominio y verifica cada firma en Devnet.
- El proveedor nunca ve bóvedas, ahorro ni datos personales (vista por rol en el dominio y RLS en la base).
- Los resultados de internet se marcan como «sin verificar»; los datos de ejemplo y las transacciones simuladas se etiquetan en pantalla.
- Solo Devnet: sin mainnet ni dinero real. Prototipo sin auditar.
