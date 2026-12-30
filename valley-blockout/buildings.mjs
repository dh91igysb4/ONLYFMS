import * as T from 'three'
import {joinery} from './architecture.mjs'
import {workshop} from './hall.mjs'

const oak=0xca823d,wood=0xad6032,honey=0xe8af65,ink=0x593226,plaster=0xffe4be,
  brass=0xffbc38,glass=0x427c8b,white=0xfff4d7,iron=0x35435b,stone=0xcbb28e,
  red=0xe54832,rope=0xedbb72
const blue=[0x244d7a,0x467fb3,0x70acd4], indigo=[0x282955,0x515b99,0x7c90ca],
  clay=[0x8d3022,0xd4502d,0xf57e46],sage=[0x3e543c,0x84964e,0xb6c972],
  slate=[0x253958,0x506f91,0x8faec1],charcoal=[0x282338,0x494563,0x8383a3]
const pi=Math.PI,{sin,cos}=Math
const rot=(angle,x=1,y=0,z=0)=>new T.Quaternion().setFromAxisAngle(new T.Vector3(x,y,z),angle)
const yaw=a=>rot(a,0,1),across=rot(pi/2,0,0,1)
const span=(n,fn)=>{for(let i=0;i<n;i++)fn(i)}
const signs=[-1,1]
const unitRod=new T.CylinderGeometry(1,1,1,4,1,true)
function kit(quality){
  const tools=workshop(),{box,beam,leaf,round,facade,piece}=tools
  const craft=joinery(tools,quality)
  const {eased,patch,sweep,sash,turned,pull,master,far}=craft
  const reset=()=>facade(0,0,0)
  function rod(c,a,b,r){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a))
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize())
    const mid=a.map((x,i)=>(x+b[i])/2)
    if(far)piece(unitRod,c,...mid,r,v.length(),r,q)
    else round(c,...mid,r,v.length(),r,master?12:6,q)
  }
  function flowers(x,z,width,y=0){
    box(wood,x,y+.108,z,width,.204,.29)
    for(const s of signs){
      const u=x+s*(width/2-.083)
      box(iron,u,y+.112,z+.148,.052,.176,.018)
      if(y>.15)beam(wood,[u,y-.116,z-.112],[u,y+.073,z+.071],.044)
    }
    box(oak,x,y+.19,z,width+.035,.06,.32)
    const n=Math.ceil(width*(far?3:7))
    span(n,i=>{
      const u=x+width*((i+.5)/n-.5),v=y+.27+.05*sin(i*2)
      leaf([0x49753a,0x719531,0x315d39][i%3],u,v,z,far?.199:.14,.127,.155)
      for(const s of signs){
        const h=v+.096+.053*sin(i*1.62+s),dx=u+.039*s
        const c=[0xfc5547,white,0xff98af,0xffc033][(i+s+1)%4]
        leaf(c,dx,h,z+.081-.051*s,.086,.065,.076,rot(s*i*.578))
        if(!far)leaf(brass,dx,h+.042,z+.124-.051*s,.028,.023,.024)
      }
    })
  }
  function pot(x,z,tint){
    turned(0xb3562d,x,0,z,[[.132,0],[.144,.028],[.147,.064],[.218,.242],
      [.226,.328],[.196,.324],[.191,.292],[0,.292]],12)
    round(oak,x,.291,z,.235,.053,.242,12)
    span(far?4:11,i=>{
      const a=i*2.4,dx=.166*cos(a),dz=.166*sin(a),y=.407+.089*sin(5*a)
      leaf(i%2?0x427032:0x7aa53a,x+dx,y,z+dz,.113,.149,.113)
      leaf(i%3?tint:white,x+dx,y+.127,z+dz,.073,.072,.072)
      leaf(brass,x+dx,y+.156,z+dz+.047,.038,.037,.036)
    })
  }
  // Outward +Z. The glass uses the opaque enamel finish of the hall.
  function pane(x,y,w=.76,h=.75,grid=2,z=0){
    sash(x,y,z+.015,w,h,grid,grid,glass,Math.min(w,h)<.59)
  }
  function door(x,w=.8,h=1.36,lattice=false){
    const y=.14+h/2
    box(ink,x,y,.032,w+.17,h+.12,.1)
    for(const s of signs){
      const u=x+s*w/4
      box(oak,u,y,.09,w/2-.02,h,.054)
      box(wood,u,.14+h*.19,.13,w/2-.086,h*.29,.044)
      pane(u,.14+h*.68,w/2-.115,h*.515,lattice?5:1,.118)
      pull(x+s*.067,.14+h*.358,.158,.77)
      for(const t of [.21,.84]){
        const hx=x+s*w*.477
        box(iron,hx,.14+h*t,.155,.068,.055,.028)
      }
    }
    eased(oak,x,.17+h,.106,w+.22,.102,.14,.021,3)
    eased(stone,x,.071,.128,w+.21,.142,.267,.038)
  }
  function lamp(x,y){
    box(ink,x,y+.19,.114,.065,.06,.254)
    if(far)return box(0xffdc70,x,y,.16,.184,.214,.231)
    turned(iron,x,y,.213,[[.098,.087],[.143,.094],[.132,.12],[.056,.188],[.041,.218]],8,7)
    for(const side of signs)beam(iron,[x+.084*side,y-.1,.25],[x+.113*side,y+.109,.25],.016)
    round(0xffdc70,x,y,.213,.082,.21,.11,6)
    round(ink,x,y-.126,.213,.055,.065,.112,6)
    leaf(brass,x,y-.18,.213,.038,.044,.038)
  }
  function shell(x,z,w,d,h,boards=false){
    box(boards?wood:plaster,x,h/2,z,w,h,d)
    box(ink,x,.15,z,w+.056,.28,d+.056)
    const walls=[[x,z+d/2,0,w],[x,z-d/2,pi,w],[x+w/2,z,pi/2,d],[x-w/2,z,-pi/2,d]]
    for(const [u,v,a,len] of walls){
      facade(u,v,a)
      if(boards&&!far)span(Math.ceil(h/.2),i=>box(i%3?oak:wood,0,.1+i*.195,.014,len,.188,.028))
      const n=far?1:Math.ceil(len/.42)
      span(n,i=>box(i%3?stone:0xd9c29e,len*((i+.5)/n-.5),.113,.027,len/n-.012,.22,.058))
      for(const y of [.28,h-.11])box(wood,0,y,.042,len+.084,.114,.095)
      for(const s of signs){
        const end=s*(len/2-.035)
        box(oak,end,h/2+.08,.045,.115,h-.16,.115)
        box(ink,end,h-.151,.052,.146,.175,.132)
        box(honey,end,h-.216,.076,.16,.044,.119)
        if(!far&&h>1.5)beam(wood,[end,h-.426,.066],[end-s*.292,h-.125,.066],.076)
      }
    }
    reset()
  }
  // Each slope has overlapping courses, separate raised barrel tiles and a fascia.
  function roof(x,z,len,depth,y,rise,palette,turn=0){
    facade(x,z,turn)
    const [shadow,mid,light]=palette,half=depth/2,peak=y+rise
    const slope=Math.hypot(half,rise),pitch=Math.atan2(rise,half),n=Math.round(len/.22)
    const shape=new T.Shape()
    shape.moveTo(-half+.08,y-.07);shape.lineTo(half-.08,y-.07);shape.lineTo(0,peak-.04);shape.closePath()
    const g=new T.ExtrudeGeometry(shape,{depth:len-.33,bevelEnabled:false})
    piece(g,plaster,-len/2+.165,0,0,1,1,1,yaw(pi/2))
    for(const s of signs){
      const q=rot(s*pitch),xEnd=s*(len/2-.144)
      box(shadow,0,y+rise/2,half*s/2,len,.115,slope,q)
      box(wood,xEnd,y-.035,0,.095,.134,depth-.17)
      box(oak,xEnd,y+rise*.45,0,.092,rise,.089)
      if(!far&&rise>.67&&turn===0){
        // Louvered vents on the gable end below the ridge beam.
        const r=Math.min(.16,rise*.172),cy=y+rise*.367
        const q=rot(s*pi/2,0,0,1)
        round(ink,xEnd+s*.061,cy,0,r*1.13,.066,r*1.13,16,q)
        round(0x273b45,xEnd+s*.094,cy,0,r,.015,r,16,q)
        for(const j of [-1,0,1])box(oak,xEnd+s*.115,cy+j*r*.48,0,.052,.022,r*(j===0?2:1.74))
      }
      const rows=far?1:Math.ceil(slope/.268)
      span(rows,i=>{
        const t=(i+.5)/rows
        box(i%2?mid:new T.Color(mid).multiplyScalar(.915).getHex(),0,peak-rise*t+.064,half*t*s,len-.018,.057,slope/rows+.017,rot(s*(pitch-(far?0:.074))),2)
      })
      span(n+1,i=>{
        const u=(i/n-.5)*(len-.104)
        if(far)return rod(mid,[u,peak+.094,0],[u,y+.094,half*s],.052)
        const tint=new T.Color(mid).lerp(new T.Color(light),.12+.097*sin(i*4.8+s*2.1)).getHex()
        // A shallow rolled section with a thick lip where the clay curls
        // over the drip edge. No black cylinder caps along the eaves.
        patch(tint,master?12:5,master?6:2,(t,v)=>{
          const a=(t-.5)*pi,lip=.061-.011*sin(pi*v)
          return [u+.049*sin(a),peak+.089+lip*cos(a)-v*rise,s*half*v]
        },s===1,2)
        round(shadow,u,y+.081,half*s,.057,.052,.055,master?12:7,rot(pi/2))
        round(tint,u,y+.081,(half+.028)*s,.041,.016,.041,master?10:6,rot(pi/2))
        if(i%2===1)box(honey,u,y-.093,s*(half-.085),.078,.137,.252)
      })
      box(ink,0,y-.031,half*s,len,.123,.087)
      box(oak,0,y-.101,half*s,len-.087,.059,.058)
      for(const side of signs){
        const u=side*(len/2-.036)
        box(shadow,u,y+rise/2+.028,s*half/2,.086,.168,slope+.044,q)
        box(light,u,y+rise/2+.111,s*half/2,.083,.038,slope+.044,q)
        beam(oak,[xEnd,y-.02,s*half*.91],[xEnd,peak-.047,0],.086)
      }
    }
    const tiles=far?1:Math.ceil(len/.315)
    span(tiles,i=>round(i%3?mid:light,len*((i+.5)/tiles-.5),peak+.152,0,.114,len/tiles+.003,.116,12,across))
    for(const s of signs){
      round(shadow,s*len/2,peak+.152,0,.127,.055,.127,12,across)
      round(light,s*(len/2+.034),peak+.152,0,.066,.03,.066,12,across)
    }
    reset()
  }
  function awning(x,z,w,y,depth,color,n=11,drop=.28){
    const width=w/n
    // Tension in the canvas is strongest at the ridge and the front rod.
    // Sewn scallops roll under to a shaded, slightly shorter lining.
    const rows=master?9:far?2:4,cols=master?8:far?2:4
    span(n,i=>{
      const center=x+w*((i+.5)/n-.5),c=i%2?white:color
      const hem=.15+.019*sin(i*2.17)
      function top(u,v){
        const d=sin(pi*v),crease=Math.sin(pi*u)
        return [center+(u-.5)*width,y-drop*v-d*depth*(.129+.05*crease),z+v*depth]
      }
      function point(u,t,_,j){
        if(j<=rows)return top(u,j/rows)
        const curl=sin(pi*u),dy=hem+.084*curl
        const [height,offset]=[[.031,.022],[.093,.024+.014*curl],[dy,.032+.031*curl],
          [dy-.002,.014+.031*curl],[.084,.003],[.013,-.011]][j-rows-1]
        return [center+(u-.5)*width,y-drop-height,z+depth+offset]
      }
      patch(c,cols,rows+6,point,true,8)
      if(!far)patch(new T.Color(c).multiplyScalar(.74).getHex(),cols,rows,(u,v)=>{
        const [a,b,d]=top(u,v)
        return [a,b-.019,d]
      },false,8)
    })
    for(const side of signs){
      const a=x+side*(w/2-.018)
      sweep(ink,[[a,y-.019,z],[a,y-.49*drop-.129*depth-.019,z+depth*.5],
        [a,y-drop-.021,z+depth]],.019)
      beam(wood,[a,y-drop-.32,z],[a,y-drop-.033,z+depth],.048)
    }
    rod(ink,[x-w/2,y-drop-.041,z+depth-.032],[x+w/2,y-drop-.041,z+depth-.032],.029)
  }
  function barrel(x,z,r=.193){
    if(far){
      round(wood,x,r*1.35,z,r*.87,r*2.7,r*.9,7)
      round(iron,x,r*2.42,z,r*.94,.046,r*.94,7)
      return
    }
    const stave=[[.83,0],[.873,.123],[.96,.586],[1,1.322],[.969,2.036],[.89,2.531],[.864,2.697],[.718,2.681],[.714,2.606]]
    turned(wood,x,0,z,stave.map(([w,h])=>[r*w,r*h]),12,3)
    for(const [t,w] of [[.245,.916],[1.928,.99],[2.523,.915]])round(iron,x,r*t,z,r*w,.043,r*w,12)
    round(ink,x,r*2.598,z,r*.75,.012,r*.74,12)
  }
  function fish(x,y,z,h,c=0x9bc3d9){
    leaf(c,x,y,z,h*.207,h*.47,h*.138)
    round(0x537c9d,x,y+h*.47,z,h*.028,h*.24,h*.146,4)
    leaf(iron,x,y-h*.214,z+h*.093,.025,.025,.022)
  }
  function rack(x,z,w,n){
    for(const s of signs)for(const t of signs)beam(wood,[x+s*w*.47,.01,z+t*.233],[x+s*w*.47,1.16,z-t*.046],.071)
    rod(oak,[x-w/2,1.02,z],[x+w/2,1.02,z],.048)
    span(n,i=>{
      const u=x+w*.8*((i+.5)/n-.5)
      box(rope,u,.94,z,.018,.18,.02)
      fish(u,.595,z,.45,i%2?0xe4ddd8:0xa6bad3)
    })
  }
  return {...tools,...craft,reset,rod,pot,flowers,pane,door,lamp,shell,roof,awning,barrel,fish,rack}
}

