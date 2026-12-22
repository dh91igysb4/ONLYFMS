// 게임 약속 타입 (설계 §4.1, §4.2). 외부 의존 없음 (Deno 호환).
import type { FreeGold } from './economy.ts'

/** 서버가 넘기는 시각 정보(밀리초). 자유 플레이에서는 브라우저 시각을 쓴다. */
export type Ctx = { now: number; startedAt: number; deadline: number | null }

/** 모든 게임이 반드시 처리해야 하는 플랫폼 행동 */
export type PlatformAction = { type: 'give_up' }

export interface GameLogic<Puzzle, Action, State, PublicState> {
  /** 판정 규칙을 바꿀 때마다 1씩 올린다 (4.5) */
  version: number
  /** 난수 함수와 설정으로 문제 하나를 고른다 */
  pickPuzzle(rng: () => number, options: Record<string, string>): Puzzle
  /** 문제의 고유 키. 같은 문제가 반복 출제되지 않게 하는 데 쓴다 */
  puzzleKey(puzzle: Puzzle): string
  initState(puzzle: Puzzle, ctx: Ctx): State
  /**
   * 행동 하나를 적용한다. 잘못된 행동이면 error를 돌려주고 상태는 바뀌지 않는다.
   * error가 영문 소문자 코드(`^[a-z0-9_]+$`)가 아니면 화면에 그대로 보인다(한국어 문장으로 쓴다). 코드면 일반 문구가 뜬다.
   * now: 처리 시각(ms). `duel` 함수는 서버 시각, 한 화면 대전은 `Date.now()`를 넘긴다(시간제 경기 등). 쓰지 않는 게임은 무시한다.
   */
  apply(
    puzzle: Puzzle,
    state: State,
    action: Action | PlatformAction,
    ctx: Ctx,
  ): { state: State } | { error: string }
  isFinished(state: State, ctx: Ctx): boolean
  /** 0~scoreMax(기본 10)점. 끝나지 않은 상태에서는 "지금 포기했다면 받을 점수"를 돌려준다 */
  score(state: State, ctx: Ctx): number
  /** 동점 처리용 행동 수 (보통 추측 횟수) */
  actionCount(state: State): number
  /** 정답을 빼고 브라우저에 보낼 수 있는 상태 */
  publicState(state: State): PublicState
  /** 끝났을 때 공개할 정답 정보 */
  reveal(puzzle: Puzzle): unknown
}

export type ManifestOption = {
  key: string
  label: string
  choices: { value: string; label: string }[]
  default: string
  /** 상점 품목을 고르는 옵션. 경쟁 모드(데일리·대회·대전)는 값을 default로 고정한다(`pinShopOptions`) */
  shop?: true
}

/** 게임 목록 구역 주제. 새 주제는 여기와 `src/platform/games/sections.ts`의 TOPIC_TITLES에 함께 더한다 */
export type GameTopic = 'football'

