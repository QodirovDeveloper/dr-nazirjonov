/* The mock's stand-ins for the two servers the browser reaches without axios (mock mode only):
   1) the HLS stream (/stream/videos/{id}/…): an hls.js loader that writes the playlists, hands out the AES-128 key and
      serves the sample segments in public/mock-hls/ (scripts/make_mock_hls.py) — after the same token and device
      checks the real server makes, answered with the same codes (401/403 token, 409 too_many_streams);
   2) the tus upload endpoints: an HTTP stack for tus-js-client.
   server.ts owns the data and makes the decisions; this file only speaks the two protocols. */
import type { HlsConfig, Loader, LoaderCallbacks, LoaderConfiguration, LoaderContext, LoaderStats } from 'hls.js'
import type { HttpRequest, HttpResponse, HttpStack } from 'tus-js-client'
import type { Rendition } from '../types'

/** An hls.js loader class (the `loader` option). */
export type StreamLoaderClass = new (config: HlsConfig) => Loader<LoaderContext>

/** The sample's qualities: public/mock-hls/<name>/seg0..2.ts, 4 seconds each, AES-128 (key and IV below). */
export const MOCK_RENDITIONS: Rendition[] = [
  { name: '480p', width: 854, height: 480, bandwidth: 420_000 },
  { name: '240p', width: 426, height: 240, bandwidth: 190_000 },
]
const SEG_SECONDS = 4
const SEG_FILES = 3
/* Must match scripts/make_mock_hls.py. Not a secret: mock data only. */
const MOCK_KEY_HEX = '4d6f636b2d4472204e617a69726a6f6e'
const MOCK_IV_HEX = '00000000000000000000000000000001'
const ROOT = `${location.origin}${import.meta.env.BASE_URL}mock-hls`

/** The master playlist link the mock playback answer carries (mirrors /api/v1/stream/videos/{id}/master.m3u8?t=). */
export const mockMasterUrl = (videoId: string, token: string) => `${ROOT}/stream/videos/${videoId}/master.m3u8?t=${token}`

function masterPlaylist(token: string) {
  const out = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-INDEPENDENT-SEGMENTS']
  for (const r of MOCK_RENDITIONS) out.push(`#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth},RESOLUTION=${r.width}x${r.height},CODECS="avc1.4d401e,mp4a.40.2"`, `${r.name}/index.m3u8?t=${token}`)
  return out.join('\n') + '\n'
}
/** Mock lengths are whole segments, so the playlist and the player agree. */
export const mockSeconds = (s: number) => Math.max(SEG_SECONDS, Math.ceil(s / SEG_SECONDS) * SEG_SECONDS)
/** A VOD playlist as long as the video: the three sample segments repeat, with a discontinuity at each repeat. */
function mediaPlaylist(seconds: number, token: string) {
  const n = mockSeconds(seconds) / SEG_SECONDS
  const out = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${SEG_SECONDS}`, '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD',
    `#EXT-X-KEY:METHOD=AES-128,URI="../key?t=${token}",IV=0x${MOCK_IV_HEX}`]
  for (let i = 0; i < n; i++) {
    if (i > 0 && i % SEG_FILES === 0) out.push('#EXT-X-DISCONTINUITY')
    out.push(`#EXTINF:${SEG_SECONDS}.000,`, `s${i}.ts?t=${token}`)
  }
  out.push('#EXT-X-ENDLIST')
  return out.join('\n') + '\n'
}
function keyBytes(): ArrayBuffer {
  const b = new Uint8Array(16)
  for (let i = 0; i < 16; i++) b[i] = parseInt(MOCK_KEY_HEX.slice(i * 2, i * 2 + 2), 16)
  return b.buffer
}

/** What the mock server says about one stream request: an error like the real one, or go ahead (with the video's length). */
export type StreamVerdict = { status: 200; seconds: number } | { status: 401 | 403 | 404 | 409; code: string; detail: string }

function newStats(): LoaderStats {
  return {
    aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0,
    loading: { start: 0, first: 0, end: 0 }, parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 },
  }
}
/** What the player reads from a failed request: shaped like the XMLHttpRequest hls.js passes on (status and the JSON body). */
function failedRequest(status: number, body: string, responseType: string) {
  const bytes = new TextEncoder().encode(body).buffer
  return { status, statusText: '', responseType, response: responseType === 'arraybuffer' ? bytes : body, responseText: responseType === 'arraybuffer' ? '' : body, getResponseHeader: () => null, getAllResponseHeaders: () => '' }
}

/**
 * The mock stream server as an hls.js loader. `Base` is hls.js's own loader: the segment bytes are real static files,
 * loaded by it after the checks. `decide` is server.ts: token, expiry and the two-device rule, on every request.
 */
