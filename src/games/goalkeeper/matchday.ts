import * as T from 'three'

export function matchday(scene:T.Scene,field:T.Group){
  const haze=new T.FogExp2(0x102444,.019)
  scene.fog=haze
  scene.background=new T.Color(0x071431)
  scene.environmentIntensity=.26
  for(const obj of scene.children){
    if((obj as T.Mesh & {isSky?:boolean}).isSky) obj.visible=false
    if(obj instanceof T.HemisphereLight){
      obj.color.setHex(0x92caff);obj.groundColor.setHex(0x313662);obj.intensity=.68
    }
    if(obj instanceof T.DirectionalLight){
      obj.color.setHex(0xe2f5ff)
      obj.intensity=1.12
      obj.target.position.copy(field.position).add(new T.Vector3(0,0,19))
      obj.position.copy(obj.target.position).add(new T.Vector3(22,46,17))
      Object.assign(obj.shadow.camera,{left:-39,right:39,top:39,bottom:-39,near:1,far:135})
      obj.shadow.camera.updateProjectionMatrix()
      obj.shadow.mapSize.set(2048,2048)
      obj.shadow.bias=-.00016
    }
  }
  const rim=new T.DirectionalLight(0x84bfff,1.34)
  rim.position.set(-6,4,-5)
  scene.add(rim)
  const ground=scene.getObjectByName('campus-ground') as T.Mesh|undefined
  if(ground&&!Array.isArray(ground.material)){
    const mat=ground.material, prior=mat.onBeforeCompile.bind(mat)
    mat.onBeforeCompile=(s,r)=>{
      prior(s,r)
      s.vertexShader='varying vec2 turfXZ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nturfXZ=position.xz;')
      s.fragmentShader='varying vec2 turfXZ;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec2 q=turfXZ-vec2(${field.position.x.toFixed(3)},${field.position.z.toFixed(3)});
        if(abs(q.x)<16.75 && q.y>-.1 && q.y<52.0 && diffuseColor.g>diffuseColor.r*1.17){
          float cut=smoothstep(-.08,.08,sin(q.y*.785398));
          float wash=1.0-.33*smoothstep(7.,20.,abs(q.x));
          diffuseColor.rgb*=vec3(.54,1.54,1.03)*(.81+.37*cut)*wash;
        }`)
    }
  }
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
    const halo=new T.Sprite(shine);halo.position.set(x,16,z-.22);halo.scale.set(17,10,1);field.add(halo)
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
  return {haze,dispose(){rig.dispose();maps.forEach(m=>m.dispose())}}
}
