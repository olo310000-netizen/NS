#!/bin/bash
set -eu
cd "$(dirname "$0")"
if ! command -v npx >/dev/null; then echo 'Instala Node.js 24 para macOS y vuelve a abrir este archivo.'; exit 1; fi
npm ci
npm run build
wr(){ npx wrangler "$@"; }
wr login
if ! grep -q '"database_id"' wrangler.json; then
 wr d1 create norte-student --binding DB --update-config
fi
wr d1 execute DB --remote --file=schema.sql --yes
wr deploy
echo 'Copia el enlace workers.dev que aparece arriba. Consulta LEEME.txt para activar las cuentas de Google.'
