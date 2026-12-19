import {normalizeFace} from './portrait-settings.mjs'
import {makeAngler} from './shore-walker.mjs'
import {basicShirt,basicSleeve,basicCuff,basicBoot,basicShin} from './fitting-basics.mjs'
import {fitHair} from './fitting-hair.mjs'
import {fitHat} from './fitting-hats.mjs'
import {fitCoat,palettes} from './fitting-coats.mjs'
import {fitFace,tones} from './fitting-face.mjs'
import {topStyle} from './live-tops.mjs'
import {bottomStyle} from './live-bottoms.mjs'
import {drawHair,drawHead,hairFace} from './live-hair.mjs'

export const castIds=['B','C','D','E','F']
// The character selector keys come from the face and proportions.
// Clothes and role names are confined to the optional costume preview.
export const portraits={
  B:['반듯한 눈매','짧게 넘긴 머리와 낮은 일자 눈썹이 특징이에요. 어깨와 허리 너비가 비슷한 균형 잡힌 체형이에요.'],
  C:['부드러운 미소','눈꼬리가 살짝 올라가고 볼에 주근깨가 있어요. 턱선이 가늘고 어깨가 좁은 편이에요.'],
  D:['각진 턱선','깊은 눈매에 눈가 주름과 희끗한 수염이 있어요. 어깨가 가장 넓고 상체가 두툼해요.'],
  E:['나른한 눈매','눈꼬리가 내려가고 볼과 턱이 둥글어요. 키가 작고 몸통이 짧아 실루엣이 둥글게 보여요.'],
  F:['올라간 눈꼬리','한쪽 눈썹과 입꼬리가 조금 더 올라가요. 다리가 길고 어깨가 날렵한 체형이에요.']
}
// Shoulder width, torso depth, back length, leg length, hip spacing.
const build={
  B:[1,1,1,1,1],
  C:[.879,.9,.968,.985,.927],
  D:[1.176,1.14,1.081,1.035,1.08],
  E:[1.022,1.071,.914,.872,.992],
  F:[.929,.915,1.015,1.137,.98]
}
export const cast={
  B:{hatName:'골지 비니',shoulder:6.03,sleeve:1,leg:1,head:1,trouser:0x3c5061,boot:0x92532d},
  C:{hatName:'비옷 모자',shoulder:5.76,sleeve:.92,leg:.93,head:.98,trouser:0x264958,boot:0x34616a},
  D:{hatName:'선장모',shoulder:6.54,sleeve:1.1,leg:1.09,head:1.056,trouser:0x2d4152,boot:0x4c352a},
  E:{hatName:'우비 후드',shoulder:6,sleeve:.98,leg:.95,head:.97,trouser:0x4a5d53,boot:0x81432a},
  F:{hatName:'챙 모자',shoulder:5.83,sleeve:.91,leg:.91,head:.965,trouser:0x364657,boot:0x593934}
}
// Each rest pose eases out into the shared stride. Toe turn, lead foot,
// shoulder turn, head tilt, free elbow, cuff colour and boot trim.
const rests={
  B:[.16,-.96,-.107,.015,-.41,0x22616d,0xbd6e3c],
  C:[.127,1.33,.07,-.081,-.29,0x285166,0xf0c86b],
  D:[.226,.53,-.069,.026,-.56,0x82323c,0xb77a3f],
  E:[.063,-.81,.12,.081,-.73,0x455a50,0xda833d],
  F:[.194,-1.42,-.149,-.044,-.85,0x29435b,0xe8724b]
}
export function makeCandidate(id,mask=false,quality='game',look='base',face=null,outfit=null,pivot=null){
  const custom=face&&normalizeFace(face)
  if(custom)id=custom.body
  if(!castIds.includes(id))throw new RangeError('unknown character '+id)
  const {hatName,shoulder,sleeve,leg,head,trouser,boot}=cast[id]
  if(!['base','outfit'].includes(look))throw new RangeError('unknown outfit '+look)
  const base=look==='base'
  const [width,depth,length,legLength,hips]=build[id]
  const {shell,trim,shade}=palettes[id],[skin,warm]=tones[custom?.skin??id]
  const [toe,lead,yaw,roll,elbow,cuff,binding]=rests[id]
  const paint={
    [0x235667]:cuff,[0xac7046]:binding,
    [0xffb13a]:shell,[0xffc64c]:trim,[0xd67c22]:shade,
    [0xffcca0]:skin,[0xe89b74]:warm,[0x414e74]:base?0x3c5268:trouser,[0x80472b]:base?0x83452d:boot,[0x9d5531]:base?0x83452d:boot
  }
  let dressed
  if(outfit){
    const top=topStyle(outfit.top),bottom=bottomStyle(outfit.bottom)
    const portrait=hairFace(custom,outfit)
    dressed={
      ...top,...bottom,pivot,dressed:true,base:false,
      topName:'top:'+outfit.top,bottomName:'bottom:'+outfit.bottom,
      paint:{[0xffcca0]:skin,[0xe89b74]:warm},
      coat(k){top.coat(k);k.type(undefined);bottom.waist(k)},
      face:k=>drawHead(k,portrait,outfit),
      hatName:'hair:'+outfit.hair,hat:k=>drawHair(k,portrait,outfit)
    }
  }
  const rig=makeAngler(mask,quality,{
    name:custom?'나의 캐릭터':id+' · '+portraits[id][0],faceName:'얼굴 '+id,hatName:base?'머리카락 '+(custom?.hair??id):hatName,
    shoulder:base?6.03:shoulder,sleeve:base?1:sleeve,leg:base&&id==='E'?1.012:leg,
    head,torso:length,paint,width:base?width:width*6.03/shoulder,depth:base?depth:Math.sqrt(depth),
    legLength,hips,base,
    toe,lead,yaw,roll,elbow,binding,cuff,id,
    ...(base?{coat:basicShirt,hat:k=>fitHair(k,custom?.hair??id,custom?.hairColor),basicSleeve,basicCuff,basicBoot,basicShin}:
      {coat:k=>fitCoat(k,id),hat:k=>fitHat(k,id)}),
    face:k=>fitFace(k,id,base,custom),...dressed
  })
  if(outfit)rig.editFeatures=next=>rig.replaceFace(k=>drawHead(k,hairFace(next,outfit),outfit))
  else if(custom)rig.editFeatures=next=>rig.replaceFace(k=>fitFace(k,id,base,next))
  return rig
}
