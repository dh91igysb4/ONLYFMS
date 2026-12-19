import {area,names} from './areas.mjs'
import {materials} from './layout.mjs'
import {regionShape} from './region-shape.mjs'

const groups=[
  ['마을과 생활',['village','hall','hall2','farm','crescent','twin']],
  ['강과 산',['river','forest','lake','summit','swamp','cave']],
  ['바다',['tideflat','island','wreck']]
]
const $=s=>document.querySelector(s)
function el(tag,text){
  const node=document.createElement(tag)
  if(text)node.textContent=text
  return node
}
const hex=color=>'#'+color.toString(16).padStart(6,'0')
function chart(id){
  const {tiles,items}=area(id,true),c=el('canvas'),shape=regionShape(id)
  const w=tiles[0].length,h=tiles.length
  c.width=w*3;c.height=h*3;c.setAttribute('aria-hidden','true')
  const ctx=c.getContext('2d')
  const pixels=tiles.map(row=>row.map(t=>hex(materials[t][2])))
  for(let z=0;z<c.height;z++)for(let x=0;x<c.width;x++){
    const [a,b]=shape?shape.inverse(x/3,z/3):[x/3,z/3]
    ctx.fillStyle=pixels[Math.max(0,Math.min(h-1,Math.floor(b)))][Math.max(0,Math.min(w-1,Math.floor(a)))]
    ctx.fillRect(x,z,1,1)
  }
  for(const a of items){
    const cx=a.x+a.w/2,cz=a.z+a.d/2,[x,z]=shape?shape.point(cx,cz):[cx,cz]
    ctx.fillStyle=hex(a.color??0x5f8576)
    if(a.kind==='pine'||a.kind==='palm'){
      ctx.beginPath();ctx.arc(x*3,z*3,2.3,0,Math.PI*2);ctx.fill()
    }else ctx.fillRect((x-a.w/2)*3,(z-a.d/2)*3,a.w*3,a.d*3)
  }
  return c
}
const method={boat:'배',door:'출입문',path:'길',stairs:'계단',lift:'승강기'}
export function atlas({cancel,travel,approach}){
  const panel=$('#atlas'),places=$('#places'),paths=$('#paths')
  const marks=new Map(),chambers=[]
  function build(){
    for(const [title,ids] of groups){
      const section=el('section'),grid=el('div')
      grid.className='destinations'
      section.append(el('h3',title),grid)
      for(const id of ids){
        const b=el('button')
        b.append(chart(id),el('span',names[id]))
        b.onclick=()=>{panel.close();travel(id)}
        grid.append(b);marks.set(id,b)
      }
      places.append(section)
    }
    const row=el('section')
    row.className='chambers'
    for(const [label,prefix,n] of [['내 집','home',4],['폐광','mine',40]]){
      const column=el('div'),select=el('select'),go=el('button','이동')
      select.setAttribute('aria-label',label)
      for(let i=1;i<=n;i++)select.add(new Option(names[prefix+i],prefix+i))
      go.onclick=()=>{panel.close();travel(select.value)}
      column.append(el('h3',label),select,go);row.append(column)
      chambers.push({prefix,select})
    }
    places.append(row)
  }
  $('#closeAtlas').onclick=()=>panel.close()
  panel.addEventListener('click',e=>{if(e.target===panel)panel.close()})
  return (id,links,home)=>{
    $('#atlasButton').onclick=()=>{
      cancel()
      if(!marks.size)build()
      for(const [key,b] of marks)b.setAttribute('aria-current',String(key===id))
      for(const {prefix,select} of chambers){
        if(prefix==='home')select.value=home
        else if(id.startsWith(prefix))select.value=id
      }
      panel.showModal()
    }
    paths.replaceChildren()
    for(const e of links){
      const b=el('button',e.label)
      b.title=(e.kind==='stairs'&&id.startsWith('mine')?'사다리':method[e.kind])+'까지 걷기'
      b.onclick=()=>approach(e)
      paths.append(b)
    }
  }
}
