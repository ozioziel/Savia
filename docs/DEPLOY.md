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

Primero el certificado y después el sitio: si se habilita un archivo que apunta a un certificado inexistente, `nginx -t` falla. Con webroot, el sitio `default` (que ya sirve `/var/www/html` en el puerto 80) responde el reto de Let's Encrypt sin tocar la configuración:

```bash
sudo certbot certonly --webroot -w /var/www/html -d savia.oziel.dev --dry-run   # prueba
sudo certbot certonly --webroot -w /var/www/html -d savia.oziel.dev
sudo cp deploy/nginx/savia.oziel.dev.conf /etc/nginx/sites-available/savia
sudo ln -s /etc/nginx/sites-available/savia /etc/nginx/sites-enabled/savia
sudo nginx -t && sudo systemctl reload nginx
```

El archivo es compatible con nginx 1.18: no usa `http2 on`, ni `http2`, `ipv6only` o `default_server` en `listen`, que afectarían a los demás sitios del puerto.

Si tu servidor usa otro esquema (Caddy, Traefik, `conf.d/`), solo necesitas que `savia.oziel.dev` haga proxy a `http://127.0.0.1:8081` con `X-Forwarded-Proto`.

## 5. Actualizar

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file deploy/env/web.env up -d --build
docker image prune -f
```

## 6. Activar Solana Devnet

1. Compila y despliega el programa con GitHub Actions (sección 7) o en WSL/Linux: `cd contracts && anchor build && anchor deploy --provider.cluster devnet`. Necesitas un keypair de despliegue con SOL de Devnet.
2. Crea o elige el mint de prueba (token propio o USDC de Devnet de Circle).
3. Pon `SOLANA_PROGRAM_ID` y `SOLANA_MINT` en `api.env` y los `VITE_SOLANA_*` en `web.env`; reconstruye.
4. Cuando todo funcione, `REQUIRE_ONCHAIN=true` hace que la API rechace pasos de dinero sin firma.

## 7. CI/CD con GitHub Actions

| Flujo | Cuándo corre | Qué hace |
| --- | --- | --- |
| `ci.yml` | cada push y PR | typecheck, pruebas del dominio y de la API, build de la web e imágenes Docker |
| `anchor.yml` | cambios en `contracts/` o a mano | `anchor build` y artefacto `savia-program` (`.so`, IDL y tipos) |
| `devnet.yml` | solo a mano | compila y despliega el programa en Devnet |
| `deploy.yml` | tras una CI verde en `main` | SSH al servidor, trae ese commit y `docker compose up -d --build` |

Se configuran en **Settings → Secrets and variables → Actions**. Ningún secreto va en el repositorio.

**Devnet** (secretos):

- `SOLANA_PROGRAM_KEYPAIR`: el contenido de `contracts/target/deploy/savia-keypair.json` (su dirección debe ser el `declare_id!` del programa). Guarda una copia fuera del proyecto: si se pierde, el programa no se puede actualizar.
- `DEVNET_DEPLOYER_KEYPAIR`: la wallet que paga el despliegue. Sin la CLI de Solana:
  ```bash
  node scripts/solana-keypair.mjs new ~/.config/solana/savia-deployer.json
  ```
  Pide SOL de Devnet para la dirección que imprime en https://faucet.solana.com (unos 2–4 SOL según el tamaño del programa).

**Servidor** (apagado hasta que `DEPLOY_ENABLED=true`):

- Variables: `DEPLOY_ENABLED`, `DEPLOY_PATH` (ruta absoluta del repo clonado en el servidor), `DEPLOY_PORT` (opcional).
- Secretos: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` (una clave exclusiva para desplegar, autorizada en `~/.ssh/authorized_keys`) y `DEPLOY_KNOWN_HOSTS` (`ssh-keyscan -H <host>`).
- El usuario debe poder usar Docker sin `sudo` y tener `deploy/env/api.env` y `deploy/env/web.env` ya creados (pasos 2 y 3).

En los entornos `devnet` y `production` de GitHub puedes exigir aprobación manual antes de cada despliegue.

## Seguridad del despliegue

- API con sistema de archivos de solo lectura, sin capacidades (`cap_drop: ALL`), `no-new-privileges`, límites de memoria y procesos.
- Límite de peticiones por IP (general y para la IA), cabeceras de seguridad (Helmet y Nginx) y CSP sin scripts en línea.
- Logs con rotación (10 MB × 3).
- Rollback: `docker compose ... up -d` con la imagen anterior (`docker image ls savia-*`).
