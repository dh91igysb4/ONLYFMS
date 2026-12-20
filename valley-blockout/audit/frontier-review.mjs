import {createLiveRenderer} from '../live-render.mjs'
import {catchView,mountCatchView} from '../catch-view.mjs'
import {catchIds} from '../catch-model.mjs'
import {fishingSample} from './fishing-sample.mjs'
import {MAPS} from '../../src/games/fishing/maps/index.ts'
import {TILE,castTarget} from '../../src/games/fishing/map.ts'
import {SPECIES,REGION_SPECIES_IDS} from '../../src/games/fishing/data.ts'

const [id,mode]=(location.hash.slice(1)||'wreck').split('/'),canvas=document.querySelector('canvas')
const views={
  wreck:['난파선',23.5,31.5,7,28,.56],gorge:['안개 계곡',26,11,23,7,.82],
  cape:['등대 갯바위',42,31,11,-26,.56],floe:['유빙 바다',25,17,30,12,.88],
  river:['강 상류',46,10,18,0,.91],village:['동쪽 해변',46,20,14,0,.89],
  fish:['신규 40종'],legend:['전설 3종']
}
onhashchange=()=>location.reload()
for(const [key,[name]] of Object.entries(views)){
  const a=document.createElement('a')
  a.href='#'+key;a.textContent=name;a.className=id===key?'active':''
  document.querySelector('nav').append(a)
}
if(id==='fish'||id==='tiles'||id==='legend'){
  const tiles=id==='tiles',rare=id==='legend',cols=tiles?8:innerWidth<680?(rare?1:3):rare?3:8
  const list=[...REGION_SPECIES_IDS].map(key=>SPECIES.find(s=>s.id===key)).filter(s=>!rare||s.rarity==='legend')
  if(!SPECIES.every(s=>catchIds.includes(s.id)))throw Error('missing models')
  const w=rare?380:156,h=rare?344:118
  canvas.width=w*cols;const top=tiles?0:Math.ceil(60*canvas.width/innerWidth)
  canvas.height=top+(rare?16:0)+(h+(tiles?0:28))*Math.ceil(list.length/cols)
  canvas.style.width='100vw'
  const ctx=canvas.getContext('2d'),c=document.createElement('canvas')
  c.style.cssText='position:fixed;left:-3000px;width:'+w+'px;height:'+h+'px'
  document.body.append(c)
  const view=catchView(c)
  for(const [i,s] of list.entries()){
    const x=i%cols*w,y=Math.floor(i/cols)*(h+(tiles?0:28))+top
    const grad=ctx.createLinearGradient(x,y,x,y+h)
    grad.addColorStop(0,({gorge:'#307779',cape:'#326588',floe:'#507e99'})[s.area])
    grad.addColorStop(1,'#112439')
    ctx.fillStyle=grad;ctx.fillRect(x,y,w,h)
    view.draw(s.id,.6,-.22,.16,mode==='clay')
    ctx.drawImage(c,x,y,w,h)
    if(!tiles){
      ctx.font='bold '+(rare?23:14)+'px system-ui';ctx.textAlign='center'
      ctx.fillStyle=s.rarity==='legend'?'#ffd373':'#e4f5f8';ctx.fillText(s.name,x+w/2,y+h+(rare?29:17))
    }
  }
  view.dispose()
  if(tiles)document.body.textContent=canvas.toDataURL('image/jpeg',.95)
  else{
    const dialog=document.createElement('dialog')
    dialog.style.cssText='border:1px solid #76aabc;border-radius:18px;background:#0e283c;color:white;text-align:center'
    dialog.innerHTML='<strong></strong><canvas tabindex="0" style="width:min(78vw,850px);height:62vh;touch-action:none"></canvas><label><input type=checkbox> 무채색</label>　<label><input type=checkbox> 확대</label>　<button>닫기</button>'
    document.body.append(dialog)
    const [clay,zoom]=dialog.querySelectorAll('input')
    dialog.querySelector('button').onclick=()=>dialog.close()
    canvas.style.cursor='pointer'
    canvas.onclick=e=>{
      const scale=canvas.width/canvas.clientWidth
      const i=Math.floor(e.offsetX*scale/w)+cols*Math.floor((e.offsetY*scale-top)/(h+28))
      if(!list[i])return
      const s=list[i]
      dialog.querySelector('strong').textContent=s.name+' · '+views[s.area][0]
      dialog.showModal()
      const viewer=mountCatchView(dialog.querySelector('canvas'),s.id)
      dialog.onchange=()=>viewer.inspect(clay.checked,zoom.checked)
      dialog.onchange()
      dialog.onclose=()=>viewer.dispose()
    }
  }
}else{
  const [,x,z,span,yaw,pitch]=views[id],s=fishingSample(id==='wreck'?'waiting':'idle',1250,'red-seabream',yaw)
  s.map=MAPS[id];s.holding=null
  const [tx,tz]={wreck:[23,30],gorge:[2,7],cape:[2,20],floe:[38,29],river:[46,7],village:[46,20]}[id]
  s.player.pos=id==='gorge'?{x:28*TILE,y:11*TILE}:{x:(tx+.5)*TILE,y:(tz+.5)*TILE}
  if(id==='wreck')s.bobber=castTarget(s.map,s.player.pos,'down',s.gauge)
  const renderer=createLiveRenderer(canvas),view={connect:id==='river'||id==='village',focus:[x,z],pitch,span,hidePlayer:id!=='wreck',y:.8}
  if(mode==='top'){view.pitch=1.562;s.rot.deg=0}
  if(mode==='span'){view.focus=[27,7.5];view.span=10;s.rot.deg=8}
  if(mode==='pool'){view.focus=[25,24];view.span=13;s.rot.deg=12}
  function draw(){
    canvas.style.cssText='width:100vw;height:100vh;touch-action:none'
    renderer.render(s,{w:innerWidth,h:innerHeight},view)
  }
  draw()
  onresize=draw
  canvas.onpointerdown=e=>canvas.setPointerCapture(e.pointerId)
  canvas.onpointermove=e=>{
    if(!canvas.hasPointerCapture(e.pointerId))return
    if(e.shiftKey||e.buttons===2){
      const a=s.rot.deg*Math.PI/180,m=view.span/innerHeight
      view.focus[0]-=(e.movementX*Math.cos(a)+e.movementY*Math.sin(a))*m
      view.focus[1]-=(e.movementY*Math.cos(a)-e.movementX*Math.sin(a))*m
      draw()
      return
    }
    s.rot.deg-=e.movementX*.4
    view.pitch=Math.max(.18,Math.min(1.55,view.pitch+e.movementY*.004))
    draw()
  }
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{view.span=Math.max(4,Math.min(51,view.span*Math.exp(e.deltaY*.001)));draw()}
}
