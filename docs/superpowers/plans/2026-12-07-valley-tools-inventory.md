# 펨타듀 밸리 개편(도구 칸·휘두르기·가방·상점) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 늘 낚싯대를 든 낚시 게임 틀을 밸리 틀로 바꾼다. 도구 칸과 자동 바꿔 들기, 휘두르는 동작, 탭이 있는 가방, 상점에서 파는 농산물, '펨타듀 밸리'라는 이름이 들어간다.

**Architecture:** 모두 화면 코드다(서버 판정·세이브·`logic.version` 그대로). 들고 있는 도구와 휘두르기는 화면 상태다. 순수 모듈 `tools.ts`가 대상 → 도구 매핑, 휘두르기 박자, 전송 형식을 갖는다. 캐릭터 합성 `outfit.ts`는 낚싯대 자리에 도구 그림(`toolArt.ts`)을 칠한다. 친구에게는 위치 메시지의 `outfit` JSON에 `held` 키를, `show`에 휘두르기를 싣는다.

**Tech Stack:** React·TypeScript·Vitest, 픽셀 캔버스(`scene.ts`).

**Spec:** `docs/superpowers/specs/2026-12-07-valley-tools-inventory-design.md`

**브랜치·PR:**
- PR ① `feat/valley-tools`(main 위, 설계 커밋 포함): Task 1~4
- PR ② `feat/valley-inventory`(① 위): Task 5~7. ①이 먼저 main에 들어가면 main 위로 다시 쌓고 base를 main으로 바꾼다.

## Global Constraints
- 서버(`logic.ts`·`world`)·세이브·`logic.version`(40)은 바꾸지 않는다. `world` 재배포 없음.
- 도구 id: `rod` | `axe` | `pick` | `shovel`. 화면 이름 낚싯대·도끼·곡괭이·삽.
- 자동 바꿔 들기: `fish`·`drill` → rod, `node` res `tree`·`timber` → axe, `node` res `rock`·`iron`·`crystal`·`goldOre`·`gem` → pick, 농장 이랑(`farm` id `bed-N`) → shovel, 그 밖 → 그대로.
- 휘두르기: 도끼·곡괭이로 캘 때만. 들어 올리기 150ms(`player-cast*` 자세) → 내려치기 150ms(`player-reel*` 자세). 요청은 누르는 순간 보내고 동작을 기다리지 않는다. 걸으면 끊긴다.
- 숫자 1~4 = rod·axe·pick·shovel. 섬이 없으면 axe·pick·shovel 칸은 잠김("내 섬을 고르면 생겨요").
- 친구 전송: `outfit` JSON에 `held`(rod면 넣지 않는다), `show`에 `w:<axe|pick>`. 모르는 값은 rod·무시.
- 프로필·동상 캐릭터는 지금 그대로(낚싯대).
- 화면 문구 한국어, 화폐 JWD, 색은 토큰만(낚시 캔버스 안·`--px-*` 예외). 모바일 우선(폭 360px에서 아래 줄이 잘리지 않음).
- 플랫폼 코드에 게임별 분기 금지.
- 커밋 `type: 내용`, 꼬리말 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` · `Claude-Session: https://claude.ai/code/session_01T7oyVtqX26kZTYjNkn9zqs`. 푸시 전 `npm test && npm run typecheck && npm run build`.

## Review Focus
1. **도끼를 든 채 물 앞에서 낚시 버튼**: 한 번 누름에 낚싯대로 바꿔 들고 바로 던지고, 줄이 낚싯대 끝에서 나간다 → Task 4.
2. **휘두르는 동안 연타·걷기**: 같은 대상을 연달아 누르면 휘두르기가 처음부터 다시 시작하고 요청은 지금 규칙(busy)대로만 간다. 걸으면 동작이 끊기고 걷는 그림이 나온다 → Task 3·4.
3. **옛 화면을 쓰는 친구**: `outfit`에 `held`가 없거나 이상한 값이면 낚싯대로, `show`의 `w:` 뒤가 이상하면 무시한다 → Task 1.
4. **섬이 없는 사람**: 도구 칸 셋이 잠기고 숫자 2~4는 아무것도 하지 않는다. 가방의 재료·농산물·보석 탭은 안내 문구를 보인다 → Task 4·5.
5. **농장을 시작하지 않았거나 창고가 빈 사람의 상점**: 농산물 구역을 그리지 않는다. 한도를 넘는 판매는 출하함 때와 같은 안내와 금액이다 → Task 6.

