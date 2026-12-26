import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js';

(() => {
  const oldCanvas = document.querySelector('#game');
  if (!oldCanvas) return;
  oldCanvas.style.display = 'none';
  document.querySelector('#hud')?.remove();
  document.querySelector('#statusPanel')?.remove();
  document.querySelector('#mapPanel')?.remove();
  document.querySelector('#pauseScreen')?.remove();
  document.querySelector('#pauseButton')?.remove();
  document.querySelector('#helpLine')?.remove();
  document.querySelector('#controls')?.remove();
  document.querySelector('#lookzone')?.remove();
  document.querySelector('#menu')?.remove();
  const root = document.createElement('div');
  root.id = 'odyssey-world';
  Object.assign(root.style,{position:'fixed',inset:'0',overflow:'hidden',background:'#9bbdc6'});
  document.body.appendChild(root);

  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  root.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc4d0);
  scene.fog = new THREE.Fog(0x9fc4d0,125,390);
  const camera = new THREE.PerspectiveCamera(62,innerWidth/innerHeight,.1,650);
  const hemi = new THREE.HemisphereLight(0xd9efff,0x746047,2.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b2,3.0); sun.position.set(-90,130,75); sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048); sun.shadow.camera.left=-150;sun.shadow.camera.right=150;sun.shadow.camera.top=150;sun.shadow.camera.bottom=-150;scene.add(sun);

  const mats = {};
  const mat=(name,color,rough=.9,metal=0)=>mats[name]||(mats[name]=new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}));
  const stone=mat('stone',0xc9b18a), pale=mat('pale',0xe0cfaa), roof=mat('roof',0x9c5035), roof2=mat('roof2',0xb86a43), dark=mat('dark',0x65513d), road=mat('road',0xb9a17c), marble=mat('marble',0xe3d6bb,.7), green=mat('green',0x536c3b), leaf=mat('leaf',0x456b3d), water=mat('water',0x267e9c,.22,.18), gold=mat('gold',0xc79b4c,.35,.6), cloth=mat('cloth',0x244b68), red=mat('red',0x873b2f), leather=mat('leather',0x5a3927), skin=mat('skin',0xb9825d);
  function mesh(geo,material,x,y,z,parent=scene){const o=new THREE.Mesh(geo,material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
  function box(x,y,z,w,h,d,material,parent=scene){return mesh(new THREE.BoxGeometry(w,h,d),material,x,y,z,parent);}
  function cylinder(x,y,z,rt,rb,h,material,seg=16,parent=scene){return mesh(new THREE.CylinderGeometry(rt,rb,h,seg),material,x,y,z,parent);}
  function sphere(x,y,z,sx,sy,sz,material,parent=scene){const o=mesh(new THREE.SphereGeometry(1,20,14),material,x,y,z,parent);o.scale.set(sx,sy,sz);return o;}
  function ground(x,z,w,d,material){box(x,-.55,z,w,1,d,material);}
  // Mainland, sea and rocky coast
  ground(0,-65,360,470,mat('earth',0x8e805e));
  const sea=box(0,-.18,190,420,.25,170,water);sea.receiveShadow=true;
  for(let i=0;i<32;i++){const x=-165+i*10.5;const rock=sphere(x,-.2+Math.sin(i*2)*.5,122+(i%4)*5,6,2.5,8,mat('rock'+i,0x827d6c));}
  // Main island road network
  for(let z=-170;z<100;z+=34)box(0,.015,z,230,.09,7,road);
  for(let x=-105;x<=105;x+=28)box(x,.02,-35,6,.1,260,road);
  // Walled city perimeter
  box(0,4,-160,224,8,4,stone);box(-112,4,-25,4,8,270,stone);box(112,4,-25,4,8,270,stone);
  for(let x=-108;x<=108;x+=18){box(x,8.6,-160,5,1.4,5,pale);cylinder(x,10,-160,1.8,2.4,2,stone,12);}
  for(let z=-145;z<95;z+=20){for(const x of [-112,112]){box(x,8,z,5,16,5,pale);box(x,16,z,7,1.5,7,gold);}}
  // Gatehouse
  box(0,6,-160,28,12,8,pale);box(0,3.4,-155.7,7,6.8,.5,dark);box(0,12.5,-160,32,1.2,10,gold);
  // Dense residential districts with varied roofs, balconies, stairs and courtyards
  let seed=7123;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const buildingPositions=[];
  for(let z=-135;z<86;z+=17){
    for(let x=-96;x<=96;x+=16){
      if(Math.abs(x)<17 || (z>-35&&z<5&&Math.abs(x)<42))continue;
      if(rand()<.12)continue;
      const w=8+rand()*4,d=8+rand()*4,h=5+rand()*9;
      const bx=x+(rand()-.5)*3,bz=z+(rand()-.5)*3;
      const base=box(bx,h/2,bz,w,h,d,rand()>.5?stone:pale);
      box(bx,h+.12,bz,w+.45,.3,d+.45,dark);
      const ridge=mesh(new THREE.ConeGeometry(Math.max(w,d)*.72,.9,4),rand()>.5?roof:roof2,bx,h+.72,bz);ridge.rotation.y=Math.PI/4;
      // facade lintels, shaded door and window recesses
      for(const side of [-1,1]){box(bx+side*w*.24,h*.48,bz-d/2-.09,.85,1.35,.12,dark);box(bx+side*w*.24,h*.48+.75,bz-d/2-.16,1.1,.16,.2,gold);}
      box(bx,h*.24,bz+d/2+.08,1.35,2.4,.18,leather);
      // rooftop parapet and small terrace
      if(rand()>.55){box(bx,h+.55,bz+d*.25,w*.8,.65,.35,pale);box(bx,h+.55,bz-d*.25,w*.8,.65,.35,pale);}
      buildingPositions.push({x:bx,z:bz,w,d,h});
    }
  }
  // Grand temple precinct
  const templeX=-48,templeZ=-85;
  box(templeX,.4,templeZ,54,.8,42,marble);
  box(templeX,5.8,templeZ,34,10,24,pale);
  box(templeX,11.1,templeZ,38,1,27,gold);
  const ped=mesh(new THREE.ConeGeometry(20,5,3),marble,templeX,14,templeZ-11);ped.rotation.x=Math.PI/2;
  for(let x=templeX-15;x<=templeX+15;x+=7.5)for(const z of [templeZ-13,templeZ+13]){cylinder(x,5.5,z,1.05,1.05,9,marble,20);cylinder(x,10.2,z,1.6,1.6,.65,gold,20);}
  // Colosseum / amphitheatre landmark
  const colX=56,colZ=-40;
  const ring=mesh(new THREE.CylinderGeometry(24,26,12,64,1,true),pale,colX,6,colZ);ring.material.side=THREE.DoubleSide;
  const inner=mesh(new THREE.CylinderGeometry(18,19,12.2,64,1,true),dark,colX,6,colZ);inner.material.side=THREE.BackSide;
  for(let level=0;level<3;level++)for(let i=0;i<44;i++){const a=i*Math.PI*2/44;const x=colX+Math.cos(a)*(25-level*.25),z=colZ+Math.sin(a)*(25-level*.25);box(x,2+level*4,z,2.1,2.4,1.4,marble).rotation.y=-a;}
  // Aqueduct across the northern countryside
  for(let x=-100;x<=105;x+=9){box(x,11,-190,2.2,22,2.2,stone);const arch=mesh(new THREE.TorusGeometry(4.5,.65,8,20,Math.PI),marble,x+4.5,6,-190);arch.rotation.z=Math.PI;}
  box(0,22,-190,220,1.8,4,pale);
  // Olive groves, gardens and palms
  for(let i=0;i<150;i++){const x=(rand()-.5)*205,z=-145+rand()*235;if(Math.abs(x)<22&&z>-140&&z<90)continue;
    cylinder(x,1.7,z,.32,.55,3.4,leather,8);
    sphere(x,3.6,z,2.1,2.4,2.1,leaf);
    sphere(x+1.2,3.1,z-.5,1.5,1.7,1.5,green);
  }
  // Harbour piers and ships
  for(const x of [-76,-42,0,42,76]){box(x,.35,110,5,.7,40,stone);for(let z=96;z<130;z+=8)cylinder(x,1,z,.3,.3,2,dark,8);}
  for(let i=0;i<9;i++){const x=-88+i*22,z=119+(i%3)*8;const hull=mesh(new THREE.CapsuleGeometry(1.7,8,4,10),dark,x,.8,z);hull.rotation.z=Math.PI/2;box(x,3,z, .35,4,.35,leather);const sail=mesh(new THREE.PlaneGeometry(5,4),pale,x,4.7,z);sail.rotation.y=.25;}
  // Playable adventurer: smooth anatomical forms, layered cloth and bronze fittings
  const player=new THREE.Group();scene.add(player);
  const body=new THREE.Group();player.add(body);
  sphere(0,1.05,0,.34,.52,.23,cloth,body);
  const tunic=mesh(new THREE.CylinderGeometry(.28,.48,.9,24,1,true),cloth,0,.82,0,body);tunic.rotation.z=0;
  sphere(0,1.77,0,.22,.27,.21,skin,body);
  sphere(0,1.94,.015,.24,.13,.23,leather,body);
  // open bronze helmet with crest
  const helmet=mesh(new THREE.SphereGeometry(.27,24,14,0,Math.PI*2,0,Math.PI*.52),gold,0,1.98,0,body);
  box(0,2.2,0,.055,.46,.07,red,body);
  for(const side of [-1,1]){sphere(side*.37,1.35,0,.22,.12,.24,gold,body);cylinder(side*.19,.48,0,.105,.13,.78,leather,12,body);sphere(side*.19,.12,.03,.14,.12,.24,dark,body);}
  // red cape with a shaped, tapered silhouette
  const cape=mesh(new THREE.BufferGeometry(),red,0,0,0,body);
  const capeGeo=new THREE.BufferGeometry();const cp=[-.24,1.55,-.12,.24,1.55,-.12,-.42,.35,-.24,.42,.35,-.24];capeGeo.setAttribute('position',new THREE.Float32BufferAttribute(cp,3));capeGeo.setIndex([0,2,1,1,2,3]);capeGeo.computeVertexNormals();cape.geometry.dispose();cape.geometry=capeGeo;
  // Shoulder mantle and belt details
  box(0,1.48,-.01,.75,.16,.42,leather,body);box(0,.72,.01,.72,.12,.49,gold,body);
  body.visible=false;
  let characterMixer=null, characterActions={}, activeCharacterAction=null, characterReady=false;
  const characterRoot=new THREE.Group();player.add(characterRoot);
  const loader=new GLTFLoader();
  loader.load('https://models.codelove.in/models/male-adult-18.glb',gltf=>{
    const model=gltf.scene;
    const bounds=new THREE.Box3().setFromObject(model);
    const height=bounds.max.y-bounds.min.y;
    model.scale.setScalar(2.0/height);
    model.position.y=-bounds.min.y*model.scale.y;
    model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    characterRoot.add(model);
    const outfit=new THREE.Group();characterRoot.add(outfit);
    const tunicMat=mat('heroTunic',0x244b68), bronzeMat=mat('heroBronze',0x987044,.42,.48), leatherMat=mat('heroLeather',0x493020);
    const chest=sphere(0,1.23,0,.38,.44,.26,bronzeMat,outfit);
    mesh(new THREE.CylinderGeometry(.30,.38,.38,24,1,true),tunicMat,0,.82,0,outfit);
    box(0,1.00,0,.72,.12,.58,leatherMat,outfit);
    for(const side of [-1,1]){
      sphere(side*.34,1.42,0,.22,.13,.25,bronzeMat,outfit);
      const skirt=box(side*.17,.56,.01,.27,.48,.12,tunicMat,outfit);skirt.rotation.z=side*-.08;
    }
    mesh(new THREE.SphereGeometry(.235,24,16,0,Math.PI*2,0,Math.PI*.57),bronzeMat,0,1.78,0,outfit);
    box(0,1.99,0,.06,.34,.07,red,outfit);
    const capeGeo=new THREE.BufferGeometry();
    capeGeo.setAttribute('position',new THREE.Float32BufferAttribute([-.23,1.52,-.13,.23,1.52,-.13,-.43,.35,-.28,.43,.35,-.28],3));
    capeGeo.setIndex([0,2,1,1,2,3]);capeGeo.computeVertexNormals();
    const capeMesh=mesh(capeGeo,red,0,0,-.18,outfit);capeMesh.material.side=THREE.DoubleSide;
    characterMixer=new THREE.AnimationMixer(model);
    for(const clip of gltf.animations)characterActions[clip.name.toLowerCase()]=characterMixer.clipAction(clip);
    const idle=Object.keys(characterActions).find(k=>k.includes('idle'))||Object.keys(characterActions)[0];
    if(idle){activeCharacterAction=characterActions[idle];activeCharacterAction.play();}
    characterReady=true;
    const note=document.getElementById('region-note');if(note)note.textContent='Character model loaded · explore Alexandria';
  },undefined,err=>{console.warn('Character model could not be loaded',err);});
  function setCharacterMotion(moving,running){
    if(!characterReady)return;
    const names=Object.keys(characterActions);
    const key=moving?(running?names.find(k=>k.includes('run')):names.find(k=>k.includes('walk'))):names.find(k=>k.includes('idle'));
    const next=key?characterActions[key]:null;
    if(next&&next!==activeCharacterAction){next.reset().fadeIn(.18).play();if(activeCharacterAction)activeCharacterAction.fadeOut(.18);activeCharacterAction=next;}
  }
  // Chapter 1 exploration objectives and discoverable seals
  const gameState={quest:0,relics:0,paused:false};
  const questPoints=[{x:-32,z:-58},{x:42,z:-12},{x:8,z:72}];
  const relics=questPoints.map((p,i)=>{
    cylinder(p.x,.38,p.z,.8,.95,.75,gold,16);
    const orb=sphere(p.x,1.35,p.z,.42,.42,.42,mat('seal'+i,0x65c9d0,.24,.55));
    const ring=mesh(new THREE.TorusGeometry(.65,.07,8,28),gold,p.x,1.35,p.z);ring.rotation.x=Math.PI/2;
    return {orb,ring,x:p.x,z:p.z,found:false};
  });
  // Restore chapter progress on this device.
  try{
    const saved=JSON.parse(localStorage.getItem('soe_odyssey_progress')||'null');
    if(saved&&Number.isInteger(saved.relics)&&saved.relics>=0&&saved.relics<=3){
      gameState.relics=saved.relics;
      gameState.quest=saved.relics===3?2:(saved.quest===1||saved.relics>0?1:0);
      relics.forEach((r,i)=>{if(i<gameState.relics){r.found=true;r.orb.visible=false;r.ring.visible=false;}});
    }
  }catch(e){console.warn('Saved chapter progress could not be read',e);}
  function saveProgress(){
    try{localStorage.setItem('soe_odyssey_progress',JSON.stringify({quest:gameState.quest,relics:gameState.relics}));}
    catch(e){console.warn('Chapter progress could not be saved',e);}
  }
  const archivist={x:30,z:18};
  const tracker=document.createElement('div');
  Object.assign(tracker.style,{position:'absolute',right:'14px',top:'14px',width:'min(245px,42vw)',padding:'12px',borderRadius:'12px',background:'#101b22df',border:'1px solid #d6bd8a77',color:'#f3e6ca',font:'12px Arial',pointerEvents:'none'});
  root.appendChild(tracker);
  const notice=document.createElement('div');
  Object.assign(notice.style,{position:'absolute',left:'50%',top:'22%',transform:'translateX(-50%)',padding:'12px 18px',borderRadius:'12px',background:'#101b22ed',border:'1px solid #d6bd8a',color:'#fff0cf',font:'14px Georgia',display:'none',textAlign:'center',pointerEvents:'none'});
  root.appendChild(notice);
  function notify(t){notice.textContent=t;notice.style.display='block';clearTimeout(notify.timer);notify.timer=setTimeout(()=>notice.style.display='none',2600);}
  function updateTracker(){const title=gameState.quest===0?'THE LOST CHRONICLE':gameState.quest===1?'RECOVER THE THREE SEALS':'CHAPTER COMPLETE';const desc=gameState.quest===0?'Find the archivist near the market and press E.':gameState.quest===1?'Explore the temple, market and harbour. Find all three glowing seals.':'The Chronicle is restored. Keep exploring Alexandria.';tracker.innerHTML='<b style="color:#f3d69a;letter-spacing:1px">'+title+'</b><div style="margin-top:8px;line-height:1.45">'+desc+'</div><div style="margin-top:8px;color:#e7c477">SEALS '+gameState.relics+'/3</div><div style="font-size:10px;margin-top:7px;color:#c6c0b4">Press E or tap INTERACT nearby</div>';}
  updateTracker();
  function interact(){
    const distance=(x,z)=>Math.hypot(player.position.x-x,player.position.z-z);
    if(gameState.quest===0&&distance(archivist.x,archivist.z)<5){gameState.quest=1;saveProgress();notify('Archivist: Three ancient seals are hidden across Alexandria. Find them.');updateTracker();return;}
    const seal=relics.find(r=>!r.found&&distance(r.x,r.z)<4);
    if(seal&&gameState.quest===1){seal.found=true;seal.orb.visible=false;seal.ring.visible=false;gameState.relics++;if(gameState.relics===3){gameState.quest=2;notify('Chapter complete! You restored the Chronicle.');}else notify('Seal discovered · '+gameState.relics+' of 3');updateTracker();saveProgress();return;}
    notify('Explore the city to find the next objective.');
  }
  addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e'&&!e.repeat)interact();});
  // Camera follow and movement
  let yaw=0,pitch=.28,move={};let jumpV=0,vertical=0,clock=new THREE.Clock();
  const keys={};addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();});
  addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
  let dragging=false,lastX=0,lastY=0;
  renderer.domElement.addEventListener('pointerdown',e=>{dragging=true;lastX=e.clientX;lastY=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);});
  renderer.domElement.addEventListener('pointermove',e=>{if(!dragging)return;yaw-=(e.clientX-lastX)*.004;pitch=Math.max(-.05,Math.min(.85,pitch+(e.clientY-lastY)*.002));lastX=e.clientX;lastY=e.clientY;});
  renderer.domElement.addEventListener('pointerup',()=>dragging=false);
  const hud=document.createElement('div');hud.innerHTML='<div style="font:700 13px Georgia;letter-spacing:2px;color:#f3d69a">SHADOWS OF EMPIRE</div><div style="font-size:11px;color:#eee;margin-top:5px">ALEXANDRIA · 48 BCE &nbsp; | &nbsp; EXPLORATION</div><div id="region-note" style="font-size:11px;color:#f4e2bd;margin-top:8px">Explore the city and its harbour</div>';
  Object.assign(hud.style,{position:'absolute',top:'14px',left:'14px',padding:'12px 15px',background:'#101b22c9',border:'1px solid #d6bd8a77',borderRadius:'12px',pointerEvents:'none'});root.appendChild(hud);
  const interactButton=document.createElement('button');interactButton.id='interact-button';interactButton.textContent='INTERACT';Object.assign(interactButton.style,{position:'absolute',right:'18px',bottom:'24px',height:'54px',padding:'0 18px',borderRadius:'14px',border:'1px solid #e6d0a0',background:'#152b38df',color:'white',fontWeight:'800',touchAction:'none'});interactButton.addEventListener('pointerdown',e=>{e.preventDefault();interact();});root.appendChild(interactButton);
  const controls=document.createElement('div');controls.innerHTML='<div id="move-pad" style="display:grid;grid-template-columns:repeat(3,48px);gap:5px"><span></span><button data-k="w">▲</button><span></span><button data-k="a">◀</button><button data-k="s">▼</button><button data-k="d">▶</button></div><div style="display:flex;gap:7px"><button data-k="shift">RUN</button><button data-k=" ">JUMP</button><button data-k="c">SNEAK</button></div>';
  Object.assign(controls.style,{position:'absolute',left:'13px',bottom:'15px',display:'flex',gap:'18px',alignItems:'end',pointerEvents:'auto'});root.appendChild(controls);
  controls.querySelectorAll('button').forEach(b=>{Object.assign(b.style,{minWidth:'48px',height:'46px',borderRadius:'12px',border:'1px solid #e6d0a0',background:'#152b38df',color:'white',fontWeight:'800',touchAction:'none'});const k=b.dataset.k;b.addEventListener('pointerdown',e=>{e.preventDefault();keys[k]=true;});for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>keys[k]=false);});
  // touch look is the right side of the screen
  renderer.domElement.addEventListener('touchstart',e=>{if(e.touches[0].clientX>innerWidth*.42){dragging=true;lastX=e.touches[0].clientX;lastY=e.touches[0].clientY;}},{passive:true});
  renderer.domElement.addEventListener('touchmove',e=>{if(!dragging||e.touches[0].clientX<innerWidth*.42)return;const t=e.touches[0];yaw-=(t.clientX-lastX)*.004;pitch=Math.max(-.05,Math.min(.85,pitch+(t.clientY-lastY)*.002));lastX=t.clientX;lastY=t.clientY;},{passive:true});
  // Simple terrain collision against building footprints
  const colliders=buildingPositions;
  function blocked(x,z){return colliders.some(b=>Math.abs(x-b.x)<b.w*.5+.45&&Math.abs(z-b.z)<b.d*.5+.45);}
  let messageTimer=0;
  function frame(){requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.04);if(gameState.paused){renderer.render(scene,camera);return;}
    let f=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),s=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
    const speed=keys.shift?12:keys.c?2.2:6;
    if(f||s){const len=Math.hypot(f,s)||1;f/=len;s/=len;const dx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)*speed*dt,dz=(-Math.cos(yaw)*f-Math.sin(yaw)*s)*speed*dt;const nx=player.position.x+dx,nz=player.position.z+dz;if(!blocked(nx,player.position.z))player.position.x=nx;if(!blocked(player.position.x,nz))player.position.z=nz;player.rotation.y=Math.atan2(-dx,-dz);}
    if(keys[' ']&&vertical<=0)jumpV=7.4;
    jumpV-=18*dt;vertical=Math.max(0,vertical+jumpV*dt);if(vertical===0)jumpV=0;player.position.y=vertical;
    body.position.y=Math.sin(performance.now()*.009)*(f||s?0.035:0);
    setCharacterMotion(!!(f||s),!!keys.shift);if(characterMixer)characterMixer.update(dt);
    relics.forEach((r,i)=>{if(!r.found){r.orb.rotation.y+=dt*.8;r.ring.rotation.z+=dt*.6;r.orb.position.y=1.35+Math.sin(performance.now()*.002+i)*.12;}});
    camera.position.set(player.position.x+Math.sin(yaw)*13,player.position.y+5.2+pitch*5,player.position.z+Math.cos(yaw)*13);
    camera.lookAt(player.position.x,1.1+player.position.y,player.position.z);
    renderer.render(scene,camera);
  }
  camera.position.set(0,7,15);frame();
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));});
  const pause=document.createElement('button');pause.textContent='Ⅱ';Object.assign(pause.style,{position:'absolute',right:'14px',top:'104px',width:'42px',height:'42px',borderRadius:'10px',border:'1px solid #e6d0a0',background:'#152b38df',color:'white',fontSize:'18px'});pause.onclick=()=>{gameState.paused=!gameState.paused;pause.textContent=gameState.paused?'▶':'Ⅱ';notify(gameState.paused?'Paused':'Resumed');};root.appendChild(pause);
  const label=document.createElement('div');label.textContent='WASD / ARROWS MOVE  ·  DRAG TO LOOK  ·  SPACE JUMP  ·  SHIFT RUN  ·  C SNEAK';Object.assign(label.style,{position:'absolute',bottom:'12px',right:'14px',padding:'8px 11px',borderRadius:'10px',background:'#101b22b8',color:'#f3e6ca',fontSize:'10px',pointerEvents:'none'});root.appendChild(label);
})();