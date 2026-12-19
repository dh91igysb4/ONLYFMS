import {createLiveRenderer} from '../live-render.mjs'
import {ALL_AREAS_OPEN,TILE} from '../../src/games/fishing/map.ts'
import {mapFor} from '../../src/games/fishing/maps/index.ts'
import {garden} from './isle-sample.mjs'
import './depth-review.css'

const root=document.querySelector('#hud-demo')
const docks=[
  ['마을','village',0],['섬 북쪽','island',0],['섬 남쪽','island',1],
  ['난파선','wreck',0],['내 섬','crescent',0],['농장','farm',0],
]
root.innerHTML=`<header><h1>펨타듀 밸리　/　선착장</h1><nav>
<button>승선 지점</button><button>위에서</button><button>반대편</button><button>쌍둥이 만 섬</button></nav></header>
<section>${docks.map(([label])=>`<figure><canvas width="720" height="500"></canvas><figcaption>${label}</figcaption></figure>`).join('')}</section>`
const source=document.createElement('canvas')
const renderer=createLiveRenderer(source)
const buttons=root.querySelectorAll('button')
const canvases=root.querySelectorAll('canvas')
function draw(mode){
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
  for(const [i,[,id,index]] of docks.entries()){
    const layout=mode===3?'twin':'crescent'
    const island=id==='crescent'
    const map=island?mapFor('isle',garden(layout,8,3,false)):mapFor(id)
    const {front}=map.docks[island&&mode===3?1:index]
    const player={pos:{x:(front.tx+.5)*TILE,y:(front.ty+.5)*TILE},moving:false,facing:'down',walkMs:0}
    const s={map,layout,player,opened:ALL_AREAS_OPEN,phase:'idle',held:'rod',tMs:1350,
      rot:{deg:mode===2?180:0},cond:{gameMinute:720,gameDay:1,season:'spring',weather:'sun'}}
    if(island)s.island={deco:[],cleared:8}
    const canvas=canvases[i]
    if(island)canvas.nextElementSibling.textContent=mode===3?'쌍둥이 만 섬':'초승달 섬'
    renderer.render(s,{w:canvas.width,h:canvas.height},{pitch:mode===1?1.53:.76,span:7.65,connect:false})
    canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height)
  }
}
buttons.forEach((button,i)=>button.onclick=()=>draw(i))
draw(location.hash==='#top'?1:0)
