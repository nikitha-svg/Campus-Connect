import React, {useEffect, useRef, useState} from 'react'
import {Canvas, useFrame, useThree} from '@react-three/fiber'
import {OrbitControls, Html, Float, Stars} from '@react-three/drei'
import * as THREE from 'three'
import gsap from 'gsap'

export const PLACES=[
 {id:'student',name:'Student Centre',at:[-11,0,5],color:'#f2785c',tables:['registrations','attendance','feedback'],about:'Where students follow their events.'},
 {id:'arena',name:'Event Arena',at:[0,0,-10],color:'#ffd36e',tables:['events','venues'],about:'The stage for what’s coming up.'},
 {id:'club',name:'Club House',at:[11,0,-4],color:'#8fd3c1',tables:['clubs'],about:'Home of the college clubs.'},
 {id:'admin',name:'Administration',at:[-11,0,-6],color:'#b9b4f0',tables:['users','events','venues'],about:'Approvals and campus records.'},
 {id:'organizer',name:'Organizer Studio',at:[11,0,6],color:'#f59ac0',tables:['events','registrations'],about:'Where events get made.'},
 {id:'board',name:'Notice Board',at:[0,0,8],color:'#c98d5a',tables:['notifications'],about:'Announcements for everyone.'}]

const Box=({s,p,c,glow=0})=><mesh position={p} castShadow receiveShadow><boxGeometry args={s}/><meshStandardMaterial color={c} emissive={c} emissiveIntensity={glow}/></mesh>

function Building({b,onPick,started}){
  const [hot,setHot]=useState(false), g=useRef()
  useFrame((_,d)=>{g.current.position.y=THREE.MathUtils.damp(g.current.position.y,hot?.35:0,8,d)})
  const glow=hot?.25:0
  return <group position={b.at}><group ref={g}
    onPointerOver={e=>{e.stopPropagation();setHot(true);document.body.style.cursor='pointer'}}
    onPointerOut={()=>{setHot(false);document.body.style.cursor='auto'}}
    onClick={e=>{e.stopPropagation();onPick(b.id)}}>
    {b.id==='arena' ? <>
      <Box s={[7,.6,5]} p={[0,.3,0]} c="#4a4e7d"/><Box s={[7,3.4,.4]} p={[0,2.3,-2.2]} c={b.color} glow={.35+glow}/>
      {[-3.3,3.3].map(x=><Box key={x} s={[.4,5,.4]} p={[x,2.5,1.8]} c="#f7f3ff"/>)}<Box s={[7,.3,.4]} p={[0,5,1.8]} c="#f7f3ff"/></>
    : b.id==='board' ? <><Box s={[.25,2,.25]} p={[-1.4,1,0]} c="#6b4a32"/><Box s={[.25,2,.25]} p={[1.4,1,0]} c="#6b4a32"/><Box s={[3.6,2,.25]} p={[0,2.4,0]} c={b.color} glow={glow}/>
      {[-1,0,1].map(x=><Box key={x} s={[.8,1,.05]} p={[x*1.05,2.4,.16]} c="#f7f3ff"/>)}</>
    : <><Box s={[4.6,3,3.6]} p={[0,1.5,0]} c={b.color} glow={glow}/><Box s={[5,.35,4]} p={[0,3.15,0]} c="#f7f3ff"/>
      {b.id==='admin' && [-1.6,-.55,.55,1.6].map(x=><Box key={x} s={[.25,3,.25]} p={[x,1.5,2.1]} c="#f7f3ff"/>)}
      {b.id==='club' && <mesh position={[0,4.2,0]} rotation-y={Math.PI/4} castShadow><coneGeometry args={[3,1.8,4]}/><meshStandardMaterial color="#2f6f73"/></mesh>}
      {b.id==='organizer' && <Box s={[2,1.4,2]} p={[1,4,0]} c={b.color} glow={.2}/>}
      {[-1.4,0,1.4].map(x=><Box key={x} s={[.8,.9,.05]} p={[x,1.9,1.82]} c="#ffd36e" glow={.9}/>)}
      <Box s={[.9,1.2,.06]} p={[0,.6,1.83]} c="#1b2147"/></>}
    {started && <Html center position={[0,6,0]} zIndexRange={[5,0]}><button className={'tag'+(hot?' hot':'')} onClick={()=>onPick(b.id)}>{b.name}</button></Html>}
  </group></group>
}