---

## PR ① `feat/valley-tools`

### Task 1: 도구 모듈 `tools.ts`

**Files:**
- Create: `src/games/fishing/tools.ts`, `src/games/fishing/tools.test.ts`

**Interfaces:**
- Produces:
  - `type HeldTool = 'rod' | 'axe' | 'pick' | 'shovel'`
  - `TOOLS: readonly { id: HeldTool; name: string; key: '1' | '2' | '3' | '4' }[]` (순서 rod·axe·pick·shovel, 이름 낚싯대·도끼·곡괭이·삽)
  - `toolFor(i: Interaction): HeldTool | null` (`map.ts` `Interaction`. 위 매핑, 그 밖 null)
  - `swings(tool: HeldTool): boolean` (axe·pick만 true)
  - `SWING_BEAT_MS = 150`, `swingPhase(elapsedMs: number): 'raise' | 'strike' | null` (0 ≤ t < 150 raise, 150 ≤ t < 300 strike, 그 밖 null)
  - `withHeld(outfit: Outfit, held: HeldTool): Record<string, unknown>` (rod면 outfit 그대로, 아니면 `{ ...outfit, held }`), `heldOf(raw: unknown): HeldTool` (JSON 객체의 `held`가 axe·pick·shovel이면 그 값, 아니면 rod)
  - `encodeSwing(tool: 'axe' | 'pick'): string` → `w:axe`/`w:pick`, `parseSwing(s: string | undefined): 'axe' | 'pick' | null`

- [ ] **Step 1: 실패하는 시험** (`tools.test.ts`)
```ts
it('대상별 도구', () => {
  expect(toolFor({ kind: 'fish', spot: 'pier' })).toBe('rod')
  expect(toolFor({ kind: 'drill' })).toBe('rod')
  expect(toolFor({ kind: 'node', id: 'x', res: 'tree' })).toBe('axe')
  expect(toolFor({ kind: 'node', id: 'x', res: 'timber' })).toBe('axe')
  for (const res of ['rock', 'iron', 'crystal', 'goldOre', 'gem'] as const) expect(toolFor({ kind: 'node', id: 'x', res })).toBe('pick')
  expect(toolFor({ kind: 'farm', id: 'bed-3' })).toBe('shovel')
  expect(toolFor({ kind: 'farm', id: 'storage' })).toBeNull()
  expect(toolFor({ kind: 'shop' })).toBeNull()
  expect(toolFor(null)).toBeNull()
})
it('휘두르기 박자', () => {
  expect([0, 149, 150, 299, 300, -1].map(swingPhase)).toEqual(['raise', 'raise', 'strike', 'strike', null, null])
  expect(TOOLS.filter((t) => swings(t.id)).map((t) => t.id)).toEqual(['axe', 'pick'])
})
it('들고 있는 도구 전송: rod는 붙이지 않고, 모르는 값은 rod', () => {
  expect(withHeld(DEFAULT_OUTFIT, 'rod')).toEqual(DEFAULT_OUTFIT)
  expect(heldOf(JSON.parse(JSON.stringify(withHeld(DEFAULT_OUTFIT, 'axe'))))).toBe('axe')
  for (const bad of [null, 'axe', {}, { held: 'sword' }, { held: 3 }]) expect(heldOf(bad)).toBe('rod')
  expect(normalizeOutfit(withHeld(DEFAULT_OUTFIT, 'pick'))).toEqual(DEFAULT_OUTFIT) // 옷 해석은 held를 무시
})
it('휘두르기 show', () => {
  expect(parseSwing(encodeSwing('axe'))).toBe('axe')
  for (const bad of [undefined, '', 'w:', 'w:rod', 'w:sword', 'b:x:1:0']) expect(parseSwing(bad)).toBeNull()
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/tools.test.ts` → FAIL.
- [ ] **Step 3: 구현.** `logic.ts`·React를 import하지 않는다(순수). `parseShow`(`show.ts`)가 `w:`를 모르는 값으로 버리는지 확인하고, 그렇지 않으면 `parseShow`가 `w:`에 null을 돌려주게 한 줄 고친다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, `npm run typecheck`.
- [ ] **Step 5: 커밋** — `feat: 도구 칸 모듈(대상별 도구·휘두르기 박자·전송 형식)`