function blueHouse(k){
  const {shell,roof,facade,pane,door,lamp,flowers,awning,reset,box}=k
  shell(1.09,1.39,1.62,1.91,1.67)
  shell(3.24,1.39,2.72,1.91,2.06)
  roof(1.06,1.39,1.916,2.42,1.65,.48,sage)
  roof(3.24,1.39,2.53,3.208,2.03,.88,blue,pi/2)
  facade(3.24,2.345,0)
  door(0,1.22,1.54);lamp(-.875,1.48);lamp(.875,1.48)
  pane(0,2.352,.347,.324,2,.189)
  awning(0,.02,1.64,1.886,.54,0x279678,7,.249)
  k.pot(-1.106,.344,0xffc633);flowers(1.079,.344,.73)
  pane(-2.15,1.03,.659,.68);flowers(-2.17,.225,1.26)
  facade(.28,1.39,-pi/2);pane(0,1,.919,.725)
  facade(4.6,1.39,pi/2);pane(0,1.19,1.02,.885);flowers(0,.18,1.04,.459)
  facade(3.24,.435,pi);pane(-.63,1.17);pane(.63,1.17);pane(2.15,1,.69,.59)
  box(wood,0,1.063,.04,.1,1.89,.094)
  reset()
}

// A curved hipped roof with rising corners, four radial tile fields and capped hips.
function hanok(k){
  const {shell,facade,door,box,round,lamp,flowers,reset,pane,rod,beam}=k
  shell(2,1.4,3.09,1.97,1.736)
  facade(2,2.385,0)
  door(0,1.37,1.36,true)
  for(const s of signs){
    lamp(s*1.098,1.304);flowers(s*1.179,.324,.544);k.pot(s*1.703,.152,0xc57ff5)
    box(wood,s*.825,.94,.06,.115,1.56,.104)
    box(stone,s*.825,.178,.084,.186,.35,.19)
  }
  for(const s of signs){facade(2+s*1.545,1.4,s*pi/2);pane(0,1,.985,.85,5)}
  facade(2,.415,pi)
  for(const s of signs)pane(.766*s,.961,.848,.763,4)
  reset()
  const [dark,tile,trim]=charcoal
  for(const s of signs){
    // t from ridge to edge, u across the face.
    for(const side of [false,true]){
      const p=(u,t)=>[2+(side?s*(1.07+.797*t):u*(1.07+.797*t)),
        1.697+.995*(1-t)**1.72+.205*(u**4)*t**2,
        1.405+(side?1.251*u*t:s*1.251*t)]
      const n=k.far?(side?6:11):(side?13:22),rows=k.far?3:7
      span(rows,j=>{
        const a=j/rows,b=(j+1)/rows
        for(let i=0;i<=n;i++){
          const u=i*2/n-1,A=p(u,a),B=p(u,b)
          if(i<n){
            const v=u+1/n
            const L=p(v,a),R=p(v,b)
            // Use the actual corners of each trapezoid so the hips meet.
            const pts=[A,B,p(u+2/n,b),p(u+2/n,a)]
            // At the end of the ridge the two upper corners coincide.
            if(side&&j===0)pts.pop()
            const geom=new T.BufferGeometry()
            geom.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3))
            const faces=(side?s<0:s>0)?[0,1,2,0,2,3]:[0,2,1,0,3,2]
            geom.setIndex(pts.length===3?faces.slice(0,3):faces)
            geom.computeVertexNormals()
            k.piece(geom,(i+j)%4?tile:0x595470,0,0,0,1,1,1,undefined,2)
            beam(dark,L.map((v,i)=>i===1?v-.052:v),R.map((v,i)=>i===1?v-.052:v),(side?.214:.188)*(k.far?1.72:1),.1)
          }
          rod(i===0||i===n?trim:tile,A,B,i===0||i===n?.059:.032)
          if(j===rows-1&&i<n){
            const C=p(u+2/n,1)
            for(const [offset,c,r] of [[.036,dark,.064],[.118,oak,.034]]){
              rod(c,[B[0],B[1]-offset,B[2]],[C[0],C[1]-offset,C[2]],r)
            }
          }
        }
      })
    }
    round(tile,2+s*1.096,2.77,1.405,.081,.29,.074,10)
  }
  rod(dark,[.873,2.741,1.405],[3.127,2.741,1.405],.105)
  // Join the small front gable to the ridge, sinking each valley into the hip.
  for(const s of signs){
    const top=[2,2.55,2.636],b=[2+s*1.068,1.771,2.636]
    const g=new T.BufferGeometry()
    const face=s>0?[[2,1.72,2.636],b]:[b,[2,1.72,2.636]]
    g.setAttribute('position',new T.Float32BufferAttribute([...top,...face.flat()],3))
    g.computeVertexNormals()
    k.piece(g,plaster,0,0,0)
    beam(wood,top,b,.082)
    const point=(f,t)=>[2+s*1.068*f,2.61-.786*f+.09*t-.238*f*t,2.666-1.254*t]
    span(9,i=>{
      const f=i/9
      rod(tile,point(f,0),point(f,1),.073)
      rod(trim,point(f,0),point(f+1/9,0),.046)
      for(const t of [.24,.46,.68,.9])rod(dark,point(f,t),point(f+1/9,t),.06)
    })
    rod(dark,point(1,0),point(1,1),.057)
  }
  box(oak,2,2.126,2.661,.088,.807,.071)
  box(wood,2,1.752,2.64,2.072,.115,.129)
  round(brass,2,2.47,2.728,.076,.072,.076,8,rot(pi/2))
}
function eastHouse(k){
  const {shell,roof,facade,pane,door,lamp,flowers,reset,rack,barrel}=k
  shell(1.956,1.44,3.032,2.002,1.905)
  roof(1.956,1.44,3.62,2.541,1.887,.803,slate)
  facade(1.956,2.441,0)
  door(-.669,.849,1.398);lamp(.016,1.423);pane(.779,1.047,.91,.8,4)
  flowers(.782,.251,1.173,.281);flowers(-1.468,.238,.598)
  for(const s of signs){facade(1.956+s*1.516,1.44,s*pi/2);pane(0,1.106,.845,.791,3)}
  facade(1.956,.439,pi);pane(-.76,1.1);pane(.76,1.1)
  reset()
  rack(3.016,3.581,1.756,5);barrel(.364,3.172);flowers(.571,3.626,.761)
}
function shed(k){
  const {box,shell,roof,facade,pane,reset,rack,barrel}=k
  shell(.796,.751,1.203,.968,1.272,true)
  roof(.796,.751,1.467,1.304,1.263,.438,blue)
  facade(.796,1.235,0)
  box(ink,0,.616,.082,.95,1.079,.087)
  for(const s of signs){
    box(oak,s*.219,.612,.143,.419,.956,.063)
    for(const y of [.246,.971])box(wood,s*.219,y,.196,.439,.079,.055)
    box(brass,s*.068,.618,.211,.089,.153,.032)
  }
  facade(.194,.751,-pi/2);pane(0,.781,.487,.441)
  facade(1.398,.751,pi/2);pane(0,.781,.487,.441)
  reset()
  barrel(1.684,.413,.163)
  facade(1.702,1.366,1.532)
  rack(0,0,1.003,3)
  reset()
}

