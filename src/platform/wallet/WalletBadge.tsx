// 헤더의 보유 잔액 (설계 §5.5). 저장소(walletStore)를 그대로 보여 준다.
// "지갑"을 붙인다: 낚시 화면도 같은 잔액(지갑)을 보여 주므로 헤더 금액이 사이트 공용 지갑이라는 걸 드러낸다.
// 활동 한도(설계 2026-12-03-valley-economy §8.1): 잔액 아래 보조 줄, 누르면 설명.
import { useState } from 'react'
import { allowanceNow } from '../../games/economy.ts'
import { formatGold, formatMan } from './format.ts'
import { useWallet } from './useWallet.ts'
import './wallet.css'

export const ALLOWANCE_HELP = '활동 한도는 하루치씩 계속 충전되고 최대 3일치까지 쌓여요. 미니게임은 한도까지, 낚시는 넘은 뒤에도 절반이 들어와요.'

export function WalletBadge() {
  const w = useWallet()
  const [open, setOpen] = useState(false)
  const text = w.balance === null ? '— JWD' : formatGold(w.balance)
  const known = w.allowanceMax > 0
  const left = known ? Math.min(allowanceNow(w.allowance, w.allowanceAt, Date.now(), w.econInvest, w.dailyCharge || undefined), w.allowanceMax) : 0
  return (
    <span className="wallet-wrap">
      <button type="button" className="wallet-badge" aria-label={`지갑 ${text}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="wallet-badge-label" aria-hidden="true">지갑</span> {text}
      </button>
      {known && <span className="wallet-allowance">{`남은 한도 ${formatMan(left)} / ${formatMan(w.allowanceMax)}`}</span>}
      {open && <p className="wallet-help" role="note">{ALLOWANCE_HELP}</p>}
    </span>
  )
}