### Task 2: 캐릭터 합성에 도구 그림

**Files:**
- Create: `src/games/fishing/toolArt.ts`
- Modify: `src/games/fishing/outfit.ts` (`playerSprites`·`composePose`·캐시 키)
- Test: `src/games/fishing/outfit.test.ts`

**Interfaces:**
- Consumes: Task 1 `HeldTool`.
- Produces:
  - `toolArt.ts`: `TOOL_ART: Record<'axe' | 'pick' | 'shovel', Record<ToolPose, Record<'down' | 'side' | 'up', Layer>>>`. `ToolPose = 'hold' | 'raise' | 'strike'`. `Layer`는 `outfit.ts`가 쓰는 덧그림 형식이다. shovel은 hold만 쓰지만 세 자세를 모두 채운다.
  - `playerSprites(outfit: Outfit, held: HeldTool = 'rod'): Readonly<Record<string, Sprite>>`. 같은 15장 이름을 쓰고, 자세 이름이 그림을 정한다. 걷기·서기는 hold, `player-cast*`는 raise, `player-reel*`는 strike. 낚싯대 글자(`ROD_LETTERS`) 칸을 투명하게 하고 도구를 칠한다.
  - 캐시 키 `outfitKey(o) + '|' + held`.

- [ ] **Step 1: 실패하는 시험** (`outfit.test.ts`)
```ts
it('낚싯대는 지금과 똑같다', () => {
  expect(playerSprites(DEFAULT_OUTFIT, 'rod')).toEqual(playerSprites(DEFAULT_OUTFIT))
})
it('다른 도구를 들면 낚싯대 색 픽셀이 없고 도구 픽셀이 있다', () => {
  const rodColors = rodPaletteOf(DEFAULT_OUTFIT) // 시험 도우미: ROD_ART 기본 스킨의 r·R·g 색
  for (const held of ['axe', 'pick', 'shovel'] as const) {
    const s = playerSprites(DEFAULT_OUTFIT, held)
    for (const name of ['player-idle-down', 'player-walk-side-0', 'player-cast-up', 'player-reel-side']) {
      expect(colorsOf(s[name]).some((c) => rodColors.includes(c)), `${held} ${name}`).toBe(false)
      expect(colorsOf(s[name]).some((c) => toolColors(held).includes(c)), `${held} ${name}`).toBe(true)
    }
  }
})
it('도구 그림은 모든 자세·방향이 있고 16×24 안에 들어간다', () => {
  for (const t of ['axe', 'pick', 'shovel'] as const) for (const p of ['hold', 'raise', 'strike'] as const) for (const d of ['down', 'side', 'up'] as const) {
    const l = TOOL_ART[t][p][d]
    expect(l.y >= 0 && l.y + l.rows.length <= 24 && l.rows.every((r) => r.length <= 16)).toBe(true)
  }
})
it('도구마다 캐시가 따로다', () => {
  expect(playerSprites(DEFAULT_OUTFIT, 'axe')).not.toBe(playerSprites(DEFAULT_OUTFIT, 'pick'))
  expect(playerSprites(DEFAULT_OUTFIT, 'axe')).toBe(playerSprites(DEFAULT_OUTFIT, 'axe'))
})
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/outfit.test.ts` → FAIL.
- [ ] **Step 3: 구현.** 손 자리는 그 자세의 낚싯대가 몸과 닿는 칸이다(기본 그림의 낚싯대 글자 중 몸 쪽 끝). 도구는 손에서 낚싯대 방향으로 짧게(4~7픽셀) 뻗는다. 들어 올리기는 위·뒤, 내려치기는 앞·아래로 그린다. 옆 방향은 오른쪽을 보는 그림으로 그리고, 왼쪽은 기존처럼 뒤집는다. 색은 나무 자루(갈색 둘)와 쇠 머리(회색 둘), 테두리 `k`.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing/outfit.test.ts src/games/fishing/scene.test.ts` PASS(기존 동상·친구 시험 그대로).
- [ ] **Step 5: 커밋** — `feat: 캐릭터가 든 도구 그림(도끼·곡괭이·삽, 들기·들어올리기·내려치기)`

### Task 3: 장면 — 들고 있는 도구와 휘두르기

**Files:**
- Modify: `src/games/fishing/scene.ts` (`WorldScene`, `ScenePeer`, `poseFor`, 낚싯대 끝·줄 그리기)
- Test: `src/games/fishing/scene.test.ts`

**Interfaces:**
- Consumes: Task 1 `HeldTool`·`swingPhase`, Task 2 `playerSprites(outfit, held)`.
- Produces:
  - `WorldScene`에 `held?: HeldTool`(없으면 rod), `swingMs?: number | null`(휘두르기 시작 뒤 지난 ms, 없으면 null)
  - `ScenePeer`에 `held?: HeldTool`, `swingMs?: number | null`
  - `poseFor`: 걷지 않고 낚시 단계가 아닐 때 `swingPhase(swingMs)`가 raise면 `player-cast${suffix}`, strike면 `player-reel${suffix}`. 걷는 중이면 휘두르기를 무시하고 걷기 그림.
  - 낚싯대 끝(`rodTip`)·낚싯줄은 held가 rod일 때만.

- [ ] **Step 1: 실패하는 시험**
```ts
it('도끼를 들고 휘두르면 들어 올리기 → 내려치기 자세, 그 뒤 서기', () => {
  for (const [ms, name] of [[0, 'player-cast'], [160, 'player-reel'], [400, 'player-idle-down']] as const) {
    const { ctx } = drawScene({ held: 'axe', swingMs: ms })
    expect(lastPlayerSprite(ctx)).toBe(name) // 기존 시험 도우미 방식(그린 스프라이트 이름)
  }
})
it('걷는 중에는 휘두르기를 무시한다', () => {
  const { ctx } = drawScene({ held: 'pick', swingMs: 50, player: { ...PLAYER, moving: true } })
  expect(lastPlayerSprite(ctx)).toMatch(/^player-walk-/)
})
it('낚싯대가 아니면 낚싯줄·찌를 그리지 않는다', () => { /* held 'axe', phase 'idle' → 줄 rect 없음. held 'rod' 낚시 단계 기존 시험 그대로 */ })
it('친구도 들고 있는 도구·휘두르기로 그린다', () => { /* peer held 'axe' swingMs 160 → 그 친구 자리에 player-reel, playerSprites(outfit,'axe') 그림 */ })
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/scene.test.ts` → FAIL.
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing/scene.test.ts && npm run typecheck` PASS.
- [ ] **Step 5: 커밋** — `feat: 장면에서 들고 있는 도구와 휘두르기 그리기`

