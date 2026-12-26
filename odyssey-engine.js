// Load Three.js with a CDN fallback. A failed remote import previously left
// the old HUD visible over an empty background on some mobile browsers.
let THREE;
try {
  THREE = await import('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js');
} catch (primaryError) {
  try {
    THREE = await import('https://unpkg.com/three@0.169.0/build/three.module.js');
  } catch (fallbackError) {
    document.body.innerHTML = '<main style="min-height:100vh;display:grid;place-items:center;background:#17232b;color:#f3e6ca;font:16px system-ui;padding:24px;text-align:center"><div><h2>SHADOWS OF EMPIRE</h2><p>The 3D engine could not download. Check your internet connection, then reload the page.</p><button onclick="location.reload()" style="padding:12px 20px;border-radius:10px;border:0;background:#d7ad69;color:#17232b;font-weight:800">RELOAD GAME</button></div></main>';
    throw fallbackError;
  }
}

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

  // Mobile-friendly rendering: crisp enough for detail, with a firm 60 FPS ceiling.
  const renderer = new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  const renderScale=()=>Math.min(window.devicePixelRatio||1,1.2);
  renderer.setPixelRatio(renderScale());
  renderer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  root.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fc4d0);
  scene.fog = new THREE.Fog(0x9fc4d0,155,470);
  // Cinematic Mediterranean sky gradient and warm sun disc.
  const skyGeo=new THREE.SphereGeometry(620,32,20);
  const skyMat=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,vertexShader:'varying vec3 vPos; void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'varying vec3 vPos; void main(){float h=normalize(vPos).y; vec3 horizon=vec3(0.78,0.83,0.82); vec3 zenith=vec3(0.19,0.43,0.68); float t=smoothstep(-0.12,0.72,h); vec3 c=mix(horizon,zenith,t); c=mix(c,vec3(0.95,0.72,0.48),(1.0-smoothstep(-0.18,0.10,h))*0.18); gl_FragColor=vec4(c,1.0);}'});
  const sky=new THREE.Mesh(skyGeo,skyMat);sky.renderOrder=-10;scene.add(sky);
  const sunDisc=new THREE.Mesh(new THREE.SphereGeometry(8,20,16),new THREE.MeshBasicMaterial({color:0xffe0a0}));sunDisc.position.set(-175,112,-210);scene.add(sunDisc);
  // Soft layered clouds and distant birds break up the empty sky without heavy textures.
  const cloudMat=new THREE.MeshBasicMaterial({color:0xf2f2eb,transparent:true,opacity:.28,depthWrite:false});
  const clouds=[];
  for(let i=0;i<7;i++){const g=new THREE.Group();g.position.set(-210+i*67,67+(i%3)*15,-165+(i%4)*85);for(let j=0;j<5;j++){const puff=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),cloudMat);puff.position.set((j-2)*5,Math.sin(j*1.7)*1.7,Math.cos(j*1.3)*2);puff.scale.set(7+(j%2)*3,2.3+(j%3)*.7,3.2);g.add(puff);}scene.add(g);clouds.push({group:g,phase:i*.9});}
  const birds=[];
  const birdMat=new THREE.MeshBasicMaterial({color:0x34464b,side:THREE.DoubleSide});
  for(let i=0;i<6;i++){const g=new THREE.Group();for(const side of [-1,1]){const wing=new THREE.Mesh(new THREE.CapsuleGeometry(.055,.42,3,6),birdMat);wing.position.x=side*.25;wing.rotation.z=side*-.42;g.add(wing);}g.position.set(-95+i*34,34+(i%3)*8,-65+(i%4)*28);scene.add(g);birds.push({group:g,phase:i*1.4,baseX:g.position.x,baseY:g.position.y,baseZ:g.position.z});}
  const camera = new THREE.PerspectiveCamera(56,innerWidth/innerHeight,.1,700);
  const hemi = new THREE.HemisphereLight(0xd9efff,0x746047,2.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe2b2,3.0); sun.position.set(-90,130,75); sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-150;sun.shadow.camera.right=150;sun.shadow.camera.top=150;sun.shadow.camera.bottom=-150;scene.add(sun);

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
  const seaGeo=new THREE.PlaneGeometry(420,170,56,28);
  const sea=mesh(seaGeo,new THREE.MeshStandardMaterial({color:0x287f9e,roughness:.24,metalness:.16,transparent:true,opacity:.96}),0,-.18,190);
  sea.rotation.x=-Math.PI/2;sea.receiveShadow=true;
  const seaBase=seaGeo.attributes.position.array.slice();
  const waveRings=[];
  for(let i=0;i<18;i++){const ring=mesh(new THREE.RingGeometry(.45,.62,28),new THREE.MeshBasicMaterial({color:0xc6e1dc,transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false}),-170+(i*41)%340,-.035,126+(i*29)%130);ring.rotation.x=-Math.PI/2;waveRings.push({mesh:ring,phase:i*.83,base:126+(i*29)%130});}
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
  const facadeInstances={window:[],frame:[],shutter:[],lintel:[],door:[]};
  for(let z=-135;z<86;z+=17){
    for(let x=-96;x<=96;x+=16){
      if(Math.abs(x)<17 || (z>-35&&z<5&&Math.abs(x)<42))continue;
      if(rand()<.12)continue;
      const w=8+rand()*4,d=8+rand()*4,h=5+rand()*9;
      const bx=x+(rand()-.5)*3,bz=z+(rand()-.5)*3;
      const base=box(bx,h/2,bz,w,h,d,rand()>.5?stone:pale);
      box(bx,h+.12,bz,w+.45,.3,d+.45,dark);
      const ridge=mesh(new THREE.ConeGeometry(Math.max(w,d)*.72,.9,4),rand()>.5?roof:roof2,bx,h+.72,bz);ridge.rotation.y=Math.PI/4;
      // Queue facade pieces for instanced rendering: rich detail without hundreds
      // of extra draw calls on the tablet GPU.
      for(const side of [-1,1]){
        const wx=bx+side*w*.24,wz=bz-d/2-.12,wy=Math.max(1.75,h*.43);
        facadeInstances.window.push([wx,wy,wz-.105,.72,1.19,.055]);
        facadeInstances.frame.push([wx-.49,wy,wz-.15,.13,1.62,.19],[wx+.49,wy,wz-.15,.13,1.62,.19],[wx,wy+.79,wz-.16,1.18,.18,.22],[wx,wy-.79,wz-.16,1.18,.18,.22]);
        facadeInstances.shutter.push([wx-.28,wy,wz-.2,.22,1.02,.09],[wx+.28,wy,wz-.2,.22,1.02,.09]);
        if(h>9){
          facadeInstances.lintel.push([wx,wy-1.02,wz-.35,1.38,.13,.55]);
          facadeInstances.lintel.push([wx-.48,wy-.55,wz-.57,.07,.82,.07],[wx,wy-.55,wz-.57,.07,.82,.07],[wx+.48,wy-.55,wz-.57,.07,.82,.07]);
        }
      }
      facadeInstances.door.push([bx-.86,1.2,bz+d/2+.02,.18,2.55,.32],[bx+.86,1.2,bz+d/2+.02,.18,2.55,.32],[bx,2.52,bz+d/2+.02,1.95,.2,.34]);
      // rooftop parapet and small terrace
      if(rand()>.55){box(bx,h+.55,bz+d*.25,w*.8,.65,.35,pale);box(bx,h+.55,bz-d*.25,w*.8,.65,.35,pale);}
      buildingPositions.push({x:bx,z:bz,w,d,h});
    }
  }
  // Architectural pass: layered Hellenistic details on every residential block.
  const archStone=mat('archStone',0xe8d7b4), roofTile=mat('roofTile',0x87432f), woodDark=mat('woodDark',0x38291f), plasterShade=mat('plasterShade',0xbca783);
  buildingPositions.forEach((b,i)=>{
    const front=b.z+b.d*.5+.08;
    box(b.x,1.17,front,.98,2.35,.22,woodDark);
    box(b.x,2.48,front+.08,1.45,.22,.38,archStone);
    const arch=mesh(new THREE.TorusGeometry(.73,.105,10,32,Math.PI),archStone,b.x,2.42,front+.13);arch.rotation.z=Math.PI;
    box(b.x,.12,front+.22,1.8,.24,.72,marble);
    for(let k=0;k<4;k++)box(b.x-.34+k*.22,1.15,front+.14,.035,1.72,.045,woodDark);
    for(let yy of [.75,1.55])for(let side of [-1,1])sphere(b.x+side*.34,yy,front+.19,.045,.045,.035,gold);
    if(b.h>8&&i%3!==1){
      const by=Math.min(b.h-1,4.1),bz=b.z-b.d*.5-.58;
      box(b.x,by,bz,b.w*.72,.2,.95,woodDark);box(b.x,by+.55,bz-.39,b.w*.72,.13,.12,archStone);
      for(let n=-2;n<=2;n++){const px=b.x+n*b.w*.14;box(px,by+.28,bz-.39,.09,.42,.09,marble);cylinder(px,by+.51,bz-.39,.11,.11,.08,gold,12);}
      for(let side of [-1,1])box(b.x+side*b.w*.38,by-.18,bz,.28,.35,.35,archStone);
    }
    const roofY=b.h+.35;
    for(let side of [-1,1]){
      box(b.x,roofY,b.z+side*b.d*.43,b.w+.55,.22,.28,roofTile);
      for(let t=0;t<5;t++){const tx=b.x-b.w*.42+t*b.w*.21;const tile=mesh(new THREE.CylinderGeometry(.13,.13,b.d*.78,10,1,true,0,Math.PI),roofTile,tx,roofY+.22,b.z);tile.rotation.x=Math.PI/2;tile.scale.set(1,.75,1);}
    }
    if(i%2===0)for(let side of [-1,1]){
      const px=b.x+side*(b.w*.5-.32);box(px,b.h*.5,front-.05,.34,b.h,.38,archStone);
      box(px,b.h-.18,front-.02,.58,.22,.55,gold);box(px,.25,front-.02,.62,.5,.58,marble);
    }
    for(let course=1;course<Math.floor(b.h/2);course++)box(b.x,b.h-course*2,b.z-b.d*.5-.025,b.w*.94,.035,.06,plasterShade);
  });
  // Batch facade details into a handful of GPU instanced meshes.
  function addFacadeInstances(items,material){
    if(!items.length)return;
    const geo=new THREE.BoxGeometry(1,1,1),batch=new THREE.InstancedMesh(geo,material,items.length);
    const dummy=new THREE.Object3D();
    items.forEach((v,i)=>{dummy.position.set(v[0],v[1],v[2]);dummy.scale.set(v[3],v[4],v[5]);dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);});
    batch.instanceMatrix.needsUpdate=true;batch.castShadow=true;batch.receiveShadow=true;scene.add(batch);
  }
  addFacadeInstances(facadeInstances.window,mat('windowGlass',0x34464a,.28,.12));
  addFacadeInstances(facadeInstances.frame,marble);
  addFacadeInstances(facadeInstances.shutter,leather);
  addFacadeInstances(facadeInstances.lintel,gold);
  addFacadeInstances(facadeInstances.door,gold);
  // Street life: market awnings, pottery, crates, lamps and public fountains.
  const canvasMats=[mat('awningOchre',0xb8793f),mat('awningCream',0xe5d5b5),mat('awningBlue',0x496b78),mat('pottery',0x9b5739),mat('wood',0x60442e)];
  function amphora(x,z,scale=1){
    const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
    const body=mesh(new THREE.SphereGeometry(.48,16,12),canvasMats[3],0,.52,0,g);body.scale.set(.78,1.15,.78);
    cylinder(0,1.04,0,.22,.25,.16,canvasMats[3],12,g);cylinder(0,1.14,0,.14,.16,.12,canvasMats[3],12,g);
    for(const side of [-1,1]){const handle=mesh(new THREE.TorusGeometry(.22,.045,7,12,Math.PI),canvasMats[3],side*.30,.72,0,g);handle.rotation.z=side*.55;}
    g.scale.setScalar(scale);return g;
  }
  function marketStall(x,z,awning){
    box(x,.12,z,6,.24,3,canvasMats[4]);
    for(const dx of [-2.65,2.65])for(const dz of [-1.15,1.15])cylinder(x+dx,1.55,z+dz,.09,.09,2.9,canvasMats[4],8);
    const canopy=box(x,3.08,z,6.5,.16,3.5,awning);canopy.rotation.z=-.025;
    for(let n=-2;n<=2;n++)box(x+n*1.25,2.83,z-1.77,.12,.42,.12,canvasMats[4]);
    for(let n=-2;n<=2;n++)amphora(x+n*.78,z+.2,.62);
    box(x,1.0,z-1.35,4.8,.22,.35,canvasMats[4]);
  }
  [[-22,-112,0],[22,-112,1],[-38,-48,2],[38,-48,0],[-22,35,1],[22,35,2]].forEach(p=>marketStall(p[0],p[1],canvasMats[p[2]]));
  for(const p of [[-30,-105],[-16,-104],[30,-105],[16,-104],[-48,-42],[48,-42],[-34,30],[34,30],[0,62]]){
    amphora(p[0],p[1],.9);amphora(p[0]+1.1,p[1]+.25,.68);
  }
  for(let i=0;i<24;i++){
    const x=-48+(i%8)*13.5,z=-92+Math.floor(i/8)*18;
    const crate=box(x,.48,z,.95,.95,.95,canvasMats[4]);crate.rotation.y=(i%3)*.22;
    box(x,.98,z,1.02,.08,1.02,canvasMats[3]);
    for(let k=-1;k<=1;k++)box(x+k*.29,.49,z-.49,.055,.9,.04,canvasMats[3]);
  }
  for(const p of [[-14,-70],[14,-70],[-14,-5],[14,-5],[-60,18],[60,18],[0,78]]){
    cylinder(p[0],1.25,p[1],.32,.42,2.5,stone,12);
    cylinder(p[0],2.55,p[1],.58,.58,.18,gold,12);
    for(let k=0;k<4;k++){const a=k*Math.PI/2;cylinder(p[0]+Math.cos(a)*.34,2.9,p[1]+Math.sin(a)*.34,.055,.055,.65,dark,7);}
    sphere(p[0],3.25,p[1],.22,.22,.22,mat('lampGlow'+p[0]+'_'+p[1],0xffc56a));
  }
  for(const p of [[-8,-22],[8,-22],[-72,45],[72,45]]){
    cylinder(p[0],.35,p[1],2.1,2.3,.7,marble,24);
    cylinder(p[0],.78,p[1],1.65,1.8,.18,water,24);
    sphere(p[0],1.15,p[1],.18,.45,.18,water);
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
  // Odyssey-style coastal panorama: Greek island bay, terraced city and mountain skyline.
  const distantStone=mat('distantStone',0xcbb894),sunStone=mat('sunStone',0xe4d0a6),shadowStone=mat('shadowStone',0x88745e),hillGreen=mat('hillGreen',0x536d49),mountainMat=mat('mountainMat',0x657c7b),mountainLight=mat('mountainLight',0x879b96),sailBlue=mat('sailBlue',0x3e9bb0),sailRed=mat('sailRed',0xa84732);
  ground(0,300,430,100,mat('farShore',0x8b8968));
  sphere(-115,13,326,115,25,58,hillGreen);sphere(80,17,333,145,32,68,hillGreen);sphere(205,10,320,92,20,52,green);
  // Continuous sculpted mountain ridge: overlapping peaks and foothills form a
  // proper island skyline instead of a row of isolated cone props.
  function buildRidge(zStart,zEnd,baseY,peakScale,seedOffset){
    const nx=64,nz=26,positions=[],colors=[],indices=[];
    for(let iz=0;iz<=nz;iz++)for(let ix=0;ix<=nx;ix++){
      const x=-250+ix*(500/nx),z=zStart+iz*((zEnd-zStart)/nz);
      const ridgeA=Math.exp(-Math.pow((x+112)/58,2))*peakScale;
      const ridgeB=Math.exp(-Math.pow((x-22)/76,2))*peakScale*.86;
      const ridgeC=Math.exp(-Math.pow((x-160)/52,2))*peakScale*.72;
      const profile=Math.max(ridgeA,ridgeB,ridgeC);
      const serration=(Math.sin(x*.073+seedOffset)+Math.sin(x*.137+z*.018+seedOffset)*.42)*3.1;
      const slope=Math.max(0,1-Math.abs((z-(zStart+zEnd)*.5))/((zEnd-zStart)*.65));
      const y=baseY+profile*slope+serration*slope;
      positions.push(x,y,z);
      const tint=Math.max(0,Math.min(1,(y-baseY)/(peakScale+1)));
      colors.push(.30+tint*.22,.39+tint*.20,.31+tint*.19);
      if(ix<nx&&iz<nz){const a=iz*(nx+1)+ix,b=a+1,c=a+nx+1,d=c+1;indices.push(a,c,b,b,c,d);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
    const ridge=mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:false}),0,0,0);ridge.receiveShadow=true;return ridge;
  }
  buildRidge(350,485,2,105,1.4);
  buildRidge(305,390,1,42,3.8);
  for(let row=0;row<4;row++){const count=12-row*2,spacing=25,start=-((count-1)*spacing)/2;for(let j=0;j<count;j++){const x=start+j*spacing+(row%2)*8+(rand()-.5)*5,z=278+row*22+(rand()-.5)*9,w=10+rand()*7,d=9+rand()*6,h=7+rand()*9,y=2+row*5;box(x,y+h/2,z,w,h,d,rand()>.5?distantStone:sunStone);box(x,y+h+.18,z,w+.7,.35,d+.7,shadowStone);const r=mesh(new THREE.ConeGeometry(Math.max(w,d)*.72,1.3,4),rand()>.5?roof:roof2,x,y+h+.95,z);r.rotation.y=Math.PI/4;for(let wx of [-1,1])box(x+wx*w*.22,y+h*.52,z-d/2-.08,1.05,1.35,.12,woodDark);if(rand()>.55)box(x,y+h+1.3,z+d*.28,w*.8,.55,.45,sunStone);}}
  // Classical temple on the upper terrace.
  const acroX=38,acroZ=276,acroY=34;
  box(acroX,acroY,acroZ,42,2.2,23,marble);box(acroX,acroY+5,acroZ,38,7,19,sunStone);box(acroX,acroY+9.2,acroZ,46,1.5,26,marble);
  const acroRoof=mesh(new THREE.ConeGeometry(25,8,3),sunStone,acroX,acroY+13,acroZ);acroRoof.rotation.y=Math.PI/2;acroRoof.scale.z=.58;
  for(let x=acroX-16;x<=acroX+16;x+=8)cylinder(x,acroY+4.2,acroZ-9,.85,.85,7,marble,12);
  // Sea-stack monument on the right foreground.
  const stackRock=mat('stackRock',0x77766b);
  sphere(51,1.7,91,9,3.2,7,stackRock);sphere(53,5.5,91,5.5,6.5,4.7,stackRock);sphere(54,11,92,3.4,5.2,3.1,stackRock);
  const trident=cylinder(54,18,92,.16,.2,10,gold,8);trident.rotation.z=.08;
  for(let k=-1;k<=1;k++){const tine=cylinder(54+k*1.8,22,92,.12,.14,3.8,gold,8);tine.rotation.z=k*.25;}
  // Coloured merchant ships crossing the bay.
  const bayShips=[];
  for(let i=0;i<5;i++){const x=-92+i*45,z=171+(i%3)*27;const hull=mesh(new THREE.CapsuleGeometry(1.35,7,4,9),dark,x,.55,z);hull.rotation.z=Math.PI/2;cylinder(x,3.1,z,.22,.25,5,leather,8);const sail=mesh(new THREE.PlaneGeometry(5.2,4.2),i%2?sailBlue:sailRed,x,5.4,z);sail.rotation.y=.16+(i%2)*.22;bayShips.push({hull,sail,x,z,phase:i*1.4});}
  // Palms and scrub along the opposite shore.
  for(let i=0;i<24;i++){const x=-190+i*16,z=264+(i%4)*9;cylinder(x,4,z,.28,.48,8,leather,8);sphere(x,8.5,z,4.2,1.2,2.6,leaf);for(let b=0;b<5;b++){const frond=sphere(x+Math.cos(b*1.25)*3.2,8.2+Math.sin(b*1.25)*.7,z+Math.sin(b*1.25)*2.1,2.8,.22,.55,green);frond.rotation.y=b*.7;}}
  // Articulated Greek adventurer and citizens, built locally so they work without a model download.
  const actorMats={skin:mat('actorSkin',0xb97855),hair:mat('actorHair',0x30231e),blue:mat('actorBlue',0x244b68),linen:mat('actorLinen',0xd4c19b),red:mat('actorRed',0x873b2f),bronze:mat('actorBronze',0x987044,.38,.52),leather:mat('actorLeather',0x493020),dark:mat('actorDark',0x292522),gold:mat('actorGold',0xc79b4c,.32,.62)};
  function makeActor(options={}){
    const rootActor=new THREE.Group(),rig=new THREE.Group();rootActor.add(rig);
    const scale=options.scale||1,tunicMat=options.tunic||actorMats.blue,skinMat=options.skin||actorMats.skin;
    const part=(geo,material,x,y,z,parent=rig)=>mesh(geo,material,x,y,z,parent);
    const ell=(x,y,z,sx,sy,sz,material,parent=rig)=>sphere(x,y,z,sx,sy,sz,material,parent);
    const bronze=actorMats.bronze, leather=actorMats.leather, linen=actorMats.linen;
    // Anatomical torso: tapered waist, broad chest and visible shoulder line.
    const torsoPts=[new THREE.Vector2(.19,0),new THREE.Vector2(.23,.12),new THREE.Vector2(.29,.38),new THREE.Vector2(.35,.66),new THREE.Vector2(.31,.84),new THREE.Vector2(.22,.94),new THREE.Vector2(.18,1.02)];
    const torso=part(new THREE.LatheGeometry(torsoPts,64),tunicMat,0,.91,0);torso.scale.z=.78;
    ell(0,1.69,0,.32,.12,.205,tunicMat);
    ell(-.16,1.53,-.015,.18,.13,.17,skinMat);ell(.16,1.53,-.015,.18,.13,.17,skinMat);
    // Layered leather-and-bronze cuirass and waist belt.
    const chest=part(new THREE.SphereGeometry(1,48,32),bronze,0,1.47,-.125);chest.scale.set(.29,.29,.105);
    for(const side of [-1,1]){
      const pectoral=ell(side*.145,1.49,-.215,.135,.13,.035,actorMats.gold);
      const shoulder=ell(side*.355,1.56,0,.19,.16,.19,bronze);
      const shoulderRim=part(new THREE.TorusGeometry(.145,.025,12,48),actorMats.gold,side*.36,1.57,-.045);shoulderRim.rotation.y=Math.PI/2;
    }
    part(new THREE.CylinderGeometry(.275,.245,.12,48),leather,0,1.02,0);
    part(new THREE.CylinderGeometry(.29,.29,.055,48),actorMats.gold,0,1.07,0);
    // Layered linen chiton, pleats and embroidered hem.
    for(let side=-1;side<=1;side++){
      const fold=part(new THREE.CapsuleGeometry(.018,.49,10,24),linen,side*.105,.78,-.185);
      fold.scale.set(.72,1,.42);
    }
    const hem=part(new THREE.CylinderGeometry(.258,.258,.045,48),actorMats.red,0,.535,0);hem.scale.z=.79;
    const hemTrim=part(new THREE.TorusGeometry(.255,.012,10,48),actorMats.gold,0,.56,0);hemTrim.scale.z=.79;
    // Cross-body leather baldric and decorated fastening.
    const strap=part(new THREE.BoxGeometry(.075,.83,.055),leather,-.17,1.46,-.205);strap.rotation.z=-.28;
    const strapEdge=part(new THREE.BoxGeometry(.018,.79,.012),actorMats.gold,-.205,1.46,-.238);strapEdge.rotation.z=-.28;
    part(new THREE.BoxGeometry(.13,.11,.035),actorMats.gold,.12,1.08,-.19);
    part(new THREE.BoxGeometry(.065,.05,.012),leather,.12,1.08,-.213);
    // Small bronze and gold plates across the cuirass.
    for(let row=0;row<2;row++)for(let col=-2;col<=2;col++){
      const plate=part(new THREE.BoxGeometry(.085,.065,.025),row?actorMats.bronze:actorMats.gold,col*.105,1.37-row*.095,-.224);
      plate.rotation.z=col*.025;
    }
    for(let i=-2;i<=2;i++){
      const panel=part(new THREE.BoxGeometry(.13,.43,.065),i%2?tunicMat:actorMats.red,i*.125,.75,-.12);
      panel.rotation.z=i*.045;
      part(new THREE.BoxGeometry(.135,.045,.075),actorMats.gold,i*.125,.54,-.125);
    }
    // A real head pivot keeps the face and helmet together during looking and turning.
    const headPivot=new THREE.Group();headPivot.position.set(0,1.99,0);rig.add(headPivot);
    const headDetails=new THREE.Group();headDetails.position.y=-1.99;headPivot.add(headDetails);
    const headPart=(geo,material,x,y,z)=>part(geo,material,x,y,z,headDetails);
    const headEll=(x,y,z,sx,sy,sz,material)=>ell(x,y,z,sx,sy,sz,material,headDetails);
    // Neck, expressive face, ears, brows and hair visible below the helmet.
    headPart(new THREE.CylinderGeometry(.105,.12,.19,36),skinMat,0,1.78,0);
    headEll(0,1.99,-.005,.205,.255,.185,skinMat);
    for(const side of [-1,1]){
      headEll(side*.205,1.99,0,.047,.075,.055,skinMat);
      headEll(side*.078,2.025,-.166,.039,.024,.018,actorMats.dark);
      headEll(side*.078,2.024,-.187,.018,.012,.009,linen);
      const brow=headPart(new THREE.BoxGeometry(.078,.025,.024),actorMats.hair,side*.078,2.066,-.174);brow.rotation.z=side*-.08;
      headEll(side*.078,2.07,-.19,.043,.012,.014,actorMats.hair);
    }
    const nose=headPart(new THREE.ConeGeometry(.043,.12,24),skinMat,0,1.985,-.205);nose.rotation.x=-.18;
    headPart(new THREE.BoxGeometry(.075,.018,.018),actorMats.hair,0,1.91,-.184);
    // Period-appropriate headwear is optional: civilians and the hero are bare-headed;
    // only designated guards wear the bronze Corinthian-style helmet.
    if(options.helmet){
      headPart(new THREE.SphereGeometry(.218,48,32,0,Math.PI*2,0,Math.PI*.53),bronze,0,2.17,0);
      const browBand=headPart(new THREE.TorusGeometry(.208,.028,12,48,Math.PI*1.12),actorMats.gold,0,2.12,-.01);browBand.rotation.z=Math.PI*.94;
      for(const side of [-1,1]){
        const shape=new THREE.Shape();shape.moveTo(0,.1);shape.lineTo(side*.12,-.02);shape.lineTo(side*.105,-.27);shape.lineTo(side*.025,-.20);shape.closePath();
        const guardMesh=headPart(new THREE.ShapeGeometry(shape),bronze,side*.12,2.02,-.01);guardMesh.rotation.y=side*.12;
        headEll(side*.17,1.93,.02,.035,.06,.035,actorMats.gold);
      }
      headPart(new THREE.BoxGeometry(.09,.12,.11),actorMats.gold,0,2.34,.01);
      const plume=headPart(new THREE.SphereGeometry(.12,32,24),actorMats.red,0,2.48,.015);plume.scale.set(.55,1.7,1.8);
      for(let i=-2;i<=2;i++){const feather=headPart(new THREE.CapsuleGeometry(.035,.28,10,24),actorMats.red,i*.045,2.55,.025);feather.rotation.z=i*.09;}
    } 
    if(options.hood){
      // Cloth cowl frames the face while leaving the eyes and nose visible.
      const hoodMat=options.hoodMaterial||actorMats.dark;
      const crown=headPart(new THREE.SphereGeometry(.247,48,32,0,Math.PI*2,0,Math.PI*.66),hoodMat,0,2.12,.075);
      crown.scale.set(1.04,1.02,1.08);
      for(const side of [-1,1]){
        const hoodShape=new THREE.Shape();
        hoodShape.moveTo(0,.12);hoodShape.quadraticCurveTo(side*.12,.08,side*.145,-.06);
        hoodShape.lineTo(side*.12,-.25);hoodShape.quadraticCurveTo(side*.055,-.20,0,-.12);hoodShape.closePath();
        const flap=headPart(new THREE.ShapeGeometry(hoodShape,20),hoodMat,side*.16,2.12,-.015);
        flap.material.side=THREE.DoubleSide;
      }
      const seam=headPart(new THREE.TorusGeometry(.205,.012,10,48,Math.PI),actorMats.gold,0,2.10,-.015);
      seam.rotation.z=Math.PI;
    }
    // Jointed arms with cloth upper sleeves, skin forearms, bronze bracers and hands.
    const arms=[],forearms=[],legs=[],calves=[];
    for(const side of [-1,1]){
      const arm=new THREE.Group();arm.position.set(side*.37,1.55,0);rig.add(arm);
      part(new THREE.CapsuleGeometry(.115,.23,14,32),tunicMat,0,-.16,0,arm);
      ell(0,-.31,0,.105,.105,.105,skinMat,arm);
      const fore=new THREE.Group();fore.position.set(0,-.34,0);arm.add(fore);
      part(new THREE.CapsuleGeometry(.085,.24,14,32),skinMat,0,-.16,-.005,fore);
      part(new THREE.CylinderGeometry(.11,.095,.15,36),bronze,0,-.13,0,fore);
      part(new THREE.TorusGeometry(.10,.018,10,36),actorMats.gold,0,-.205,0,fore);
      ell(0,-.34,-.01,.075,.105,.075,skinMat,fore);
      for(let f=0;f<3;f++)part(new THREE.CapsuleGeometry(.018,.055,10,24),skinMat,(f-1)*.035,-.405,-.035,fore);
      arms.push(arm);forearms.push(fore);
      const leg=new THREE.Group();leg.position.set(side*.15,.98,0);rig.add(leg);
      part(new THREE.CapsuleGeometry(.13,.31,16,32),tunicMat,0,-.19,0,leg);
      ell(0,-.36,0,.12,.12,.12,skinMat,leg);
      const calf=new THREE.Group();calf.position.set(0,-.38,0);leg.add(calf);
      part(new THREE.CapsuleGeometry(.105,.31,16,32),skinMat,0,-.18,0,calf);
      part(new THREE.CylinderGeometry(.135,.12,.19,36),bronze,0,-.23,0,calf);
      part(new THREE.TorusGeometry(.125,.018,10,36),actorMats.gold,0,-.31,0,calf);
      // Sandal foot with crossed leather straps.
      part(new THREE.BoxGeometry(.19,.09,.32),leather,0,-.39,-.075,calf);
      for(let n=0;n<2;n++){const strap=part(new THREE.BoxGeometry(.20,.035,.045),actorMats.gold,0,-.34,-.16+n*.11,calf);strap.rotation.y=.16;}
      legs.push(leg);calves.push(calf);
    }
    // Detailed garment pass: facial features, woven folds, belt and cowl tailoring.
    const eyeWhite=mat('actorEyeWhite',0xe7ddc9), iris=mat('actorIris',0x49352b), stitch=mat('actorStitch',0xd8bd83);
    for(const side of [-1,1]){
      headEll(side*.078,2.025,-.202,.021,.014,.008,eyeWhite);
      headEll(side*.078,2.025,-.211,.009,.01,.006,iris);
      if(!options.helmet){
        const lock=headPart(new THREE.CapsuleGeometry(.045,.19,8,16),actorMats.hair,side*.17,2.12,.035);lock.rotation.z=side*.22;
        for(let n=0;n<3;n++)headEll(side*(.13+n*.035),2.24-n*.055,.055,.052,.05,.05,actorMats.hair);
      }
    }
    for(let n=-3;n<=3;n++){
      const x=n*.066;const fold=part(new THREE.CapsuleGeometry(.012,.48,8,16),n%2?linen:stitch,x,.77,-.205);fold.rotation.z=n*.035;fold.scale.z=.55;
      const sideFold=part(new THREE.CapsuleGeometry(.012,.39,8,16),linen,x*.88,.73,.17);sideFold.rotation.z=-n*.025;sideFold.scale.z=.5;
    }
    const belt=part(new THREE.CylinderGeometry(.292,.292,.09,48),leather,0,1.12,0);belt.scale.z=.82;
    const beltRim=part(new THREE.TorusGeometry(.287,.018,10,48),stitch,0,1.16,0);beltRim.scale.z=.82;
    const pouch=part(new THREE.BoxGeometry(.19,.22,.12),leather,.25,.94,-.17);pouch.rotation.z=-.12;
    part(new THREE.BoxGeometry(.21,.045,.14),actorMats.gold,.25,1.06,-.18);
    if(options.hood){
      for(let side of [-1,1]){const rib=headPart(new THREE.TorusGeometry(.19,.018,8,32,Math.PI*.62),actorMats.leather,side*.015,2.13,.09);rib.rotation.z=side*.12;rib.rotation.y=side*.25;}
      headEll(0,1.68,-.22,.07,.07,.025,actorMats.gold);
      headEll(0,1.68,-.245,.032,.032,.012,actorMats.red);
    }
    // A layered cape with a split hem; pivots and sways during movement.
    const capePivot=new THREE.Group();capePivot.position.set(0,1.66,.12);rig.add(capePivot);
    const capeMat=options.cape||actorMats.red;
    const capeShape=new THREE.Shape();capeShape.moveTo(-.23,0);capeShape.quadraticCurveTo(0,-.08,.23,0);capeShape.lineTo(.36,-.53);capeShape.lineTo(.29,-1.08);capeShape.lineTo(.08,-.99);capeShape.lineTo(-.06,-1.1);capeShape.lineTo(-.29,-1.02);capeShape.lineTo(-.36,-.53);capeShape.closePath();
    const cape=part(new THREE.ShapeGeometry(capeShape,20),capeMat,0,0,0,capePivot);cape.material.side=THREE.DoubleSide;
    const capeEdge=part(new THREE.TorusGeometry(.29,.018,10,48,Math.PI),actorMats.gold,0,-.98,0,capePivot);capeEdge.rotation.z=Math.PI;
    ell(-.22,1.62,-.02,.07,.07,.07,actorMats.gold);ell(.22,1.62,-.02,.07,.07,.07,actorMats.gold);
    rootActor.scale.setScalar(scale);
    return {root:rootActor,rig,arms,forearms,legs,calves,capePivot,headPivot,phase:0,walking:!!options.walking};
  }
  const hero=makeActor({scale:1.24,tunic:actorMats.dark,cape:actorMats.red,helmet:false,hood:false}),player=hero.root;scene.add(player);const body=hero.rig;
  // Hero silhouette pass: tied-back Greek warrior hair, red shoulder mantle,
  // bronze cuirass detailing and carried equipment (not a hooded placeholder).
  const heroHair=actorMats.hair,heroGold=actorMats.gold,heroLeather=actorMats.leather;
  const hairCap=sphere(0,2.19,.035,.205,.105,.19,heroHair,hero.rig);
  const ponyCurve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,2.17,.13),new THREE.Vector3(.015,2.08,.28),
    new THREE.Vector3(.045,1.96,.40),new THREE.Vector3(.02,1.82,.48),
    new THREE.Vector3(.075,1.69,.52)
  ]);
  mesh(new THREE.TubeGeometry(ponyCurve,28,.075,10,false),heroHair,0,0,0,hero.rig);
  const tie=cylinder(.045,1.98,.405,.075,.075,.065,heroGold,16,hero.rig);tie.rotation.z=.2;
  // Red wool mantle lies over the left shoulder and crosses the upper chest.
  const mantleShape=new THREE.Shape();
  mantleShape.moveTo(-.43,1.73);mantleShape.quadraticCurveTo(-.24,1.91,.02,1.76);
  mantleShape.lineTo(.18,1.53);mantleShape.quadraticCurveTo(-.08,1.61,-.31,1.47);
  mantleShape.lineTo(-.43,1.73);
  const mantle=mesh(new THREE.ShapeGeometry(mantleShape,18),actorMats.red,0,0,-.255,hero.rig);mantle.material.side=THREE.DoubleSide;
  const clasp=sphere(-.30,1.72,-.29,.09,.09,.035,heroGold,hero.rig);
  const chestRidge=mesh(new THREE.TorusGeometry(.205,.018,10,40,Math.PI),heroGold,0,1.49,-.242,hero.rig);chestRidge.rotation.z=Math.PI;
  // Layered pteruges and stitched leather skirt panels.
  for(let i=0;i<9;i++){
    const a=(i/9)*Math.PI*2;
    const panel=mesh(new THREE.BoxGeometry(.115,.43,.055),i%2?actorMats.red:heroLeather,Math.sin(a)*.245,.73,Math.cos(a)*.17,hero.rig);
    panel.rotation.y=a;panel.rotation.z=Math.sin(a)*.08;
    const rivet=sphere(Math.sin(a)*.245,.91,Math.cos(a)*.205,.022,.022,.018,heroGold,hero.rig);
  }
  // Bronze forearm guards, a sword at the hip, and a bow/quiver on the back.
  for(const side of [-1,1]){
    const guard=mesh(new THREE.CylinderGeometry(.105,.09,.27,24),actorMats.bronze,side*.39,1.12,-.005,hero.rig);guard.rotation.z=side*.10;
    for(let n=0;n<3;n++){const band=mesh(new THREE.TorusGeometry(.098,.012,8,24),heroGold,side*.39,1.02+n*.09,-.005,hero.rig);band.rotation.x=Math.PI/2;}
  }
  const swordGrip=cylinder(.045,.92,-.28,.045,.045,.32,heroLeather,12,hero.rig);swordGrip.rotation.z=-.3;
  const swordPommel=sphere(.045,1.09,-.28,.065,.065,.055,heroGold,hero.rig);
  const swordGuard=mesh(new THREE.BoxGeometry(.31,.045,.065),heroGold,.045,.80,-.28,hero.rig);swordGuard.rotation.z=-.22;
  const swordBlade=mesh(new THREE.ConeGeometry(.085,.82,4),mat('heroSwordSteel',0xb7c0bd,.28,.72),.045,.37,-.28,hero.rig);swordBlade.rotation.z=Math.PI;
  const quiver=cylinder(.28,1.53,.27,.115,.14,.72,heroLeather,16,hero.rig);quiver.rotation.z=-.22;
  for(let n=0;n<5;n++){const arrow=cylinder(.28+(n-2)*.035,1.94,.27,.012,.012,.53,heroGold,6,hero.rig);arrow.rotation.z=-.22+(n-2)*.025;}
  const bowCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.42,1.95,.30),new THREE.Vector3(-.56,1.62,.34),new THREE.Vector3(-.49,1.28,.36)]);
  mesh(new THREE.TubeGeometry(bowCurve,24,.025,8,false),heroLeather,0,0,0,hero.rig);
  // Start on the rocky shore facing the bay and distant Greek acropolis.
  player.position.set(0,0,72);player.rotation.y=Math.PI;
  // Ancient Greek hero: keep the purpose-built period costume model.
  // Never replace it with the modern casual-walker placeholder.
  const heroModelReady=false;
  function updateHeroAnimation(moving,dt){}
  const citizens=[],citizenLooks=[[actorMats.linen,actorMats.red],[actorMats.red,actorMats.blue],[actorMats.blue,actorMats.linen],[actorMats.leather,actorMats.red],[actorMats.linen,actorMats.blue],[actorMats.red,actorMats.linen],[actorMats.blue,actorMats.red],[actorMats.leather,actorMats.linen],[actorMats.linen,actorMats.leather],[actorMats.red,actorMats.blue]];
  const citizenSpots=[[-8,-42],[9,-30],[-15,-15],[15,-4],[-25,-72],[24,-88],[-7,18],[18,32],[-28,8],[30,-112]];
  citizenSpots.forEach((p,i)=>{const npc=makeActor({scale:.88+(i%3)*.06,tunic:citizenLooks[i][0],cape:citizenLooks[i][1],helmet:i===3||i===7,walking:true});npc.root.position.set(p[0],0,p[1]);scene.add(npc.root);citizens.push({...npc,homeX:p[0],homeZ:p[1],phase:i*1.7,speed:.45+(i%4)*.12});});
  // Visible archivist who gives the opening chapter objective.
  const archivistActor=makeActor({scale:1.02,tunic:actorMats.linen,cape:actorMats.red,helmet:false});
  archivistActor.root.position.set(30,0,18);
  archivistActor.root.rotation.y=Math.PI*.72;
  scene.add(archivistActor.root);
  // Helmeted guard patrols introduce a stealth challenge in the city.
  const guards=[];
  [[-20,-48],[38,-58],[4,54]].forEach((p,i)=>{
    const guard=makeActor({scale:1.02,tunic:actorMats.red,cape:actorMats.dark,helmet:true,walking:true});
    guard.root.position.set(p[0],0,p[1]);scene.add(guard.root);
    guards.push({...guard,homeX:p[0],homeZ:p[1],phase:i*2.1,alert:false});
  });
  // Discoverable viewpoints at the city's major landmarks.
  const viewpoints=[
    {name:'TEMPLE OF ATHENA',x:-48,z:-85,found:false},
    {name:'THE GRAND ARENA',x:56,z:-40,found:false},
    {name:'ALEXANDRIA HARBOUR',x:0,z:110,found:false}
  ];
  viewpoints.forEach((v,i)=>{
    cylinder(v.x,.7,v.z,2.3,2.5,1.4,marble,16);
    v.marker=mesh(new THREE.TorusGeometry(1.2,.09,8,24),gold,v.x,1.55,v.z);
    v.marker.rotation.x=Math.PI/2;
    v.beacon=sphere(v.x,2.0,v.z,.24,.24,.24,mat('viewpointBeacon'+i,0x70d9df,.25,.4));
  });
  let discoveredViewpoints=0;
  function setCharacterMotion(moving,running){hero.walking=moving;hero.speed=running?1.65:1;}
  function animateActor(actor,time,active,speed=1){
    // Faster, clearer alternating gait with a separate run cadence.
    const running=speed>1.35;
    const cadence=active?(running?14.2:10.4):1.35;
    const phase=time*cadence*speed+actor.phase;
    const stride=active?(running?.88:.66):.012;
    const swing=Math.sin(phase)*stride;
    const opposite=Math.sin(phase+Math.PI);
    const lift=active?Math.max(0,Math.sin(phase))*(running?.19:.13):0;
    actor.legs[0].rotation.x=swing;
    actor.legs[1].rotation.x=-swing;
    actor.calves[0].rotation.x=Math.max(0,-swing)*(running?1.22:1.08);
    actor.calves[1].rotation.x=Math.max(0,swing)*(running?1.22:1.08);
    // Arms counter-swing against the legs; elbows stay slightly bent.
    actor.arms[0].rotation.x=-swing*.78-(active?.10:.025);
    actor.arms[1].rotation.x=swing*.78-(active?.10:.025);
    actor.forearms[0].rotation.x=-.22+Math.max(0,swing)*.48;
    actor.forearms[1].rotation.x=-.22+Math.max(0,-swing)*.48;
    actor.arms[0].rotation.z=active?-.09:Math.sin(time*.9+actor.phase)*.012;
    actor.arms[1].rotation.z=active?.09:Math.sin(time*.9+actor.phase+1)*.012;
    // Body reacts to each footfall, with a forward running lean.
    actor.rig.rotation.z=active?Math.sin(phase)*.055:Math.sin(time*.55+actor.phase)*.009;
    actor.rig.rotation.x=active?(running?-.105:-.055)+Math.sin(phase*2)*.035:Math.sin(time*.65+actor.phase)*.009;
    actor.headPivot.rotation.y=Math.sin(time*.62+actor.phase)*.045;
    actor.headPivot.rotation.x=Math.sin(time*.48+actor.phase)*.014+(active?(running?-.07:-.035):0);
    const clothMotion=active?(running?.58:.38):.035;
    actor.capePivot.rotation.x=.10+Math.sin(time*(running?10.5:7.5)+actor.phase)*(.12+clothMotion)+(active?(running?.34:.20):0);
    actor.capePivot.rotation.z=Math.sin(time*(running?9:6.5)+actor.phase)*(.055+clothMotion*.16)+(active?Math.sin(phase)*.10:0);
    actor.capePivot.rotation.y=Math.sin(time*(running?6.8:4.8)+actor.phase)*(.035+clothMotion*.12);
    actor.rig.position.y=active?lift+Math.abs(Math.sin(phase))*(running?.045:.025):Math.sin(time*1.7+actor.phase)*.012;
    actor.rig.position.x=active?Math.sin(phase)*.025:Math.sin(time*.5+actor.phase)*.005;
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
    const nearbyView=viewpoints.find(v=>!v.found&&distance(v.x,v.z)<5);
    if(nearbyView){nearbyView.found=true;discoveredViewpoints++;nearbyView.marker.material=gold;nearbyView.beacon.material=gold;notify('Viewpoint discovered: '+nearbyView.name+' · '+discoveredViewpoints+'/3');updateTracker();return;}
    if(gameState.quest===0&&distance(archivist.x,archivist.z)<5){gameState.quest=1;saveProgress();notify('Archivist: Three ancient seals are hidden across Alexandria. Find them.');updateTracker();return;}
    const seal=relics.find(r=>!r.found&&distance(r.x,r.z)<4);
    if(seal&&gameState.quest===1){seal.found=true;seal.orb.visible=false;seal.ring.visible=false;gameState.relics++;if(gameState.relics===3){gameState.quest=2;notify('Chapter complete! You restored the Chronicle.');}else notify('Seal discovered · '+gameState.relics+' of 3');updateTracker();saveProgress();return;}
    notify('Explore the city to find the next objective.');
  }
  addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e'&&!e.repeat)interact();});
  // Camera follow and movement
  let yaw=Math.PI,pitch=.28,move={};let jumpV=0,vertical=0,clock=new THREE.Clock();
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
  let messageTimer=0,lastRenderAt=0;
  const frameInterval=1000/45;
  function frame(now=performance.now()){
    requestAnimationFrame(frame);
    if(now-lastRenderAt<frameInterval)return;
    lastRenderAt=now;
    const dt=Math.min(clock.getDelta(),.04);
    if(gameState.paused){renderer.render(scene,camera);return;}
    let f=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0),s=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
    const speed=keys.shift?12:keys.c?2.2:6;
    if(f||s){const len=Math.hypot(f,s)||1;f/=len;s/=len;const dx=(-Math.sin(yaw)*f+Math.cos(yaw)*s)*speed*dt,dz=(-Math.cos(yaw)*f-Math.sin(yaw)*s)*speed*dt;const nx=player.position.x+dx,nz=player.position.z+dz;if(!blocked(nx,player.position.z))player.position.x=nx;if(!blocked(player.position.x,nz))player.position.z=nz;player.rotation.y=Math.atan2(-dx,-dz);}
    if(keys[' ']&&vertical<=0)jumpV=7.4;
    jumpV-=18*dt;vertical=Math.max(0,vertical+jumpV*dt);if(vertical===0)jumpV=0;player.position.y=vertical;
    setCharacterMotion(!!(f||s),!!keys.shift);
    const region=document.getElementById('region-note');if(region){const x=player.position.x,z=player.position.z;region.textContent=x>90?'EASTERN DISTRICT':x< -90?'WESTERN DISTRICT':z>85?'ALEXANDRIA HARBOUR':z< -120?'NORTHERN WALL':'ALEXANDRIA · CITY DISTRICT';}
    const t=performance.now()*.001;
    clouds.forEach(c=>{c.group.position.x+=dt*.75;if(c.group.position.x>270)c.group.position.x=-270;c.group.position.y=67+Math.sin(t*.18+c.phase)*1.8;});
    birds.forEach(b=>{b.group.position.x=b.baseX+Math.sin(t*.22+b.phase)*9;b.group.position.y=b.baseY+Math.sin(t*1.6+b.phase)*1.8;b.group.position.z=b.baseZ+Math.cos(t*.2+b.phase)*7;b.group.rotation.z=Math.sin(t*8+b.phase)*.28;});
    const seaPos=sea.geometry.attributes.position;
    for(let i=0;i<seaPos.count;i++){const x=seaBase[i*3],z=seaBase[i*3+1];seaPos.array[i*3+2]=Math.sin(x*.055+t*1.25)*.20+Math.sin(z*.09-t*.85)*.12+Math.sin((x+z)*.025+t*.6)*.14;}
    seaPos.needsUpdate=true;sea.geometry.computeVertexNormals();
    waveRings.forEach((r)=>{const p=(t*.7+r.phase)%1;r.mesh.position.x=Math.sin(t*.3+r.phase)*110+Math.cos(r.phase)*42;r.mesh.position.z=r.base+Math.cos(t*.25+r.phase)*10;r.mesh.scale.setScalar(.55+p*1.9);r.mesh.material.opacity=(1-p)*.15;});
    bayShips.forEach(ship=>{const bob=Math.sin(t*1.25+ship.phase)*.22;ship.hull.position.y=.55+bob;ship.sail.position.y=5.4+bob;ship.hull.position.x=ship.x+Math.sin(t*.18+ship.phase)*1.2;ship.sail.position.x=ship.hull.position.x;});
    if(heroModelReady)updateHeroAnimation(!!(f||s),dt);else animateActor(hero,t,!!(f||s),hero.speed||1);
    if(vertical>.08){hero.legs[0].rotation.x=-.38;hero.legs[1].rotation.x=-.52;hero.calves[0].rotation.x=.48;hero.calves[1].rotation.x=.62;hero.arms[0].rotation.x=-.72;hero.arms[1].rotation.x=-.72;hero.rig.rotation.x=-.09;}
    citizens.forEach(npc=>{const phase=t*npc.speed+npc.phase;npc.root.position.x=npc.homeX+Math.sin(phase*.45)*1.7;npc.root.position.z=npc.homeZ+Math.cos(phase*.45)*1.7;npc.root.rotation.y=Math.atan2(Math.sin(phase*.45),Math.cos(phase*.45));animateActor(npc,t,true,.55);});
    guards.forEach(guard=>{
      const phase=t*.22+guard.phase;
      guard.root.position.x=guard.homeX+Math.sin(phase)*2.8;
      guard.root.position.z=guard.homeZ+Math.cos(phase)*2.8;
      guard.root.rotation.y=Math.atan2(Math.cos(phase),-Math.sin(phase));
      animateActor(guard,t,true,.7);
      const distance=Math.hypot(player.position.x-guard.root.position.x,player.position.z-guard.root.position.z);
      const detected=distance<(keys.c?3.2:8.5);
      if(detected&&!guard.alert){guard.alert=true;notify(keys.c?'A guard is close. Stay low.':'A guard spotted you! Move away or crouch with C.');}
      if(!detected)guard.alert=false;
    });
    relics.forEach((r,i)=>{if(!r.found){r.orb.rotation.y+=dt*.8;r.ring.rotation.z+=dt*.6;r.orb.position.y=1.35+Math.sin(performance.now()*.002+i)*.12;}});
    const cameraTarget=new THREE.Vector3(player.position.x+Math.sin(yaw)*7.7,player.position.y+3.35+pitch*3.15,player.position.z+Math.cos(yaw)*7.7);
    camera.position.lerp(cameraTarget,1-Math.exp(-dt*5.8));
    camera.lookAt(player.position.x,1.43+player.position.y,player.position.z);
    renderer.render(scene,camera);
  }
  camera.position.set(0,7,15);frame();
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(renderScale());});
  const pause=document.createElement('button');pause.textContent='Ⅱ';Object.assign(pause.style,{position:'absolute',right:'14px',top:'104px',width:'42px',height:'42px',borderRadius:'10px',border:'1px solid #e6d0a0',background:'#152b38df',color:'white',fontSize:'18px'});pause.onclick=()=>{gameState.paused=!gameState.paused;pause.textContent=gameState.paused?'▶':'Ⅱ';notify(gameState.paused?'Paused':'Resumed');};root.appendChild(pause);
  const label=document.createElement('div');label.textContent='WASD / ARROWS MOVE  ·  DRAG TO LOOK  ·  SPACE JUMP  ·  SHIFT RUN  ·  C SNEAK';Object.assign(label.style,{position:'absolute',bottom:'12px',right:'14px',padding:'8px 11px',borderRadius:'10px',background:'#101b22b8',color:'#f3e6ca',fontSize:'10px',pointerEvents:'none'});root.appendChild(label);
})();