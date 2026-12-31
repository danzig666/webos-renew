#!/usr/bin/env bash
set -euo pipefail
cargo fmt --check
cargo clippy --locked --target wasm32-unknown-unknown -- -D warnings
cargo test --locked
cargo build --locked --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/webos_renew.wasm service/renew.wasm
node test/core.js
node test/transport.js
node test/service.js
node test/ui.js
mkdir -p dist
ares-package app service --no-minify -o dist
python3 test/package.py
(cd dist && sha256sum *.ipk > SHA256SUMS)