### Task 4: 화면 연결 — 도구 칸·자동 바꿔 들기·친구 전송

**Files:**
- Create: `src/games/fishing/ToolBar.tsx`, `src/games/fishing/ToolBar.test.tsx`
- Modify: `src/games/fishing/Game.tsx` (들고 있는 도구 상태·행동·단축키·아래 줄·위치 메시지), `src/games/fishing/fishing.css`
- Test: `src/games/fishing/Game.test.tsx`

**Interfaces:**
- Consumes: Task 1~3.
- Produces:
  - `ToolBar({ held, tiers, locked, onPick }: { held: HeldTool; tiers: { rod: string; axe: number | null; pick: number | null; shovel: number | null }; locked: boolean; onPick(t: HeldTool): void })`. 네 칸이고 칸마다 그림(작은 캔버스 또는 기존 아이콘 방식)·이름·단계(rod는 장착 낚싯대 짧은 이름)가 있다. tier가 null이면 잠긴 칸이고 `title`·`aria-label`에 "내 섬을 고르면 생겨요"를 단다. 고른 칸은 `aria-pressed`. 단축키 숫자를 작은 글자로 보인다.
- 규칙:
  - Game 상태 `held: HeldTool`(처음 rod), `swingAt: number | null`(휘두르기 시작 시각).
  - 행동 버튼: `toolFor(interaction)`이 null이 아니고 잠기지 않았으면 `held`를 바꾼다. 그다음 지금 행동을 그대로 한다(같은 누름). 대상이 `node`이고 `swings(tool)`이면 `swingAt = now`, 요청(`gatherNode`·폐광 캐기)은 동시에 보낸다.
  - 숫자 키 1~4(e.code `Digit1`~`Digit4`, 입력칸에 초점이 있으면 무시), 칸 누르기: 잠기지 않은 도구로 `held`를 바꾼다.
  - 아래 줄: "가방 n/칸" 자리에 `ToolBar`를 둔다(폐광 층 이름은 그대로 앞에 둔다). 물고기 칸 수는 가방 버튼 옆 작은 숫자로 남긴다(PR ②에서 물고기 탭으로 옮긴다).
  - 위치 메시지: `outfit: JSON.stringify(withHeld(outfitOf(view), held))`, 휘두르는 300ms 동안 `show: encodeSwing(held)`. 자랑·말풍선을 보이는 중이면 휘두르기는 싣지 않는다. 받는 쪽은 `heldOf(JSON.parse(o.outfit))`이고 `parseSwing(o.show)`가 값이면 받은 시각부터 swingMs를 잰다.
  - 걷기 입력이 들어오면 `swingAt = null`.
  - 프로필·동상은 손대지 않는다.

