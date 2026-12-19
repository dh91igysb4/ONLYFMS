import * as T from 'three'
import {workshop} from './hall.mjs'
import {joinery} from './architecture.mjs'
import {randomStream} from './scenery.mjs'
import {walkGrid,route} from './layout.mjs'
import {regionShape,trailField} from './region-shape.mjs'
import {drips} from './mine-pools.mjs'

const pools=new Set(['cavepool','crystal','lava'])
const {sin,cos,PI}=Math

// A worn band on the stone follows a reachable path, rounded at the inside
// corners. It is only a material mask and never changes the mine generator.
export function pitTrail(world,links,width,height,pad,n){
  const grid=walkGrid(world)
  const tracks=[]
  for(const link of links){
    const points=route(grid,world.start,[link.x,link.z])
    if(points.length>=3)tracks.push([.55,points.map(([x,z])=>[x+.5,z+.5])])
  }
  if(world.id==='mine40')tracks.push([.65,[[17.5,2.55],[18.5,2.5],[18.35,4.5]]])
  return trailField(world.id,width,height,pad,n,tracks)
}

function bankStones(world,k,rand){
  // Mixed groups of broken slate fall towards the pool. The toe of every
  // cobble is buried so the dropped surface never exposes a gap underneath.
  const palettes={
    cavepool:[0x49636b,0x748988,0x394655,0x576c85],
    crystal:[0x564471,0x826394,0x574862,0x9884a8],
    lava:[0x532c36,0x372431,0x7a4640,0x4c2b35]
  }
  const pebble=new T.DodecahedronGeometry(1)
  const dims=new T.Vector3()
  const shade=(i)=>.78+.21*pebble.attributes.position.getY(i)
  for(let z=0;z<world.tiles.length;z++)for(let x=0;x<world.tiles[z].length;x++){
    const tile=world.tiles[z][x],colors=palettes[tile]
    if(!colors)continue
    for(const [dx,dz] of [[0,1],[1,0],[0,-1],[-1,0]]){
      if(world.tiles[z+dz]?.[x+dx]!=='stone'||rand()<.15)continue
      const offset=rand()-.5,scale=.08+.255*rand()
      for(let i=0,n=2+Math.floor(rand()*4);i<n;i++){
        const side=offset+(i?rand()-.5:0),r=scale*(i?.22+.58*rand():1)
        const dist=.4-.14*rand()
        const u=x+.5+dx*dist+dz*side,v=z+.5+dz*dist-dx*side
        const angle=new T.Quaternion().setFromEuler(new T.Euler(.21*rand(),PI*rand(),.22*rand()))
        dims.set(1.12*r,.09+r*(.6+.61*rand()),r*.88)
        k.piece(pebble,colors[Math.floor(rand()*4)],u,.012,v,...dims,angle,6,shade)
      }
    }
  }
}

