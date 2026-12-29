import type { BufferGeometry, DirectionalLight, Material, Mesh, MeshLambertMaterial, Object3D, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import type { CourseTheme } from '../course/types.ts'
import type { GraphicsQuality } from '../prefs.ts'
import { createRaceLens } from './raceLens.ts'
import { createRoadMirror } from './roadMirror.ts'
import { THEMES } from './themes.ts'
import { createTireSpray } from './tireSpray.ts'

type Surface = Mesh<BufferGeometry, MeshLambertMaterial>
type Stage = {
  renderer: WebGLRenderer
  scene: Scene
  camera: PerspectiveCamera
  sun: DirectionalLight
  sky: Object3D
  floor: Surface
  pavement: Surface
  headlightMist?: Material
}

/** 물리·카메라·차량은 그대로 두고 현재 장면의 그리기 비용만 바꾼다. */
export function createRaceGraphics(theme: CourseTheme, initial: GraphicsQuality, stage: Stage) {
  const { renderer, scene, camera, sun, sky, floor, pavement } = stage
  const mirror = theme === 'coast' ? createRoadMirror(floor.material, 'sea')
    : theme === 'alpine' ? createRoadMirror(pavement.material, 'ice')
    : theme === 'neon-street' ? createRoadMirror(pavement.material, 'wet') : null
  let width = 0, height = 0, ratio = 1
  let effects: { lens: ReturnType<typeof createRaceLens>; spray: ReturnType<typeof createTireSpray> } | null = null

  function resize(w: number, h: number, dpr: number) {
    width = Math.max(1, w)
    height = Math.max(1, h)
    ratio = dpr || 1
    // 낮음은 최대 720p 상당의 픽셀만 그린다. DOM으로 그리는 HUD와 버튼은 그대로 선명하다.
    const limit = effects ? 2 : Math.min(1, Math.sqrt(1280 * 720 / (width * height)))
    renderer.setDrawingBufferSize(width, height, Math.min(ratio, limit))
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    if (effects) {
      const canvas = renderer.domElement
      effects.lens.resize(canvas.width, canvas.height)
      mirror?.resize(camera.aspect)
    }
  }

  function releaseEffects() {
    if (effects) {
      scene.remove(effects.spray.root)
      effects.spray.dispose()
      effects.lens.dispose()
      effects = null
    }
    sun.shadow.dispose()
    sun.shadow.map = null
    sun.shadow.mapPass = null
  }

  function configure(quality: GraphicsQuality) {
    const high = quality === 'high'
    renderer.shadowMap.enabled = sun.castShadow = high && !THEMES[theme].stars
    // 화면에 직접 그릴 때 빛무리가 여러 겹 더해져 길이 하얗게 보인다. 실제 전조등은 유지한다.
    if (stage.headlightMist) stage.headlightMist.visible = high
    mirror?.setEnabled(high)
    if (high) {
      effects = { lens: createRaceLens(theme), spray: createTireSpray(theme) }
      scene.add(effects.spray.root)
    } else {
      releaseEffects()
    }
    if (width) resize(width, height, ratio)
  }

  configure(initial)
  return {
    resize,
    setGraphicsQuality(quality: GraphicsQuality) {
      if ((quality === 'high') !== !!effects) configure(quality)
    },
    get spray() { return effects?.spray },
    get height() { return effects?.lens.height ?? renderer.domElement.height },
    render(position: Vector3, speed: number) {
      if (!effects) {
        renderer.render(scene, camera)
        return
      }
      if (sun.castShadow) renderer.shadowMap.needsUpdate = true
      mirror?.render(renderer, scene, camera, sky, floor, pavement)
      effects.lens.render(renderer, scene, camera, position, speed)
    },
    dispose() {
      releaseEffects()
      mirror?.dispose()
    },
  }
}