- [ ] **Step 1: 실패하는 시험**
```tsx
// ToolBar.test.tsx
it('네 칸, 고른 칸 표시, 잠긴 칸은 못 고른다', () => {
  const onPick = vi.fn()
  render(<ToolBar held="axe" tiers={{ rod: '대나무', axe: 2, pick: null, shovel: null }} locked={false} onPick={onPick} />)
  expect(screen.getByRole('button', { name: /도끼/ }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: /곡괭이/ })); expect(onPick).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /곡괭이/ }).getAttribute('title')).toContain('내 섬을 고르면 생겨요')
  fireEvent.click(screen.getByRole('button', { name: /낚싯대/ })); expect(onPick).toHaveBeenCalledWith('rod')
})
// Game.test.tsx (기존 낚시·섬 시험 도우미로)
it('나무 앞에서 한 번 누르면 도끼로 바꿔 들고 바로 채집 요청을 보낸다', async () => { /* rpc 기록에 gather 1번, 장면 입력 held 'axe', swingMs 0 근처 */ })
it('도끼를 든 채 물 앞에서 누르면 낚싯대로 바꿔 들고 바로 던진다', async () => { /* 한 번 누름 → phase charging, held 'rod' */ })
it('숫자 키로 도구를 고르고, 섬이 없으면 2~4는 무시', async () => { /* Digit2 → held 'axe'(섬 있음) / 섬 없음 → rod 그대로 */ })
it('위치 메시지에 held와 휘두르기를 싣고, 친구의 held·휘두르기를 장면에 넘긴다', async () => { /* 보낸 payload.outfit JSON의 held 'pick', show 'w:pick' / 받은 peer outfit held 'axe' → 장면 peer.held 'axe' */ })
```
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/ToolBar.test.tsx src/games/fishing/Game.test.tsx` → FAIL.
- [ ] **Step 3: 구현.** 아래 줄 CSS는 폭 360px에서 도구 칸 넷 + 메뉴 버튼이 두 줄 이내로 들어가게 한다(도구 칸 지름 32px 안팎, 기존 `.fish-menu` 줄바꿈 규칙을 따른다). 터치 행동 버튼 이름표(`--px-*` 글상자)는 그대로 둔다.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck && npm run build` PASS.
- [ ] **Step 5: 커밋·PR ①** — `feat: 도구 칸과 자동 바꿔 들기, 친구에게 들고 있는 도구·휘두르기 보이기`. `npm test` 뒤 푸시, PR(base main). 본문: 화면만 바뀌고 world 재배포가 없다는 것, 미리보기에서 볼 것(나무·바위 앞 한 번 누름, 낚시, 숫자 키, 폰 아래 줄, 친구 두 창).

