import { projectImageIds, readProject } from './projectStorage'
import type { SavedProject } from './projectStorage'

/**
 * A project as one file the user keeps (James, 2 Dec: "save their work so they can continue later"): every scene and the
 * user's own pictures inside it, so it opens on any computer. Template pictures ship with the app and are not copied in.
 * The file is plain JSON with the pictures as data addresses.
 */
export const PROJECT_FILE_EXT = '.drawmotion'
const KIND = 'draw-motion-project'

interface ProjectFileJson {
  kind: typeof KIND
  version: 1
  project: SavedProject
  pictures: Record<string, string>
}

/** The pictures a project file carries: the user's own (template pictures come with the app). */
export function ownPictureIds(project: SavedProject): string[] {
  return projectImageIds(project).filter((id) => !id.startsWith('tpl') && !id.startsWith('template-'))
}

export function projectFileName(name: string): string {
  const safe = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 80)
  return `${safe || 'Draw Motion project'}${PROJECT_FILE_EXT}`
}

async function toDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`
}

function fromDataUrl(url: string): Blob | null {
  const m = /^data:([^;,]*);base64,(.*)$/s.exec(url)
  if (!m) return null
  try {
    const binary = atob(m[2] ?? '')
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new Blob([bytes], { type: m[1] || 'application/octet-stream' })
  } catch {
    return null
  }
}

/** The file to download: the project and its own pictures (any that cannot be found are left out). */
export async function writeProjectFile(project: SavedProject, pictureFor: (id: string) => Promise<Blob | null> | Blob | null): Promise<Blob> {
  const pictures: Record<string, string> = {}
  for (const id of ownPictureIds(project)) {
    const blob = await pictureFor(id)
    if (blob) pictures[id] = await toDataUrl(blob)
  }
  const json: ProjectFileJson = { kind: KIND, version: 1, project, pictures }
  return new Blob([JSON.stringify(json)], { type: 'application/json' })
}

/** Reads a project file. Null when it is not one (or is damaged). */
export async function readProjectFile(file: Blob): Promise<{ project: SavedProject; pictures: Map<string, Blob> } | null> {
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || (raw as { kind?: unknown }).kind !== KIND) return null
  const project = readProject((raw as { project?: unknown }).project)
  if (!project) return null
  const pictures = new Map<string, Blob>()
  const given = (raw as { pictures?: unknown }).pictures
  if (given && typeof given === 'object') {
    for (const [id, url] of Object.entries(given as Record<string, unknown>)) {
      if (typeof url !== 'string') continue
      const blob = fromDataUrl(url)
      if (blob) pictures.set(id, blob)
    }
  }
  return { project, pictures }
}
