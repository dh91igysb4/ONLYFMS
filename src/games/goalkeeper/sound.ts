export function pitchSound(){
  let ctx:AudioContext|undefined
  function wake(){
    try{ctx??=new AudioContext();void ctx.resume().catch(()=>{})}catch{ /* silent device */ }
  }
  function play(event:string,pos:number){
    if(!ctx||ctx.state!=='running')return
    const bank:Record<string,number[]>={strike:[178,60,.16],glove:[236,95,.13],post:[1050,925,.48],
      goal:[105,48,.37],bounce:[142,80,.07],catch:[203,56,.16],parry:[460,690,.16],second:[314,465,.13]}
    const params=bank[event]
    if(!params)return
    const [hz,end,d]=params
    const pan=ctx.createStereoPanner(),gain=ctx.createGain(),tone=ctx.createOscillator(),now=ctx.currentTime
    pan.pan.value=Math.max(-1,Math.min(1,pos*.18))
    tone.frequency.setValueAtTime(hz,now)
    tone.frequency.exponentialRampToValueAtTime(end,now+d*.75)
    gain.gain.setValueAtTime(.0001,now)
    gain.gain.exponentialRampToValueAtTime(event==='bounce'?.045:.135,now+.006)
    gain.gain.exponentialRampToValueAtTime(.0001,now+d)
    tone.connect(gain).connect(pan).connect(ctx.destination)
    tone.start();tone.stop(now+d)
    if(['glove','catch','strike','bounce'].includes(event)){
      const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.075),ctx.sampleRate)
      const wave=buffer.getChannelData(0)
      let sample=0
      for(let i=0;i<wave.length;i++){
        sample=.65*sample+(Math.random()-.5)
        wave[i]=sample*(1-i/wave.length)
      }
      const src=ctx.createBufferSource()
      src.buffer=buffer;src.connect(gain);src.start()
    }
  }
  return {wake,play,stop:()=>void ctx?.close().catch(()=>{})}
}