export type Manifest = {
  id: string
  name: string
  /** 좁은 자리(머리글 밸리 버튼 등)에 쓰는 짧은 이름. 없으면 name */
  shortName?: string
  description: string
  hidden: boolean
  modes: { daily: boolean; contest: boolean; free: boolean }
  puzzleSource: 'generate' | 'bank'
  /**
   * 데일리 제한 시간(초). 처음 연 순간(attempts.started_at)부터 센다. null이면 그날 자정까지.
   * 끝나면 서버가 그 시점 점수("지금 포기했다면 받을 점수")로 확정한다. 대회에는 적용하지 않는다.
   */
  dailyTimeLimitSec: number | null
  options: ManifestOption[]
  /** 상점에서 파는 품목. option은 `shop: true` 옵션의 key, items는 그 choices와 같은 id 집합 */
  shop?: { option: string; items: { id: string; price: number }[] }
  /** 생략하면 'solo'. 대전 게임은 'duel' (대전 설계 §3), 저장이 이어지는 지속형 게임은 'world', 여러 명 방 게임은 'multi' */
  category?: 'solo' | 'duel' | 'world' | 'multi'
  /** 게임 목록에서 묶는 주제(`src/platform/games/sections.ts`). 생략하면 "다른 게임" */
  topic?: GameTopic
  /** 지속형(world) 게임이 남기는 기록 종류. key는 `WorldRecord.key`와 맞고 게임 안에서 유일하다 */
  records?: { key: string; label: string; unit?: string }[]
  /** 지속형 게임이 프로필 요약 탭에 캐릭터를 보여 준다(`WorldLogic.avatar`·`getAvatarComponent`와 함께). label은 제목 */
  avatar?: { label: string }
  /** 지속형 게임이 메인 화면 미리보기를 그린다(`getWorldPreview`와 함께). 메인 미리보기 설계 §5.1 */
  preview?: true
  /**
   * 대전 게임 설정: 턴 시간 선택지(초)와 한 화면 대전 지원 여부.
   * prepare: 판 준비 RPC 이름(`^[a-z_]+$`). 있으면 대국을 시작할 때 `public.<prepare>(options jsonb)`를 불러
   * 결과를 `DuelLogic.init`의 세 번째 인자로 넘긴다(서버는 join 트랜잭션 안에서, 한 화면 대전은 브라우저에서 `p_options`로).
   * realtime: 있으면 실시간 대전(레이싱 설계 §7). 턴 흐름 대신 브라우저가 실시간으로 진행하고, `turnSeconds`의 하나뿐인
   * 선택지가 대국 마감이다(출발 = 시작 + startDelaySec). 결과는 duel 함수 `report`(로직 `report`·`reportTimeout`)로 판정한다.
   * 화면은 `getRealtimeComponent`, 연습은 `/duel/practice/:game`.
   */
  duel?: {
    turnSeconds: { choices: number[]; default: number }
    sameScreen: boolean
    prepare?: string
    realtime?: { raceSeconds: number; startDelaySec: number }
  }
  /**
   * 멀티(방) 게임 설정(멀티 설계 §2): 방 최대 인원(2~6), 판 시작 뒤 출발까지(초), 경주 길이(초),
   * 판 마감(시작부터 초, 지나면 보고 안 한 좌석은 `reportTimeout`). 화면은 `getMultiComponent`.
   * 방 설정은 manifest `options`(맵·차 등, 플랫폼은 내용을 모른다).
   */
  multi?: {
    maxPlayers: number
    startDelaySec: number
    raceSeconds: number
    matchSeconds: number
    /**
     * 판 전 고르기 단계(차 고르기 설계 docs/superpowers/specs/2026-12-08-multi-car-select-design.md): 방장이 시작하면
     * 모두가 option의 값을 하나씩 고르고 준비한다. option: manifest options의 key, free: 그 옵션에서 "각자 고름" 값
     * (방 설정이 다른 값이면 모두 그 값으로 고정), seconds: 고르기 제한 시간. 고른 값은 `MultiLogic.init`의 picks.
     * 고르는 화면은 `getMultiPickComponent`
     */
    pick?: { option: string; free: string; seconds: number }
    /**
     * 혼자 연습(펨트랩 설계 §8): 게임 탭에 「혼자 연습」 줄을 두고 `/play/:game/practice`가 `getMultiComponent`를
     * `mode: 'practice'`로 띄운다(기록·골드 없음)
     */
    practice?: boolean
    /** 타임어택 기록(설계 §2.4): 틱 단위(초당)와 기록을 받는 코스. 명예의 전당이 코스마다 게시판을 그린다 */
    timeAttack?: { tickHz: number; courses: { key: string; label: string }[] }
  }
  /** false면 명예의 전당(게시판·마을회관 액자)에 게시판을 두지 않는다. 점수가 뜻이 없는 둘러보기 게임용 */
  fame?: false
  /**
   * 로그인 없이 누구나 여는 보기 전용 주소 `/view/<id>`를 둔다(화면은 `getPublicView`). 숨김 게임은 둘 수 없다.
   * 서버를 부르지 않고 기록·골드도 없으므로, 화면은 공개 정적 자료만 읽어야 한다.
   */
  publicView?: true
  /**
   * 자유 플레이 기록을 보여 주는 방식. 생략하면 'solve'(정답·정답률·연속).
   * 'score'는 점수 게임: 리더보드는 플레이·평균·최고만, 최고 점수 순으로 고정한다.
   */
  freeStats?: 'solve' | 'score'
  /** 점수 게임 리더보드에서 플레이·평균을 빼고 최고 점수만 보여 준다 (`freeStats: 'score'`일 때만 뜻이 있다) */
  freeBestOnly?: boolean
  /**
   * 자유 플레이 점수의 상한(기본 10). 10이 아니면 자유 플레이 전용 점수 게임(`freeStats: 'score'`,
   * 데일리·대회 끔)이어야 한다. DB `game_modes.score_max`와 같아야 하며 트리거가 상한을 지킨다.
   */
  scoreMax?: number
  /** 자유 플레이 점수를 화면에 보일 소수 자릿수(기본 2). 거리처럼 정수 점수면 0 */
  scoreDecimals?: 0 | 1 | 2
  /**
   * 자유 플레이 골드(지갑 설계 §7). 점수 × perPoint(선택한 경우 scoreMidpoint 곡선 적용)를 내리고 playCap으로 제한한다.
   * 직전 판과 간격이 minPlaySec 미만이면 지급하지 않는다. 진행 배율과 활동 한도를 적용한다.
   * DB game_modes.gold_*와 같아야 한다(registry.test.ts). 없으면 지급 없음. 수치는 게임별 gold.test.ts가 운영 실측 한 판 시간·점수로 econRate(0) ±20%를 지킨다
   */
  gold?: FreeGold
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GameModule = { manifest: Manifest; logic: GameLogic<any, any, any, any> }

// ---- 대전(1v1) 게임 계약 (대전 설계 §3) ----

export type Seat = 0 | 1

/** void: 판정할 수 없는 끝(실시간 대전의 엇갈린 기록·둘 다 미완주). 핸들러가 무효(판돈 환불, Elo 없음)로 끝낸다 */
export type DuelResult = { over: false } | { over: true; winner: Seat | null; scores?: [number, number]; void?: true }

export interface DuelLogic<State, Action, View> {
  /** 규칙을 바꿀 때마다 1씩 올린다 */
  version: number
  /** prepared: manifest `duel.prepare` RPC의 결과(없으면 undefined). 쓰지 않는 게임은 무시한다 */
  init(rng: () => number, options: Record<string, string>, prepared?: unknown): State
  /** 지금 행동할 좌석 */
  toMove(state: State): Seat
  /**
   * 행동 하나를 적용한다. 잘못된 행동이면 error를 돌려주고 상태는 바뀌지 않는다.
   * error가 영문 소문자 코드(`^[a-z0-9_]+$`)가 아니면 화면에 그대로 보인다(한국어 문장으로 쓴다). 코드면 일반 문구가 뜬다.
   * now: 처리 시각(ms). `duel` 함수는 서버 시각, 한 화면 대전은 `Date.now()`를 넘긴다(시간제 경기 등). 쓰지 않는 게임은 무시한다.
   */
  apply(state: State, seat: Seat, action: Action, rng: () => number, now?: number): { state: State } | { error: string }
  /**
   * 시간 초과 시 서버가 대신 적용할 "다음 행동" 하나. 아직 보이지 않는 난수(주사위)에 의존하지 않는다.
   * 서버는 이를 apply하고 turnNo가 바뀌거나 게임이 끝날 때까지 다시 부른다(턴당 최대 8번).
   * 행동마다 새 rng를 쓴다.
   */
  timeoutAction(state: State): Action
  /**
   * 선택: 좌석별 차례 시간(초). 있으면 `duel` 함수가 다음 차례 마감을 대국 차례 시간(base) 대신 이 값으로 잡는다
   * (1초 이상, base의 3배 이하로 자른다). 없으면 base. 실시간 대전은 쓰지 않는다.
   */
  turnSecondsFor?(state: State, seat: Seat, base: number): number
  /** 진행도(채운 칸 수 등). 턴이 끝났는지와 연속 시간 초과를 판단하는 데 쓴다 (설계 §3.2) */
  turnNo(state: State): number
  result(state: State): DuelResult
  /**
   * 브라우저에 보낼 상태. viewer가 null이면 관전자(또는 끝난 대국).
   * ended: 플랫폼이 대국을 끝냈다(대국 status가 active가 아님 — 기권·시간 초과 패·무효 포함, 같은 화면은 result.over).
   * result가 아직 진행 중이어도 끝난 화면을 보여 줄 수 있다. 쓰지 않는 게임은 무시한다.
   */
  view(state: State, viewer: Seat | null, ended?: boolean): View
  /**
   * 실시간 대전(manifest `duel.realtime`)만: 한 좌석의 결과 보고를 적용한다. 차례·action_no 검사 없이 받는다.
   * 같은 좌석의 두 번째 보고 같은 잘못된 보고는 error(영문 코드)를 돌려주고, 핸들러가 409 그 코드로 거절한다.
   */
  report?(state: State, seat: Seat, payload: unknown): { state: State } | { error: string }
  /** 실시간 대전만: 대국 마감까지 보고하지 않은 좌석 대신 핸들러가 `report`에 넘길 값(미완주) */
  reportTimeout?(state: State): unknown
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type DuelModule = { manifest: Manifest; logic: DuelLogic<any, any, any> }

// ---- 지속형(world) 게임 계약: 저장이 이어지는 게임 ----
//
// 지속형 게임 공통 규칙(설계 docs/superpowers/specs/2026-11-23-wallet-design.md §6):
// 골드는 세이브에 두지 않는다. 플랫폼 지갑이 원본이고 게임은 ctx.gold를 읽고 증감만 돌려준다.
// 지갑을 쓰는 게임은 `wallet: true`를 둔다. 없으면 world 핸들러는 지갑을 잠그지도 읽지도 않고,
// ctx.gold는 0, 응답에 최상위 gold가 없다(지갑 이전 전의 게임이 그대로 동작하게).

/** 서버가 넘기는 시각(밀리초), 난수 함수, 지갑 잔액(잠근 뒤 읽은 값. `wallet`이 없는 게임은 0) */
export type WorldCtx = { now: number; rng: () => number; gold: number; econRate?: number; donated?: number }

/** 게임이 남기는 기록 하나. key는 manifest.records의 key와 맞는다 */
export type WorldRecord = { key: string; value: number; detail?: string }

export interface WorldLogic<State, Action, View> {
  /** 규칙·저장 형식을 바꿀 때마다 1씩 올린다 */
  version: number
  /** 플랫폼 지갑을 쓴다. true면 핸들러가 지갑을 잠그고 ctx.gold를 채우며 apply의 gold를 장부에 반영한다 */
  wallet?: boolean
  init(): State
  /** 옛 버전 state를 현재 형식으로. 모르는 값은 기본값으로 채우고 던지지 않는다 */
  migrate(state: unknown, fromVersion: number): State
  /**
   * 행동 하나를 적용한다. 잘못된 행동이면 error를 돌려주고 상태는 바뀌지 않는다.
   * gold: 이 행동의 골드 증감(정수). 생략하면 0. 지출은 ctx.gold로 먼저 검사해 not_enough_gold를 돌려준다.
   * baseGold: 농사 기본 수입(0 이상 정수, 지갑 게임만). 활동 한도를 거치지 않고 reason `farm`으로 들어간다(밸리 경제 설계 §6).
   * rewardGold: 한 번뿐인 보상(업적 단계 골드 등, 0 이상 정수, 지갑 게임만). 활동 한도를 거치지 않고 reason `reward`로 들어간다.
   *   `gold`와 따로 장부에 쓰므로 같은 행동의 지출과 상계되지 않는다.
   */
  apply(state: State, action: Action, ctx: WorldCtx): { state: State; result?: unknown; gold?: number; baseGold?: number; rewardGold?: number } | { error: string }
  /** 브라우저에 보낼 상태. gold: 이 응답 시점의 지갑 잔액(`wallet`이 없는 게임은 0) */
  view(state: State, ctx: { now: number; gold: number }): View
  records(state: State): WorldRecord[]
  /**
   * 프로필에 그릴 캐릭터 문자열(manifest `avatar`가 있는 게임만). world 함수가 행동 뒤
   * `game_records`의 키 `AVATAR_RECORD_KEY`(값 0, detail = 이 문자열)에 쓰고, 화면 `getAvatarComponent`가 읽는다.
   */
  avatar?(state: State): string
  /**
   * 메인 미리보기에 쓸 짧은 값들(메인 미리보기 설계 §6). world 함수가 요청마다 계산해 키마다 `game_records` 한 행
   * (값 0, detail = 문자열)으로, 저장된 값과 다를 때만 쓴다. 키는 manifest records·`AVATAR_RECORD_KEY`·`ECON_INVEST_RECORD_KEY`와 겹치면 안 된다.
   */
  previewData?(state: State): Record<string, string>
  /** 옛 세이브 안에 들어 있던 골드(0 이상 정수). 세이브 버전이 바뀔 때 핸들러가 한 번 지갑으로 옮긴다 */
  legacyGold?(raw: unknown, fromVersion: number): number
  /**
   * 이 세이브의 밸리 투자액(0 이상 정수, 밸리 경제 설계 §5.3). world 함수가 요청마다 계산해 `game_records`의
   * 키 `ECON_INVEST_RECORD_KEY`에 저장값보다 클 때만 쓴다(줄지 않는다). DB `_econ_invest`가 숨김 아닌 게임의 행을 합친다.
   */
  econInvest?(state: State): number
  /**
   * 남에게 보여도 되는 값만(내 섬 설계 §5.4). 있으면 world 함수의 `visit` 요청이 다른 사용자의 세이브를 읽어
   * migrate만 하고(쓰지 않는다) 이 값을 돌려준다. 가방·지갑 같은 개인 값은 넣지 않는다.
   */
  publicView?(state: State): unknown
}

/** 밸리 투자액이 저장되는 game_records 키. manifest `records`의 key로 쓰지 않는다 */
export const ECON_INVEST_RECORD_KEY = 'econ_invest'

/** 프로필 캐릭터가 저장되는 game_records 키. manifest `records`의 key로 쓰지 않는다 */
export const AVATAR_RECORD_KEY = 'avatar'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WorldModule = { manifest: Manifest; logic: WorldLogic<any, any, any> }

// ---- 멀티(방, 2~6명) 게임 계약 (멀티 설계 §2) ----

/** void: 판정할 수 없는 끝(엇갈린 보고·아무도 소식을 못 들음). ticks: 좌석별 완주 틱(짧을수록 위), 미완주 null */
export type MultiResult = { over: false } | { over: true; void: true } | { over: true; ticks: (number | null)[]; void?: undefined }

export interface MultiLogic<State, View> {
  /** 규칙을 바꿀 때마다 1씩 올린다 */
  version: number
  /**
   * seats: 출발 인원(좌석 0..seats-1). picks: 좌석별로 고른 값(manifest `multi.pick`이 있을 때, 고르기 단계에서 정함).
   * 없으면(옛 판·고르기 없는 게임) undefined
   */
  init(rng: () => number, options: Record<string, string>, seats: number, picks?: string[]): State
  /** 좌석의 결과 보고. 같은 좌석의 두 번째 보고는 거절한다 */
  report(state: State, seat: number, payload: unknown): { state: State } | { error: string }
  /** 마감까지 보고하지 않은 좌석 대신 넣을 보고 */
  reportTimeout(state: State, seat: number): unknown
  result(state: State): MultiResult
  /** 화면에 보내는 값(멤버 누구나 본다) */
  view(state: State): View
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type MultiModule = { manifest: Manifest; logic: MultiLogic<any, any> }