function cafe(k){
  const {shell,roof,facade,pane,door,awning,flowers,lamp,reset,box,round,rod,leaf}=k
  shell(2,1.096,3.298,1.432,2.002)
  roof(2,1.073,3.824,1.926,1.997,.839,clay)
  facade(2,1.812,0)
  door(.045,.802,1.422)
  for(const s of signs)pane(1.012*s,1.046,.864,.949,2)
  awning(0,0,3.244,1.885,.483,red,13,.247)
  for(const s of signs){
    facade(2+s*1.649,1.096,s*pi/2)
    pane(0,1.047,.919,.833)
    awning(0,.015,1.126,1.701,.221,red,5,.151)
    flowers(0,.132,1.036,.383)
  }
  facade(2,.38,pi);pane(-.94,1.149,1.044,.766);door(.779)
  reset()
  function parasol(x,z,h){
    round(iron,x,.045,z,.209,.09,.166,12)
    round(wood,x,h/2,z,.036,h)
    round(oak,x,.502,z,.391,.089,.391,16)
    round(honey,x,.557,z,.37,.021,.37,16)
    // Canvas is tensioned between the ribs and sags at the scalloped hems.
    const count=k.far?6:10
    round(brass,x,h+.026,z,.043,.092,.034,8)
    span(count,i=>{
      const a=i*2*pi/count
      const cloth=(u,v)=>{
        const t=a+u*2*pi/count,billow=sin(u*pi)
        const r=(.019+.462*v)*(1-.036*billow)
        return [x+r*cos(t),h-.276*v**1.43-.046*billow*v-.02*v,z+r*sin(t)]
      }
      k.patch(i%2?0xffdc97:0xfff1cc,k.master?8:3,k.far?2:4,cloth,false,8)
      if(!k.far){
        const rim=(u,v)=>{const p=cloth(u,1);p[1]-=v*(.042+.018*sin(pi*u));return p}
        k.patch(i%2?0xe3a75e:0xffdf9d,k.master?8:3,1,rim,false,8)
        const points=[0,.33,.67,1].map(v=>cloth(0,v))
        k.sweep(0xd99c4c,points,.01,7)
      }
    })
    for(const s of signs){
      const u=x+s*.518
      round(wood,u,.274,z,.14,.057,.14,10)
      for(const t of signs)box(ink,u+t*.069,.13,z,.049,.26,.106)
    }
    round(white,x+.161,.578,z,.092,.017,.092,10)
    k.turned(white,x+.161,.58,z,[[.041,0],[.058,.02],[.067,.112],[.057,.112],[.054,.092]],10)
    round(ink,x+.161,.675,z,.056,.008,.056,9)
    if(!k.far)k.sweep(white,[[x+.213,.61,z],[x+.251,.622,z],[x+.253,.663,z],[x+.218,.67,z]],.01)
  }
  parasol(.716,2.515,1.492);parasol(2.715,2.506,1.345)
  // Ceramic cup in relief on a round hanging cafe sign.
  const sx=3.418,sz=2.425,sy=1.232
  rod(iron,[sx,1.566,1.84],[sx,1.566,sz],.023)
  rod(iron,[sx,1.566,sz],[sx,sy+.211,sz],.019)
  k.turned(ink,sx,sy,sz,[[0,-.042],[.223,-.042],[.241,-.016],[.241,.021],[.221,.041],[0,.041]],18,3,true)
  round(0x427265,sx,sy,sz+.041,.201,.016,.201,18,rot(pi/2))
  k.turned(white,sx-.019,sy,sz+.071,[[.043,-.069],[.074,-.04],[.094,.033],[.083,.033],[.082,.021]],10)
  k.sweep(white,[[sx+.051,sy-.042,sz+.071],[sx+.104,sy-.037,sz+.071],
    [sx+.105,sy+.022,sz+.071],[sx+.063,sy+.026,sz+.071]],.014)
  k.sweep(honey,[[sx-.029,sy+.054,sz+.067],[sx-.014,sy+.081,sz+.067],
    [sx-.031,sy+.114,sz+.067],[sx-.014,sy+.139,sz+.067]],.011)
  box(honey,sx-.019,sy-.085,sz+.068,.225,.021,.039)
  for(const s of signs)box(wood,3.664,.354,2.592+s*.112,.464,.719,.072,rot(-s*.303))
  box(0x214447,3.664,.383,2.762,.379,.536,.034,rot(-.303))
  round(white,3.644,.414,2.772,.068,.131,.093,10)
  box(white,3.648,.341,2.815,.225,.02,.042)
  for(const y of [.246,.186])box(white,3.664,y,2.873-y*.302,.229,.019,.024)
}

