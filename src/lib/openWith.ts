/* Android app only: hand a chat file (PDF, document, photo) to another app through the system "Open with" chooser —
   PDF viewers, Drive, WPS, the gallery… A WebView cannot show a PDF or follow a blob: download, so the bytes are
   written to the app's cache folder and passed on (the file-opener plugin shares them through its FileProvider). */
import { toast } from '../stores/app'

const blobToBase64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, ''))
  r.onerror = () => no(r.error)
  r.readAsDataURL(b)
})

/** Writes the file under cache/chat-files/<id>/<name> (the original name, so the other app shows it) and opens the chooser. */
export async function openWithApp(url: string, name: string, mime: string, id = 'f'): Promise<void> {
  try {
    const [{ Filesystem, Directory }, { FileOpener }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor-community/file-opener')])
    const blob = await (await fetch(url)).blob()
    const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || 'fayl'
    const written = await Filesystem.writeFile({ path: `chat-files/${id.replace(/[^\w-]/g, '_')}/${safe}`, data: await blobToBase64(blob), directory: Directory.Cache, recursive: true })
    await FileOpener.open({ filePath: written.uri, contentType: mime || blob.type || 'application/octet-stream', openWithDefault: false })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    toast(/activity|no app|not found|handle/i.test(msg) ? 'Bu faylni ochadigan ilova topilmadi' : 'Faylni ochib boʻlmadi', 'bad')
  }
}
