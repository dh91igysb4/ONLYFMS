import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, ShaderMaterial } from 'three'

// 두 전조등 앞에 얇은 빛무리를 겹쳐 눈가루와 안개에 빛이 퍼지는 효과를 낸다.
// 한 차당 한 번만 그리고, 차체·눈더미에 가려지는 부분은 깊이 검사로 걸러낸다.
export function headlightMist(snow: boolean) {
  const geo = new BufferGeometry()
  const pos: number[] = [], corner: number[] = [], indices: number[] = []
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const d = 0.14 + 0.29 * i + 0.043 * i * i
      const base = pos.length / 3
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(sign * (0.63 + d * 0.095), 0.61 + d * 0.018, d)
        corner.push(u, v)
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(corner, 2))
  geo.setIndex(indices)
  const mat = new ShaderMaterial({
    blending: AdditiveBlending, transparent: true, depthWrite: false,
    uniforms: { tint: { value: new Color(snow ? '#ffdfb9' : '#c1e5ff').multiplyScalar(snow ? 0.021 : 0.018) } },
    vertexShader: `
      varying vec2 disk;
      varying float strength;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        disk = uv;
        float d = position.z;
        strength = (1.0 - smoothstep(3.0, 15.0, d)) * (1.0 - smoothstep(35., 105., -view.z));
        view.xy += disk * (0.57 + d * 0.42) * vec2(1.0, 0.73);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying vec2 disk;
      varying float strength;
      void main() {
        float r = dot(disk, disk);
        gl_FragColor = vec4(tint, strength * max(0.0, exp(-4.7 * r) - 0.01));
        #include <colorspace_fragment>
      }`,
  })
  return { geo, mat }
}
