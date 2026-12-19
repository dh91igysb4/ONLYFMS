// 마을 금고 창(설계 docs/superpowers/specs/2026-12-05-village-vault-design.md §4.3·§4.4). 등대 앞에서 연다.
// 값은 플랫폼 금고(vault_view)를 그대로 보여 주고, 기부는 확인을 거쳐 onDonate로만 올린다. 서버가 금액·잔액을 다시 검사한다.
import { useState } from 'react'
import { VAULT_MIN_GIFT, VAULT_STAGES } from '../economy.ts'
import type { VaultView } from '../../platform/vault/api.ts'
import { LAMP_NEED, PATRON_TITLES, VEST_NEED } from './patron.ts'
import { RankPortrait } from './Avatar.tsx'

const num = (n: number) => n.toLocaleString('ko-KR')
const jwd = (n: number) => `${num(n)} JWD`
const MIN_TEXT = `${num(VAULT_MIN_GIFT)} JWD부터 기부할 수 있습니다`
const SHORT_TEXT = 'JWD가 부족합니다'

/** 직접 기부 누계 문턱 보상(칭호 3·한정 꾸미기 2), 금액 순 */
const REWARDS: readonly { need: number; name: string }[] = [
  ...PATRON_TITLES.map((t) => ({ need: t.need, name: `칭호 「${t.title}」` })),
  { need: LAMP_NEED, name: '섬 꾸미기 기념 등불' },
  { need: VEST_NEED, name: '옷 후원자 조끼' },
].sort((a, b) => a.need - b.need)

/** 내 직접 기부 누계로 다음 보상과 남은 금액. 다 받았으면 null */
export function nextReward(gift: number): { need: number; name: string; left: number } | null {
  const r = REWARDS.find((x) => x.need > gift)
  return r ? { ...r, left: r.need - gift } : null
}

/** 서버가 확실히 거절한 기부(돈이 빠지지 않았다). 그 밖(network·bad_response·unknown…)은 이미 빠졌을 수 있다 */
const CLEAN_REJECTS: ReadonlySet<string> = new Set(['not_enough_gold', 'bad_amount', 'bad_ref', 'forbidden'])
export const vaultDonateUnclear = (code: string): boolean => !CLEAN_REJECTS.has(code)
/** 결과를 모르는 기부 실패 안내: 다시 누르면 새 기부가 되므로 "다시 시도"라고 하지 않는다 */
export const UNCLEAR_TEXT = '확인 중입니다. 잔액을 확인해 주세요'

/** 기부 오류 코드 → 화면 문구 */
export function vaultDonateError(code: string): string {
  if (code === 'not_enough_gold') return SHORT_TEXT
  if (code === 'bad_amount') return MIN_TEXT
  if (code === 'forbidden') return '승인된 사용자만 기부할 수 있습니다'
  if (code === 'bad_ref') return '다시 시도해 주세요'
  return UNCLEAR_TEXT
}

/** 단계가 완성된 날(한국 시간) */
const dayText = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })
}

/** onDonate가 true로 끝나는 약속을 돌려주면(기부 성공) 입력칸을 비운다. 실패하면 금액을 남긴다 */
type Props = { view: VaultView | null; balance: number; busy: boolean; onDonate(amount: number): void | Promise<boolean>; onRetry(): void }