// The net narrows toward its lowest knot. The warp and weft are actual cords.
function net(k,x,y,z,w,h){
  const p=(u,t)=>[x+u*w*(1-.66*t)/2,y-h*(.38*(1-u*u)+t*.62),z+.088*sin(pi*t)]
  const {rod}=k
  for(const sign of signs)for(let i=-7;i<=7;i+=k.far?2:1){
    for(let j=0;j<8;j++){
      const u=(i+sign*j*.5)/4,v=u+sign*.125
      if(Math.abs(u)<=1&&Math.abs(v)<=1)rod(rope,p(u,j/8),p(v,(j+1)/8),.011)
    }
  }
  for(const s of signs)rod(honey,p(s,0),p(s,1),.023)
  span(12,i=>rod(rope,p(i/6-1,0),p((i+1)/6-1,0),.021))
}
function market(k){
  const {shell,roof,facade,pane,door,reset,box,round,beam,lamp,fish,leaf,barrel,awning,flowers}=k
  shell(4.76,1.13,1.862,1.701,2.262)
  shell(2.057,1.13,3.508,1.701,3.334)
  roof(2.057,1.15,3.799,2.057,3.297,.925,indigo)
  roof(4.785,1.15,2.227,2.055,2.253,.75,indigo)
  facade(2.057,1.981,0)
  for(const s of signs){
    pane(.785*s,2.59,.8,.783)
    box(wood,s*1.698,.901,.33,.115,1.802,.119)
    lamp(s*1.698,1.333)
  }
  box(wood,0,2.037,.066,3.5,.145,.161)
  box(ink,0,1.003,.057,3.155,1.852,.087)
  pane(0,1,2.96,1.47,3,.085)
  awning(0,.032,3.611,2.108,.773,0x347db2,17,.34)
  span(9,i=>{
    const x=(i-4)*.336
    box(rope,x,1.517,.394,.018,.381,.017)
    fish(x,1.206,.394,.49+.048*cos(i),[0xecb490,0xdcd5b7,0x98b9d4][i%3])
  })
  span(3,i=>{
    const x=(i-1)*.989
    box(ink,x,.312,.589,.972,.579,.78)
    for(const s of signs){
      box(oak,x+s*.422,.319,.961,.086,.618,.082)
      box(honey,x+s*.441,.669,.58,.078,.178,.837,rot(.346))
    }
    for(const y of [.172,.39])box(wood,x,y,.979,.708,.197,.033)
    box(0x4c93a3,x,.668,.579,.89,.077,.79,rot(.346))
    for(const z of [.208,.952])box(oak,x,.68+(.58-z)*.362,z,.964,.195,.07)
    span(3,j=>{
      const y=.837-.072*j,z=.386+.198*j
      leaf(i===0?0xffb482:0xd2e1dc,x,y,z,.299,.071,.084)
      round(0x517291,x+.308,y,z,.076,.121,.021,4,across)
      leaf(iron,x-.187,y+.046,z+.026,.023,.024,.023)
    })
  })
  facade(4.76,1.981,0)
  pane(0,1.066,1.286,1)
  k.eased(ink,0,1.885,.155,1.689,.472,.167,.081,3)
  k.eased(wood,0,1.885,.245,1.569,.371,.068,.033,3)
  k.fishRelief(.027,1.881,.286,.693)
  for(const s of signs){
    round(brass,s*.679,1.886,.29,.035,.023,.027,8,rot(pi/2))
    k.sweep(0x9fcdd6,[-2,-1,0,1,2].map(t=>[s*.53+t*.037,1.846+.014*sin(t*1.5),.291]),.015)
  }
  net(k,0,1.611,.343,1.386,1.066)
  barrel(.492,.658,.254);barrel(-.021,.591,.194)
  facade(5.691,1.13,pi/2);pane(0,1.163,1.049,.887)
  facade(.303,1.13,-pi/2);pane(0,2.55,.805,.821);door(0)
  facade(2.057,.279,pi)
  for(const s of signs){pane(s*.835,2.582);pane(s*.835,1.139)}
  facade(4.76,.279,pi);door(0)
  reset()
  k.pot(.29,2.63,0xff938d)
}
function storehouse(k){
  const {shell,roof,box,facade,pane,reset,barrel,beam,rod,round}=k
  shell(1.49,.678,2.526,.902,1.704,true)
  roof(1.49,.722,2.806,1.196,1.72,.625,blue)
  facade(1.49,1.129,0)
  box(ink,.394,.844,.064,1.654,1.514,.093)
  for(const s of signs){
    box(oak,.394+s*.826,.839,.159,.115,1.673,.172)
    beam(wood,[.394+s*.816,1.102,.201],[.394+s*.432,1.561,.201],.085)
  }
  pane(-.809,.931,.52,.546)
  box(slate[1],-.824,1.413,.298,.967,.093,.776,rot(.34))
  box(wood,-.824,1.262,.663,.996,.078,.081)
  for(const s of signs)box(wood,-.824+s*.443,.625,.629,.071,1.25,.071)
  barrel(.52,.452,.19);barrel(.933,.426,.168)
  net(k,.302,1.452,.226,.827,.74)
  for(const u of [.748,1.024]){
    rod(rope,[u,1.593,.227],[u,1.232,.227],.018)
    round(white,u,1.15,.227,.073,.188,.062,8)
    round(red,u,1.179,.227,.077,.075,.077,8)
    round(iron,u,1.039,.227,.034,.05,.063,8)
  }
  for(const s of signs){
    const u=-.103+s*.201
    box(oak,u,.218,.566,.394,.427,.431)
    box(wood,u,.221,.792,.36,.368,.032)
    for(const t of signs)beam(honey,[u+t*.172,.051,.814],[u-t*.172,.393,.814],.031)
  }
  for(const s of signs){facade(1.49+s*1.263,.678,s*pi/2);pane(0,.966,.524,.557)}
  facade(1.49,.227,pi);pane(-.64,.916,.622,.632);pane(.64,.916,.622,.632)
  reset()
  for(const x of [.385,.805]){
    for(let i=0;i<6;i++){
      const z=1.388+i*.11
      span(8,j=>{
        const p=a=>[x+.182*cos(a*pi/8),.065+.258*sin(a*pi/8),z]
        rod(honey,p(j),p(j+1),.017)
        if(!i)rod(oak,p(j),[...p(j).slice(0,2),1.941],.014)
      })
    }
    box(ink,x,.041,1.667,.365,.08,.56)
  }
}