// Survey in projected world space. The tangent straights meet a single
// circular bend around the pool. All distances are measured along the
// centreline, so the sleeper axes stay normal to both rails at every joint.
function tram(){
  const k=workshop(),{patch}=joinery(k,'game'),shape=regionShape('cave')
  const [x,z]=[24.91,33.12],[ox,oz]=shape.point(x,z),[nx,nz]=shape.point(25.84,19.33)
  const [bx,bz]=[22.73,26.18],radius=5.8
  const start=Math.atan2(ox-bx,oz-bz),end=Math.atan2(bx-nx,bz-nz)
  const toe=radius*Math.tan((start-end)/2)
  const lead=Math.hypot(ox-bx,oz-bz)-toe,bend=radius*(start-end)
  const run=Math.hypot(nx-bx,nz-bz)-toe,length=lead+bend+run
  const cx=radius*cos(start)-lead*sin(start),cz=-radius*sin(start)-lead*cos(start)
  function frame(s){
    const a=start-T.MathUtils.clamp(s-lead,0,bend)/radius
    const d=s<lead?s-lead:Math.max(0,s-lead-bend)
    return [cx-radius*cos(a)-d*sin(a),cz+radius*sin(a)-d*cos(a),a]
  }
  const rand=randomStream(811),count=Math.round(length/.4)
  const spike=new T.CylinderGeometry(.023,.03,.025,6),slate=new T.IcosahedronGeometry(1)
  for(let i=0;i<count;i++){
    k.facade(...frame(length*(i+.5)/count))
    k.box([0x905633,0x764024,0x855034][i%3],0,.636,0,1.12+.08*rand(),.144,.184+.026*rand(),undefined,3)
    for(const side of [-1,1]){
      k.box(0x533831,side*.376,.712,0,.202,.014,.127,undefined,7)
      k.piece(spike,0x997052,.442*side,.729,0,1,1,1,undefined,7)
    }
    for(let j=0;j<8;j++){
      const stone=j%3?(.53+rand()*.247)*(j%2?1:-1):(rand()-.5)*.55
      const r=.018+.051*rand()
      k.piece(slate,[0x574956,0x746066,0x4f4a50,0x957c6b][j%4],stone,.673,.36*(rand()-.5),
        r*1.34,r*.53,r,undefined,6)
    }
  }
  // Sweep a continuous foot, web and rounded head. Tangent points are
  // shared between the straight and rolled parts, including their normals.
  const stations=[frame(0),...Array.from({length:41},(_,i)=>frame(lead+bend*i/40)),frame(length)]
  for(const side of [-1,1]){
    k.facade(0,0,0)
    function mould(color,section){
      patch(color,section.length-1,stations.length-1,(_,v,i,j)=>{
        const [u,w,a]=stations[j],[dx,y]=section[i],offset=side*.36+dx
        return [u+cos(a)*offset,y,w-sin(a)*offset]
      },false,7)
    }
    mould(0x493d3a,[[-.059,.708],[-.059,.72],[-.049,.726],[.049,.726],[.059,.72],[.059,.708]])
    mould(0x6d4938,[[-.021,.726],[-.021,.748],[.021,.748],[.021,.726]])
    mould(0x938a7e,[[-.021,.748],[-.04,.748],[-.04,.764],[-.034,.772],[.034,.772],[.04,.764],[.04,.748],[.021,.748]])
    for(const s of [0,length]){
      k.facade(...frame(s))
      k.box(0x594843,side*.36,.718,0,.114,.016,.004,undefined,7)
      k.box(0x594843,side*.36,.737,0,.04,.022,.004,undefined,7)
      k.box(0x736358,side*.36,.759,0,.073,.021,.004,undefined,7)
    }
  }
  const mesh=k.finish('동굴 폐선')
  mesh.position.set(x,0,z)
  return mesh
}

function fungus(k,x,z,rand,bloom){
  const {turned}=joinery(k,'game')
  for(let j=0;j<5;j++){
    const a=j*2.4,s=j?.4+.43*rand():1,r=s*(.094+.056*rand())
    const u=x+.071*j*sin(a),v=z+.059*j*cos(a),h=s*(.21+.156*rand())
    turned(0xc0ab8c,u,.604,v,[[.39*r,0],[.21*r,.59*h],[.36*r,h]],6,5)
    turned(bloom?0x52dcb6:0xe98041,u,.604+h,v,
      [[0,-.013],[r,.004],[.98*r,.21*r],[.71*r,.52*r],[.38*r,.71*r],[.001,.754*r]],8,2)
  }
}

