// 본관 뒤 길 → 학습관 아래 마당. campus_terrain.py의 계단 5를 2복셀 격자에 맞춘 범위.
// 2021 드론 23초와 지상 사진 026. 위쪽 단 수와 참 길이는 추정치다.
export const rear = { left: 692, right: 718, top: 490, bottom: 546, margin: 4 }
const runs = [[490, 496, 5], [500, 506, 5], [510, 524, 11], [528, 542, 11]]
const rise = (28.25 - 3) / runs.reduce((n, r) => n + r[2], 0)
let count = 0
export const flights = runs.map(([start, end, steps]) => {
  const high = -3 - count * rise
  count += steps
  return { start, end, steps, high, low: -3 - count * rise }
})

// 양옆 돌판은 연속 경사, 가운데는 디딤판. 첫 단과 마지막 단은 참에 반 폭씩 붙인다.
export function rearHeight(x: number, z: number) {
  const side = x < rear.left + rear.margin || x > rear.right - rear.margin
  for (const { start, end, high, steps } of flights) {
    if (z <= start) return high
    if (z < end) {
      const k = steps * (z - start) / (end - start)
      return high - rise * (side ? k : Math.round(k))
    }
  }
  return flights[flights.length - 1].low
}

export function inRear(x: number, z: number) {
  return x >= rear.left && x <= rear.right && z >= rear.top && z <= rear.bottom
}
