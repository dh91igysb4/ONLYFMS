// 난파선 앞바다 맵(wreck). 순수 모듈. 섬 남쪽 두 번째 선착장에서 원양 어선을 사면(150,000G, 백골 낚싯대 이상) 배로 간다.
// 사방이 바다(~). 한가운데 살짝 기울어진 큰 난파선(뾰족한 뱃머리가 북쪽 선착장에 닿고 선미는 남쪽 심해에 걸친다): 갑판(e)은 걷고, 선체 옆판(n)·부러진 돛대(M)는 막는다.
// 북쪽 얕은 바다는 wreck 자리, 남쪽 검푸른 심해(v)는 abyss 자리 — 심해는 선미 갑판 끝에서만 보인다.
import { defineMap } from '../map.ts'

/**
 * 선체 모양(돌려 보는 시점의 배 윤곽, scene.ts shipOf): 칸 줄 가운데 y(칸 단위)마다 반폭 hw, 가운데 x = X0 + (y − Y0) × TILT.
 * 아래 칸(옆판 n = 가운데에서 hw−1 ~ hw, 갑판 e = hw−1 안쪽)도 이 모양에서 나왔다. 뱃머리 끝은 선착장(K) 바로 아래, 선미는 평평한 고물
 */
export const WRECK_HULL = {
  x0: 24,
  y0: 5.5,
  tilt: 0.07,
  rows: [[5.0, 0.4], [5.5, 1.0], [6.5, 1.8], [7.5, 2.6], [8.5, 3.3], [9.5, 3.9], [10.5, 4.4], [11.5, 4.8], [12.5, 5.2], [25.5, 5.2], [26.5, 5.1], [27.5, 4.9], [28.5, 4.6], [29.5, 4.2], [30.5, 3.7], [31.0, 3.5]],
} as const

// 테두리는 모두 바다·심해라 걸을 수 없다. 걸어서 나가는 출구는 없고 뱃머리 선착장(K)에서 배로만 섬에 돌아간다.
// 얕은 바다는 뱃머리·선착장·부서진 난간 틈(옆판이 빠진 칸)·갑판에 뚫린 구멍에서 낚는다.
// 순간이동기(tx 22~23, ty 15~16)는 갑판 가운데.
export const WRECK = defineMap('wreck', [
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~K~~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~o~~~~~~~~~~~~~~~~en~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~neen~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~neeen~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~neeeeen~~~~~~~~~~~~o~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeen~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~o~~~~~~~neeMeeeen~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~eeeeeeen~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~eeeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~neeeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~neeeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~neeeeeeeeen~~~~~~~~~~~~~o~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeee~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~o~~~~~~~~~~neeeeeeee~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeMeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeeen~~~~~~~~o~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeeen~~~~~~~~~~~~~~~~~~',
  '~~~~o~~~~~~~~~~~~~~~neeeee~~een~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeee~ee~~~~~~~~~~~~~~o~~~',
  '~~~~~~~~~~~~~~~~~~~~neeeeeeeeen~~~~~~~~~~~~~~~~~',
  'vvvvvvvvvvvvvvvvvvvvvneeeeeeenvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvneeeeeeenvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvneeeeeeenvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvneeeeenvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
], {
  spots: { water: 'wreck', deep: 'abyss' },
  // 섬 남쪽 선착장 한 칸 안쪽(뭍 쪽)에 내린다
  docks: [{ front: { tx: 23, ty: 3, facing: 'right' }, target: 'island', entry: { tx: 30, ty: 29, facing: 'up' }, boat: { tx: 24, ty: 3 } }],
  teleporter: { tiles: { tx: 22, ty: 15, w: 2, h: 2 }, front: { tx: 22, ty: 17, facing: 'down' } },
  world: { tx: 380, ty: 1100 },
})
