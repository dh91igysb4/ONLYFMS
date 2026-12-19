import * as T from 'three'
import {itemModel} from '../item-models.mjs'
import {ITEM_KEYS,ITEM_COLUMNS,ITEM_ROWS} from '../../src/games/fishing/itemAtlas.ts'
import {AREAS,RODS,SHOES,BAGS,BUFFS,TACKLES,FRIDGES} from '../../src/games/fishing/data.ts'
import {FURNITURE} from '../../src/games/fishing/home.ts'
import {DECOS} from '../../src/games/fishing/deco.ts'
import {MAT_LABEL} from '../../src/games/fishing/isleEcon.ts'
import {CROPS,GOODS,RECIPES} from '../../src/games/fishing/farm/data.ts'
import {GEMS} from '../../src/games/fishing/mine/data.ts'
import {TOOLS} from '../../src/games/fishing/tools.ts'

const labels=new Map([['bomb','폭탄'],['meal','어분'],['mythic-badge','신화 배지']])
for(const [group,items] of Object.entries({rod:RODS,shoes:SHOES,bag:BAGS,buff:BUFFS,tackle:TACKLES,
    fridge:FRIDGES,furn:FURNITURE,deco:DECOS,tool:TOOLS})){
  for(const data of items)labels.set(group+'-'+(data.id??data.tier),
    data.name??data.size+'칸 '+(group==='bag'?'가방':'냉장고'))
}
for(const [id,name] of Object.entries(MAT_LABEL))labels.set('mat-'+id,name)
for(const [id,data] of Object.entries({...CROPS,...GOODS,...RECIPES}))labels.set('farm-'+id,data.label)
for(const [id,data] of Object.entries(GEMS))labels.set('gem-'+id,data.name)

for(const [id,name] of Object.entries({attractor:'집어 미끼',legend:'전설 미끼',mythic:'신화 미끼'}))labels.set('bait-'+id,name)
for(const [id,name] of Object.entries({luck:'행운',gold:'금전',calm:'안정'}))labels.set('potion-'+id,name+' 포션')
for(const [id,c] of Object.entries(CROPS))labels.set('seed-'+id,c.label+' 씨앗')
for(const {id,name} of AREAS)labels.set('extract-'+id,name+' 재료')

