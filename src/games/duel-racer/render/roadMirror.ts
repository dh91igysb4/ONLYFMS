import {
  Matrix4, PerspectiveCamera, SRGBColorSpace, Vector3, WebGLRenderTarget,
  type Mesh, type MeshLambertMaterial, type Object3D, type Scene, type WebGLRenderer,
} from 'three'

/** 평평한 빙판·웅덩이와 해안 수면을 위한 반사. 반사하는 면은 카메라에서 숨긴다. */
export function createRoadMirror(mat: MeshLambertMaterial, surface: 'ice' | 'wet' | 'sea') {
  const sea = surface === 'sea'
  const target = new WebGLRenderTarget(480, 270, { colorSpace: SRGBColorSpace })
  const mirror = new PerspectiveCamera()
  // 렌더 타깃은 첫 반사 패스 때만 GPU 메모리를 할당한다. 낮음에서는 샘플러도 비운다.
  const enabled = { value: true }
  const reflection = { value: target.texture as typeof target.texture | null }
  const projection = new Matrix4()
  const forward = new Vector3()
  const dress = mat.onBeforeCompile
  const key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => key + '-mirror-' + surface
  mat.onBeforeCompile = function (shader, renderer) {
    dress.call(this, shader, renderer)
    shader.uniforms.mirrorView = { value: projection }
    shader.uniforms.reflectedScene = reflection
    shader.uniforms.mirrorEnabled = enabled
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 mirrorView; varying vec4 vMirror;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvMirror = mirrorView * modelMatrix * vec4(transformed, 1.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform bool mirrorEnabled; uniform sampler2D reflectedScene; varying vec4 vMirror;')
      .replace('#include <opaque_fragment>', `
        if (mirrorEnabled) {
          vec2 suv = 0.5 * (vMirror.xy / max(vMirror.w, 0.001) + 1.0);
          float inside = smoothstep(0., 0.06, min(min(suv.x, suv.y), min(1.-suv.x, 1.-suv.y)));
          // 거울상이 얼음과 웅덩이의 표면에서 미세하게 깨진다. 차선과 램프의 광량은 보존한다.
          ${sea ? `
            vec3 reflected = texture2D(reflectedScene, suv + distortion).rgb;
            outgoingLight = mix(outgoingLight, reflected, inside * (0.42 + 0.29 * fresnel));
            outgoingLight += glitter;
          ` : surface === 'ice' ? `
            suv += vec2(furrows * 0.005, (clumps + crystals) * 0.014);
            vec3 iceReflection = texture2D(reflectedScene, suv).rgb;
            outgoingLight = mix(outgoingLight, iceReflection, inside * glaze * 0.68);
          ` : `
            suv += vec2(grooves * 0.014, (ripple + grit) * 0.065);
            vec3 buildings = texture2D(reflectedScene, suv).rgb;
            float wet = smoothstep(-0.29, 0.42, patchiness + 0.36 * ripple);
            outgoingLight += buildings * inside * (0.08 + wet * 0.41) * (1.0 - ink);
          `}
        }
        #include <opaque_fragment>`)
  }
  let frame = 0
  const last = new Vector3(Infinity, 0, 0)
  return {
    setEnabled(active: boolean) {
      if (enabled.value === active) return
      enabled.value = active
      reflection.value = active ? target.texture : null
      if (!active) target.dispose()
      frame = 0
    },
    resize(aspect: number) {
      const size = Math.min(384, 584 / Math.max(0.1, aspect))
      target.setSize(Math.max(1, Math.round(size * aspect)), Math.max(1, Math.round(size)))
      frame = 0
    },
    render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, sky: Object3D, floor: Mesh, road: Mesh) {
      if (!enabled.value) return
      // 이전 프레임의 투영 행렬도 함께 유지하므로 한 프레임 쉬어도 지면에 반사가 고정된다.
      if (frame++ % 2 && last.distanceToSquared(camera.position) < 4 && Math.abs(mirror.fov - camera.fov) < 1.5) return
      last.copy(camera.position)
      mirror.copy(camera, false)
      mirror.position.y = (sea ? 2 * floor.position.y : 0) - camera.position.y
      camera.getWorldDirection(forward)
      forward.y *= -1
      mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
      mirror.up.x *= -1
      mirror.up.z *= -1
      mirror.lookAt(forward.add(mirror.position))
      mirror.updateMatrixWorld()
      projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
      sky.position.copy(mirror.position)
      const wasFloor = floor.visible, wasRoad = road.visible
      floor.visible = false
      if (!sea) road.visible = false
      renderer.setRenderTarget(target)
      try {
        renderer.render(scene, mirror)
      } finally {
        renderer.setRenderTarget(null)
        floor.visible = wasFloor
        road.visible = wasRoad
        sky.position.copy(camera.position)
      }
    },
    dispose() { target.dispose() },
  }
}
