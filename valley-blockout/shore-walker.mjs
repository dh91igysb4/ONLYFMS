import {fabric,finishAngler} from './angler-finish.mjs'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// The editor and game share one upright, +Z-facing rig. All lengths below are
// in workshop units, with the ground at y=0 and 24 units to one world tile.
const tile=24,hip=13.6,bone=5.61,ankle=2.5
const neckHeight=11.25,eyes=4.43
export const eyeHeight=(hip+neckHeight+eyes)/tile
const teal=0x216877,blue=0x235667,cream=0xffefcf,coral=0xf56f4e
const ink=0x2d2130,hair=0x643822,nape=0x4c2b21,skin=0xffcca0,warm=0xe89b74
const gold=0xffb13a,light=0xffc64c,fold=0xd67c22,lining=0x91401e
const jeans=0x414e74,denim=0x303756,leather=0x80472b,sole=0x432d2c
const V=(x,y,z)=>new T.Vector3(x,y,z)

// Rounded cross-sections let fabric taper, gather and extend to the back.
// Rows specify height, two radii and the optional forward shift of the seam.
function profile(rows,ribs,master,creased){
  const n=ribs?(master?144:96):(master?44:24),vertices=[],indices=[]
  for(const [y,rx,rz=rx,offset=0] of rows){
    const base=vertices.length/3
    for(let i=0;i<n;i++){
      const t=i*2*Math.PI/n,warp=ribs?1+ribs*Math.cos(24*t):1
      const gather=creased?.026*Math.sin(t*4+y*.48)+.011*Math.sin(t*7-y*.75):0
      vertices.push(rx*(warp+gather)*Math.sin(t),y,offset+rz*(warp+gather)*Math.cos(t))
      if(!base)continue
      const a=base+i,b=base+(i+1)%n
      indices.push(a-n,b-n,a,b-n,b,a)
    }
  }
  const top=(rows.length-1)*n
  for(let i=1;i<n-1;i++)indices.push(0,i+1,i,top,top+i,top+i+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

// Bake colour and join the pieces on each bone. Stripes, seams and buttons
// keep their smooth normals without requiring a draw call per tiny detail.
function partGeometry(material,name,draw,paint){
  const shapes=[],master=material.userData.master
  const finish=draw===cap||name==='산호색 방울'?fabric.knit:
    draw===leg?fabric.denim:draw===boot||draw===shin?fabric.boot:fabric.matte
  let surface
  function add(g,color,finishType=surface){
    if(!g.index){
      const n=g.attributes.position.count
      g.setIndex(Array.from({length:n},(_,i)=>i))
    }
    if(!g.attributes.normal)g.computeVertexNormals()
    for(const attr of Object.keys(g.attributes))if(attr!=='normal'&&attr!=='position')g.deleteAttribute(attr)
    const c=new T.Color(paint?.[color]??color),rgb=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<rgb.length;i+=3)c.toArray(rgb,i)
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    const type=draw===pole&&[denim,cream,0xc87e39].includes(color)?fabric.metal:
      [gold,fold,light,lining].includes(color)?fabric.shell:color===jeans?fabric.denim:finish
    g.setAttribute('fabric',new T.Uint8BufferAttribute(new Uint8Array(rgb.length/3).fill(finishType??type),1))
    shapes.push(g)
  }
  function form(c,rows,ribs=0){add(profile(rows,ribs,master,c===gold||c===jeans),c)}
  function oval(c,x,y,z,w,h,d,tilt=0){
    const size=Math.max(w,h,d)>2?(master?32:20):(master?20:12)
    add(new T.SphereGeometry(1,size,size/2+2).scale(w,h,d).rotateZ(tilt).translate(x,y,z),c)
  }
  function seam(c,r,points){
    const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)))
    add(new T.TubeGeometry(curve,points.length*(master?4:2),r,master?10:6),c)
  }
  draw({form,oval,seam,master,add,type:t=>{surface=t}})
  return mergeGeometries(shapes)
}

