import * as T from 'three'
import {unzlibSync} from 'three/addons/libs/fflate.module.js'
import {crests} from './home-crests.mjs'

// 2026/27 home shirts. This order also indexes the compressed badge sheet.
export const homeIds=['kit-claret','kit-red','kit-redwhite','kit-stripes','kit-royal','kit-white']
const prints=new Map()
const white='#fffefa',sky='#b3e1fc',navy='#101d49'
function badge(ctx,i){
  const stamp=document.createElement('canvas')
  stamp.width=stamp.height=96
  const g=stamp.getContext('2d')
  const b=unzlibSync(Uint8Array.from(atob(crests[i]),x=>x.charCodeAt(0)))
  if(i===0||i===2){
    for(let p=0;p<b.length;p+=4){
      if(i===0){
        const field=b[p+2]>b[p]&&b[p+1]>100
        b[p+3]=field?0:b[p+3]
        b[p]=174;b[p+1]=221;b[p+2]=248
      }else b[p]=b[p+1]=b[p+2]=255
    }
  }
  g.putImageData(new ImageData(new Uint8ClampedArray(b),96,96),0,0)
  const d=[92,91,93,88,82,91][i]
  ctx.drawImage(stamp,358-d/2,(i<2?166:157)-d/2,d,d)
}

// The print occupies the front panel in torso space. No extra overlay mesh,
// external texture request or asynchronous repaint in the fitting room.
function print(i){
  const c=document.createElement('canvas');c.width=c.height=512
  const g=c.getContext('2d')
  if(!g)return null
  const ink=[sky,white,white,'#009bdf',white,navy][i]
  const path=(d,col)=>{g.fillStyle=col;g.fill(new Path2D(d))}
  function word(s,x,y,w,h,color,weight=700){
    g.save();g.font=weight+' 56px Arial, sans-serif'
    g.fillStyle=color;g.translate(x,y);g.scale(w/g.measureText(s).width,h/41)
    g.fillText(s,0,0);g.restore()
  }
  if(i===3){
    g.fillStyle='#fff'
    g.beginPath();g.roundRect(94,227,324,92,12);g.fill()
    g.beginPath();g.ellipse(358,157,46,47,0,0,Math.PI*2);g.fill()
  }
  badge(g,i)
  g.save();g.translate(147,i<2?165:156)
  if(i===5)path('M-37 -7Q-42 15 -20 8L42 -10 -19 18Q-51 30 -37 -7',ink)
  else for(let n=0;n<3;n++){
    const x=-24+23*n,h=15+13*n
    path('M'+x+' 20 l'+(-h*.57)+' -'+h+' 14 -8 '+(h*.57+4.6)+' '+(h+8)+'Z',ink)
  }
  g.restore()
  if(i===0){
    word('VISIT RWANDA',94,290,324,36,sky,800)
  }else if(i===1){
    g.fillStyle=white;g.beginPath();g.arc(114,268,27,0,Math.PI*2);g.fill()
    path('M110 242Q124 252 112 265Q102 278 113 288Q110 272 126 267Q139 256 125 244Z','#d3262c')
    word('Snapdragon',150,281,275,35,white,600)
  }else if(i===2){
    word('standard',118,264,191,31,white,500)
    word('chartered',118,304,205,31,white,500)
    path('M340 241L364 225Q403 242 389 258L362 273 348 264 376 249Z M344 286L363 275Q395 288 389 301L375 315Q383 300 344 286',white)
    path('M387 272L373 282 331 260Q321 250 334 240Q329 253 387 272M339 279L355 288 335 301Q327 307 334 316Q313 302 339 279',white)
  }else if(i===3){
    word('KNOX',133,289,246,52,'#10121a',900)
    word('H Y D R A T E',194,309,124,12,'#10121a')
  }else if(i===5){
    word('AIA',159,301,194,73,'#e02038',900)
  }
  // Leicester's official sponsor-free retail shirt.
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

export function shirtPrint(top){
  const i=homeIds.indexOf(top)
  if(i<0||typeof document==='undefined')return null
  if(!prints.has(i))prints.set(i,print(i))
  return prints.get(i)
}

// Local coordinates stay pinned to the cloth during casting, bending and walking.
export const homeDye=`
  if(textile>5.5 && textile<7.5){
    bool chest=textile<6.5;
    float x=seamP.x, y=seamP.y;
    float fade=1.-smoothstep(.12,.44,length(fwidth(seamP)));
    float u=atan(seamP.x,seamP.z)*(chest?5.8:2.12);
    if(club==2){
      vec2 q=fract(vec2((u+.54*y)/1.56,(u-.54*y)/1.56));
      float diamond=abs(q.x-.5)+abs(q.y-.5);
      float woven=step(.48,diamond)*.14+step(.7,q.x)*.075-step(.82,q.y)*.12;
      diffuseColor.rgb*=1.+fade*woven;
    }else if(club==3){
      float a=abs(fract(u/(chest?4.52:3.3)+.5)-.5);
      float stripe=1.-smoothstep(.142,.164,a)+.79*step(.195,a)*step(a,.231)+.48*step(.257,a)*step(a,.283);
      if(chest && seamP.z<0. && y>2.2+.27*cos(x*.65) && abs(x)<4.92)stripe=0.;
      diffuseColor.rgb=mix(vec3(.955),vec3(.006,.007,.011),stripe);
      if(chest&&y<8.1&&abs(seamP.z)<1.03)diffuseColor.rgb=vec3(.002,.31,.73);
    }else if(club==4){
      vec2 p=vec2(u*.69,y*.89);
      p.y+=.36*abs(fract(p.x)-.5)+.12*sin(p.x*6.283);
      float plume=smoothstep(.67,.98,fract(p.y));
      diffuseColor.rgb*=1.+fade*(plume*.32-.07);
    }else if(club==5){
      diffuseColor.rgb*=1.-.048*fade*step(.65,fract((u+y*.68)*1.44));
      if(chest&&y<8.1&&abs(seamP.z)<.78+.31*max(0.,y-2.5))diffuseColor.rgb=vec3(.005,.012,.056);
    }
    if(chest&&seamP.z>0.){
      vec4 badge=texture2D(kitInk,vec2(.5+x/13.,(y+.9)/11.6));
      diffuseColor.rgb=mix(diffuseColor.rgb,badge.rgb,badge.a);
    }
  }
`