export function mockStreamLoader(Base: StreamLoaderClass, decide: (videoId: string, token: string) => StreamVerdict): StreamLoaderClass {
  return class MockStreamLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null
    private own = newStats()
    private inner: Loader<LoaderContext> | null = null
    private timer: ReturnType<typeof setTimeout> | undefined
    private readonly config: HlsConfig
    constructor(config: HlsConfig) { this.config = config }
    get stats(): LoaderStats { return this.inner?.stats ?? this.own }
    set stats(s: LoaderStats) { this.own = s }

    load(context: LoaderContext, cfg: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>) {
      this.context = context
      const url = new URL(context.url, location.href)
      const m = url.pathname.match(/\/stream\/videos\/([^/]+)\/(.+)$/)
      if (!m) { this.pass(context.url, context, cfg, callbacks); return }
      const [, videoId, rest] = m
      const verdict = decide(videoId, url.searchParams.get('t') ?? '')
      const st = this.own
      st.loading.start = performance.now()
      this.timer = setTimeout(() => {
        if (verdict.status !== 200) {
          const body = JSON.stringify({ code: verdict.code, detail: verdict.detail })
          callbacks.onError({ code: verdict.status, text: '' }, context, failedRequest(verdict.status, body, context.responseType) as unknown as XMLHttpRequest, st)
          return
        }
        const seg = rest.match(/^([^/]+)\/s(\d+)\.ts$/)
        if (seg) { this.pass(`${ROOT}/${seg[1]}/seg${Number(seg[2]) % SEG_FILES}.ts`, context, cfg, callbacks); return }
        let data: string | ArrayBuffer | null = null
        if (rest === 'master.m3u8') data = masterPlaylist(url.searchParams.get('t') ?? '')
        else if (/^[^/]+\/index\.m3u8$/.test(rest)) data = mediaPlaylist(verdict.seconds, url.searchParams.get('t') ?? '')
        else if (rest === 'key') data = keyBytes()
        if (data === null) {
          callbacks.onError({ code: 404, text: '' }, context, failedRequest(404, '{"code":"not_found","detail":"Topilmadi."}', context.responseType) as unknown as XMLHttpRequest, st)
          return
        }
        const size = typeof data === 'string' ? data.length : data.byteLength
        st.loading.first = st.loading.end = performance.now()
        st.loaded = st.total = size
        callbacks.onSuccess({ url: context.url, data }, st, context, null)
      }, 25 + Math.random() * 45)
    }
    /** Hands the request to hls.js's own loader; the answers keep the original context. */
    private pass(realUrl: string, context: LoaderContext, cfg: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>) {
      this.inner = new Base(this.config)
      this.inner.load({ ...context, url: realUrl }, cfg, {
        onSuccess: (r, s, _c, nd) => callbacks.onSuccess({ ...r, url: context.url }, s, context, nd),
        onError: (e, _c, nd, s) => callbacks.onError(e, context, nd, s),
        onTimeout: (s, _c, nd) => callbacks.onTimeout(s, context, nd),
        onAbort: callbacks.onAbort ? (s, _c, nd) => callbacks.onAbort!(s, context, nd) : undefined,
        onProgress: callbacks.onProgress ? (s, _c, d, nd) => callbacks.onProgress!(s, context, d, nd) : undefined,
      })
    }
    abort() { clearTimeout(this.timer); this.inner?.abort(); this.own.aborted = true }
    destroy() { clearTimeout(this.timer); this.inner?.destroy(); this.inner = null; this.context = null }
  }
}

/* ---------- tus ---------- */
/** One tus request as the mock server sees it. `onProgress` reports bytes sent so far; `signal` aborts (pause). */
export interface TusCall { method: string; url: string; headers: Record<string, string>; body: Blob | null; onProgress: (sent: number) => void; signal: AbortSignal }
export interface TusReply { status: number; headers?: Record<string, string>; body?: string }

/** An HTTP stack for tus-js-client that hands every request to the mock server instead of the network. */
export function mockTusStack(handle: (c: TusCall) => Promise<TusReply>): HttpStack {
  return {
    getName: () => 'MockTusStack',
    createRequest(method: string, url: string): HttpRequest {
      const headers: Record<string, string> = {}
      let progress: (sent: number) => void = () => {}
      const ctl = new AbortController()
      return {
        getMethod: () => method,
        getURL: () => url,
        setHeader: (k, v) => { headers[k.toLowerCase()] = v },
        getHeader: k => headers[k.toLowerCase()],
        setProgressHandler: fn => { progress = fn },
        send: async (body?: unknown): Promise<HttpResponse> => {
          const r = await handle({ method, url, headers, body: body instanceof Blob ? body : null, onProgress: n => progress(n), signal: ctl.signal })
          const h = Object.fromEntries(Object.entries(r.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))
          return { getStatus: () => r.status, getHeader: k => h[k.toLowerCase()], getBody: () => r.body ?? '', getUnderlyingObject: () => null }
        },
        abort: async () => { ctl.abort() },
        getUnderlyingObject: () => null,
      }
    },
  }
}
