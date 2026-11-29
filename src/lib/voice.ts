/* A recorded voice note as the file to upload.
   iPhone (Safari, and Telegram's WebView on iOS) records fragmented MP4 whose ftyp major brand is "iso5". The
   server's file check refuses that brand (415 unsupported_file_type, checked on the real server 29.11) while it takes
   the same file labelled "isom" (that is what Chrome writes) and plain M4A. Only those 4 bytes of the label change;
   the audio stays exactly as recorded (ffmpeg reads the relabelled file as AAC). */
const KEEP = new Set(['isom', 'M4A '])

export async function voiceFile(blob: Blob, name: string, type: string): Promise<File> {
  if (type.includes('mp4')) {
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
    const box = String.fromCharCode(...head.slice(4, 8))
    const brand = String.fromCharCode(...head.slice(8, 12))
    if (head.length === 12 && box === 'ftyp' && !KEEP.has(brand)) {
      return new File([head.slice(0, 8), new TextEncoder().encode('isom'), blob.slice(12)], name, { type })
    }
  }
  return new File([blob], name, { type })
}