function Student({r,speed,phase,color}){
  const g=useRef()
  useFrame(({clock})=>{const t=clock.elapsedTime*speed+phase; g.current.position.set(Math.cos(t)*r,Math.abs(Math.sin(t*20))*.08,Math.sin(t)*r)})
  return <group ref={g}><mesh position-y={.5} castShadow><capsuleGeometry args={[.18,.4]}/><meshStandardMaterial color={color}/></mesh>
    <mesh position-y={1.08}><sphereGeometry args={[.18,12,12]}/><meshStandardMaterial color="#c68863"/></mesh></group>
}

function Rig({started,place}){
  const c=useRef(), keys=useRef({}), {camera}=useThree()
  useEffect(()=>{const set=v=>e=>{if(v&&e.target.matches?.('input,textarea,select'))return; if(e.key)keys.current[e.key.toLowerCase()]=v}, d=set(true), u=set(false)
    addEventListener('keydown',d);addEventListener('keyup',u);return()=>{removeEventListener('keydown',d);removeEventListener('keyup',u)}},[])
  useEffect(()=>{
    const b=PLACES.find(x=>x.id===place)
    const [x,,z]=b?b.at:[0,0,0]
    const shift=b&&innerWidth>700?3:0
    const pos=b?{x:x+4+shift,y:7,z:z+13}:started?{x:0,y:20,z:30}:{x:30,y:14,z:30}
    const a=gsap.to(camera.position,{...pos,duration:1.8,ease:'power3.inOut'})
    const t=gsap.to(c.current.target,{x:x+shift,y:b?2:0,z,duration:1.8,ease:'power3.inOut'})
    return()=>{a.kill();t.kill()}
  },[started,place])
  useFrame((_,d)=>{
    const k=keys.current, f=new THREE.Vector3(); camera.getWorldDirection(f); f.y=0; f.normalize()
    const side=new THREE.Vector3(-f.z,0,f.x)
    const m=f.multiplyScalar(!!k.w-!!k.s).add(side.multiplyScalar(!!k.d-!!k.a)).multiplyScalar(d*10)
    if(started){camera.position.add(m);c.current.target.add(m)}
    c.current.update()
  })
  return <OrbitControls ref={c} autoRotate={!started} autoRotateSpeed={.6} enableDamping maxPolarAngle={1.45} minDistance={8} maxDistance={55}/>
}

export default function Campus({started,place,onPick,onReady}){
  return <Canvas shadows dpr={[1,1.5]} camera={{position:[30,14,30],fov:45}} onCreated={onReady}>
    <color attach="background" args={['#2f5a4c']}/><fog attach="fog" args={['#2f5a4c',45,100]}/>
    <hemisphereLight args={['#fff0d0','#1f4033',1.1]}/>
    <directionalLight position={[18,20,10]} intensity={2} color="#ffd08a" castShadow shadow-mapSize={[1024,1024]} shadow-camera-left={-25} shadow-camera-right={25} shadow-camera-top={25} shadow-camera-bottom={-25}/>
    <Stars radius={80} count={600} factor={3}/>
    <mesh rotation-x={-Math.PI/2} receiveShadow><circleGeometry args={[28,64]}/><meshStandardMaterial color="#3f7d5a"/></mesh>
    <mesh rotation-x={-Math.PI/2} position-y={.02}><ringGeometry args={[5.5,7,64]}/><meshStandardMaterial color="#d8c3a5"/></mesh>
    {PLACES.map((b,i)=><Box key={b.id} s={[1,.04,Math.hypot(b.at[0],b.at[2])]} p={[0,0,0]} c="#d8c3a5"/>).map((el,i)=>{
      const [x,,z]=PLACES[i].at; return <group key={i} position={[x/2,.03,z/2]} rotation-y={Math.atan2(x,z)}>{el}</group>})}
    {PLACES.map(b=><Building key={b.id} b={b} onPick={onPick} started={started}/>)}
    {Array.from({length:36},(_,i)=>{const a=i/36*Math.PI*2, r=19+(i%3)*2.2; return <group key={i} position={[Math.cos(a)*r,0,Math.sin(a)*r]}>
      <Box s={[.3,1,.3]} p={[0,.5,0]} c="#6b4a32"/><mesh position-y={2} castShadow><icosahedronGeometry args={[1.1,0]}/><meshStandardMaterial color={i%4?'#2f6f55':'#f59ac0'} flatShading/></mesh></group>})}
    {Array.from({length:10},(_,i)=><Student key={i} r={5.7+(i%4)*.35} speed={.08+(i%3)*.03} phase={i*.7} color={PLACES[i%6].color}/>)}
    <Float speed={2} floatIntensity={2}><mesh position={[0,4,0]} castShadow><octahedronGeometry args={[1]}/><meshStandardMaterial color="#ffd36e" emissive="#ffb347" emissiveIntensity={.8}/></mesh></Float>
    <Rig started={started} place={place}/>
  </Canvas>
}
