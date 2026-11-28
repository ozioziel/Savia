# Supabase para Savia

Savia usa Supabase para **Postgres** (datos), **Auth** (inicio de sesión por enlace de correo), **Realtime** (opcional, mensajes y avisos) y **Storage** privado. Las escrituras las hace solo la API; el navegador nunca recibe credenciales de servidor.

## 1. Crear el proyecto

1. Crea un proyecto en supabase.com (región cercana a tu servidor de Oracle).
2. Guarda la contraseña de la base en tu gestor de contraseñas. No la pegues en chats ni en el repositorio.

## 2. Aplicar la migración

Opción A, con la CLI de Supabase (recomendada):

```bash
supabase link --project-ref TU-PROYECTO
supabase db push            # aplica supabase/migrations/*.sql
```

Opción B, en el SQL Editor del panel: pega el contenido de `supabase/migrations/20261126000000_savia_init.sql` y ejecútalo.

La migración crea:

- **Tablas**: `profiles`, `businesses`, `vaults`, `levels`, `plan_items`, `offers`, `opportunities`, `conversations`, `messages`, `orders`, `notices`, `used_signatures`, `ai_usage`.
- **Invariantes en la base**: bóveda cuadrada (`depositado − retirado = disponible + retenido + gastado`), un solo pedido activo por objeto, firmas on-chain únicas, montos no negativos.
- **RLS en todas las tablas**: cada sesión solo lee lo suyo (el dueño, su negocio y su bóveda; el proveedor, sus pedidos y conversaciones, nunca bóvedas). `insert`, `update` y `delete` están revocados para `anon` y `authenticated`: todo cambio pasa por la API.
- **Realtime**: `messages`, `notices` y `orders` entran en la publicación `supabase_realtime` (respetando RLS).
- **Storage**: bucket privado `savia-privado` (imágenes de hasta 5 MB); cada persona solo accede a su carpeta `uid/…`.

La migración está probada contra Postgres real (PGlite) en `apps/api/test/repository.test.ts`, incluidas las políticas RLS.

## 3. Auth

1. **Authentication → Providers → Email**: activo, con «Confirm email» y enlace mágico.
2. **Authentication → URL Configuration**:
   - Site URL: `https://savia.oziel.dev`
   - Redirect URLs: `https://savia.oziel.dev/entrar` (y `http://localhost:5174/entrar` para pruebas locales)
3. La API verifica el JWT con las claves públicas del proyecto (JWKS). Si tu proyecto aún usa el secreto heredado HS256, ponlo en `SUPABASE_JWT_SECRET` solo en el servidor.
4. El rol (emprendedor o proveedor) se elige una vez en `/entrar` y lo guarda la API en `profiles`. La app no confía en metadatos editables por el usuario.

## 4. Claves y dónde van

| Valor | Dónde | Público |
| --- | --- | --- |
| Project URL | `SUPABASE_URL` (API) y `VITE_SUPABASE_URL` (web) | Sí |
| anon / publishable key | `VITE_SUPABASE_ANON_KEY` (web) | Sí (RLS la limita) |
| Cadena de conexión Postgres | `DATABASE_URL` (solo API) | **No** |
| service_role key | No se usa | **No** |

Para `DATABASE_URL` usa el **Session pooler** (puerto 5432) desde Project Settings → Database. La API serializa las escrituras con un bloqueo `pg_advisory_xact_lock`, así que funciona también con varias instancias.

## 5. Datos de demostración

Con `SEED_DEMO=true`, la API carga los datos de ejemplo si la base está vacía. Las cuentas demo (cabecera `x-savia-demo`, solo en `AUTH_MODE=demo` o `mixed`) operan sobre esos negocios; las cuentas reales empiezan vacías y no ven los negocios de nadie más.
