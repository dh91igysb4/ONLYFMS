import * as T from 'three'
import {nightLevel,isWet} from '../src/games/fishing/clock.ts'

const {smoothstep}=T.MathUtils
const cloudCover={sun:0,rainbow:.21,cloudy:.73,fog:.8,drizzle:.79,rain:.91,downpour:1,thunder:1,snow:.8,blizzard:1}
const amber=new T.Color(0xffa155),rose=new T.Color(0xffc6ab),blue=new T.Color(0x96bbff)
const noon=new T.Vector3(-.81,.91,.61).normalize()

// Keep the shadow map stable. Vary the colours of the fixed key and fill,
// and follow the low arc of the sun (or moon) in the sky and on the water.
export function daylightRig(scene){
  const arc=scene.userData.arc=noon.clone()
  const air=scene.userData.air=new T.Vector2()
  const lights=scene.children.filter(o=>o.isLight).map(light=>({
    light,power:light.intensity,color:light.color.clone()
  }))
  return function lightAt(cond){
    const {gameMinute:m,weather}=cond
    const dark=nightLevel(m),cloud=cloudCover[weather]??0
    const sunrise=smoothstep(m,300,350)*(1-smoothstep(m,350,488))
    const sunset=smoothstep(m,946,1100)*(1-smoothstep(m,1100,1200))
    const warm=(sunrise+sunset)*(1-cloud*.93)
    air.set(warm,cloud)
    const height=.169+.77*Math.max(0,Math.sin((m-360)*Math.PI/720))
    const moon=.28+.24*Math.cos(m*Math.PI/720)
    const y=weather==='rainbow'?.216:height+(moon-height)*smoothstep(dark,.5,1)
    const azimuth=.93+.27*Math.sin((m-720)*Math.PI/720)
    arc.set(-Math.sin(azimuth),y,Math.cos(azimuth)).normalize()
    for(const {light,power,color} of lights){
      const fill=light.isHemisphereLight
      light.color.copy(color).lerp(fill?rose:amber,warm*(fill?.29:.69)).lerp(blue,dark*(fill?.55:.88))
      const shade=fill?.09:.44
      light.intensity=power*(1-shade*dark)*(1-(fill?.05:.24)*cloud)
    }
    // The distant tier also has pre-lit vertex colours.
    return 1-.42*dark-(isWet(weather)?.16:0)
  }
}
