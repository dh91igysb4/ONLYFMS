// 모든 주파수의 가로 주기는 256 이하의 2의 거듭제곱이다. 좌우 경계에서 같은 값과 기울기를 갖는다.
export const SKY_WIDTH = 3072
const smooth = (t: number) => t * t * (3 - 2 * t)

export function periodicNoise(seed: number, signed = false) {
  const values = new Float32Array(256 * 256)
  for (let i = 0; i < values.length; i++) {
    seed = seed * 16807 % 2147483647
    values[i] = signed ? seed / 1073741824 - 1 : seed / 2147483647
  }
  return (x: number, y: number, period = 256) => {
    const i = Math.floor(x), j = Math.floor(y)
    const u = smooth(x - i), v = smooth(y - j)
    const a = (j & 255) << 8, b = ((j + 1) & 255) << 8
    const mask = Math.min(256, period) - 1
    const l = i & mask, r = (i + 1) & mask
    return (values[a + l] * (1 - u) + values[a + r] * u) * (1 - v)
      + (values[b + l] * (1 - u) + values[b + r] * u) * v
  }
}
