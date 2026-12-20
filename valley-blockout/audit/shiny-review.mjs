import {SPECIES} from '../../src/games/fishing/data.ts'
import {fishDisplayName} from '../../src/games/fishing/fishName.ts'
import {SHINY_PALETTES} from '../../src/games/fishing/shinyPalette.ts'
import {catchView} from '../catch-view.mjs'

const ids=Object.keys(SHINY_PALETTES)
const records=ids.map(id=>SPECIES.find(s=>s.id===id))
const $=selector=>document.querySelector(selector)
const mode=location.hash.slice(1)
const canvas=()=>document.createElement('canvas')
const targets=[...document.querySelectorAll('article canvas')]
const gl=canvas()
gl.style.cssText='position:absolute;left:-3000px;top:0'
document.body.append(gl)
const view=catchView(gl)
function copy(output,id,shiny,w,h,time=1.9,angle=-.15,tilt=.13){
  gl.style.width=w+'px';gl.style.height=h+'px'
  view.draw(id,time,angle,tilt,false,1,.5,.5,shiny)
  if(output.width!==gl.width||output.height!==gl.height){output.width=gl.width;output.height=gl.height}
  const ctx=output.getContext('2d')
  ctx.fillStyle='#152d3e'
  ctx.fillRect(0,0,output.width,output.height)
  ctx.drawImage(gl,0,0)
}

function grid(tiles){
  const main=$('main')
  if(tiles){
    document.body.id='tiles'
    const out=canvas()
    out.width=624;out.height=472
    main.replaceWith(out)
    const ctx=out.getContext('2d'),temp=canvas()
    ctx.imageSmoothingQuality='high'
    ids.forEach((id,i)=>{
      copy(temp,id,true,312,236)
      ctx.drawImage(temp,i%4*156,Math.floor(i/4)*118,156,118)
    })
  }else{
    document.body.className='sheet'
    const grid=document.createElement('div')
    grid.className='grid'
    $('header nav').replaceWith('일반색　→　색이 다른 물고기')
    main.replaceChildren($('header'),grid)
    records.forEach(({id,name})=>{
      const tile=document.createElement('button')
      tile.onclick=()=>{location.hash=id}
      for(const shiny of [false,true]){
        const out=canvas()
        copy(out,id,shiny,375,219)
        tile.append(out)
      }
      for(const text of [name,fishDisplayName(name,true)]){
        const label=document.createElement('span')
        label.textContent=text;tile.append(label)
      }
      grid.append(tile)
    })
  }
  view.dispose();gl.remove()
}
function compare(){
  // Keep both sides in phase and never rebuild a mesh while dragging.
  const other=canvas()
  other.style.cssText=gl.style.cssText
  document.body.append(other)
  const right=catchView(other)
  let index=Math.max(0,ids.indexOf(mode)),time=1.9,angle=-.15,tilt=.13
  let paused=matchMedia('(prefers-reduced-motion: reduce)').matches,last=0,dirty=true,drag
  const nav=$('#pick')
  for(const {id,name} of records){
    const btn=document.createElement('button')
    btn.textContent=name;btn.onclick=()=>select(ids.indexOf(id))
    nav.append(btn)
  }
  function select(i){
    index=(i+ids.length)%ids.length
    const {name,id,rarity}=records[index]
    $('#species').textContent=(rarity==='mythic'?'신화':'전설')+'  ·  '+name
    Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-pressed',String(j===index)))
    document.querySelectorAll('article').forEach((card,j)=>{
      const fullName=fishDisplayName(name,j===1)
      card.querySelector('span').textContent=fullName
      card.querySelector('canvas').setAttribute('aria-label',fullName+' 3D 모델')
    })
    dirty=true
  }
  $('#prev').onclick=()=>select(index-1)
  $('#next').onclick=()=>select(index+1)
  $('#reset').onclick=()=>{angle=-.15;tilt=.13;time=1.9;dirty=true}
  const button=$('#pause')
  function label(){button.textContent=paused?'재생':'일시정지'}
  button.onclick=()=>{paused=!paused;label()}
  label()
  for(const [i,target] of targets.entries()){
    target.replaceWith(i?other:gl)
    const host=i?other:gl
    host.removeAttribute('style')
    host.tabIndex=0
    host.onpointerdown=e=>{host.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,angle,tilt]}
    host.onlostpointercapture=()=>{drag=null}
    host.onpointermove=e=>{
      if(!drag)return
      angle=drag[2]+(e.clientX-drag[0])*5/host.clientWidth
      tilt=Math.max(-1.57,Math.min(1.57,drag[3]+(e.clientY-drag[1])*3/host.clientHeight));dirty=true
    }
  }
  addEventListener('keydown',e=>{
    if(e.key==='ArrowLeft')select(index-1)
    if(e.key==='ArrowRight')select(index+1)
  })
  addEventListener('resize',()=>{dirty=true})
  function tick(ms){
    if(!document.hidden&&(dirty||(!paused&&ms-last>=40))){
      if(!paused)time+=Math.min(.06,(ms-last)*.001)
      last=ms;dirty=false
      view.draw(ids[index],time,angle,tilt)
      right.draw(ids[index],time,angle,tilt,false,1,.5,.5,true)
    }
    requestAnimationFrame(tick)
  }
  select(index);tick(0)
}
addEventListener('hashchange',()=>location.reload())
if(mode==='tiles'||mode==='sheet')grid(mode==='tiles')
else compare()
