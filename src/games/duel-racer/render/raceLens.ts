import {
  BufferGeometry, Camera, Float32BufferAttribute, Mesh, Scene, ShaderMaterial, SRGBColorSpace,
  Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import type { CourseTheme } from '../course/types.ts'

/** 초속 14m 전후부터 주변부 노출 시간을 늘린다. 니트로 구간 이상에서는 더 번지지 않는다. */
export function shutter(speed: number): number {
  const s = Math.min(1, Math.max(0, (Math.abs(speed) - 14) / 48))
  return s * (1.6 - 0.6 * s) * 0.056
}

// 한 번의 화면 통과로 선형 공간에서 속도에 따른 잔상과 색 보정을 처리한다.
// 화면 위의 계기판은 이 과정에 들어오지 않는다.
export function createRaceLens(theme: CourseTheme) {
  const image = new WebGLRenderTarget(1, 1, { colorSpace: SRGBColorSpace, samples: 2 })
  const stage = new Scene()
  const lens = new Camera()
  const face = new BufferGeometry()
  face.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const center = new Vector2(), extent = new Vector2(), focus = new Vector2()
  const p = new Vector3()
  const travel = { value: 0 }
  const pass = new ShaderMaterial({
    depthWrite: false, depthTest: false,
    uniforms: {
      frame: { value: image.texture }, center: { value: center }, extent: { value: extent },
      focus: { value: focus }, travel,
      frost: { value: theme === 'alpine' ? 1 : 0 },
      neon: { value: theme.startsWith('neon') ? 1 : 0 },
    },
    vertexShader: `
      varying vec2 coords;
      void main(){
        coords = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      uniform sampler2D frame;
      uniform vec2 center, extent, focus;
      uniform float travel, frost, neon;
      varying vec2 coords;
      void main() {
        vec2 uv = coords;
        vec2 ray = uv - focus;
        vec2 offset = abs(uv - center) / extent;
        // 드리프트 중에도 내 차와 시선 앞쪽의 굽이는 선명하게 남긴다.
        float mask = smoothstep(0.94, 1.42, max(offset.x, offset.y));
        float outer = max(smoothstep(0.11, 0.46, abs(ray.x)), smoothstep(0.02, 0.46, -ray.y));
        float amount = mask * outer * travel * (1.0 - 0.65 * smoothstep(0.0, 0.30, ray.y));
        vec3 col = texture2D(frame, uv).rgb;
        if (amount > 0.001) {
          vec2 stepUV = ray * amount / 6.0;
          vec3 sum = col * 2.0;
          for (int i = 1; i <= 6; ++i) {
            sum += (1.0 - 0.1 * float(i)) * texture2D(frame, uv - stepUV * float(i)).rgb;
          }
          col = sum / 5.9;
        }
        float lum = dot(col, vec3(0.2126,0.7152,0.0722));
        // 설원은 푸른 그늘과 햇빛의 대비를, 도심은 간판 색과 젖은 노면을 강조한다.
        vec3 shadows = mix(vec3(0.98, 1.0, 1.055), vec3(0.83, 0.93, 1.10), frost);
        vec3 sun = mix(vec3(1.07, 1.03, 1.00), vec3(1.21, 1.065, 0.958), frost);
        col *= mix(shadows, sun, smoothstep(0.08, 0.68, lum));
        col = mix(vec3(lum), col, 1.065 - 0.085 * frost);
        vec2 corner = uv - 0.5;
        col *= (1.0 - 0.46 * dot(corner, corner)) * (1.04 + frost * 0.085 + neon * 0.07);
        col = max(vec3(0.0), col);
        vec3 bright = max(vec3(0.), col - 0.78);
        col -= bright * bright / (0.26 + bright);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const screen = new Mesh(face, pass)
  screen.frustumCulled = false
  stage.add(screen)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)')
  return {
    get height() { return image.height },
    resize(w: number, h: number) {
      const scale = Math.min(1, Math.sqrt(2400000 / Math.max(w * h, 1)))
      image.setSize(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)))
    },
    render(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, pos: Vector3, speed: number) {
      travel.value = reduced && reduced.matches ? 0 : shutter(speed)
      camera.updateMatrixWorld()
      p.copy(pos)
      p.y -= 0.29
      p.project(camera)
      center.set(0.5 + p.x * 0.5, 0.5 + p.y * 0.5)
      const scale = 0.5 / (Math.tan(camera.fov * Math.PI / 360) * Math.max(2, pos.distanceTo(camera.position) - 2.3))
      extent.set(1.23 * scale / camera.aspect, 1.02 * scale)
      focus.set(0.5, 0.54)
      renderer.setRenderTarget(image)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      renderer.render(stage, lens)
    },
    dispose() { image.dispose(); face.dispose(); pass.dispose() },
  }
}
