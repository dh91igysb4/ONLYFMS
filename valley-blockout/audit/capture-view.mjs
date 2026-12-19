import * as T from 'three'
import {fittingStudio} from '../fitting-studio.mjs'
import {composePose} from '../../src/games/fishing/outfit.ts'
import {TOOLS,SWING_BEAT_MS} from '../../src/games/fishing/tools.ts'
import {DEFAULT_OUTFIT,WEAR} from '../../src/games/fishing/wardrobe.ts'
import {sceneAvatar} from './scene-avatar.mjs'

const h=document.querySelector('h1')
const renderer=new T.WebGLRenderer({antialias:true})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false
const desk=fittingStudio(renderer),avatar=sceneAvatar(),clay=new T.MeshStandardMaterial({color:0xdbccb9,roughness:.79})
function snapshot(held,hat='beanie',rodSkin='bamboo',swingMs=null){
  return {held,phase:'idle',player:{facing:'down',pos:{x:0,y:0},walkMs:0,moving:false},outfit:{...DEFAULT_OUTFIT,hat,rodSkin},swingMs}
}
function text(ctx,s,x,y,size,color='#243f3a',weight=650){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px -apple-system,system-ui,sans-serif';ctx.fillText(s,x,y)
}
function pixel(ctx,scene,x,y,scale){
  const name=scene.swingMs==null?'player-idle-down':scene.swingMs<SWING_BEAT_MS?'player-cast':'player-reel'
  const sprite=composePose(name,scene.outfit,scene.held)
  sprite.rows.forEach((row,i)=>[...row].forEach((ch,j)=>{
    if(ch!=='.'){
      ctx.fillStyle=sprite.palette[ch];ctx.fillRect(x+j*scale,y+i*scale,scale,scale)
    }
  }))
}
function render(ctx,subject,x,y,w,h,{angle=16,tilt=6,framing={height:2.02,minWidth:1.21,y:.887},neutral=false}={}){
  const mats=[]
  if(neutral)subject.pivot.traverse(o=>{if(o.isMesh){mats.push([o,o.material]);o.material=clay}})
  renderer.setSize(Math.round(w*1.3),Math.round(h*1.3),false)
  desk.draw({subject,angle,tilt,framing})
  ctx.drawImage(renderer.domElement,x,y,w,h)
  for(const [o,m] of mats)o.material=m
}
function isolated(tool){
  const pivot=new T.Group(),wrap=new T.Group()
  const copy=tool.clone()
  const box=new T.Box3().setFromObject(copy)
  const s=1.45/box.getSize(new T.Vector3()).y
  copy.position.y=-box.min.y+.067/s
  wrap.scale.setScalar(s)
  wrap.add(copy);pivot.add(wrap)
  return {pivot,pose(angle){pivot.rotation.y=angle}}
}
async function sheet(file,title,sub,items,cols,w,height,draw){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=cols*w+60;canvas.height=148+height*Math.ceil(items.length/cols)
  ctx.fillStyle='#f7f3e9';ctx.fillRect(0,0,canvas.width,canvas.height)
  text(ctx,'펨타듀 밸리     /     '+title,40,55,32)
  text(ctx,sub,41,94,19,'#5b7067',500)
  for(const [i,item] of items.entries()){
    h.textContent=title+'   '+(i+1)+' / '+items.length
    ctx.save();ctx.translate(30+(i%cols)*w,122+Math.floor(i/cols)*height)
    ctx.beginPath();ctx.roundRect(5,0,w-10,height-10,18);ctx.clip()
    ctx.fillStyle='#fffdf8';ctx.fillRect(0,0,w,height)
    draw(ctx,item,i)
    ctx.restore()
    if(i%3===2)await new Promise(done=>requestAnimationFrame(done))
  }
  const data=await new Promise(done=>canvas.toBlob(done,'image/jpeg',.95))
  const res=await fetch('/'+file+'.jpg',{method:'POST',headers:{'x-frame':CAPTURE_KEY},body:data})
  if(!res.ok)throw new Error(res.status)
  canvas.style.width='min(100%,1000px)'
  document.body.append(canvas)
}
async function start(){
  await sheet('tools','손에 든 도구','같은 장비 ID를 원작 픽셀과 3D 모델에 적용했습니다. 옷과 모자는 기본 지급품으로 맞췄습니다.',TOOLS,2,666,410,(ctx,{id,name},i)=>{
    const scene=snapshot(id)
    avatar.setFrame(scene)
    render(ctx,avatar,169,-2,292,358,{angle:18,framing:{height:2.1,minWidth:1.53,y:.927}})
    render(ctx,isolated(avatar.tool),461,-2,206,358,{angle:id==='shovel'?24:60,tilt:8,framing:{height:1.87,minWidth:1.24,y:.77}})
    pixel(ctx,scene,27,82,8)
    text(ctx,'0'+(i+1),31,382,19,'#b97530')
    text(ctx,name,79,383,24)
    text(ctx,id,503,382,19,'#617168',500)
  })
  const hats=WEAR.filter(r=>r.slot==='hat'&&r.id!=='none')
  await sheet('hats','모자 10종','원작 옷장 순서로 비교했습니다. 각 모자의 색상은 원작 팔레트에서 가져왔습니다.',hats,2,645,291,(ctx,{id,name})=>{
    const scene=snapshot('shovel',id)
    avatar.setFrame(scene)
    pixel(ctx,scene,30,30,7)
    for(let i=0;i<2;i++)render(ctx,avatar,172+236*i,-1,236,235,{angle:i===0?10:131,tilt:7,framing:{height:1.106,minWidth:1.1,y:1.305}})
    text(ctx,name,32,265,21)
    text(ctx,'hat:'+id,386,265,17,'#617168',500)
  })
  const rods=WEAR.filter(r=>r.slot==='rodSkin')
  await sheet('rods','낚싯대 외형 11종','대와 손잡이, 릴에 옷장 색을 적용했습니다. 낚싯대의 성능 등급과는 별개입니다.',rods,rods.length,145,586,(ctx,{id,name})=>{
    avatar.setFrame(snapshot('rod','beanie',id))
    render(ctx,isolated(avatar.tool),0,0,145,480,{angle:36,tilt:2,framing:{height:1.62,minWidth:.37,y:.79}})
    text(ctx,name,25,524,22)
    text(ctx,id,25,554,16,'#617168',500)
  })
  const stages=[null,SWING_BEAT_MS*.68,SWING_BEAT_MS*1.5]
  await sheet('poses','도구 동작','원작 swingPhase가 선택한 대기, 들어 올리기, 내리치기 순서입니다. 타격 판정과 소모량은 원작이 정합니다.',
    ['axe','pick'].flatMap(id=>stages.map(t=>snapshot(id,'beanie','bamboo',t))),3,468,369,(ctx,s,i)=>{
      avatar.setFrame(s)
      render(ctx,avatar,148,-2,322,316,{angle:45,tilt:5,framing:{height:2.13,minWidth:2.53,y:.88}})
      pixel(ctx,s,20,66,7)
      text(ctx,['대기','들어 올리기','내리치기'][i%3],30,342,21)
      if(s.swingMs!==null)text(ctx,Math.round(s.swingMs)+' ms',352,342,17,'#617168',500)
    })
  await sheet('angles','다각도 조형 검사','같은 캐릭터와 장비를 같은 조명에서 촬영했습니다. 아래 줄은 색과 무늬를 뺀 단색 모델입니다.',
    [0,180,90,-90,45,0,0,180,90,-90,45,0],6,265,352,(ctx,a,i)=>{
      avatar.setFrame(snapshot('pick','captain'))
      const top=i%6===5
      render(ctx,avatar,0,0,265,294,{angle:a,tilt:top?90:0,framing:{height:2,minWidth:1.7,y:.87},neutral:i>=6})
      text(ctx,['정면','후면','측면 90°','측면 −90°','사선 45°','수직 위'][i%6],27,325,19)
    })
  h.textContent='렌더링 완료'
  desk.dispose();avatar.dispose();clay.dispose();renderer.dispose()
}
start().catch(e=>{h.textContent='문제 발생 '+e.stack})