export function VaultPanel({ view, balance, busy, onDonate, onRetry }: Props) {
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState<number | null>(null)
  if (!view) {
    return (
      <section className="fish-panel-body fish-vault" aria-label="마을 금고">
        <p className="fish-shop-note">금고를 불러오지 못했습니다</p>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onRetry}>다시 시도</button>
      </section>
    )
  }

  const amount = Number(text)
  const filled = text.trim() !== ''
  const reason = !filled ? null : !Number.isInteger(amount) || amount < VAULT_MIN_GIFT ? MIN_TEXT : amount > balance ? SHORT_TEXT : null
  const canGive = filled && reason === null && !busy
  const prevNeed = view.stage > 0 ? VAULT_STAGES[Math.min(view.stage, VAULT_STAGES.length) - 1][0] : 0
  const reward = nextReward(view.me.gift)

  return (
    <section className="fish-panel-body fish-vault" aria-label="마을 금고">
      <strong>{view.stage > 0 ? `마을 등대 — ${view.stage}단계` : '마을 등대 — 공사 전'}</strong>
      <p className="muted">{`금고 ${jwd(view.total)}`}</p>
      {view.next ? (
        <>
          <progress className="fish-goal-bar" max={Math.max(1, view.next.need - prevNeed)} value={Math.max(0, view.total - prevNeed)} aria-label="다음 단계 진행" />
          <p className="muted">{`${view.next.stage}단계까지 ${jwd(view.next.left)} 남음`}</p>
        </>
      ) : view.stage >= VAULT_STAGES.length ? <p className="muted">등대가 완성됐습니다</p> : null}
      {view.stage > 0 && <p>{`지금 모두의 하루 충전량 최소 ${jwd(view.floor)}`}</p>}

      <h3 className="fish-panel-sub">기부</h3>
      {confirm === null ? (
        <>
          <div className="fish-discard-confirm">
            <input
              className="input input-sm"
              type="number"
              inputMode="numeric"
              min={VAULT_MIN_GIFT}
              step={1000}
              aria-label="기부 금액"
              placeholder={`${num(VAULT_MIN_GIFT)} 이상`}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <span>JWD</span>
            <button type="button" className="btn btn-primary btn-sm" disabled={!canGive} onClick={() => setConfirm(amount)}>기부하기</button>
          </div>
          {reason && <p className="fish-shop-note">{reason}</p>}
        </>
      ) : (
        <div className="fish-discard-confirm" role="group" aria-label="기부 확인">
          <span>{`${jwd(confirm)}를 기부하시겠습니까? 되돌릴 수 없습니다`}</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={busy}
            onClick={() => {
              setConfirm(null)
              const done = onDonate(confirm)
              if (done) void done.then((ok) => { if (ok) setText('') })
            }}
          >
            기부
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirm(null)}>취소</button>
        </div>
      )}

      <h3 className="fish-panel-sub">내 기여</h3>
      <p>{`직접 기부 ${jwd(view.me.gift)} · 자동 적립 ${jwd(view.me.auto)}`}</p>
      <p className="muted">{reward ? `다음 보상: ${reward.name}까지 ${jwd(reward.left)}` : '후원 보상을 모두 받았습니다'}</p>
      <p className="muted">보상은 직접 기부 누계로 정해집니다. 활동 한도를 넘은 몫은 자동으로 적립됩니다</p>

      <h3 className="fish-panel-sub">기여 순위</h3>
      {view.ranks.length === 0 ? (
        <p className="muted">아직 기여한 사람이 없습니다</p>
      ) : (
        <ul className="fish-workbench-list" aria-label="기여 순위">
          {view.ranks.map((r, i) => (
            <li key={`${i}-${r.handle}`} className="fish-farm-row">
              <span className="fish-vault-name"><RankPortrait data={r.avatar} scale={3} /><span>{`${i + 1}. ${r.handle}`}</span></span>
              <span className="muted">{`기부 ${num(r.gift)} · 적립 ${num(r.auto)}`}</span>
            </li>
          ))}
        </ul>
      )}

      <h3 className="fish-panel-sub">새긴 이름</h3>
      {view.stages.length === 0 ? (
        <p className="muted">단계가 완성되면 그때까지 기여한 사람의 이름이 새겨집니다</p>
      ) : (
        <ul className="fish-workbench-list" aria-label="새긴 이름">
          {view.stages.map((s) => (
            <li key={s.stage}>
              <strong>{`${s.stage}단계 · ${dayText(s.doneAt)}`}</strong>
              <p className="muted">{s.names.map((n) => n.handle).join(' · ')}</p>
              {s.closer && <p className="muted">{`마지막 한 닢: ${s.closer}`}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