function part(parent,material,name,x,y,z,draw,paint){
  const mesh=new T.Mesh(partGeometry(material,name,draw,paint),material)
  mesh.name=name
  mesh.position.set(x,y,z)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

function coat({form,oval,seam}){
  form(denim,[[-3.3,3.8,2.9],[-2.5,5,3.8],[.5,5.1,3.9]])
  // The windbreaker rounds out over the hips and gathers at the waist.
  form(fold,[[-2,4.9,4.17],[-1.78,5.85,4.8],[-1.2,6.04,4.98],[0,5.94,4.96]])
  form(gold,[[-1.29,5.74,4.65],[-.93,6.14,5.11],[.33,6.03,5.1],[2.6,5.79,4.82],
    [5.52,6.03,5.11],[7.78,6.23,5.04],[9.09,5.81,4.53],[10.1,4.81,3.89],[10.53,3.1,3.26]])
  // Shingled hem and storm flap. These seams follow the changing
  // waist cross-section instead of floating above a cylindrical torso.
  form(light,[[-1.07,6.09,5.1],[-.9,6.22,5.22],[-.65,6.13,5.15]])
  for(const s of [-1,1]){
    seam(fold,.117,[[s*4.77,7.92,3.28],[s*4.08,8.73,3.37],[s*3.3,9.33,3.46]])
    seam(cream,.109,[[s*2.34,10.7,4.06],[s*2.55,9.49,4.15],[s*2.05,8.57,4.86],[s*2.06,7.63,4.85]])
    oval(lining,s*2.06,7.55,4.85,.191,.338,.17)
    oval(cream,s*2.06,7.5,5.02,.123,.176,.084)
    seam(fold,.13,[[s*2.19,1.28,4.64],[s*2.41,.67,4.67],[s*3.51,.42,4.24],[s*4.68,.66,3.26],[s*4.89,2.89,2.82]])
  }
  // The hood folds back over itself. The lining is visible from above.
  oval(fold,0,7.49,-4.1,5.33,4.1,2.42)
  oval(gold,0,7.99,-4.6,5.15,4.01,2.39)
  oval(lining,0,10.42,-4.87,4.07,1.26,1.68)
  seam(light,.57,[[-4.43,10.62,-2.22],[-4.73,10.7,-4.53],[-3.22,9.92,-6.17],
    [0,8.76,-6.76],[3.22,9.92,-6.17],[4.73,10.7,-4.53],[4.43,10.62,-2.22]])
  form(fold,[[9.55,4,3.7],[10.01,4.86,4.31],[11.17,4.67,4.02],[11.46,4.09,3.93]])
  form(light,[[9.49,4.56,4.09],[9.99,5,4.53],[11.28,4.95,4.48],[11.7,4.31,4.04]])
  form(blue,[[10.61,3.9,3.84],[11.79,4.33,4],[12.1,3.88,3.81],[12.52,3.11,3.04]])
  seam(cream,.244,[[0,-1.51,4.92],[0,-.17,5.12],[0,2.61,4.84],[0,5.47,5.13],
    [0,7.78,5.05],[0,9.63,4.47],[0,11.58,4.41]])
  oval(sole,0,8.73,4.97,.43,.59,.32)
  oval(cream,.08,8.17,5.25,.27,.56,.19,.15)
  for(const s of [-1,1]){
    seam(fold,.4,[[s*4.48,3.72,3.17],[s*3.71,2.28,3.77],[s*2.64,.59,4.54]])
    seam(light,.23,[[s*4.25,3.77,3.28],[s*3.47,2.38,3.91],[s*2.4,.67,4.71]])
    oval(cream,s*2,10.7,4.07,.27,.27,.19)
  }
}

function face({form,oval,seam}){
  form(skin,[[-.38,1.58,1.75,.29],[.02,3.27,3.54,.51],[.97,4.49,4.29,.55],
    [2.42,5.33,4.96,.33],[4.2,5.61,5.22,.16],[6.52,5.62,5.15],[8.3,5.24,4.86],[9.17,4.5,4.25]])
  // The back of the hair is one continuous cap with shaped locks at the
  // nape and the temples. Leave the ears outside the silhouette.
  oval(nape,0,5.17,-2.44,5.94,5.72,4.07)
  for(let i=-3;i<=3;i++){
    const a=i*.42
    oval(hair,5.33*Math.sin(a),3.87+.34*Math.abs(i),-1.16-4.4*Math.cos(a),
      1.52,3.76,.97,-.064*i)
  }
  for(const s of [-1,1]){
    oval(warm,s*5.39,3.36,-.01,1.04,1.32,.84)
    oval(skin,s*5.45,3.51,.24,.91,1.17,.76)
    oval(hair,s*5.18,6.05,1.98,.81,2.24,1.26,-s*.14)
    oval(hair,s*4.47,7.72,3.34,.92,1.88,1.04,s*.37)
    // Face A: two small, near-set dark eyes with no white or glint.
    oval(ink,1.62*s,eyes,5.13,.51,.61,.31)
    seam(hair,.162,[[s*1.05,5.85,5.12],[s*1.8,5.98,4.93],[s*2.58,5.9,4.6]])
  }
  oval(hair,-2.42,8.13,4.38,2.67,.99,.96,.283)
  oval(warm,0,3.21,5.19,.63,.58,.61)
  seam(0x954d3c,.162,[[-.91,1.89,5.02],[0,1.81,5.08],[.91,1.89,5.02]])
}

function cap({form,oval}){
  form(teal,[[1.44,6.35,6.04],[2.6,6.61,6.23],[3.71,6.48,6.12,-.14],[5.26,5.91,5.61,-.46],
    [6.57,4.77,4.55,-.78],[7.53,3.13,3.06,-1.03],[8.02,1.2,1.16,-1.29],[8.1,.35,.35,-1.33]],.014)
  form(blue,[[-.11,5.91,5.85],[.27,6.52,6.33],[.99,6.83,6.54],[2.66,6.79,6.47],
    [3.08,6.31,6.12]],.013)
  form(cream,[[.19,6.42,6.11],[.51,6.85,6.56],[1.57,6.91,6.58],[1.85,6.74,6.43]],.011)
  oval(0xb55f39,-4.86,1.31,4.52,.88,1.04,.86)
  oval(cream,-5.17,1.33,5.11,.23,.24,.23)
}

function pole({form,oval,seam}){
  form(sole,[[-4.66,.25],[-4.52,.51],[-4.18,.56],[2.19,.5],[2.4,.42]])
  form(0xeeb264,[[2.12,.41],[6.58,.36],[15.33,.25],[23.69,.17]])
  for(const y of [-4,2.23,7.17,14.73,21.24,23.52]){
    const r=y<3?.568:.52-y*.011
    form(y<0?cream:lining,[[y-.23,r],[y+.23,r]])
  }
  oval(denim,0,2.54,.87,1.16,1.11,1.23)
  oval(cream,1.03,2.57,.93,.25,.85,.87)
  oval(0xc87e39,1.26,2.55,.91,.23,.46,.46)
  seam(denim,.134,[[1.29,2.6,.81],[1.52,3.51,.78],[1.99,3.5,.8]])
  oval(sole,2,3.5,.8,.31,.29,.29)
  seam(cream,.065,[[0,23.63,0],[.62,21.32,.89],[1.05,19.45,1.98]])
  oval(coral,1.05,19.05,1.98,.68,1.06,.68)
  oval(cream,1.05,19.27,1.98,.7,.34,.7)
}

function leg({form}){
  form(jeans,[[-7.18,.99,1.33],[-6.64,1.91,1.93],[-5.62,2.17,2.31],[-3.61,2.32,2.51],
    [-1.1,2.54,2.74],[.21,2.5,2.7],[1.1,1.98,2.1]])
}
function shin({form}){
  form(jeans,[[-4.8,1.83,1.86],[-1.28,2.06,2.15],[-.12,2.17,2.26],[.88,1.78,1.82]])
  form(leather,[[-6.44,1.81,1.96],[-5.31,2.09,2.13],[-2.68,2.19,2.31],[-2.16,2.02,2.16]])
  form(sole,[[-3.13,2.14,2.27],[-2.94,2.35,2.46],[-2.19,2.34,2.45],[-1.92,2.09,2.19]])
}
function boot({form,seam}){
  form(sole,[[-ankle,2.01,3.14,.85],[-2.29,2.35,3.51,.88],[-1.75,2.36,3.55,.88],[-1.49,2.14,3.42,.87]])
  form(0xac7046,[[-1.76,2.33,3.54,.877],[-1.63,2.39,3.566,.874],[-1.52,2.32,3.495,.864]])
  seam(0x613723,.117,[[-2.02,-1.3,2.36],[-1.74,-.77,2.72],[0,-.512,3.316],[1.74,-.77,2.72],[2.02,-1.3,2.36]])
  form(0x9d5531,[[-1.8,2.28,3.5,.87],[-1.24,2.32,3.5,.84],[-.53,2.27,3.26,.72],
    [.15,2.14,2.62,.39],[.88,1.97,2.06],[1.39,1.57,1.75]])
}

function sleeve({form}){
  form(gold,[[-6.03,1,1.23],[-5.57,1.8,1.83],[-4.79,1.98,2.01],[-4.23,2.09,2.11],[-3.89,1.98,2.07],[-3.54,2.14,2.2],[-1.34,2.12,2.45],
    [.21,2.11,2.36],[1.26,1.75,1.94],[1.9,.86,.94],[2,.21,.31]])
}
function cuff({form}){
  form(gold,[[-4.18,1.64,1.82],[-3.38,2.06,2.24],[-2.2,2.05,2.23],[-1.66,1.96,2.09],[-1.36,2.14,2.19],[-.56,1.97,2.03],[.72,1.72,1.79]])
  form(fold,[[-4.41,1.59,1.81],[-4.19,1.95,2.06],[-3.6,1.99,2.11],[-3.4,1.83,2.01]])
  form(light,[[-3.65,2.034,2.13],[-3.46,2.097,2.17],[-3.28,2.08,2.15]])
  form(blue,[[-4.84,1.45,1.59],[-4.19,1.69,1.82]])
}

export function makeAngler(mask=false,quality='game',style=null){
  const length=style?.legLength??1,base=!!style?.base
  const link=bone*length,waist=hip+2*(link-bone)
  const pivot=style?.pivot??new T.Group()
  pivot.name=style?.name??'청록 비니 낚시꾼'
  pivot.scale.setScalar(1/tile)
  const material=finishAngler(mask,quality==='master',style?.topName?.slice(4))
  const attach=(parent,name,x,y,z,draw)=>part(parent,material,name,x,y,z,draw,style?.paint)
  const shoulder=style?.shoulder??6.03
  const body=attach(pivot,style?.topName??(base?'면 셔츠':'방수 재킷'),0,waist,0,style?.coat??coat)
  const head=attach(body,style?.faceName??'얼굴 A',0,neckHeight,.42,style?.face??face)
  const hat=style?attach(head,style.hatName,0,0,0,style.hat):attach(head,'골지 비니',0,7.45,-.24,cap)
  if(!style)hat.rotation.x=-.178
  const pom=style?null:attach(hat,'산호색 방울',0,9.52,-1.3,({oval})=>{
    oval(0xc74932,0,-.54,0,1.88,1.73,1.87)
    oval(coral,0,.11,0,2.11,2.12,2.08)
  })
  const limbs=[]
  let grip=null
  for(const s of [-1,1]){
    const arm=attach(body,base?'셔츠 소매':'재킷 소매',s*shoulder,8.02,0,style?.basicSleeve?k=>style.basicSleeve(k,s):style?k=>{
      sleeve(k)
      if(style.id==='C')return
      // Short, stitched tabs on the outside of the sleeve.
      const x=2.08*s
      k.seam(light,.082,[[1.8*s,-1.39,1.26],[2.056*s,-1.72,.71],[2.132*s,-1.83,0],[2.04*s,-1.72,-.706],[1.8*s,-1.39,-1.26]])
      k.oval(style.cuff,x,-2.22,0,.136,.705,.847)
      k.oval(style.binding,x+.066*s,-2.22,.027,.099,.482,.63)
      k.oval(cream,x+.159*s,-2.22,.052,.087,.188,.196)
    }:sleeve)
    const forearm=attach(arm,'소맷단',0,-4.96,0,style?.basicCuff?k=>style.basicCuff(k,s):cuff)
    const hand=attach(forearm,s===1&&!base?'낚싯대 든 손':'빈손',0,-5.54,0,({oval})=>{
      oval(skin,0,0,0,1.59,1.73,1.68)
      oval(warm,-s*1.08,.17,.98,.72,.94,.71)
      if(style&&(s<0||base)){
        for(const [i,z] of [-.89,-.31,.31,.88].entries())
          oval(skin,-s*.114,-1.09+.094*Math.abs(i-2),z,1.13,.79,.477,-s*.18)
        oval(skin,-s*1.06,-.044,1.156,.596,.79,.537,s*.38)
      }
      if(s===1&&!base)for(const h of [-.68,.03,.69])oval(skin,-.04,h,1.07,1.32,.51,.716,-.08)
    })
    if(s===1&&!base){
      if(style?.dressed){
        grip=new T.Group()
        grip.name='손잡이'
        hand.add(grip)
      }else grip=attach(hand,'대나무 낚싯대',0,0,0,pole)
    }
    const rod=s===1?grip:null
    const thigh=attach(pivot,style?.bottomName??'바지',s*2.56*(style?.hips??1),waist,0,style?.thigh?k=>style.thigh(k,s):leg)
    const calf=attach(thigh,'장화 목',0,-link,0,style?.basicShin?k=>style.basicShin(k,s):shin)
    const foot=attach(calf,'갈색 장화',0,-link,0,style?.basicBoot?k=>style.basicBoot(k,s):style?k=>{
      boot(k)
      k.form(style.binding,[[.19,2.06,2.47,.39],[.26,2.132,2.54,.35],[.45,2.103,2.4,.29],[.52,2.011,2.28,.26]])
      k.oval(sole,s*2.028,.302,.88,.181,.326,.44)
      k.add(new T.SphereGeometry(.201,10,7).translate(s*2.068,.324,.88),0xe4b264,fabric.metal)
    }:boot)
    if(style){
      arm.scale.x=style.sleeve
      thigh.scale.x=style.leg
      thigh.geometry.scale(1,length,style.leg)
      calf.geometry.scale(1,length,1)
    }
    limbs.push({s,arm,forearm,rod,thigh,calf,foot})
  }

  if(style){
    body.scale.set(style.width,style.torso,style.depth)
    head.scale.setScalar(style.head).divide(body.scale)
    pivot.userData.eyeHeight=(waist+neckHeight*style.torso+eyes*style.head)/tile
  }
  function pose(angle,phase=0,stride,action){
    pivot.rotation.y=angle
    const moving=stride===undefined?Math.abs(phase):Math.min(1,stride/.16)
    const swing=stride===undefined?phase*(1-phase*phase):Math.cos(Math.PI*stride/.82)*moving
    const run=action?.mode==='run'?moving:0
    const farm=action?.mode==='farm'?action:null
    const reach=action?.mode==='cast'||action?.mode==='tool'||!!farm
    const fishing=action?.mode==='fish'?action:null
    const cast=fishing?fishing.brace:reach?Math.sin(Math.PI*action.t)**2:0
    const gather=farm&&(farm.kind==='harvest'||farm.kind==='collect')
    const dip=farm?(gather?1.45:farm.kind==='sow'?.771:.33)*cast:action?.mode==='tool'?cast:0
    // Transfer weight towards the planted boot. Limit the travel of the
    // pelvis to the actual chain length, even on the widest running step.
    const rest=style?(1-moving)*(1-cast):0
    const step=(5.13+run*.916)*phase+(style?.lead??0)*rest
    const height=Math.min(waist-1.16*phase*phase-.47*run-1.03*cast-.61*dip,
      ankle+Math.sqrt(4*link*link-step*step))
    body.position.x=-.44*swing+.637*cast
    body.position.y=height
    body.rotation.set(.066*moving+.106*run+.163*cast+.211*dip,.086*phase-.24*cast,.028*swing-.072*cast)
    head.rotation.set(-.05*moving-.08*run+.092*cast,-.071*phase+.112*cast,-.022*swing+.03*cast)
    if(style){
      body.rotation.y+=rest*style.yaw
      body.rotation.z-=rest*style.roll*.45
      head.rotation.x-=rest*(style.id==='D'?.092:.035)
      head.rotation.z+=rest*style.roll
      head.rotation.y-=rest*style.yaw*.84
    }
    if(fishing){
      body.rotation.set(fishing.lean,-.07-.15*fishing.pull,-.04*fishing.brace)
      head.rotation.set(.08-.18*fishing.lift-.31*fishing.lean,.04,.025*fishing.crank)
    }
    if(pom)pom.position.x=.32*swing
    for(const {s,arm,forearm,rod,thigh,calf,foot} of limbs){
      arm.rotation.y=0
      forearm.rotation.y=forearm.rotation.z=0
      arm.rotation.z=.12*s
      const holding=rod?.visible
      arm.rotation.x=holding?-.148+.191*phase-.982*cast:(.55+.26*run)*s*phase-.317*cast
      forearm.rotation.x=holding?-.92+.406*cast:-.17-.22*moving-.353*run
      if(style){
        arm.rotation.z+=s*rest*(style.id==='F'&&s<0?.103:.023)
        arm.rotation.x+=rest*(holding?.045:s>0?.121:-style.elbow*.42)
        forearm.rotation.x+=rest*(holding?0:s>0?-.208:style.elbow+.17)
        if(!base&&!style.dressed&&style.id==='C'&&reach){
          // Let the elbow take up the rest of the cast below the cape.
          const angle=T.MathUtils.clamp(arm.rotation.x,-.81,.81)
          forearm.rotation.x+=arm.rotation.x-angle
          arm.rotation.x=angle
        }
        foot.rotation.y=s*style.toe*rest
      }
      if(rod)rod.rotation.set(.42-arm.rotation.x-forearm.rotation.x+.05*swing+.886*cast+.293*dip,
        .14*cast,-.29-.074*run)

      if(fishing){
        const {reach,elbow,crank,tilt,pull,roll,lift}=fishing
        const right=s===1
        // Both palms come together at the reel. For a trophy the elbows
        // swing out first and the forearms frame the catch above the cap.
        const support=right?0:1
        arm.rotation.set(-(right?reach:.62+.21*pull+.12*crank)*(1-lift)-2.51*lift,
          s*.08,s*((-.22-.04*support)*(1-lift)+.68*lift))
        forearm.rotation.set((right?elbow:-.94-.13*crank)*(1-lift)-.55*lift,0,
          -s*(right?.17:.47)*(1-lift)-s*.89*lift)
        if(rod){
          // Correct for torso, upper arm and elbow rotation. The shaft
          // rests in the hand even when the player leans back to strike.
          rod.rotation.set(tilt,0,roll-.12)
          const q=new T.Quaternion()
          for(const part of [body,arm,forearm])rod.quaternion.premultiply(q.copy(part.quaternion).invert())
        }
      }
      if(farm){
        // Scoop from the furrow or sweep an open hand across the row.
        const sweep=Math.sin(2*Math.PI*farm.t)*cast
        const extend=s===1?1:gather?.742:.19
        arm.rotation.x=-.14-extend*(gather?.86:1.25)*cast
        arm.rotation.y=extend*(gather?.27*cast:.84*sweep)
        arm.rotation.z=s*(.079+.248*cast)-.24*sweep
        forearm.rotation.x=-.29-(gather?.58*cast-.39*sweep:.55*cast+.45*sweep)
        forearm.rotation.z=-s*.26*cast
      }
      // Solve both bones from a grounded ankle target. The support foot
      // stays flat while the opposite knee bends through the passing pose.
      const lift=Math.max(0,s*swing)**2
      const z=s*step
      let y=height-ankle-(2.89+1.596*run)*lift
      // Keep the rising knee below the hem. Find the ankle target on
      // the shin's arc at the last free hip angle, without shifting the
      // support foot or shortening the horizontal stride.
      if(style&&lift>0){
        const limit=.799+.071*run
        const rear=link*Math.sin(limit)-z
        const drop=link*Math.cos(limit)+Math.sqrt(Math.max(0,link*link-rear*rear))
        y=Math.max(y,Math.min(height-ankle,drop))
      }
      const aim=-Math.atan2(z,y),bend=Math.acos(Math.min(1,Math.hypot(y,z)/(2*link)))
      thigh.position.y=height
      thigh.rotation.x=aim-bend
      calf.rotation.x=bend*2
      foot.rotation.x=-aim-bend+.19*lift
    }
  }
  pose(0)
  function dispose(){
    pivot.traverse(o=>o.geometry?.dispose())
    material.dispose()
  }
  function replaceFace(draw){
    const previous=head.geometry
    head.geometry=partGeometry(material,head.name,draw,style.paint)
    previous.dispose()
  }
  return {pivot,pose,dispose,replaceFace,head,grip}
}

export function shoreWalker(rig=makeAngler()){
  const root=new T.Group(),{pivot,pose,dispose}=rig
  root.model=pivot
  // One broad contact patch and two darker footprints, on the ground.
  const phaseUniform={value:0},swingUniform={value:0}
  const shadow=new T.Mesh(new T.PlaneGeometry(1.18,1.22),new T.ShaderMaterial({
    uniforms:{phase:phaseUniform,swing:swingUniform},
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 point;
      void main(){point=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 point;uniform float phase,swing;
      float foot(float side){
        vec2 d=point-vec2(side*.107,-.036-side*.214*phase);
        return (1.-smoothstep(.051,.192,length(d*vec2(1.,.72))))*(1.-max(0.,side*swing)*.83);
      }
      void main(){
        float contact=1.-smoothstep(.09,.53,length(point*vec2(1.,1.1)));
        gl_FragColor=vec4(.039,.019,.035,.31*contact+.42*max(foot(-1.),foot(1.)));
        #include <colorspace_fragment>
      }`
  }))
  shadow.name='발밑 그림자'
  shadow.rotation.order='YXZ'
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=.027
  root.add(pivot,shadow)
  root.pose=(angle,phase=0,stride,action)=>{
    pose(angle,phase,stride,action)
    shadow.rotation.y=angle
    phaseUniform.value=phase
    swingUniform.value=stride?Math.cos(Math.PI*stride/.82)*Math.min(1,stride/.16):0
  }
  root.dispose=()=>{
    dispose()
    shadow.geometry.dispose()
    shadow.material.dispose()
  }
  return root
}
