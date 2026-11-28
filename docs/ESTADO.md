# Estado de Savia

Actualizado: 26 de noviembre de 2026. Qué funciona, cómo se comprobó, qué falta y qué necesita credenciales.

## Integraciones: real, Devnet o demo

| Pieza | Estado | Cómo se activa |
| --- | --- | --- |
| Reglas de negocio (`@savia/domain`) | **Real**, compartidas por web y API | — |
| API NestJS | **Real**, probada E2E por HTTP | `node apps/api/dist/main.js` o Docker |
| Base de datos | **Real** (Postgres de Supabase) o memoria | `DATABASE_URL` |
| RLS, invariantes, Storage, Realtime | **Real**, probado contra Postgres (PGlite) | aplicar la migración |
| Inicio de sesión | **Real** (Supabase, enlace por correo) + cuentas demo | `AUTH_MODE`, `SUPABASE_URL`, `VITE_SUPABASE_*` |
| IA del plan | **Real** con Groq; plantilla marcada sin clave | `GROQ_API_KEY` |
| Precios observados | **Real** con Firecrawl; estimación marcada sin clave | `FIRECRAWL_API_KEY` |
| Bóvedas y escrow on-chain | **Devnet**: cliente y verificación listos; el programa aún no está compilado ni desplegado | ver «Pendiente» |
| Pasos de dinero sin programa | **Demo**: etiquetados «Simulada» en pantalla y `demo-…` en la base | por defecto |
| Wallet con Google | **Pollar** (wallet Solana administrada, recibir USDC) | `VITE_POLLAR_API_KEY` |

`GET /api/health` muestra en vivo qué está activo, sin exponer secretos.

## Hecho y verificado

**Flujo completo emprendedor ↔ proveedor**, probado en el navegador (modo local) y por HTTP contra la API:

> crear negocio → ahorrar → compartir necesidad → oferta del proveedor → contraoferta → aceptación → pago protegido → envío con referencia → confirmación → pago liberado → el objeto aparece en el negocio 3D

**Frontend**
- Todos los botones del mercado, mensajes y portal del proveedor hacen algo real: pedir ofertas, registrar compra externa, elegir oferta, negociar, cancelar antes del envío, publicar producto, enviar oferta, registrar envío.
- Contraste del menú de cuenta corregido (texto oscuro sobre papel claro) y cambio de rol en la demo.
- Portal del proveedor rehecho con la identidad del emprendedor: banda de madera, sellos, renders, siguiente paso, tarjetas con seguimiento del pago.
- Sin desbordes a 375 px en las 10 rutas de ambos roles; sin errores de consola.
- Honestidad: transacciones simuladas, wallet demo y planes de plantilla etiquetados como tales.
- CSS de 764 KB a 100 KB (solo subconjuntos latinos de las fuentes).

**Backend y datos**
- La API valida con zod, aplica el dominio dentro de una escritura serializada (bloqueo transaccional en Postgres) y devuelve solo la vista del rol.
- Cada firma de Solana se verifica en Devnet antes de aplicar un paso de dinero: confirmada sin error, programa e instrucción correctos, monto, cuentas PDA del negocio y pedido, y uso único.
- Una wallet vinculada a la cuenta se prueba con una firma Ed25519.

**Pruebas automáticas** (todas en verde)
- `@savia/domain`: 9 pruebas (flujo, saldos, roles, privacidad, aislamiento entre usuarios).
- `@savia/api`: 10 pruebas.
  - Migración sobre Postgres real, ida y vuelta de datos y flujo persistido.
  - Bóveda descuadrada y firma repetida rechazadas por la base.
  - RLS por sesión y escritura denegada al cliente.
  - El reinicio de la demo preserva los datos reales.
  - E2E HTTP con ataques: el proveedor intenta liberar, doble pago, entradas inválidas, firma no verificable.
- Builds: web (Vite), API (esbuild) y typecheck de los tres paquetes.

**Despliegue preparado (sin desplegar)**
- Dockerfiles multi-arquitectura, `docker-compose.prod.yml` validado con Docker y healthchecks.
- Nginx del contenedor (SPA + proxy `/api` + CSP) y plantilla para el Nginx del servidor.
- Variables de ejemplo sin credenciales. Guías en [DEPLOY.md](DEPLOY.md) y [SUPABASE.md](SUPABASE.md).

## Pendiente

1. **Compilar y probar el programa Anchor.** Bloqueado: el disco C: está lleno y WSL pasa su disco a solo lectura al instalar las herramientas de Solana. Hacen falta unos 10 GB libres. Luego:
   - `anchor build`;
   - pruebas con litesvm (depósito, escrow, envío, liberación, cancelación y casos negativos);
   - `anchor deploy` en Devnet.
2. **Desplegar el programa en Devnet.** Necesita un keypair de despliegue con SOL de Devnet (lo crearemos con tu permiso) y un mint de prueba (token propio o USDC de Devnet de Circle).
3. **Pagos on-chain de punta a punta en el navegador**, con Phantom en dos cuentas, una vez desplegado el programa.
4. **P1 no incluidos:** liberación automática por plazo, disputas con árbitro, notificaciones por correo.

## Necesita credenciales (las pones tú en el servidor)

| Servicio | Variables |
| --- | --- |
| Supabase | `SUPABASE_URL`, `DATABASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| Groq | `GROQ_API_KEY` |
| Firecrawl | `FIRECRAWL_API_KEY` |
| Pollar | `VITE_POLLAR_API_KEY` |
| Solana Devnet | `SOLANA_PROGRAM_ID`, `SOLANA_MINT`, `VITE_SOLANA_*`, `VITE_DEMO_SELLER_WALLET` (tras desplegar) |
| RPC propio (opcional, p. ej. Helius) | `SOLANA_RPC_URL`, `VITE_SOLANA_RPC` |

## Desviaciones del plan

- **Prisma → SQL parametrizado (`pg`).** El plan indicaba Prisma.
  - Su instalación agotó el disco: CLI, motores y `effect` suman cientos de MB.
  - La migración SQL de Supabase ya es la fuente de verdad del esquema y de RLS; con `pg` se prueba contra Postgres real en las pruebas.
  - Se puede volver a Prisma cuando haya espacio: el repositorio está detrás de una interfaz.
- **Pollar no firma el escrow.** Sus wallets administradas transfieren SPL pero no firman instrucciones de un programa propio. Por eso Pollar cubre el inicio con Google y la wallet para recibir, y el escrow se firma con Phantom o Solflare. La interfaz lo explica.
- **Tiempo real por consulta periódica.** La web consulta `/api/state` cada 4 s con la pestaña visible. La publicación Realtime ya está en la base para pasar a suscripciones.

## Limitaciones conocidas

- Los trabajos de IA viven en memoria (una instancia de la API); las cuotas diarias sí se guardan en la base.
- La API lee el mundo completo en cada operación: suficiente para la hackathon, no para miles de usuarios.
- El jardín 3D tiene 4 parcelas; los negocios extra aparecen como accesos sobre la escena.
- Prototipo sin auditar, solo Devnet.
