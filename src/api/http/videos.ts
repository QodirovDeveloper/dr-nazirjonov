/* Video lessons on the real server (openapi.json: "Video darslar", "Admin: video darslar", "Admin: video yuklash (tus)").
   The same shapes the mock returns. Images and thumbnails are open links (plain <img src>, no token); the stream itself
   (master.m3u8 and below) carries its own ?t= token, so the player sends no Authorization header there. */
import type { MockApi, TusTarget } from '../mock/server'
import type { AdminVideo, AdminVideoSection, Playback, Rendition, VideoItem, VideoPatch, VideoSection, VideoSectionInput, VideoStatus } from '../types'
import { API_BASE, assetUrl } from '../config'
import { del, freshAccess, get, http, patch, post, renewAccess } from './client'
import { accessOf, manualVideos, type SectionAccessOut } from './manual'
import type { AdminVideoSectionOut, PageAdminVideoSectionOut, PlaybackOut, RenditionOut, VideoAdminOut, VideoItemOut, VideoSectionDetailOut, VideoSectionOut } from './schema'

const STATUSES: VideoStatus[] = ['awaiting_upload', 'uploading', 'queued', 'processing', 'ready', 'failed']
const renditionOf = (r: RenditionOut): Rendition => ({ name: r.name, width: r.width ?? null, height: r.height ?? null, bandwidth: r.bandwidth ?? null })
/* `access` comes in manual payment mode only (schema.ts predates it); without it every signed-in patient watches. */
const sectionOf = (s: VideoSectionOut & { access?: SectionAccessOut | null }): VideoSection => ({
  id: s.id, title: s.title, description: s.description, image: assetUrl(s.image), price_tiyin: s.price_tiyin, video_count: s.video_count, access: accessOf(s.access),
})
const itemOf = (v: VideoItemOut): VideoItem => ({ id: v.id, title: v.title, description: v.description, thumbnail: assetUrl(v.thumbnail), duration_seconds: v.duration_seconds })
const adminSectionOf = (s: AdminVideoSectionOut): AdminVideoSection => ({ ...s, image: assetUrl(s.image) })
const videoOf = (v: VideoAdminOut): AdminVideo => ({
  ...v, thumbnail: assetUrl(v.thumbnail ?? null), status: STATUSES.includes(v.status as VideoStatus) ? v.status as VideoStatus : 'processing',
  progress: Math.max(0, Math.min(100, v.progress)), renditions: v.renditions.map(renditionOf),
})
/** Multipart upload of one image (section image or thumbnail) with progress. */
async function sendImage<T>(url: string, file: File, onProgress?: (pct: number) => void): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const r = await http.post<T>(url, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 0,
    onUploadProgress: e => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)) },
  })
  return r.data
}

export const videoSide: MockApi['videos'] = {
  sections: async () => (await get<VideoSectionOut[]>('/video-sections/')).map(sectionOf),
  section: async id => { const s = await get<VideoSectionDetailOut>(`/video-sections/${id}/`); return { ...sectionOf(s), videos: s.videos.map(itemOf) } },
  playback: async id => {
    const p = await post<PlaybackOut>(`/videos/${id}/playback/`)
    return { master_url: assetUrl(p.master_url) ?? p.master_url, expires_at: p.expires_at, watermark: p.watermark, renditions: p.renditions.map(renditionOf), playback_rates: p.playback_rates } satisfies Playback
  },
  /* hls.js's own loader talks to /stream/… directly */
  streamLoader: () => null,
  /* manual mode: a receipt for one month, and the patient's paid months (manual.ts) */
  ...manualVideos,
}

export const adminVideos: MockApi['admin']['videos'] = {
  /* The list is paged (at most 100 a page): read every page. */
  sections: async (active?: boolean) => {
    const out: AdminVideoSection[] = []
    for (let offset = 0; ; offset += 100) {
      const page = await get<PageAdminVideoSectionOut>('/admin/video-sections/', { is_active: active, limit: 100, offset })
      out.push(...page.items.map(adminSectionOf))
      if (!page.items.length || out.length >= page.total) return out
    }
  },
  section: async id => adminSectionOf(await get<AdminVideoSectionOut>(`/admin/video-sections/${id}/`)),
  createSection: async (input: VideoSectionInput) => adminSectionOf(await post<AdminVideoSectionOut>('/admin/video-sections/', input)),
  updateSection: async (id, p) => adminSectionOf(await patch<AdminVideoSectionOut>(`/admin/video-sections/${id}/`, p)),
  hideSection: async id => { await del(`/admin/video-sections/${id}/`); return { ok: true as const } },
  uploadSectionImage: async (id, file, onProgress) => adminSectionOf(await sendImage<AdminVideoSectionOut>(`/admin/video-sections/${id}/image/`, file, onProgress)),
  deleteSectionImage: async id => { await del(`/admin/video-sections/${id}/image/`); return { ok: true as const } },
  list: async sectionId => (await get<VideoAdminOut[]>(`/admin/video-sections/${sectionId}/videos/`)).map(videoOf),
  create: async (sectionId, input) => videoOf(await post<VideoAdminOut>(`/admin/video-sections/${sectionId}/videos/`, input)),
  get: async id => videoOf(await get<VideoAdminOut>(`/admin/videos/${id}/`)),
  update: async (id, p: VideoPatch) => videoOf(await patch<VideoAdminOut>(`/admin/videos/${id}/`, p)),
  remove: async id => { await del(`/admin/videos/${id}/`); return { ok: true as const } },
  uploadThumbnail: async (id, file, onProgress) => videoOf(await sendImage<VideoAdminOut>(`/admin/videos/${id}/thumbnail/`, file, onProgress)),
  deleteThumbnail: async id => { await del(`/admin/videos/${id}/thumbnail/`); return { ok: true as const } },
  reprocess: async id => videoOf(await post<VideoAdminOut>(`/admin/videos/${id}/reprocess/`)),
  /* tus creation goes to the API host; the server answers with Location (…/admin/video-uploads/{upload_id}/), exposed by CORS. */
  tus: (id): TusTarget => ({ endpoint: `${API_BASE}/admin/videos/${id}/upload/`, token: freshAccess, renew: renewAccess }),
}
