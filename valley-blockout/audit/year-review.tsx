// A sample server week for each season. No stored account or online requests.
import {createRoot} from 'react-dom/client'
import {useState} from 'react'
import '../../src/app/theme.css'
import '../../src/games/fishing/fishing.css'
import '../../src/games/fishing/seaHud.css'
import {SeasonTab} from '../../src/games/fishing/SeasonTab.tsx'
import {SEASON_NAMES,SEASON_ANCHOR_MS} from '../../src/games/fishing/clock.ts'
import {SEASON_LIST,SEASON_DEX} from '../../src/games/fishing/seasonDex.ts'
import {logic} from '../../src/games/fishing/logic.ts'
import './year-review.css'

function Preview(){
  const [week,setWeek]=useState(0)
  const [done,complete]=useState(false)
  const season=SEASON_LIST[week],list=SEASON_DEX[season]
  const now=SEASON_ANCHOR_MS+week*604800000+36*3600000
  const caught=list.filter((_,i)=>done||i%4===0||i%4===2)
  const dex=Object.fromEntries(list.filter((_,i)=>done||i%4!==3).map(id=>[id,{count:1,maxCm:36}]))
  const view=logic.view({...logic.init(),dex,seasonDex:{week,caught,clears:done?{[season]:1}:{}}},{now,gold:0})
  return <main className="fish year-preview" data-sea data-menu="dex">
    <div className="fish-panel">
      <header><div><small>펨타듀 밸리　/　예시 기록</small><h1>계절 도감</h1></div>
        <a href="season.html">신규 어종 6종 ↗</a>
      </header>
      <nav>{SEASON_LIST.map((id,i)=><button type="button" className={'btn '+(i===week?'btn-primary':'')}
        key={id} onClick={()=>setWeek(i)}>{SEASON_NAMES[id]}</button>)}
        <button type="button" className="btn" onClick={()=>complete(!done)}>{done?'진행 중 보기':'완성 예시'}</button>
      </nav>
      <SeasonTab models key={week} view={view} now={now}/>
    </div>
  </main>
}
createRoot(document.getElementById('hud-demo')!).render(<Preview />)