export function pitDebris(world,scene){
  const k=workshop(),rand=randomStream(3811+Number(world.id.slice(4)||0))
  const stone=new T.IcosahedronGeometry(1),chip=new T.OctahedronGeometry(1)
  bankStones(world,k,rand)
  // Fallen slate clusters gather at wall toes, thinning rapidly toward the
  // usable centre. Reuse the low-poly stone in the existing debris batch.
  const flakes=randomStream(883+world.tiles.length)
  const shades=[0x687179,0x777786,0x554959,0x494559,0x968274]
  if(world.id==='cave')scene.add(tram())
  world.tiles.forEach((row,z)=>row.forEach((t,x)=>{
    if(t!=='stone'||world.items.some(a=>a.x===x&&a.z===z))return
    const edge=[[1,0],[0,1],[-1,0],[0,-1]].find(([i,j])=>world.tiles[z+j]?.[x+i]==='cavern')
    if(!edge&&rand()>.22)return
    const [dx,dz]=edge||[0,0],u=x+.5+dx*.27,v=z+.5+dz*.27
    if(edge&&flakes()<.39){
      const a=flakes()-.5
      for(let j=0;j<6;j++){
        const scale=(.13+.14*flakes())*(1-.14*j),reach=.137-.079*j
        const off=a+(flakes()-.5)*(.39+.106*j)
        const ox=u+dx*reach+dz*off,oz=v+dz*reach-dx*off
        if(world.tiles[Math.floor(oz)]?.[Math.floor(ox)]!=='stone')continue
        const turn=new T.Quaternion().setFromEuler(new T.Euler(.38*flakes(),a+4.87*j,.12*flakes()))
        k.piece(stone,shades[j%5],ox,.648,oz,scale*1.27,.36*scale,.71*scale,turn,6)
      }
    }
    if(edge&&rand()<.18)fungus(k,u,v,rand,rand()<.6)
    const count=edge?6:4
    for(let i=0;i<count;i++){
      const stoneSize=.022+.067*rand()**2
      k.piece(i%2?stone:chip,[0x7c7066,0x605868,0xa48b6c,0x44404e][i%4],u+(rand()-.5)*.67,.675,v+(rand()-.5)*.61,stoneSize,.69*stoneSize,stoneSize*.87,undefined,6)
    }
  }))
  const mesh=k.finish('암반 가장자리')
  mesh.userData.terrain=true
  scene.add(mesh)
}

// Camera-facing flecks are tiny in world units; the same depth test as the
// lamps hides them behind rock. Alpha stays reserved for the character pass.
// Reject cells whose impact point would lie on the deformed bank. The
// mesh batch is projected later, so the anchor itself stays in map space.
export function dripSites(world){
  const {tiles,id}=world,shape=regionShape(id),sites=[]
  const key=(u,v,n)=>((u+n)*47+(v+n)*13+(u+n)*(v+n)*37+29)%127/127
  for(let v=0;3.3*v<tiles.length;v++)for(let u=0;3.3*u<tiles[0].length;u++){
    if(key(u,v,77)<.455)continue
    const x=3.3*(u+.29+.42*key(u,v,17)),z=3.3*(v+.29+.42*key(u,v,6))
    const [a,b]=shape.inverse(x,z)
    const pool=tiles[Math.floor(b)]?.[Math.floor(a)]
    if(pool!=='cavepool'&&pool!=='crystal')continue
    if([-.47,.47].some(i=>[-.47,.47].some(j=>tiles[Math.floor(b+i)]?.[Math.floor(a+j)]!==pool)))continue
    sites.push([a,b,pool==='crystal'?0xeebaff:0xc5ffff,2])
  }
  return sites
}

