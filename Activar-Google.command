#!/bin/bash
set -eu
cd "$(dirname "$0")"
echo 'Pega el ID del cliente web de Google cuando se solicite.'
npx --yes wrangler@4.92.0 secret put GOOGLE_CLIENT_ID
echo 'Ahora pega el secreto del mismo cliente.'
npx --yes wrangler@4.92.0 secret put GOOGLE_CLIENT_SECRET
