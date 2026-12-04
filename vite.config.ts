import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/* pdf.js decodes scanned pages (JBIG2, JPEG 2000) and ICC colours with these files, and src/ui/PdfPages.tsx loads them
   from /pdfjs/wasm/ under their own names. Served from node_modules in dev and copied into the web build; the phone app
   never draws PDFs itself, so its build goes without them. */
const PDFJS_WASM = ['jbig2.wasm', 'jbig2_nowasm_fallback.js', 'openjpeg.wasm', 'openjpeg_nowasm_fallback.js', 'qcms_bg.wasm']
const pdfjsDir = (f: string) => fileURLToPath(new URL(`./node_modules/pdfjs-dist/wasm/${f}`, import.meta.url))
function pdfjsWasm(): Plugin {
  let app = false
  return {
    name: 'pdfjs-wasm',
    configResolved(c) { app = c.env.VITE_TARGET === 'app' },
    configureServer(server) {
      server.middlewares.use('/pdfjs/wasm/', (req, res, next) => {
        const f = (req.url ?? '').split('?')[0].replace(/^\//, '')
        if (!PDFJS_WASM.includes(f)) { next(); return }
        res.setHeader('Content-Type', f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
        res.end(readFileSync(pdfjsDir(f)))
      })
    },
    generateBundle() {
      if (app) return
      for (const f of PDFJS_WASM) this.emitFile({ type: 'asset', fileName: `pdfjs/wasm/${f}`, source: readFileSync(pdfjsDir(f)) })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfjsWasm()],
})
