import {catchView} from '../catch-view.mjs'
import {seasonIds} from '../catch-season.mjs'
import {SPECIES,AREAS} from '../../src/games/fishing/data.ts'
import {spriteDataUrl} from '../../src/games/fishing/sprites.ts'
import './season-review.css'

const main=document.querySelector('#hud-demo')
const source=document.createElement('canvas')
source.style.cssText='position:fixed;top:-5000px;left:0'
document.body.append(source)
const view=catchView(source)
function render(ctx,x,y,w,h,id,angle=-.23,tilt=.13,clay=false){
  source.style.width=w+'px'
  source.style.height=h+'px'
  view.draw(id,0,angle,tilt,clay)
  ctx.drawImage(source,x,y,w,h)
}
function tiles(){
  const atlas=document.createElement('canvas')
  atlas.width=156*13;atlas.height=118*Math.ceil(SPECIES.length/13)
  const ctx=atlas.getContext('2d')
  for(const [i,s] of SPECIES.entries()){
    const x=(i%13)*156,y=Math.floor(i/13)*118
    const bg=ctx.createRadialGradient(x+68,y+39,8,x+72,y+42,113)
    bg.addColorStop(0,'#37838c');bg.addColorStop(1,'#143a4a')
    ctx.fillStyle=bg;ctx.fillRect(x,y,156,118)
    render(ctx,x,y,156,118,s.id)
  }
  document.body.replaceChildren(atlas)
  view.dispose()
}
function review(){
  const fish=seasonIds.map(id=>SPECIES.find(s=>s.id===id))
  const angles=[[0,0],[Math.PI,0],[-Math.PI/2,0],[Math.PI/2,0],[-Math.PI/4,.18],[0,Math.PI/2]]
  main.innerHTML=`<header><div><small>펨타듀 밸리　/　일반 도감</small><h1>사계절 희귀 어종</h1></div>
  <nav><button>기본</button><button>반대편</button><button>단색 조형</button><button>여섯 방향</button><a href="year.html">계절 도감 ↗</a></nav></header>
  <section>${fish.map(s=>`<a href="fishing.html#model/${s.id}"><canvas></canvas><footer>
    <img alt="" src="${spriteDataUrl('fish-'+s.id,3)}"><div><strong>${s.name}</strong>
    <p>${AREAS.find(a=>a.id===s.area).name}　·　${s.minCm}–${s.maxCm} cm</p></div><b>↗</b>
  </footer></a>`).join('')}</section>`
  const buttons=main.querySelectorAll('button')
  function draw(mode){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
    for(const [i,c] of main.querySelectorAll('canvas').entries()){
      const id=fish[i].id,ctx=c.getContext('2d')
      c.width=720;c.height=456
      if(mode===3)angles.forEach(([a,t],j)=>render(ctx,(j%3)*240,Math.floor(j/3)*228,240,228,id,a,t,true))
      else render(ctx,0,0,720,456,id,mode===1?Math.PI+.2:-.23,.14,mode===2)
    }
  }
  buttons.forEach((b,i)=>b.onclick=()=>draw(i))
  draw(location.hash==='#clay'?2:location.hash==='#angles'?3:location.hash==='#reverse'?1:0)
}
if(location.hash==='#tiles')tiles()
else review()