export function motes(world,scene,clock){
  const rand=randomStream(72445),points=[]
  world.tiles.forEach((row,z)=>row.forEach((t,x)=>{
    const hot=t==='lava'
    if(!hot&&(!pools.has(t)||rand()>.43))return
    const c=hot?0xffaf36:t==='crystal'?0xffbcfa:0x98ffff
    for(let i=0;i<(hot?2:1);i++)points.push([x+.2+.6*rand(),z+.2+.6*rand(),c,hot?1:0])
  }))
  if(!points.length)return
  points.push(...dripSites(world))
  const mat=new T.ShaderMaterial({
    uniforms:{clock},transparent:true,depthWrite:false,blending:T.CustomBlending,
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
    vertexShader:drips+`uniform float clock;varying vec3 tint;varying vec2 uv0;varying float a;
      void main(){
        uv0=position.xy*2.; tint=instanceColor;
        vec4 p=instanceMatrix*vec4(0.,0.,0.,1.);
        if(instanceMatrix[0].x>1.5){
          vec2 cell=floor(p.xz/3.3);
          float phase=dripPhase(cell,clock);
          float fall=clamp((phase-.7)/.3,0.,1.);
          p.xz=dripCentre(cell);
          p.y=.034+4.9*(1.-fall*fall);
          a=smoothstep(.70,.77,phase);
          vec4 viewDrop=modelViewMatrix*p;
          viewDrop.xy+=position.xy*vec2(.071,.084+.177*fall);
          gl_Position=projectionMatrix*viewDrop;
          return;
        }
        float hot=step(.5,instanceMatrix[0].x);
        float n=fract(sin(dot(p.xz,vec2(13.,71.)))*1318.13);
        float t=fract(n*43.+clock*(.21+.29*n+hot*.16));
        a=smoothstep(.0,.16,t)*(1.-smoothstep(.31,.92,t));
        p.y=.051+(.53+.83*hot)*(n+.34)*t;
        p.x+=.18*t*sin(t*6.+n*76.);p.z+=.11*t*cos(t*5.+n*21.);
        vec4 eye=modelViewMatrix*p;
        eye.xy+=position.xy*vec2(.075,.085+.062*hot)*(.58+.8*n);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec3 tint;varying vec2 uv0;varying float a;
      void main(){float d=max(0.,1.-length(uv0));gl_FragColor=vec4(tint,a*(d*d+.23*d));}`
  })
  const m=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,points.length)
  points.forEach(([x,z,c,h],i)=>{
    m.setMatrixAt(i,new T.Matrix4().makeScale(h===2?2:h?.9:.1,1,1).setPosition(x,0,z))
    m.setColorAt(i,new T.Color(c))
  })
  m.name='물안개와 불티'
  m.frustumCulled=false
  scene.add(m)
}

// A maintenance rack hangs from the front girder. The eye of the pick
// rests between two hooks. One to three brass studs mark the tool tier.
export function serviceRack(k,band,quality){
  const {turned,sweep,patch,eased}=joinery(k,quality)
  const y=1.452,z=.681,iron=0x35435b,brass=0xc48336,tar=0x593226
  const left=band===2?1.12:-.99
  for(const d of [-.61,.61]){
    k.box(tar,d,1.638,.566,.097,.46,.094)
    k.box(iron,d,1.813,.524,.14,.087,.207,undefined,7)
  }
  eased(0x764024,0,y,.586,1.89,.316,.098,.027,3)
  for(let i=0;i<band;i++)k.round(brass,(i-(band-1)*.5)*.112,y+.045,.642,.032,.035,.034,6,new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),PI/2))
  const x=left*.395
  for(const d of [-1,1]){
    const a=x+d*.138
    sweep(iron,[[a,y,.594],[a,y-.017,.727],[a,y+.058,.748]],.021,7)
  }
  const spin=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),-.113)
  k.round(0xd8954e,x-.031,1.244,z+.021,.043,.781,.054,8,spin)
  k.round(tar,x-.064,1.016,z+.021,.054,.196,.047,8,spin)
  for(const sign of [-1,1]){
    patch(iron,6,8,(u,v)=>{
      const a=v*2*PI,w=.072*(1-.91*u*u)
      return [x+sign*u*.356*1.09,1.542-.162*u*u+w*sin(a),z+.027+sign*w*cos(a)]
    },false,7)
  }
  eased(brass,x,1.565,z+.026,.157,.181,.155,.021,7)
  if(quality==='far')return
  const u=-x
  sweep(iron,[[u,1.555,.6],[u,1.521,.788],[u,1.601,.789]],.028,7)
  for(let i=0;i<4;i++){
    const r=.185+.013*i
    turned(i%2?0xcc8e48:0xe6b465,u,1.324,.656+i*.034,
      [[r-.023,.002],[r-.011,-.023],[r+.013,-.022],[r+.025,.0],[r+.01,.019],[r-.023,.002]],16,3,true)
  }
  sweep(tar,[[u+.121,1.557,.643],[u+.181,1.509,.817],[u+.066,1.448,.82],[u+.094,1.407,.636]],.023,3)
}