---

## PR ② `feat/valley-inventory`

### Task 5: 가방 탭

**Files:**
- Modify: `src/games/fishing/Menus.tsx` (`BagPanel` → 탭 다섯), `src/games/fishing/Game.tsx` (가방 열기·탭 기억·아래 줄 물고기 숫자 제거)
- Test: `src/games/fishing/Menus.test.tsx`(또는 BagPanel 시험 파일), `Game.test.tsx`

**Interfaces:**
- Consumes: Task 4 `ToolBar`(도구 탭 위에 같은 칸을 크게).
- Produces: `BagPanel`에 `tab: BagTab`·`onTab(t: BagTab)`, `held`·`onPickTool`·`tiers` 더함. `type BagTab = 'tools' | 'fish' | 'mats' | 'produce' | 'gems'`. 탭 이름: 도구 · `물고기 ${n}/${칸}` · 재료 · 농산물 · 보석. 기존 물고기 기능(잠금·버리기·자랑·분쇄·기증·추출·옷장)은 fish 탭에, `EconSection`은 tools 탭에. 쓰레기통(`discardAt='trash'`)은 탭 없이 지금처럼 물고기 버리기만.
  - mats: `view.isle.mats`의 나무·돌·철·수정·금광석(0도 보인다), 섬이 없으면 "내 섬을 고르면 생겨요".
  - produce: `view.farm` 창고 품목과 개당 판매가(`itemSale`), 아래 "마을 상점에서 팔 수 있어요". 농장이 없으면 "농장을 시작하면 생겨요".
  - gems: 폐광 보석 개수·개당 값(`GEMS`), 없으면 "폐광에서 캐면 생겨요".
  - 마지막 탭은 Game 상태로 기억한다(세션 안에서만). 처음 탭은 fish.

