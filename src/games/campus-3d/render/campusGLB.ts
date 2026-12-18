import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { gunzipIfNeeded } from './data.ts'

export async function loadCampusGLB(url: string) {
  const response = await fetch(url + '.gz')
  if (!response.ok) throw new Error(`${url}.gz (HTTP ${response.status})`)
  const bytes = await gunzipIfNeeded(await response.arrayBuffer())
  return new GLTFLoader().parseAsync(bytes, url.slice(0, url.lastIndexOf('/') + 1))
}
