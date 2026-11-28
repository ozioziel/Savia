#!/usr/bin/env bash
# Prepara el toolchain de Solana dentro de WSL (Ubuntu).
# Anchor no se compila bien en Windows nativo: los programas se construyen aqui.
# Uso (desde PowerShell): wsl -d Ubuntu -- bash scripts/setup-wsl.sh
set -euo pipefail

echo "== 1/3 Dependencias del sistema (pedira tu contrasena de Ubuntu) =="
sudo apt-get update
sudo apt-get install -y build-essential pkg-config libudev-dev llvm libclang-dev \
  protobuf-compiler libssl-dev curl git

echo "== 2/3 Rust, Solana CLI, Anchor, Node y Yarn (instalador oficial) =="
curl --proto '=https' --tlsv1.2 -sSfL https://solana-install.solana.workers.dev | bash

echo "== 3/3 Red por defecto: devnet =="
export PATH="$HOME/.local/share/solana/install/active_release/bin:$HOME/.cargo/bin:$HOME/.avm/bin:$PATH"
solana config set --url devnet

echo
echo "Versiones instaladas:"
rustc --version || true
solana --version || true
anchor --version || true
echo "Listo. Cierra y abre la terminal de Ubuntu para cargar el PATH."
