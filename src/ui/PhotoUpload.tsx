import { useEffect, useRef, useState } from 'react'
import { errorText } from '../api'
import { bytes, initials } from '../lib/format'
import { PHOTO_ACCEPT, preparePhoto } from '../lib/image'
import { toast } from '../stores/app'
import { Icon } from './Icon'
import { Avatar, Button, Note } from './kit'
import { Overlay } from './Overlay'

/**
 * Profile photo for its owner: the current photo (or initials), then pick → preview → upload with progress,
 * replace or remove. Big photos are shrunk on the device first (see lib/image), errors show under the buttons.
 */
export function PhotoUpload({ name, image, onUpload, onDelete }: {
  name: string
  image: string | null
  onUpload: (file: File, onProgress: (pct: number) => void) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null)
  const [preparing, setPreparing] = useState(false)
  const [pct, setPct] = useState<number | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [askDelete, setAskDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const uploading = pct !== null

  // Free the preview's object URL when it is replaced or the page closes.
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url) }, [picked])

  const choose = () => { setErr(null); input.current?.click() }
  const onFile = async (f: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!f) return
    setPreparing(true); setErr(null)
    try {
      const file = await preparePhoto(f)
      setPicked({ file, url: URL.createObjectURL(file) })
    } catch (e) { setErr(e instanceof Error ? e.message : 'Rasmni ochib boʻlmadi.') }
    finally { setPreparing(false) }
  }
  const upload = async () => {
    if (!picked) return
    setErr(null); setPct(0)
    try { await onUpload(picked.file, setPct); setPicked(null); toast('Rasm saqlandi') }
    catch (e) { setErr(errorText(e)) }
    finally { setPct(null) }
  }
  const remove = async () => {
    setDeleting(true); setErr(null)
    try { await onDelete(); setAskDelete(false); toast('Rasm oʻchirildi') }
    catch (e) { setAskDelete(false); setErr(errorText(e)) }
    finally { setDeleting(false) }
  }

  return (
    <div className="phup">
      <span className={`phup-av${picked ? ' new' : ''}`}>
        <Avatar ini={initials(name)} src={picked?.url ?? image} size="xl" />
        {!picked && (
          <button type="button" className="phup-cam" onClick={choose} disabled={preparing || deleting} aria-label={image ? 'Rasmni almashtirish' : 'Rasm yuklash'}>
            <Icon name="camera" size="xs" />
          </button>
        )}
      </span>
      <div className="st g8 gr">
        {picked ? (
          <>
            <span className="sm"><b>Yangi rasm</b> <span className="mu tn">· {bytes(picked.file.size)}</span></span>
            {uploading && (
              <div className="st g4" role="progressbar" aria-label="Rasm yuklanmoqda" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <span className="pbar"><i style={{ width: `${pct}%` }} /></span>
                <span className="xs mu tn">Yuklanmoqda · {pct}%</span>
              </div>
            )}
            <div className="rw wr g8">
              <Button size="sm" loading={uploading} onClick={upload}>Yuklash</Button>
              <Button kind="gh" size="sm" disabled={uploading} onClick={() => { setPicked(null); setErr(null) }}>Bekor qilish</Button>
            </div>
          </>
        ) : (
          <>
            <span className="sm mu">Bemorlar sizni shu rasm bilan koʻradi. JPEG, PNG yoki WEBP, 5 MB gacha.</span>
            <div className="rw wr g8">
              <Button kind="sec" size="sm" loading={preparing} onClick={choose}><Icon name="camera" size="s" /> {image ? 'Almashtirish' : 'Rasm yuklash'}</Button>
              {image && <Button kind="gh" size="sm" disabled={preparing} onClick={() => setAskDelete(true)}><Icon name="trash" size="s" /> Oʻchirish</Button>}
            </div>
          </>
        )}
        {err && <Note tone="bad" icon="alert">{err}</Note>}
      </div>
      <input ref={input} type="file" accept={PHOTO_ACCEPT} hidden onChange={e => onFile(e.target.files?.[0])} />
      {askDelete && (
        <Overlay title="Rasmni oʻchirasizmi?" onClose={() => { if (!deleting) setAskDelete(false) }}
          foot={<><Button kind="sec" disabled={deleting} onClick={() => setAskDelete(false)}>Bekor qilish</Button><Button kind="dg" loading={deleting} onClick={remove}>Oʻchirish</Button></>}>
          <p className="sm mu">Rasm oʻrniga ismingizning bosh harflari koʻrinadi. Keyin yangi rasm yuklashingiz mumkin.</p>
        </Overlay>
      )}
    </div>
  )
}
