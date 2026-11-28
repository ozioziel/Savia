# Despliegue en Oracle Cloud (savia.oziel.dev)

Diseñado para convivir con lo que ya corre en tu servidor: los contenedores solo escuchan en `127.0.0.1` y el único cambio fuera del proyecto es **un archivo nuevo** de Nginx para `savia.oziel.dev`. No reemplaza sitios existentes.

```
Internet ──TLS──► Nginx del servidor (savia.oziel.dev) ──► 127.0.0.1:8081 contenedor web (Nginx)
                                                              ├── /        SPA (Vite build)
                                                              └── /api/*   ──► contenedor api:3000 (NestJS)
                                                                                  ├── Supabase Postgres / Auth
                                                                                  ├── Solana Devnet RPC
                                                                                  └── Groq · Firecrawl
```

## Requisitos en el servidor

- Docker Engine con el plugin Compose (`docker compose version`).
- Nginx en el host y certbot (o tu gestor de certificados actual).
- Arquitectura: las imágenes base (`node:24-alpine`, `nginx:1.29-alpine`) son multi-arquitectura; en Ampere (arm64) se construyen de forma nativa.
- Unos 2 GB libres para construir las imágenes.

## 1. DNS

Registro `A` (y `AAAA` si usas IPv6) de `savia.oziel.dev` hacia la IP pública del servidor. Abre 80 y 443 en la Security List de OCI si aún no lo están.

## 2. Código y variables

```bash
git clone <repo> savia && cd savia
cp deploy/env/api.env.example deploy/env/api.env
cp deploy/env/web.env.example deploy/env/web.env
nano deploy/env/api.env     # SUPABASE_URL, DATABASE_URL, CORS_ORIGINS, claves de IA, programa de Solana
nano deploy/env/web.env     # solo valores públicos (VITE_*)
chmod 600 deploy/env/*.env
```

Los `.env` reales están en `.gitignore` y `.dockerignore`. Las variables `VITE_*` terminan en el JavaScript público: nunca pongas secretos ahí.

## 3. Construir y arrancar

```bash
docker compose -f docker-compose.prod.yml --env-file deploy/env/web.env up -d --build
docker compose -f docker-compose.prod.yml ps          # ambos "healthy"
curl -s http://127.0.0.1:8081/api/health              # estado de cada integración
```

`/api/health` informa sin secretos qué está activo de verdad: almacenamiento (`memoria` o `postgres`), verificación on-chain, Groq y Firecrawl.

## 4. Nginx del servidor y TLS

```bash
sudo cp deploy/nginx/savia.oziel.dev.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/savia.oziel.dev.conf /etc/nginx/sites-enabled/
# Primero el certificado (si tu Nginx aún no tiene uno para este subdominio):
sudo certbot certonly --nginx -d savia.oziel.dev
sudo nginx -t && sudo systemctl reload nginx
```

Si tu servidor usa otro esquema (Caddy, Traefik, `conf.d/`), solo necesitas que `savia.oziel.dev` haga proxy a `http://127.0.0.1:8081` con `X-Forwarded-Proto`.

## 5. Actualizar

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/env/web.env up -d --build
docker image prune -f
```

## 6. Activar Solana Devnet

1. Compila y despliega el programa (en WSL o Linux): `cd contracts && anchor build && anchor deploy --provider.cluster devnet`. Necesitas un keypair de despliegue con SOL de Devnet.
2. Crea o elige el mint de prueba (token propio o USDC de Devnet de Circle).
3. Pon `SOLANA_PROGRAM_ID` y `SOLANA_MINT` en `api.env` y los `VITE_SOLANA_*` en `web.env`; reconstruye.
4. Cuando todo funcione, `REQUIRE_ONCHAIN=true` hace que la API rechace pasos de dinero sin firma.

## Seguridad del despliegue

- API con sistema de archivos de solo lectura, sin capacidades (`cap_drop: ALL`), `no-new-privileges`, límites de memoria y procesos.
- Límite de peticiones por IP (general y para la IA), cabeceras de seguridad (Helmet y Nginx) y CSP sin scripts en línea.
- Logs con rotación (10 MB × 3).
- Rollback: `docker compose ... up -d` con la imagen anterior (`docker image ls savia-*`).
