// @vitest-environment node
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { afterEach, expect, it, vi } from 'vitest'
import { loadCampusGLB } from './campusGLB.ts'

afterEach(() => { vi.restoreAllMocks() })

it('압축 파일을 요청하고 브라우저가 이미 압축을 해제한 경우에도 같은 GLB를 읽는다', async () => {
  const url = 'public/campus3d/main-facade.glb'
  const file = readFileSync(url + '.gz')
  const request = vi.spyOn(globalThis, 'fetch')
  for (const body of [file, gunzipSync(file)]) {
    request.mockResolvedValueOnce(new Response(new Uint8Array(body)))
    const { scene } = await loadCampusGLB(url)
    expect(request).toHaveBeenLastCalledWith(url + '.gz')
    expect(scene.getObjectByName('Drum_panes')).toBeDefined()
  }
})

it('서버 오류 시 GLB 파싱 전에 문제가 생긴 경로와 상태를 알린다', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 404 }))
  await expect(loadCampusGLB('/site.glb')).rejects.toThrow(/site\.glb\.gz.*404/)
})
