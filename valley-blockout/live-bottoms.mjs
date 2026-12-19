import * as T from 'three'
import {BOTTOM_ART} from '../src/games/fishing/wearArt.ts'
import {fabricSheet} from './live-tops.mjs'
import {fabric} from './angler-finish.mjs'

// The default jeans have a null art override. Keep the three colours of
// player-idle here so the 3D fitting room needn't load the sprite sheets.
const jeans={main:'#424a72',shade:'#30365a',shoes:'#8a5638'}
const skin=0xffcca0,warm=0xe89b74,knee=5.61
const {PI,sin,cos,abs,max}=Math
const tint=(base,colour,t)=>new T.Color(base).lerp(new T.Color(colour),t).getHex()

// The garment is cut in bone-local coordinates. Shift the lower pattern by
// one thigh length so stripes meet when the knee is extended. Colours are
// vertex baked by the same panel cutter used for tops.
function cloth(k,art,rows,side,lower=false){
  const offset=lower?knee:0
  const check=art.pattern==='check',stripe=art.pattern==='stripeH'
  function dye(a,y){
    // Centre a full band over the overlapping knee caps. A boundary on
    // the joint itself would show a contrasting sliver when it flexes.
    const distance=abs(y-offset+knee)
    const row=distance<1.21?0:1+Math.floor((distance-1.21)/(check?1.72:1.19))
    const column=Math.floor(a*4/PI)
    const alt=check?((column+row)&1):stripe&&(row&1)
    const shaded=cos(a)<-.72
    return alt?art.alt[Number(shaded)]:shaded?art.shade:art.main
  }
  function folds(a,y){
    const tension=max(0,1-abs(y-offset+5.9)/1.85)
    return [.048*sin(5*a+side*y*.46)+.069*tension*cos(4*a-side*3*y),.093*tension*sin(2*a+side)]
  }
  return fabricSheet(k,rows,fabric.denim,dye,folds,24)
}

function trousers(k,s,id,art){
  const short=art.shorts,suit=id==='suit-pants'
  if(short){
    // Bare knees wrap around the joint so bending the shin never opens
    // a gap between the rolled hem and the calf.
    k.type(fabric.matte)
    k.form(skin,[[-7.04,.74,.85],[-6.72,1.26,1.42],[-6.07,1.65,1.87],
      [-5.46,1.79,1.96],[-4.18,1.84,2.08],[-3.71,1.71,1.86]])
    k.form(warm,[[-5.2,1.81,1.98],[-4.92,1.92,2.07],[-4.43,1.92,2.07]])
  }
  const rows=short?[[-5.04,2.23,2.47],[-4.8,2.35,2.53],[-3.69,2.31,2.56]]:
    [[-7.29,.65,.79],[-6.98,1.28,1.46],[-6.48,1.85,1.93],[-5.65,2.13,2.29],
      [-5.19,2.19,2.34],[-4.87,2.12,2.3],[-4.49,2.23,2.4],[-3.61,suit?2.22:2.34,2.51]]
  const at=cloth(k,art,[...rows,[-2.3,2.42,2.59],[-.82,2.51,2.77],[.32,2.45,2.68],[1.07,1.92,2.01]],s)
  k.type(fabric.denim)
  const seam=suit?0x373840:id==='gold-pants'?0xffe9a2:art.shade
  k.seam(seam,.054,[-1,-1.97,-2.92,-3.8,-4.4,short?-4.67:-5.48].map(y=>at(s*1.56,y,.025)))
  if(short){
    k.form(art.shade,[[-5.13,2.15,2.35],[-5.04,2.41,2.6],[-4.77,2.42,2.61],[-4.59,2.28,2.48]])
    k.form(art.main,[[-4.96,2.38,2.56],[-4.89,2.46,2.66],[-4.6,2.45,2.64],[-4.5,2.3,2.46]])
  }else if(suit){
    k.seam(seam,.061,[-2,-3.4,-4.49,-4.87,-5.19,-5.6].map(y=>at(0,y,.014)))
  }else if(id==='cargo'){
    // Bellows pocket, flap and snap follow the outer thigh as it swings.
    k.form(art.shade,[[-5.37,2.13,2.31],[-5.23,2.26,2.46],[-4.96,2.23,2.44],[-4.87,2.1,2.24]])
    k.oval(art.shade,2.17*s,-3.55,.08,.54,1.49,1.41)
    k.oval(art.main,2.34*s,-3.55,.08,.49,1.34,1.24)
    k.seam(art.shade,.125,[[2.36*s,-3.22,-1.04],[2.71*s,-3.39,-.58],[2.82*s,-3.61,.13],[2.63*s,-3.34,.91],[2.47*s,-3.22,1.12]])
    k.type(fabric.metal)
    k.oval(0xbe9757,2.83*s,-3.45,.12,.102,.168,.168)
  }
}

