import * as T from 'three'
import {makeHall} from './hall.mjs'

const options=[
  ['front','정면',0],['left','좌측면',-Math.PI/2],
  ['back','후면',Math.PI],['right','우측면',Math.PI/2]
]
const main=document.querySelector('main'),reset=document.querySelector('#reset')
const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
const model=makeHall(), light=new T.DirectionalLight(0xffeed2,2.2)
scene.add(model,light,light.target,new T.HemisphereLight(0xfffcf5,0xc4daee,1.83))
const target=new T.Vector3(7,2.775,2.5)
light.target.position.copy(target)
light.castShadow=true
Object.assign(light.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:60})
light.shadow.mapSize.set(1024,1024)
light.shadow.normalBias=.016
light.shadow.bias=-.0003
// One shared GL context renders on demand, including the four-view sheet.
const renderer=new T.WebGLRenderer({antialias:true})
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
renderer.setClearColor(0xffffff)
const valid=['model','concept','compare']
let direction='all',media='model'
function render(view){
  const {canvas,yaw,pitch,zoom}=view
  const ratio=Math.min(2,devicePixelRatio),w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
  if(!w||!h)return
  const {max,min}=model.geometry.boundingBox
  const size=new T.Vector3().subVectors(max,min)
  const horiz=Math.abs(Math.cos(yaw))*size.x+Math.abs(Math.sin(yaw))*size.z
  const depth=Math.abs(Math.sin(yaw))*size.x+Math.abs(Math.cos(yaw))*size.z
  const scale=1.065*Math.max(horiz/w,(size.y*Math.cos(pitch)+depth*Math.sin(pitch))/h)/zoom
  Object.assign(camera,{left:-w*scale/2,right:w*scale/2,top:h*scale/2,bottom:-h*scale/2})
  camera.updateProjectionMatrix()
  camera.position.setFromSphericalCoords(28,Math.PI/2-pitch,yaw).add(target)
  camera.lookAt(target)
  light.position.setFromSphericalCoords(25,.76,yaw-.68).add(target)
  renderer.setSize(w,h,false)
  renderer.render(scene,camera)
  canvas.width=w;canvas.height=h
  canvas.getContext('2d').drawImage(renderer.domElement,0,0)
}
let views=[]
function preview(pane,angle){
  const canvas=document.createElement('canvas')
  pane.append(canvas)
  const view={canvas,yaw:angle,pitch:0,zoom:1}
  views.push(view)
  let last
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=e}
  canvas.onpointermove=e=>{
    if(!last||last.pointerId!==e.pointerId)return
    view.yaw-=(e.clientX-last.clientX)*.01
    view.pitch=T.MathUtils.clamp(view.pitch+(e.clientY-last.clientY)*.009,0,1.48)
    last=e;render(view)
  }
  canvas.onlostpointercapture=()=>{last=null}
  canvas.onwheel=e=>{e.preventDefault();view.zoom=T.MathUtils.clamp(view.zoom*Math.exp(-e.deltaY*.001),.75,3);render(view)}
}
function mount(){
  const [,face,mode]=location.hash.match(/^#([a-z]+)-([a-z]+)$/)||[]
  direction=options.some(o=>o[0]===face)?face:'all'
  media=valid.includes(mode)?mode:'model'
  if(media==='compare'&&direction==='all')direction='front'
  main.className=(direction==='all'?'':'single ')+media
  main.replaceChildren()
  views=[]
  for(const [id,name,angle] of options){
    if(direction!=='all'&&id!==direction)continue
    const card=document.createElement('article')
    if(id==='left'||id==='right')card.className='short'
    const caption=media==='compare'?(card.className?'원화 / 3D':'위 원화 · 아래 3D'):media==='model'?'3D':'원화'
    card.innerHTML='<h2>'+name+'<span>'+caption+'</span></h2><div class="views"></div>'
    main.append(card)
    function pane(){
      const el=document.createElement('div')
      el.className='pane';card.lastChild.append(el);return el
    }
    if(media!=='model'){
      const img=new Image()
      img.src='concepts/hall-D-'+id+'.png';img.alt=name+' 원화'
      pane().append(img)
    }
    if(media!=='concept')preview(pane(),angle)
  }
  for(const btn of document.querySelectorAll('nav button'))btn.setAttribute('aria-pressed',String([media,direction].includes(btn.value)))
  reset.hidden=media==='concept'
  document.querySelector('#help').textContent=media==='concept'?'방향을 선택하면 크게 볼 수 있어요.':'3D 그림을 끌어 회전 · 휠로 확대 · 방향을 선택해 원화와 비교'
  views.forEach(render)
}
function buttons(group,items){
  for(const [id,name] of items){
    const btn=document.createElement('button')
    btn.textContent=name;btn.value=id
    btn.onclick=()=>{
      if(group==='angles'){direction=id;if(id==='all'&&media==='compare')media='model'}
      else {media=id;if(media==='compare'&&direction==='all')direction='front'}
      location.hash=direction+'-'+media
    }
    document.getElementById(group).append(btn)
  }
}
buttons('angles',[['all','네 면'],options[0],options[1],options[3],options[2]])
buttons('media',[['concept','원화'],['model','3D'],['compare','비교']])
reset.onclick=mount
window.onhashchange=mount
window.onresize=()=>views.forEach(render)
mount()