const canvas=document.querySelector('canvas')
const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,120)
const key=new T.DirectionalLight(0xffefd7,2.43),rim=new T.DirectionalLight(0xc0edff,3.05)
key.position.set(-3,5,5);rim.position.set(3,3,-3)
const fill=new T.HemisphereLight(0xf2f7ff,0xffdec6,1.61)
const clay=new T.MeshStandardMaterial({color:0xe2ddcd,roughness:.68,side:T.DoubleSide})
const pivot=new T.Group()
scene.add(key,fill,rim,pivot)
camera.position.z=50
let active,model,span
function select(id){
  if(model){
    const resources=new Set()
    model.traverse(o=>{if(o.isMesh){resources.add(o.geometry);resources.add(o.material)}})
    resources.forEach(r=>r.dispose())
    pivot.clear()
  }
  active=id;model=itemModel(id)
  const bounds=new T.Box3().setFromObject(model,true)
  const s=bounds.getSize(new T.Vector3())
  span=Math.max(s.x,s.y)*.57
  model.position.sub(bounds.getCenter(new T.Vector3()))
  pivot.rotation.set(0,0,0)
  pivot.add(model)
  document.querySelector('h2').textContent=labels.get(id)
}
function draw(w,h,rotate=false){
  if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
  let r=span
  if(rotate){
    const box=new T.Box3().setFromObject(pivot,true)
    r=Math.max(span,...box.max.toArray().slice(0,2).map(v=>Math.abs(v)*1.08),...box.min.toArray().slice(0,2).map(v=>Math.abs(v)*1.08))
  }
  const x=r*Math.max(1,w/h),y=r*Math.max(1,h/w)
  Object.assign(camera,{left:-x,right:x,top:y,bottom:-y})
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
}
function bake(){
  const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d'),cell=128
  sheet.width=cell*ITEM_COLUMNS;sheet.height=cell*ITEM_ROWS
  ctx.imageSmoothingQuality='high'
  ITEM_KEYS.forEach((id,i)=>{
    if(!labels.has(id))throw Error(id)
    select(id)
    draw(cell*2,cell*2)
    const x=i%ITEM_COLUMNS*cell,y=Math.floor(i/ITEM_COLUMNS)*cell
    ctx.drawImage(canvas,x,y,cell,cell)
    const px=ctx.getImageData(x,y,cell,cell).data
    let area=0
    for(let p=3;p<px.length;p+=4){
      if(px[p]<20)continue
      if(p/4<cell||p/4>=cell*(cell-1)||Math.floor(p/4)%cell===0||Math.floor(p/4)%cell===cell-1)throw Error('cropped '+id)
      area++
    }
    if(area<190)throw Error('empty '+id)
  })
  const a=document.createElement('a')
  a.download='item-tiles.webp'
  a.href=sheet.toDataURL('image/webp',.96)
  a.textContent='아이콘 '+ITEM_KEYS.length+'개 저장'
  sheet.style.cssText='display:block;width:min(100%,1280px);height:auto'
  if(location.hash==='#sheet'){
    document.documentElement.style.background='transparent'
    document.body.style.cssText='background:transparent;padding:0;margin:0;max-width:none'
    document.body.replaceChildren(sheet)
  }else document.body.replaceChildren(a,sheet)
}
function review(){
  const list=document.getElementById('list'),nav=document.querySelector('nav')
  function refresh(){
    const dpr=Math.min(devicePixelRatio,2)
    draw(Math.round(canvas.clientWidth*dpr),Math.round(canvas.clientHeight*dpr),true)
  }
  list.style.setProperty('--tiles','url("/* atlas */")')
  const buttons=ITEM_KEYS.map((id,i)=>{
    const button=document.createElement('button'),icon=document.createElement('span')
    const x=i%ITEM_COLUMNS*100/(ITEM_COLUMNS-1),y=Math.floor(i/ITEM_COLUMNS)*100/(ITEM_ROWS-1)
    icon.style.background='var(--tiles) '+x+'% '+y+'% / '+ITEM_COLUMNS*100+'% '+ITEM_ROWS*100+'% no-repeat'
    button.append(icon,labels.get(id))
    button.onclick=()=>{
      select(id);refresh()
      if(canvas.getBoundingClientRect().top<0)window.scrollTo({top:0})
      for(const b of list.children)b.setAttribute('aria-pressed',String(b===button))
    }
    return button
  })
  for(const [name,types] of Object.entries({'전체':[],'낚시':['rod','tackle','buff','mythic'],'여행 장비':['bag','shoes','fridge'],
    '도구·재료':['mat','gem','tool','meal','bomb'],'미끼·포션':['bait','potion','extract'],'농산물·요리':['farm','seed'],'가구':['furn'],'섬 꾸미기':['deco']})){
    const b=document.createElement('button');b.textContent=name
    b.onclick=()=>{
      for(const t of nav.children)t.setAttribute('aria-pressed',String(t===b))
      list.replaceChildren(...buttons.filter((_,i)=>!types.length||types.includes(ITEM_KEYS[i].split('-')[0])))
      const index=ITEM_KEYS.indexOf(active)
      const initial=buttons[index]
      if(initial&&list.contains(initial))initial.click()
      else list.firstChild.click()
    }
    nav.append(b)
  }
  const toggle=document.querySelector('#clay')
  toggle.onclick=()=>{
    scene.overrideMaterial=scene.overrideMaterial?null:clay
    toggle.setAttribute('aria-pressed',String(!!scene.overrideMaterial));refresh()
  }
  document.querySelector('#turn').onclick=()=>{pivot.rotation.y+=Math.PI/4;refresh()}
  document.querySelector('#reset').onclick=()=>{pivot.rotation.set(0,0,0);refresh()}
  let drag
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,pivot.rotation.x,pivot.rotation.y]}
  canvas.onpointermove=e=>{
    if(!drag)return
    pivot.rotation.set(drag[2]+(e.clientY-drag[1])*.012,drag[3]+(e.clientX-drag[0])*.012,0)
    refresh()
  }
  canvas.onlostpointercapture=()=>{drag=null}
  active=location.hash.slice(1)
  if(!ITEM_KEYS.includes(active))active='rod-6'
  nav.firstChild.click()
  new ResizeObserver(refresh).observe(canvas)
}
if(['#bake','#sheet'].includes(location.hash))bake()
else review()
