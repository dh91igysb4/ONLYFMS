// 판의 왼쪽 위를 (0,0), 오른쪽 아래를 (100,100)으로 정규화한다.
// 화면의 클릭 영역과 3D 주사위가 항상 같은 자리를 사용한다.
export type Spot = { x: number; y: number; yaw: number }

function scatter(seed: number): Spot[] {
  // 같은 굴림을 다시 렌더링하거나 고정을 풀어도 위치가 바뀌지 않는다.
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const spots: Spot[] = []
  for (let n = 0; n < 120 && spots.length < 5; n++) {
    const x = 14 + 72 * random()
    const y = 36 + 50 * random()
    if (spots.some((p) => Math.hypot(p.x - x, p.y - y) < 23)) continue
    spots.push({ x, y, yaw: (random() - 0.5) * 1.5 })
  }
  if (spots.length === 5) return spots
  return [[24, 42], [68, 38], [46, 60], [79, 73], [27, 82]]
    .map(([x, y]) => ({ x, y, yaw: random() - 0.5 }))
}

export function trayLayout(turn: number, roll: number, faces: string, held: number[]): Spot[] {
  const spots = scatter((turn * 4 + roll) * 100000 + Number(faces))
  held.forEach((index, slot) => {
    spots[index] = { x: 10 + 20 * slot, y: 10, yaw: 0 }
  })
  return spots
}
