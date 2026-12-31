#!/usr/bin/env bash
set -euo pipefail
npm ci --ignore-scripts --no-audit --no-fund
cargo fmt --check
cargo clippy --locked --target wasm32-unknown-unknown -- -D warnings
cargo test --locked
cargo build --locked --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/webos_renew.wasm service/renew.wasm
node compat.js
node test/core.js
node -e "global.WebAssembly = undefined; require('./test/core')"
node test/legacy.js service fallback
node test/transport.js
node test/service.js
node test/ui.js
mkdir -p dist
ares-package app service --no-minify -o dist
python3 test/package.py
version=$(node -p "require('./app/appinfo.json').version")
(cd dist && sha256sum "io.github.danzig666.renew_${version}_all.ipk" > SHA256SUMS)
