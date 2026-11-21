/* hls.js ships its smaller build (no DRM, subtitles or CMCD; AES-128 stays) as "hls.js/light" without its own
   typings; it has the same API as the full build. */
declare module 'hls.js/light' {
  import Hls from 'hls.js'
  export * from 'hls.js'
  export default Hls
}