function lowerLeg(k,s,id,art,shoe){
  const rain=id==='rainboots',short=art.shorts,formal=id==='suit-pants'
  if(short){
    k.type(fabric.matte)
    k.form(skin,[[-5.21,1.28,1.43],[-4.4,1.32,1.51],[-3.05,1.56,1.72,-.15],
      [-2.17,1.7,1.81,-.13],[-1.48,1.68,1.82,-.07],[-.24,1.69,1.83],
      [.43,1.73,1.83],[1.21,1.37,1.46],[1.59,.81,.91]])
  }else{
    const at=cloth(k,art,[[-5.55,1.41,1.52],[-4.39,formal?1.98:1.58,formal?2.06:1.76],
      [-3.91,formal?2.08:1.76,formal?2.15:1.84],[-3.54,1.93,2.04],[-2.88,2.07,2.16],
      [-2.49,1.98,2.12],[-1.91,2.11,2.21],
      [-1.34,2.03,2.16],[-.52,2.12,2.23],[.22,2.08,2.19],[.93,1.76,1.96],
      [1.39,1.23,1.46],[1.72,.62,.71]],s,true)
    k.type(fabric.denim)
    const seam=rain?[-1.08,-.83,-.52,-.24]:formal?[-4.31,-3.91,-3.54,-2.88]:[]
    if(!rain)seam.push(-2.66,-2.49,-1.91,-1.34,-.52,-.24)
    k.seam(art.shade,.052,seam.map(y=>at(s*1.57,y,.024)))
    if(formal)k.form(art.shade,[[-4.55,2.07,2.19],[-4.42,2.18,2.26],[-3.98,2.16,2.21],[-3.87,2.06,2.16]])
  }
  k.type(fabric.boot)
  const edge=tint(shoe,0x34202a,.47)
  if(short||formal){
    k.form(shoe,[[-6.32,1.68,1.91],[-5.23,1.85,1.97],[-4.51,1.76,1.9],[-4.21,1.54,1.67]])
    if(short)k.form(edge,[[-4.67,1.72,1.88],[-4.6,1.88,2],[-4.21,1.85,1.98],[-4.06,1.56,1.7]])
  }else{
    const h=rain?-1.06:-2.69
    k.form(shoe,[[-6.36,1.76,1.97],[-5.42,2.04,2.13],[-4.76,1.99,2.12],
      [-4.21,2.08,2.2],[h-.63,2.25,2.37],[h,2.2,2.32]])
    k.form(edge,[[h-.76,2.13,2.28],[h-.62,2.32,2.43],[h-.11,2.34,2.47],[h+.05,2.17,2.26]])
    k.form(rain?0xffdf71:0xb7784c,[[h-.46,2.31,2.43],[h-.41,2.36,2.5],[h-.24,2.37,2.5],[h-.19,2.31,2.44]])
    if(rain)k.oval(0x82502b,s*2.28,h-.96,.01,.097,.29,.36)
  }
}

function footwear(k,s,id,art,shoe){
  const rain=id==='rainboots',formal=id==='suit-pants'
  const dark=art.shorts&&art.shoes
  const sole=formal?0x161416:rain?0x47382c:dark?0x28232b:0x432d2c
  const welt=rain?0xc17818:formal?0x51362c:dark?0x8e8992:0xb57c4e
  const thread=rain?0xffd76e:formal?0x3f393b:dark?0x777687:0xc9864d
  const edge=tint(shoe,0x18131a,.54)
  k.type(fabric.boot)
  // Every outsole shares the existing rig's ankle plane and contact patch.
  k.form(sole,[[-2.5,2.01,3.14,.85],[-2.35,2.28,3.47,.88],
    [-2.14,2.34,3.54,.89],[-1.86,2.34,3.54,.88],[-1.66,2.19,3.37,.85]])
  k.form(welt,[[-1.91,2.29,3.5,.88],[-1.83,2.36,3.59,.88],[-1.67,2.35,3.56,.88],[-1.56,2.24,3.45,.87]])
  k.form(shoe,[[-1.77,2.22,3.45,.86],[-1.51,2.29,3.5,.88],[-1.12,2.29,3.47,.83],
    [-.76,2.26,3.36,.79],[-.44,2.23,3.17,.69],[-.1,2.17,2.89,.52],
    [.31,2.07,2.45,.32],[.68,1.96,2.14,.14],[1.01,1.88,2.01],[1.43,1.63,1.8]])
  k.seam(rain?thread:edge,.067,[[-2.17,-1.47,2.06],[-1.88,-.99,2.79],
    [-1.08,-.57,3.62],[0,-.44,3.88],[1.08,-.57,3.62],[1.88,-.99,2.79],[2.17,-1.47,2.06]])
  if(rain){
    k.seam(edge,.065,[[s*2.31,-1.5,1],[s*2.29,-.76,.79],[s*2.25,-.44,.69],[s*2.18,-.1,.52],[s*2.08,.31,.32]])
  }else{
    for(const [y,z,w] of [[-.11,3.49,1.01],[.28,2.9,.88]]){
      k.seam(thread,formal?.066:.099,[-1,-.5,0,.5,1].map(t=>[w*t,y-.095*t*t,z-.195*t*t]))
      for(const side of [-1,1])k.oval(edge,w*side,y-.1,z-.24,.14,.14,.15)
    }
  }
}

export function bottomStyle(bottom){
  const id=Object.hasOwn(BOTTOM_ART,bottom)?bottom:'jeans'
  const art=BOTTOM_ART[id]??jeans
  const shoe=art.shoes??jeans.shoes
  return {
    waist(k){
      // The seat overlaps both independently posed thighs beneath the hem.
      k.type(fabric.denim)
      k.form(art.shade,[[-3.12,1.3,1.35,-.18],[-3.03,2.49,2.1,-.18],[-2.89,3.78,2.75,-.17],
        [-2.53,4.42,3.28,-.16],[-1.51,4.99,3.72,-.1],[.13,4.96,3.79]])
      k.form(art.main,[[-2.82,4.23,3.12,-.16],[-2.4,4.66,3.44,-.15],
        [-1.57,5.06,3.81,-.09],[-.92,5.11,3.9,-.05],[.6,4.98,3.94]])
    },
    thigh:(k,s)=>trousers(k,s,id,art),
    basicShin:(k,s)=>lowerLeg(k,s,id,art,shoe),
    basicBoot:(k,s)=>footwear(k,s,id,art,shoe)
  }
}
