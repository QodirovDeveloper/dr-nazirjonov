#!/bin/sh
# assembles the single-file artifact from the parts in this folder
cd "$(dirname "$0")"
OUT=dr-nazirjonov-v2.html
{
  printf '%s\n' '<title>Dr Nazirjonov prototipi 2.0</title>'
  printf '%s\n' '<meta name="claude:viewport-fit-sides" content="cover">'
  printf '%s\n' '<link rel="preconnect" href="https://fonts.googleapis.com">'
  printf '%s\n' '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
  printf '%s\n' '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Commissioner:wght@400..800&family=Source+Code+Pro:wght@400..600&display=swap">'
  printf '%s\n' '<style>'
  cat style.css
  printf '%s\n' '</style>'
  cat body.html
  printf '\n%s\n' '<script>'
  for f in i18n.js dict-*.js js/a-core.js js/b-patient.js js/c-doctor.js js/d-admin.js js/e-kit.js js/f-app.js; do printf '\n/* ---- %s ---- */\n' "$f"; cat "$f"; done
  printf '\n%s\n' '</script>'
} > "$OUT"
wc -c "$OUT"
