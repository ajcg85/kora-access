#!/bin/bash
# Todas las pruebas: reglas, permisos y cada panel como una persona real. Uso: npm run test:todo
set -e -o pipefail
cd "$(dirname "$0")/../.."; export S=test/e2e/salida; rm -rf $S; mkdir -p $S
node --test test/*.test.js | grep -E "^# (pass|fail)"
bash test/e2e/base.sh 2>/dev/null
[ -n "$SIN_BUILD" ] || NEXT_PUBLIC_SUPABASE_URL=http://localhost:9933 NEXT_PUBLIC_SUPABASE_KEY=anon npx next build > $S/build.log 2>&1 || { tail -30 $S/build.log; exit 1; }
node --no-warnings test/e2e/api.mjs > $S/api.log 2>&1 & A=$!; NEXT_PUBLIC_SUPABASE_URL=http://localhost:9933 npx next start -p 3233 > $S/web.log 2>&1 & W=$!
trap "kill $A $W 2>/dev/null; pkill -f 'next-server' 2>/dev/null || true" EXIT; sleep 4
node test/e2e/paneles.cjs; E=$?; grep API $S/api.log && E=1; exit $E
