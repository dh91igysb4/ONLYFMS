import {preset,encodeFace,hairPalette,irisPalette} from '../portrait-settings.mjs'
import {castIds} from '../fitting.mjs'
import {tones} from '../fitting-face.mjs'
import {icon} from './face-icons.mjs'

const sections={
  preset:['기본','기본 캐릭터',['body']],
  shape:['얼굴형','얼굴형',['shape','skin']],
  hair:['머리','머리 모양',['hair','hairColor']],
  eyes:['눈','눈 모양',['eyes','irisColor','eyeSize','eyeGap','eyeY','eyeTilt']],
  brows:['눈썹','눈썹 모양',['brows','browY','browTilt']],
  nose:['코','코 모양',['nose','noseSize','noseY']],
  mouth:['입','입 모양',['mouth','mouthSize','mouthY','smile']],
  extra:['꾸미기','얼굴 꾸미기',['glasses','beard','freckles']]
}
const options={
  preset:[0,castIds],body:[1,['보통','가늘게','다부지게','아담하게','길쭉하게']],
  shape:[2,['반듯한','갸름한','각진','둥근','타원형']],
  hair:[3,['가르마','땋은 머리','넘긴 머리','곱슬머리','묶은 머리']],
  eyes:[4,['일자','아몬드','깊은 눈','처진 눈','올라간 눈']],
  brows:[5,['일자','아치','도톰한','처진 모양','갈매기']],
  nose:[6,['둥근 코','작은 코','넓은 코','들창코','곧은 코']],
  mouth:[7,['일자','미소','도톰한 입','작은 입','한쪽 미소']]
}
const colors={
  hairColor:['머리 색',hairPalette,['고동색','적갈색','흑갈색','남흑색','밤색','검정','잿빛 갈색','은회색','구리색','꿀빛 금발']],
  irisColor:['눈동자 색',irisPalette,['진갈색','녹색','올리브','다갈색','갈색','검정','파랑','회녹색','구리색','호박색']],
  skin:['피부색',castIds.map(id=>tones[id][0]),['살구빛','복숭앗빛','구릿빛','밝은 베이지','따뜻한 갈색']]
}
const labels={eyeSize:'눈 크기',eyeGap:'눈 간격',eyeY:'눈 높이',eyeTilt:'눈꼬리',browY:'눈썹 높이',browTilt:'눈썹 각도',noseSize:'코 크기',noseY:'코 높이',mouthSize:'입 크기',mouthY:'입 높이',smile:'입꼬리',glasses:'둥근 안경',beard:'수염',freckles:'주근깨'}
const $=s=>document.querySelector(s)
const btn=(cls,html,desc='')=>{
  const b=document.createElement('button')
  b.className=cls;b.innerHTML=html
  if(desc){b.setAttribute('aria-label',desc);b.title=desc}
  return b
}
const press=(b,v)=>b.setAttribute('aria-pressed',String(v))
const box=(cls,parent=$('#fields'))=>{
  const div=document.createElement('div')
  div.className=cls;parent.append(div)
  return div
}
export function faceControls({current,change,view,initial}){
  let part='eyes',updates=[]
  const tabs={}
  for(const [key,[title]] of Object.entries(sections)){
    const tab=btn('',icon(key)+title)
    tab.onclick=()=>select(key)
    $('#parts').append(tab)
    tabs[key]=tab
  }
  function patch(key,value,group){
    change({...current(),[key]:value},group)
  }
  function tiles(key){
    const [row,titles]=options[key],area=box('tiles')
    castIds.forEach((id,i)=>{
      const b=btn('option','<span class="crop"></span><span class="title">'+titles[i]+'</span>')
      b.style.setProperty('--x',i*25+'%')
      b.style.setProperty('--y',row*12.5+'%')
      b.onclick=()=>{
        if(key==='preset'){change(preset(id));view(true)}
        else{patch(key,id);view(key!=='body',key==='hair'?20:0)}
      }
      const code=encodeFace(preset(id))
      updates.push(face=>press(b,key==='preset'?encodeFace(face)===code:face[key]===id))
      area.append(b)
    })
  }
  function swatches(key){
    const [title,palette,names]=colors[key]
    const group=box('palette')
    group.innerHTML='<div class="caption"><h3>'+title+'</h3><small></small></div>'
    const text=group.querySelector('small'),area=box('swatches '+key,group)
    if(key!=='skin'){
      const custom=document.createElement('label'),picker=document.createElement('input')
      picker.type='color'
      picker.setAttribute('aria-label',title+' 직접 고르기')
      custom.className='custom';custom.append('직접 고르기',picker)
      text.after(custom)
      let groupId
      picker.oninput=()=>{groupId??=Symbol(key);patch(key,parseInt(picker.value.slice(1),16),groupId)}
      picker.onchange=picker.onblur=()=>{groupId=null}
      updates.push(face=>{picker.value='#'+face[key].toString(16).padStart(6,'0')})
    }
    palette.forEach((color,i)=>{
      const b=btn('','',title+' '+names[i])
      b.style.setProperty('--swatch','#'+color.toString(16).padStart(6,'0'))
      const value=key==='skin'?castIds[i]:color
      b.onclick=()=>patch(key,value)
      updates.push(face=>press(b,face[key]===value))
      area.append(b)
    })
    updates.push(face=>{text.textContent=names[(key==='skin'?castIds:palette).indexOf(face[key])]??'직접 지정'})
  }
  function sliders(keys){
    const area=box('sliders')
    keys.forEach(key=>{
      const label=labels[key],row=box('slider',area)
      row.innerHTML='<label for="'+key+'">'+label+'</label>'
      const dec=btn('',icon('minus'),label+' 줄이기'),inc=btn('',icon('plus'),label+' 늘리기')
      const input=document.createElement('input'),out=document.createElement('output')
      input.id=key;input.type='range';input.min=-5;input.max=5;input.step=1
      out.setAttribute('for',key)
      dec.onclick=()=>patch(key,current()[key]-1)
      inc.onclick=()=>patch(key,current()[key]+1)
      let gesture
      input.onpointerdown=()=>{gesture=Symbol(key)}
      input.oninput=()=>patch(key,Number(input.value),gesture)
      input.onchange=input.onblur=input.onpointercancel=()=>{gesture=null}
      updates.push(face=>{
        const v=face[key]
        input.value=v;input.style.setProperty('--p',10*(v+5)+'%')
        dec.disabled=v<=-5;inc.disabled=v>=5
        out.value=v>0?'+'+v:String(v)
      })
      row.append(dec,input,inc,out)
    })
  }
  function select(key){
    part=key
    const [,title,keys]=sections[part]
    $('#heading').textContent=title
    $('#fields').replaceChildren()
    $('#resetSection').hidden=part==='preset'
    for(const [name,tab] of Object.entries(tabs))press(tab,name===key)
    updates=[]
    if(part==='preset'){
      tiles('preset')
      box('caption').innerHTML='<h3>체형만 변경</h3><small>얼굴은 그대로 유지돼요</small>'
      tiles('body')
      box('note').innerHTML='<p>위에서 기본 캐릭터를 고르면 얼굴과 체형이 함께 바뀌어요.</p>'
    }else if(part==='extra'){
      const group=box('toggles')
      for(const k of keys){
        const b=btn('',icon(k==='glasses'?'extra':k)+labels[k])
        b.onclick=()=>patch(k,!current()[k])
        updates.push(face=>press(b,face[k]))
        group.append(b)
      }
    }else{
      tiles(part)
      if(colors[keys[1]])swatches(keys[1])
      if(keys.length>2)sliders(keys.filter(k=>labels[k]))
    }
    view(part!=='preset',part==='hair'?20:0)
    sync()
  }
  function sync(){for(const update of updates)update(current())}
  $('#resetSection').onclick=()=>{
    const next={...current()}
    for(const key of sections[part][2])next[key]=initial[key]
    change(next)
  }
  select(part)
  return {sync}
}
