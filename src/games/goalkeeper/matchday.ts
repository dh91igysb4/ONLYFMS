import * as T from 'three'
import {terraces,turf} from './pitch.ts'

export function matchday(scene:T.Scene,field:T.Group,coarse=false){
  const haze=new T.FogExp2(0x1c314c,.016)
  scene.fog=haze
  scene.background=new T.Color(0x07152d)
  scene.environmentIntensity=.19
  for(const obj of scene.children){
    if((obj as T.Mesh & {isSky?:boolean}).isSky) obj.visible=false
    if(obj instanceof T.HemisphereLight){
      obj.color.setHex(0xb3d5ff);obj.groundColor.setHex(0x5e6a5b);obj.intensity=.74
    }
    if(obj instanceof T.DirectionalLight){
      obj.color.setHex(0xfff4e1)
      obj.intensity=1.66
      obj.target.position.copy(field.position).add(new T.Vector3(0,0,12))
      obj.position.copy(obj.target.position).add(new T.Vector3(28,34,18))
      Object.assign(obj.shadow.camera,{left:-24,right:24,top:24,bottom:-24,near:1,far:135})
      obj.shadow.camera.updateProjectionMatrix()
      obj.shadow.mapSize.set(2048,2048)
      obj.shadow.bias=-.00010
      obj.shadow.normalBias=.018
      obj.shadow.radius=coarse?1.25:2.1
    }
  }
  const rim=new T.DirectionalLight(0xc3deff,1.07)
  rim.position.set(-6,4,-5)
  scene.add(rim)
  const ground=scene.getObjectByName('campus-ground') as T.Mesh|undefined
  if(ground)turf(ground,field,coarse)
  const stands=terraces(field,coarse)
  // A twilight horizon also picks up the broadcast lights behind each goal.
  const sky=new T.Mesh(new T.SphereGeometry(470,32,20),new T.ShaderMaterial({
    depthWrite:false,side:T.BackSide,
    vertexShader:`varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 direction;
      void main(){
        float h=max(0.,normalize(direction).y);
        gl_FragColor=vec4(mix(vec3(.004,.009,.032),vec3(.092,.144,.23),exp(-h*5.3)),1.);
        #include <colorspace_fragment>
      }`
  }))
  field.add(sky)
  // One batch for the floodlight arrays and their support frames.
  const rig=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),300)
  rig.count=0
  const o=new T.Object3D()
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    o.position.set(x,y,z);o.scale.set(w,h,d);o.updateMatrix()
    rig.setMatrixAt(rig.count,o.matrix);rig.setColorAt(rig.count++,new T.Color(color))
  }
  const pixels=new Uint8Array(64*64*4)
  for(let i=0;i<4096;i++){
    const r=Math.hypot(i%64-31.5,Math.floor(i/64)-31.5)/32
    pixels.set([109,186,255,Math.round(220*Math.max(0,1-r)**3)],i*4)
  }
  const glow=new T.DataTexture(pixels,64,64);glow.magFilter=T.LinearFilter;glow.needsUpdate=true
  const shine=new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false,fog:false})
  for(const x of [-18,18])for(const z of [6,29,52]){
    box(x,8,z,.19,16,.19,0x17223b)
    box(x,16,z,5.1,1.65,.22,0x14223a)
    for(let i=-4;i<=4;i++)for(let j=-1;j<=1;j++)box(x+i*.54,16+j*.48,z,.45,.35,.27,0xe7fcff)
    for(const offset of [-.23,.23]){
      const halo=new T.Sprite(shine)
      halo.position.set(x,16,z+offset)
      halo.scale.set(14,8,1)
      field.add(halo)
    }
  }
  field.add(rig)
  const maps:T.Texture[]=[glow]
  if(ground){
    const cv=document.createElement('canvas');cv.width=1024;cv.height=64
    const ctx=cv.getContext('2d')
    if(ctx){
      ctx.fillStyle='#081028';ctx.fillRect(0,0,1024,64)
      ctx.fillStyle='#54ff9b';ctx.fillRect(512,0,512,64)
      for(const offset of [0,512]){
        ctx.fillStyle=offset?'#061628':'#54ff9b'
        ctx.font='italic 1000 42px Arial';ctx.fillText(offset?'GSHS   /   01':'goalkeeper',offset+117,48)
        for(let i=0;i<4;i++){
          const a=offset+26+i*14
          ctx.beginPath();ctx.moveTo(a,51);ctx.lineTo(a+20,13);ctx.lineTo(a+29,13);ctx.lineTo(a+9,51);ctx.fill()
        }
      }
      const map=new T.CanvasTexture(cv);maps.push(map);map.colorSpace=T.SRGBColorSpace
      map.wrapS=T.RepeatWrapping;map.repeat.x=-4
      const material=new T.MeshBasicMaterial({map,toneMapped:false})
      for(const side of [-1,1]){
        const board=new T.Mesh(new T.PlaneGeometry(51,.81),material)
        board.position.set(side*16.95,.45,26);board.rotation.y=-side*Math.PI/2
        field.add(board)
      }
    }
  }
  return {haze,stands,dispose(){stands.dispose();rig.dispose();maps.forEach(m=>m.dispose())}}
}
