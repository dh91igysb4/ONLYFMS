import { createRoot } from 'react-dom/client'
import '../../src/app/theme.css'
import '../../src/games/fishing/fishing.css'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from '../../src/games/fishing/Avatar.tsx'
import { FamePanel } from '../../src/games/fishing/HallPanels.tsx'
import { boards, guests } from './profile-sample.ts'
import { displayStatue } from './profile-statue.mjs'
import './profile-review.css'

export function ProfileReview() {
  const [selected, select] = useState(0)
  const [angle, rotate] = useState(22)
  const [failed, setFailed] = useState(false)
  const ref = useRef<HTMLCanvasElement>(null)
  const preview = useRef<ReturnType<typeof displayStatue> | null>(null)
  const guest = guests[selected]
  useEffect(()=>{
    try {
      const view = displayStatue(ref.current!)
      preview.current = view
      return ()=>{preview.current=null;view.dispose()}
    } catch { setFailed(true) }
  },[])
  useEffect(()=>{preview.current?.draw(guest,angle)},[guest,angle])
  return <article className="pf-review">
    <header><h1>프로필과 명예의 전당</h1><span>예시 기록</span></header>
    <nav>{guests.map(({handle},i)=><button key={i} aria-pressed={selected===i} onClick={()=>select(i)}>{handle}</button>)}</nav>
    <div className="pf-pair">
      <section className="pf-plinth">
        <h2>후원자 동상</h2>
        {failed ? <p>동상을 보려면 WebGL 2를 지원하는 브라우저에서 열어 주세요.</p> : <>
          <canvas width={720} height={760} ref={ref} aria-label="후원자 동상"/>
          <label>회전<input aria-label="동상 회전" type="range" min="-180" max="180" value={angle} onChange={e=>rotate(Number(e.target.value))}/></label>
        </>}
      </section>
      <div className="pf-right">
        <section className="pf-account">
          <div><Avatar data={guest.avatar} scale={7}/></div>
          <div><h2><span className="avatar avatar-sm avatar-head"><Avatar data={guest.avatar} crop="head" scale={2}/></span>{guest.handle}</h2>
          <p>낚시꾼 · 펨타듀 밸리</p></div>
        </section>
        <section><h2>명예의 전당</h2><FamePanel boards={boards} start={0} error={false}/></section>
      </div>
    </div>
  </article>
}

createRoot(document.getElementById('hud-demo')!).render(<ProfileReview />)
