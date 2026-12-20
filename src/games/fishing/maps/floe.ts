// 유빙 바다 맵(floe, 기능 플래그 REGION_FLAGS.floe). 순수 모듈. 갯바위 방파제에서 쇄빙선으로 가는 북쪽 바다
// (기획 https://claude.ai/artifact/MBiFuCFUYCHaYU3wusaicP 「유빙 바다」).
// 남쪽에 눈 덮인 바위섬(s 눈·A 눈 소나무·o 바위), 섬 동쪽 선착장(K)에 쇄빙선이 닿는다. 섬에서 북쪽으로 얼음판(i, 가는 눈 테두리 s)이
// 이어지고, 맨 북쪽 큰 얼음판 끝 너머는 검푸른 물골(v)이다. 둘레에 작은 얼음판이 떠 있다(동쪽 것은 건너갈 수 없다).
// 얼음 구멍은 뚫지 않는다(spots에 hole이 없다).
import { defineMap } from '../map.ts'

// 테두리는 바다(~)·물골(v)이라 걸을 수 없다. 배로만 오간다.
// 앞바다는 섬·얼음판 가에서 파란 바다(~)를 보면, 얼음 물골은 북쪽 얼음판 끝에서 검푸른 물(v)을 보면 낚는다.
export const FLOE = defineMap('floe', [
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv',
  'vvvvvvvvvvvvvvvvvvvvvvvvvvvvsssssssvvvvvvvvvvvvv',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~sssssssssss~~~~~~~~~~~',
  '~~~~~~~~~~~sss~~~~~~~~~~~sssisiiiiisss~~~~~~~~~~',
  '~~~~~~~~~sssssss~~~~~~~~~ssiiiiiiiiiss~~~~~~~~~~',
  '~~~~~~~~sssisisss~~~~~~~~ssiiiiiiiisss~~~~~~~~~~',
  '~~~~~~~ssiiiiiiiss~~~~~~~~sssssssssss~~~~~~~~~~~',
  '~~~~~~~~sssiiisss~~~~~~~~~sssssssss~~~~~~~~~~~~~',
  '~~~~~~~~~sssssss~~~~~s~~~~s~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~sss~ssssssssssss~~~~~~~~~~~sssss~~~~~',
  '~~~~~~~~~~~~~~sssssssisssssss~~~~~~sssssssss~~~~',
  '~~~~~~~~~~~~~ssiiiiiiiiiiiisss~~~~~~ssiiiiiss~~~',
  '~~~~~~~~~~~~~ssiiisiiiiiiiiiss~~~~~~~sssssss~~~~',
  '~~~~~~~~~~~~ssiiiiiiiiiiiiiiiss~~~~~~~sssss~~~~~',
  '~~~~~~~~~~~~~ssiiiiiiiiisiiiss~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~sssiiiiiiiiiiisss~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~ssssssiiiiissss~~~~~~~~~~~~~~~~~~~',
  '~~~~~o~~~~~~~~~~sssssiiisss~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~ssiss~~~~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~ssssiiissss~~~~~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~ssAssAsiiiiisoAssss~~~~~~~~~~~~~~~~',
  '~~~~~~~~~~~sssssssssssssssssssssss~~~~~~~~~~o~~~',
  '~~~~~~~~~sssssssssAossAssAssAsssssss~~~~~~~~~~~~',
  '~~~o~~~~ssAoAssssssssssssssAssssssAss~~~~~~~~~~~',
  '~~~~~~~~ssssssssssAsssssoAsAosssossssKKK~~~~~~~~',
  '~~~~~~~sssosossosssssssAssssAsssossAsA~~~~~~~~~~',
  '~~~~~~ossAossossssssssssssAsAssssssss~~~~~~~~~~~',
  '~~~~~ssossAssssssosssssssssssssssssss~~~~~~~o~~~',
  '~~~~ssAssssossssssssAssossosAossssss~~~~~~~~~~~~',
  '~~~~~sssAsssssssossAAssssAosssssss~~~~~~~~~~~~~~',
  '~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~',
], {
  snowy: true,
  spots: { water: 'coast', deep: 'pack' },
  // 쇄빙선: 섬 동쪽 선착장 끝에서 오른쪽(배)을 보면 갯바위로. 갯바위에서 오면 선착장 한 칸 안쪽에 내린다
  docks: [{ front: { tx: 39, ty: 29, facing: 'right' }, target: 'cape', entry: { tx: 44, ty: 31, facing: 'down' }, boat: { tx: 40, ty: 29 } }],
  // 순간이동기: 섬 가운데 눈밭
  teleporter: { tiles: { tx: 16, ty: 27, w: 2, h: 2 }, front: { tx: 16, ty: 29, facing: 'down' } },
  // 다른 맵과 붙지 않는 먼 북쪽 바다(배로만)
  world: { tx: 96, ty: -200 },
})
