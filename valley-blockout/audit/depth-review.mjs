import {createLiveRenderer} from '../live-render.mjs'
import {friendsSample} from './friends-sample.mjs'
import {TILE} from '../../src/games/fishing/map.ts'
import './depth-review.css'

const root=document.querySelector('#hud-demo')
const positions=[
  ['바위 뒤',33.5,21.56,0,.24],
  ['바위 앞',33.5,23.39,0,.24],
  ['부두 난간',25.5,29.42,90,.17],
  ['다른 플레이어 뒤',25.5,23.4,0,.33],
  ['나무 뒤',22.5,14.48,0,.29],
  ['회관 앞에서 뒤돌아보기',13.5,8.86,180,.48],
]
root.innerHTML=`<header><h1>펨타듀 밸리　/　가림 확인</h1><nav>
<button>기본 시점</button><button>반대편</button><button>높은 시점</button></nav></header>
<section>${positions.map(([label])=>`<figure><canvas width="720" height="500"></canvas><figcaption>${label}</figcaption></figure>`).join('')}</section>`
const canvases=root.querySelectorAll('canvas')
const source=document.createElement('canvas')
const renderer=createLiveRenderer(source)
const buttons=root.querySelectorAll('button')
function draw(mode){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
  for(const [i,[,x,z,deg,pitch]] of positions.entries()){
    const s=friendsSample('friends',1350)
    s.player.pos={x:x*TILE,y:z*TILE}
    s.rot.deg=deg+(mode===1?180:0)
    s.others=i===3?[{...s.others[1],pos:{x:25.64*TILE,y:24.39*TILE},act:'walk',cast:null,bobber:null}]:[]
    const view={pitch:mode===2?1.19:pitch,span:3.45,connect:false}
    const canvas=canvases[i]
    renderer.render(s,{w:canvas.width,h:canvas.height},view)
    canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height)
  }
}
buttons.forEach((button,i)=>button.onclick=()=>draw(i))
draw(location.hash==='#reverse'?1:location.hash==='#high'?2:0)