function lighthouse(k){
  const {round,rod,leaf,box,facade,reset}=k
  const center=1.5,at=(r,y,a)=>[center+r*sin(a),y,center+r*cos(a)]
  function band(c,y,r,h,top=r){round(c,center,y+h/2,center,r,h,top,32)}
  band(0x88766c,0,1.388,.25,1.341)
  band(stone,.25,1.321,.184,1.256)
  const radius=y=>1.19-.104*y
  for(let j=0;j<5;j++){
    const y=.434+j*.763
    band(j%2?0xd93931:white,y,radius(y),.763,radius(y+.763))
  }
  for(let j=0;j<4;j++){
    const y=.107+j*.214,r=j<2?1.356-.052*j:1.238-.026*j
    if(k.far)continue
    span(22,i=>{
      const a=(i+j*.5)*pi/11
      if(cos(a)>0&&Math.abs(r*sin(a))<.454)return
      box([stone,0xc3a589,0xdebf96][(i+2*j)%3],...at(r,y,a),r*.277,.207,.13,yaw(a))
    })
  }
  facade(1.5,2.71,0)
  box(ink,0,.783,-.063,.845,1.264,.452)
  // A projecting stone arch shelters the door in the tapered tower.
  for(const side of signs)box(0xa58767,.389*side,.766,-.067,.143,1.271,.438)
  const portal=new T.Shape()
  portal.absellipse(0,1.378,.442,.218,0,pi)
  portal.closePath()
  k.piece(new T.ExtrudeGeometry(portal,{depth:.473,bevelEnabled:false,curveSegments:k.master?14:7}),
    0xb7946c,0,0,-.313)
  for(let i=0;i<9;i++){
    const t=(i+.5)*pi/9
    box(i===4?0xf5dea6:stone,.439*cos(t),1.393+.189*sin(t),.186,
      i===4?.191:.151,.141,.134,rot(-Math.atan2(.189*cos(t),.439*sin(t)),0,0,1))
  }
  for(const s of signs)box(stone,s*.396,.759,.163,.099,1.294,.12)
  box(stone,0,1.389,.139,.916,.104,.17)
  span(5,i=>box(i%2?wood:oak,(i-2)*.124,.771,.174,.119,1.113,.05))
  for(const y of [.35,1.181])box(ink,0,y,.213,.632,.063,.045)
  leaf(brass,.204,.731,.23,.056,.056,.055)
  k.eased(stone,0,.095,.159,.926,.19,.278,.041)
  for(const side of signs){
    const t=side*.547,[x,,z]=at(radius(1.24),1.24,t)
    facade(x,z,t)
    k.lamp(0,1.247)
  }
  for(const [a,y] of [[.614,2.346],[-1.16,2.346],[pi,1.623],[2.09,3.116]]){
    const [x,,z]=at(radius(y),y,a)
    facade(x,z,a)
    box(stone,0,y,.019,.442,.637,.12)
    box(glass,0,y,.084,.314,.497,.052)
    box(white,0,y-.295,.056,.533,.079,.19)
    box(iron,0,y,.116,.027,.506,.022)
    box(iron,0,y+.052,.12,.335,.028,.021)
    box(stone,0,y+.303,.045,.491,.102,.167)
  }
  reset()
  // Gallery knee braces follow the radial footprint of the balcony.
  span(8,i=>{
    const a=i*pi/4
    k.beam(iron,at(.78,3.786,a),at(1.133,4.302,a),.079)
    const p=at(.808,3.786,a)
    box(iron,...p,.131,.19,.079,yaw(a))
  })
  band(iron,4.12,.795,.197,1.207);band(white,4.317,1.214,.127)
  band(iron,4.444,1.221,.073);band(iron,4.517,.849,.227)
  band(0xffdc70,4.744,.816,.861)
  for(const y of [4.735,5.526])band(brass,y,.859,.051,.86)
  span(16,i=>{
    const a=i*pi/8
    rod(white,at(1.124,4.506,a),at(1.124,5.011,a),.029)
    for(const y of [4.662,4.837,5.011])rod(y>5?iron:white,at(1.124,y,a),at(1.124,y,a+pi/8),.029)
    rod(iron,at(.817,4.721,a),at(.817,5.661,a),.041)
    rod(brass,at(.849,5.114,a),at(.849,5.114,a+pi/8),.02)
  })
  band(iron,5.572,.896,.113);band(0x992735,5.685,1.033,.119)
  band(red,5.804,1.019,.289,.819);band(red,6.093,.819,.347,.178)
  span(12,i=>{
    const a=i*pi/6
    rod(0xac3426,at(1.021,5.807,a),at(.833,6.098,a),.02)
    rod(0xac3426,at(.833,6.098,a),at(.155,6.446,a),.02)
  })
  band(brass,6.44,.154,.098);band(iron,6.538,.045,.362)
  k.turned(red,1.5,6.582,1.5,[[0,0],[.123,.025],[.152,.098],[.152,.19],[.089,.267],[0,.312]],12,7)
}
function fruitCart(k){
  const {box,round,rod,leaf,awning,barrel}=k
  box(wood,1,.628,.991,1.384,.253,1.041)
  for(const s of signs){
    box(oak,1+s*.656,1.135,.61,.078,1.221,.076)
    box(wood,1+s*.55,.301,1.434,.078,.602,.083)
    const x=1+s*.766
    for(const [r,c] of [[.44,ink],[.401,honey]])span(16,i=>{
      const p=a=>[x,.476+r*sin(a*pi/8),.798+r*cos(a*pi/8)]
      rod(c,p(i),p(i+1),.034)
      if(i%2===0)rod(oak,[x,.469,.798],p(i),.026)
    })
    round(brass,x,.469,.798,.091,.169,.092,12,across)
  }
  rod(iron,[.199,.476,.798],[1.801,.476,.798],.065)
  box(wood,1,1.748,.604,1.522,.085,.092)
  awning(1,.604,1.643,1.805,.984,red,9,.303)
  box(red,1,1.726,.403,1.632,.072,.446,rot(-.38))
  span(4,i=>{
    const x=.501+i*.33
    box(ink,x,.806,.999,.326,.082,.976,rot(.24))
    box(honey,x,.754,1.504,.32,.147,.061)
    for(const s of signs)box(oak,x+s*.163,.871,.999,.027,.175,.979,rot(.24))
    span(10,j=>{
      const z=.651+.175*Math.floor(j/2),y=.997-(z-.651)*.237,u=x+(j%2-.5)*.15
      leaf([0x87b331,0xffb51c,0xeb4c2a,0x784a92][i],u,y,z,.085,.091,.085)
      leaf(0x416429,u+.024,y+.083,z,.043,.024,.033)
    })
  })
  barrel(.19,1.714,.173)
  box(oak,1.44,.16,1.781,.572,.32,.383)
  for(const y of [.08,.214])box(ink,1.44,y,1.976,.475,.048,.021)
}

export const buildings=[
  ['cafe','카페',cafe],['fish','생선 가게',market],['warehouse','창고',storehouse],
  ['west','주택 A',blueHouse],['hanok','주택 B',hanok],['east','주택 C',eastHouse],
  ['light','등대',lighthouse],['shed','건조막',shed],['cart','가판대',fruitCart]
]
export function makeBuilding(name,quality='game'){
  const entry=buildings.find(b=>b[1]===name)
  if(!entry)return null
  const k=kit(quality)
  entry[2](k)
  return k.finish(name)
}
