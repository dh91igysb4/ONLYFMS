import * as T from 'three'
import {makeAngler} from '../shore-walker.mjs'
import {topStyle} from '../live-tops.mjs'
import {homeIds} from '../home-kits.mjs'
import {wearItem,DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
import {fittingView} from '../live-fitting.mjs'
import {wardrobeTiles} from './wardrobe-tiles.mjs'

function review(){
  const main=document.querySelector('main')
  const canvas=document.createElement('canvas')
  canvas.style.cssText='position:fixed;left:-900px;width:440px;height:316px'
  document.body.append(canvas)
  const view=fittingView(canvas)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setSize(860,618)
  const camera=new T.OrthographicCamera(-.5,.5,.359,-.359,.01,10)
  const scene=new T.Scene()
  camera.position.set(0,.29,2)
  camera.lookAt(0,0,0)
  scene.add(new T.HemisphereLight(0xfffaff,0xe1d1c5,1.68))
  const key=new T.DirectionalLight(0xfff6e4,2.02)
  key.position.set(-4,6,5);scene.add(key)
  const edge=new T.DirectionalLight(0xe3faff,2.4)
  edge.position.set(4,4,-5);scene.add(edge)
  const entries=homeIds.map((id,i)=>{
    const card=document.createElement('a')
    const wear={...DEFAULT_OUTFIT,hat:'none',top:id}
    card.href='wardrobe.html#?wear='+encodeURIComponent(JSON.stringify(wear))
    card.innerHTML='<canvas width="860" height="618"></canvas><footer><small>0'+(i+1)+'</small>'+wearItem('top',id).name.split(' 26')[0]+'<span>입어 보기 ↗</span></footer>'
    main.append(card)
    const rig=makeAngler(false,'master',{base:true,...topStyle(id),topName:'top:'+id,
      sleeve:1,leg:1,width:1,torso:1,depth:1,head:1,hat:k=>k.oval(0,0,0,0,1,1,1),
      paint:{},binding:0x444444,elbow:0,toe:0,yaw:0,roll:0,lead:0})
    const body=rig.pivot.getObjectByName('top:'+id)
    for(const child of rig.pivot.children)child.visible=child===body
    rig.pivot.position.y=-(body.position.y+4.95)/24
    // Show just the textile pieces. The live rig bakes the wearer's neck and
    // upper arm into the same geometry, so hide their skin triangles here.
    for(const mesh of [body,...body.children.slice(1)]){
      const g=mesh.geometry
      const cloth=[]
      for(let j=0;j<g.index.count;j+=3){
        const v=g.index.getX(j)
        if(g.attributes.fabric.getX(v)!==0)cloth.push(v,g.index.getX(j+1),g.index.getX(j+2))
      }
      g.setIndex(cloth)
    }
    // Recess the neck opening where the fitting mannequin would sit.
    const inset=new T.Mesh(new T.CircleGeometry(2.64,48),new T.MeshBasicMaterial({color:0x12272c}))
    inset.rotation.x=-Math.PI/2
    inset.scale.y=1.045
    inset.position.y=11.075
    body.children[0].visible=false
    body.rotation.set(0,0,0)
    for(const arm of body.children.slice(1)){
      arm.rotation.set(0,0,Math.sign(arm.position.x)*.48)
      arm.children[0].visible=false
    }
    body.add(inset)
    scene.add(rig.pivot);rig.pivot.visible=false
    return {rig,wear,ctx:card.querySelector('canvas').getContext('2d')}
  })
  const buttons=document.querySelectorAll('button')
  function draw(mode){
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)))
    for(const {rig,wear,ctx} of entries){
      ctx.clearRect(0,0,860,618)
      if(mode<2){
        rig.pivot.visible=true
        rig.pivot.rotation.y=mode?Math.PI:0
        renderer.render(scene,camera);rig.pivot.visible=false
        ctx.drawImage(renderer.domElement,0,0)
      }else{
        view.draw({outfit:wear,angle:mode===2?0:-36,rod:mode===3})
        ctx.drawImage(canvas,0,0,860,618)
      }
    }
  }
  buttons.forEach((b,i)=>b.onclick=()=>draw(i))
  draw(Math.max(0,['','back','wear','rod'].indexOf(location.hash.slice(1))))
}
if(location.hash==='#tiles')document.body.textContent=wardrobeTiles()
else review()