- [ ] **Step 1: 실패하는 시험** — 탭 다섯이 보이고 기본 fish. 탭을 누르면 내용이 바뀐다. mats는 나무 85 같은 개수를 보인다. 섬이 없으면 재료 안내. produce는 창고 품목 이름·개수·판매가를 보인다. gems는 개수. 쓰레기통 모드에는 탭이 없다. 다시 열면 마지막 탭이 열린다.
- [ ] **Step 2: 실패 확인** — `npx vitest run src/games/fishing/Menus.test.tsx` → FAIL.
- [ ] **Step 3: 구현.** 탭은 기존 패널 탭 모양(같은 파일·`IslePanels`의 탭 버튼이 있으면 그 클래스)을 따른다.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck` PASS.
- [ ] **Step 5: 커밋** — `feat: 가방을 도구·물고기·재료·농산물·보석 탭으로`

### Task 6: 상점 농산물 판매 · 출하함 없애기

**Files:**
- Create: `src/games/fishing/ProduceSell.tsx` (출하함 창 내용을 상점 구역으로 옮김)
- Modify: `src/games/fishing/Menus.tsx` (`ShopPanel`에 `onSellProduce`·`farm`·`farmRate`·`now`), `src/games/fishing/FarmPanels.tsx` (`FarmBinPanel` 삭제, "출하할 돼지" → "다 자란 돼지"), `src/games/fishing/Game.tsx` (`farmBin` 메뉴·라벨 삭제, 상점에 연결), `src/games/fishing/maps/farm.ts` (`FARM_BIN`·고정물 삭제, (17, 21)을 둘레와 같은 걷는 맨땅으로), `src/games/fishing/farmArt.ts`(출하함 그림 삭제)
- Test: `FarmPanels.test.tsx`(출하함 시험을 `ProduceSell.test.tsx`로 옮김), `Menus.test.tsx`, `maps/*.test.ts`, `shoreWalk.test.ts`

**Interfaces:**
- Consumes: 기존 `sellQuote`·`marginLeft`(`farm/sell.ts`), `farmSell` 행동(`items`, `seen`).
- Produces: `ProduceSell({ farm, now, econRate, busy, onSell }: { farm: FarmState; now: number; econRate: number; busy: boolean; onSell(items: Partial<Record<ItemId, number>>, seen: number): void })`. 창고에 팔 품목이 없으면 null. 머리글 "농산물 팔기", 오늘 남은 이익 한도, 품목별 팔기·모두 팔기, 한도를 넘으면 씨앗값만 준다는 안내. 문구는 지금 출하함 창 그대로.

- [ ] **Step 1: 실패하는 시험** — 출하함 창의 기존 시험을 `ProduceSell`로 옮겨 그대로 통과시킨다. 그에 더해: 상점 창에 농산물이 있으면 「농산물 팔기」 구역, 없거나 농장이 없으면 없음. 모두 팔기 → `onSell`이 출하함 때와 같은 `items`·`seen`. 농장 맵에 `farm` 고정물 `bin`이 없음. (17, 21)이 걸을 수 있음. 우리 창 문구 "다 자란 돼지".
- [ ] **Step 2: 실패 확인** — 해당 시험 FAIL.
- [ ] **Step 3: 구현.** 서버 `logic.ts`에서 고정물 id `bin`을 찾아 쓰는 곳이 없는지 먼저 `grep`으로 확인한다. 있으면 멈추고 보고한다.
- [ ] **Step 4: 통과 확인** — `npx vitest run src/games/fishing && npm run typecheck` PASS(`shoreWalk`·맵 시험 포함).
- [ ] **Step 5: 커밋** — `feat: 농산물은 마을 상점에서 판다, 농장 출하함 없앰`

### Task 7: 이름 '펨타듀 밸리'와 문서

**Files:**
- Modify: `src/games/fishing/manifest.ts`(`name`), `src/platform/board/docs/index.ts`(분류 '펨타듀 밸리', `updated`), 이름 문자열을 쓰는 시험(`HomePage.test.tsx`·`Layout.test.tsx`·`pages.test.tsx`·`hallOfFame.test.ts`·`AdminGoldSection.test.tsx`·게시판 시험), `docs/deploy-checklist.md`, 가이드북 `fishing-guide.wiki`·`farm-guide.wiki`, `CLAUDE.md`(낚시 줄에 도구 칸·가방 탭·상점 농산물 한 줄)
- Test: 위 시험들

**Interfaces:** 없음(문자열·문서).

- [ ] **Step 1: 실패하는 시험** — 이름을 기대하는 시험 문자열을 '펨타듀 밸리'로 먼저 바꾼다(홈 지역 이름·들어가기 링크·게임 목록 첫 줄·명예의 전당 제목·관리자 골드 "게임 안 · 펨타듀 밸리"·게시판 분류).
- [ ] **Step 2: 실패 확인** — `npx vitest run src/platform src/games/registry.test.ts` → FAIL.
- [ ] **Step 3: 구현과 문서.** 가이드북에 「도구와 가방」 문단(도구 칸·숫자 키·자동 바꿔 들기·휘두르기·가방 탭), 농산물은 마을 상점에서 판다는 것(농장 가이드북 출하함 문단 고침), 머리말 버전 줄. 배포 체크리스트의 게임 이름 문구.
- [ ] **Step 4: 통과 확인** — `npm test && npm run typecheck && npm run build` PASS.
- [ ] **Step 5: 커밋·PR ②** — `feat: 이름을 펨타듀 밸리로, 가이드북·규칙 문서`. 푸시, PR(base `feat/valley-tools`, ①이 머지됐으면 main). 본문: world 재배포 없음, 미리보기 확인(가방 탭, 상점 농산물 팔기, 농장 출하함 자리 걷기, 게임 이름).
