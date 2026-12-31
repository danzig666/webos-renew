'use strict';
// Build-time only. Both backends come from the same Rust artifact.
const fs = require('fs');
const {execFileSync} = require('child_process');
const acorn = require('acorn');
const js = execFileSync(process.execPath, [
  'node_modules/binaryen/bin/wasm2js','service/renew.wasm','-O','--emscripten'
], {encoding:'utf8'});
// Node 0.10 lacks Math.imul. Keep the substitute local to generated code.
const fallback = `function mul(a,b) {
  return ((a & 65535) * b + ((a >>> 16) * b << 16)) | 0;
}
` + js.replace(/Math\.imul\b/g,'(Math.imul || mul)') + '\nmodule.exports = instantiate({});\n';
fs.writeFileSync('service/legacy.js',fallback);
fs.copyFileSync('node_modules/promise-polyfill/lib/index.js','service/promise.js');
fs.copyFileSync('node_modules/promise-polyfill/LICENSE','service/promise-LICENSE.txt');
for (const dir of ['app','service']) {
  for (const file of fs.readdirSync(dir).filter(f=>f.endsWith('.js'))) {
    acorn.parse(fs.readFileSync(dir+'/'+file,'utf8'),{ecmaVersion:5});
  }
}
console.log('All packaged JavaScript parses as ES5');
