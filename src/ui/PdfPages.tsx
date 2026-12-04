/* A PDF drawn page by page with pdf.js, inside the page itself. Used in Telegram, where a Mini App can neither save a
   blob: file nor show a PDF in an <iframe> on a phone (FileViewer in pages/chatFiles.tsx). It is a chunk of its own with
   the pdf.js worker, loaded only when such a PDF opens, and left out of the phone app (which hands PDFs to another app).
   - A page is drawn when it comes near the screen and dropped when it is far away, so a long scan does not fill the
     phone's memory; the canvas never goes past MAX_PX pixels.
   - Scanned pages (JBIG2, JPEG 2000) and ICC colours decode with pdf.js's wasm files, served at /pdfjs/wasm/ (vite.config.ts).
   - The PDF comes from the patient: pdf.js runs no scripts in it (no scripting sandbox is loaded) and shows no forms. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl
const WASM_URL = new URL('/pdfjs/wasm/', location.href).href
/** ~32 MB of canvas per page at most (iOS refuses canvases above ~16.7 million pixels). */
const MAX_PX = 8_000_000
/** .vpages side padding in ui.css */
const GAP = 8

type Size = { w: number; h: number }

/** url: the loaded file (blob: or data:). zoom: 1 = the page as wide as the screen. onPages: the page count once known. */
export default function PdfPages({ url, zoom, onPages }: { url: string; zoom: number; onPages?: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null)
  const [sizes, setSizes] = useState<Size[]>([])
  const [failed, setFailed] = useState(false)
  const [width, setWidth] = useState(0)
  const [root, setRoot] = useState<HTMLDivElement | null>(null)

  useEffect(() => {
    let alive = true
    let task: ReturnType<typeof getDocument> | null = null
    setDoc(null); setSizes([]); setFailed(false)
    void (async () => {
      try {
        const data = new Uint8Array(await (await fetch(url)).arrayBuffer())
        if (!alive) return
        task = getDocument({ data, wasmUrl: WASM_URL, enableXfa: false })
        const d = await task.promise
        const all = await Promise.all(Array.from({ length: d.numPages }, (_, i) =>
          d.getPage(i + 1).then(p => { const v = p.getViewport({ scale: 1 }); return { w: v.width, h: v.height } })))
        if (!alive) return
        setDoc(d); setSizes(all); onPages?.(d.numPages)
      } catch {
        if (alive) setFailed(true)
      }
    })()
    return () => { alive = false; void task?.destroy() }
  }, [url]) // eslint-disable-line react-hooks/exhaustive-deps

  /* the pages are as wide as the viewer (minus its padding) times the zoom */
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    setRoot(el)
    const measure = () => setWidth(Math.max(120, el.clientWidth - 2 * GAP))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  /* a zoom keeps the point in the middle of the screen where it was */
  const prevZoom = useRef(zoom)
  useLayoutEffect(() => {
    const el = box.current
    const k = zoom / prevZoom.current
    prevZoom.current = zoom
    if (!el || k === 1) return
    el.scrollTop = (el.scrollTop + el.clientHeight / 2) * k - el.clientHeight / 2
    el.scrollLeft = (el.scrollLeft + el.clientWidth / 2) * k - el.clientWidth / 2
  }, [zoom])

  const cssW = Math.round(width * zoom)
  return (
    <div className="vpdf" ref={box}>
      {failed ? <p className="vpdf-st">PDF ochilmadi. Fayl buzilgan yoki parol bilan himoyalangan boʻlishi mumkin.</p>
        : !doc || !width ? <p className="vpdf-st" aria-live="polite">PDF ochilmoqda…</p>
        : (
          <div className="vpages">
            {sizes.map((s, i) => <Page key={i} doc={doc} n={i + 1} size={s} cssW={cssW} root={root} />)}
          </div>
        )}
    </div>
  )
}

function Page({ doc, n, size, cssW, root }: { doc: PDFDocumentProxy; n: number; size: Size; cssW: number; root: HTMLElement | null }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = wrap.current
    if (!el || !root) return
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: '900px 300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [root])
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    if (!near) { c.width = 0; c.height = 0; return } /* far away: give the memory back */
    let alive = true
    let task: RenderTask | null = null
    void doc.getPage(n).then(page => {
      if (!alive) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      let scale = (cssW / size.w) * dpr
      const px = size.w * size.h * scale * scale
      if (px > MAX_PX) scale *= Math.sqrt(MAX_PX / px)
      const vp = page.getViewport({ scale })
      c.width = Math.floor(vp.width)
      c.height = Math.floor(vp.height)
      task = page.render({ canvas: c, viewport: vp })
      return task.promise
    }).catch(() => { /* cancelled by a zoom or a scroll, or a broken page: it stays white */ })
    return () => { alive = false; task?.cancel() }
  }, [near, cssW, doc, n, size])
  return (
    <div ref={wrap} className="vpage" style={{ width: cssW, height: Math.round(cssW * size.h / size.w) }} role="img" aria-label={`${n}-bet`}>
      <canvas ref={canvas} />
    </div>
  )
}
