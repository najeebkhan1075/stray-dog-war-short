// War of the Stray Dog (1925): Demir Kapia border pass, Petrich, ultimatum,
// invasion, defenders, solemn street (deaths never shown), spark/petrol
// analogy, League of Nations ceasefire, withdrawal, calm callback.
// Respectful, no captions, no bodies.
// Bridge look values unchanged (day az75/el48, golden az6/el7).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 128 - 128, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {}; // locked look: day az75/el48, golden az6/el7 from lights.ts
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private border = new THREE.Group(); private town = new THREE.Group();
  private hall = new THREE.Group(); private trench = new THREE.Group();
  private street = new THREE.Group(); private barrels = new THREE.Group();
  private dog = new THREE.Group(); private dogTail = new THREE.Group(); private dogHead = new THREE.Group();
  private dogLegs: THREE.Mesh[] = []; private flagGR = new THREE.Group(); private flagBG = new THREE.Group();
  private clockHands = new THREE.Group(); private docG = new THREE.Group(); private coins = new THREE.Group();
  private candles: THREE.Mesh[] = []; private birds: THREE.Mesh[] = []; private spark = new THREE.Group();
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream=M("cream","#f0d9a8"), white=M("white","#f7f2e4"), stone=M("stone","#b8ab94");
    const wood=lam("woodBeam",()=>({map:beam()})), planks=lam("planksHD",()=>({map:planksHD()}));
    const glass=M("glass","#7fb6c9"), red=M("red","#c0353a"), terra=M("terra","#b85c38");
    const grass=M("grass","#6f9a48"), grassD=M("grassD","#527a38"), sand=M("sand","#d9bd8a");
    const hillM=M("hill","#5d8a4a"), hill2=M("hill2","#7a9a52"), rock=M("rock","#9a8f7d");
    const dark=M("dark","#3a2f28"), blue=M("blue","#2f5f9f"), green=M("green","#2f7a3e");
    const yellow=M("yellow","#e8b93a"), steel=M("steel","#8d949c"), gold=M("gold","#e8b93a");
    const khaki=M("khaki","#8a8552"), dogM=M("dog","#c98d54"), dogD=M("dogD","#8a5a34");

    const flagGR=(x:number,z:number,h=7.6)=>{const F=new THREE.Group();F.position.set(x,0,z);
      F.add(cyl(steel,0.07,0.09,h,0,h/2,0,10));
      // Greece 1822-1978: blue field, white cross (period flag, no stripes canton needed at this size)
      F.add(bx(blue,0.1,h-1.9,-0.04,3.3,h-0.15,0.04));
      F.add(bx(white,0.1,h-1.18,-0.07,3.3,h-0.87,0.07));
      F.add(bx(white,1.42,h-1.9,-0.07,1.83,h-0.15,0.07));
      return F;};
    const flagBG=(x:number,z:number,h=7.6)=>{const F=new THREE.Group();F.position.set(x,0,z);
      F.add(cyl(steel,0.07,0.09,h,0,h/2,0,10));
      // Bulgaria: white / green / red horizontal
      F.add(bx(white,0.1,h-0.73,-0.04,3.3,h-0.15,0.04));
      F.add(bx(green,0.1,h-1.31,-0.04,3.3,h-0.73,0.04));
      F.add(bx(red,0.1,h-1.9,-0.04,3.3,h-1.31,0.04));
      return F;};
    const house=(G:THREE.Group,x:number,z:number,w:number,h:number,col:string,roofCol:string)=>{
      const H=new THREE.Group();H.position.set(x,0,z);
      H.add(bx(M("house"+col,col),-w/2,0,-1.8,w/2,h,1.8));
      const roof=mesh(new THREE.ConeGeometry(w*0.72,1.9,4),lam("roof"+roofCol,()=>({map:roofHD(roofCol,false)})),0,h+0.95,0);
      roof.rotation.y=Math.PI/4;roof.scale.set(1.15,1,0.62);H.add(roof);
      for(const wx of [-w/4,w/4]){H.add(bx(white,wx-0.55,1.7,1.8,wx+0.55,3.0,1.92));H.add(bx(glass,wx-0.42,1.84,1.92,wx+0.42,2.86,2.0));}
      H.add(bx(wood,-0.55,0,1.8,0.55,2.2,1.98));
      G.add(H);};

    // ---------- border pass: hills, path, border stones, watch posts, flags ----------
    {
      const G=this.border;
      G.add(bx(grass,-45,-0.08,-18,45,0,24));
      G.add(bx(sand,-16,0,0.6,16,0.04,3.4)); // frontier path
      for(let i=0;i<8;i++){const h=sph(i%2?hillM:hill2,10,-44+i*12.5,0,-30-(i%3)*7,1.5,0.55,0.9);h.castShadow=false;G.add(h);}
      for(let i=0;i<6;i++){const h=sph(hill2,7,-30+i*12,0,-17-(i%2)*4,1.4,0.42,0.8);h.castShadow=false;G.add(h);}
      // border stones down the middle (the line on the map, made real)
      for(let i=0;i<7;i++){const z=4.6-i*2.2;G.add(bx(white,-0.24,0,z-0.24,0.24,0.82,z+0.24));G.add(bx(red,-0.26,0.6,z-0.26,0.26,0.85,z+0.26));}
      // watch posts either side
      for(const sx of [-1,1]){const P=new THREE.Group();P.position.set(sx*7.4,0,-4.6);
        for(const lx of [-0.9,0.9])for(const lz of [-0.9,0.9])P.add(bx(wood,lx-0.11,0,lz-0.11,lx+0.11,3.6,lz+0.11));
        P.add(bx(wood,-1.5,3.6,-1.5,1.5,3.85,1.5));
        P.add(bx(sx<0?khaki:green,-1.5,3.85,1.2,1.5,4.75,1.5));
        const rf=mesh(new THREE.ConeGeometry(2.3,1.4,4),terra,0,5.5,0);rf.rotation.y=Math.PI/4;P.add(rf);
        G.add(P);}
      this.flagGR=flagGR(-6.6,-3.4,6.6); G.add(this.flagGR);
      this.flagBG=flagBG(3.4,-3.4,6.6); G.add(this.flagBG);
      for(let i=0;i<12;i++) G.add(sph(rock,0.5+(i%3)*0.22,-13+i*2.4,0.18,-6.5-(i%4)*1.7,1.2,0.65,1));
      const b=new Batch();
      for(const [x,z,h] of [[-12,-7,7],[12,-7,8],[-15,-12,9],[15,-12,7],[-10,5,6],[10.5,6,6.5]] as const) prop(b,kit,"tree_cone",x,0,z,h);
      for(let i=0;i<10;i++) prop(b,kit,i%3?"flower_yellowA":"flower_redA",-11+i*2.4,0,5.8+(i%2),0.55);
      for(let i=0;i<8;i++) prop(b,kit,"plant_bush",-13+i*3.7,0,-5.4,1.1);
      b.build(G,false);
      R.add(G);
    }
    // ---------- Petrich town ----------
    {
      const G=this.town;
      G.add(bx(grass,-45,-0.08,-18,45,0,24));
      G.add(bx(sand,-16,0,0.4,16,0.04,4.2));
      for(let i=0;i<7;i++){const h=sph(hillM,10,-42+i*14,0,-32-(i%2)*6,1.5,0.5,0.9);h.castShadow=false;G.add(h);}
      house(G,-9.5,-7.5,6.4,4.6,"#f0d9a8","#a34a3a"); house(G,-3.2,-9,7,5.4,"#e8cfa4","#8c4a34");
      house(G,3.4,-9,7,5.0,"#f4e3bc","#a34a3a"); house(G,9.8,-7.5,6.4,4.4,"#e2c498","#7a4a3a");
      house(G,-13,-4,5.4,4.0,"#ecd6ac","#8c4a34"); house(G,13.2,-4,5.4,4.0,"#f0d9a8","#a34a3a");
      // church tower
      const C=new THREE.Group();C.position.set(0,0,-13);
      C.add(bx(cream,-1.4,0,-1.4,1.4,8.5,1.4));
      const sp=mesh(new THREE.ConeGeometry(2.0,3.2,4),blue,0,10.1,0);sp.rotation.y=Math.PI/4;C.add(sp);
      C.add(bx(white,-0.5,5.6,1.4,0.5,7.2,1.55));C.add(bx(glass,-0.36,5.75,1.55,0.36,7.05,1.62));
      G.add(C);
      const b=new Batch();
      for(const [x,z,h] of [[-11,-3,6.5],[11,-3,7],[-7,5.5,5.5],[8,6,6]] as const) prop(b,kit,"tree_oak",x,0,z,h);
      b.build(G,false);
      R.add(G);
    }
    // ---------- hall: long table, flags, document, clock, coins ----------
    {
      const G=this.hall;
      G.add(bx(planks,-18,-0.08,-10,18,0,18));
      G.add(bx(M("hallWall","#f2e2c4"),-18,0,-9.2,18,10,-8.7));
      for(const sx of [-1,1]){G.add(bx(white,sx*6.5-1.7,3.0,-8.65,sx*6.5+1.7,7.2,-8.5));G.add(bx(glass,sx*6.5-1.45,3.25,-8.5,sx*6.5+1.45,6.95,-8.4));}
      G.add(bx(wood,-5.6,0.95,1.0,5.6,1.14,3.05)); // table in front of cast
      for(const sx of [-1,1]) G.add(bx(dark,sx*5.1-0.16,0,1.3,sx*5.1+0.16,0.95,2.75));
      const f1=flagGR(-6.4,-6.4,7.4);G.add(f1); const f2=flagBG(3.4,-6.4,7.4);G.add(f2);
      // document on table (blank, no captions)
      const D=this.docG;D.position.set(0,1.16,2.05);D.rotation.x=-0.32;
      D.add(bx(white,-0.95,-0.03,-1.25,0.95,0.03,1.25));
      for(let i=0;i<5;i++)D.add(bx(steel,-0.7,0.035,-0.85+i*0.4,0.55-(i%2)*0.3,0.06,-0.68+i*0.4));
      D.add(cyl(red,0.24,0.24,0.07,0.55,0.06,0.85,16));
      G.add(D);
      // wall clock (48 hours)
      const clock=new THREE.Group();clock.position.set(0,7.4,-8.45);
      const face=cyl(white,1.15,1.15,0.16,0,0,0,28);face.rotation.x=Math.PI/2;clock.add(face);
      clock.add(mesh(new THREE.TorusGeometry(1.15,0.11,8,32),dark,0,0,0.1));
      this.clockHands.position.set(0,0,0.16);
      this.clockHands.add(bx(dark,-0.06,0,-0.03,0.06,0.85,0.03));
      const mh=bx(red,-0.04,0,-0.03,0.04,1.0,0.03);mh.rotation.z=2.4;this.clockHands.add(mh);
      clock.add(this.clockHands);G.add(clock);
      // coin stacks (compensation)
      const CN=this.coins;
      for(const cx of [-3.4,3.4])for(let i=0;i<6;i++)CN.add(cyl(gold,0.42,0.42,0.13,cx,1.22+i*0.14,2.15,18));
      G.add(CN);
      R.add(G);
    }
    // ---------- trench / sandbags before Petrich ----------
    {
      const G=this.trench;
      G.add(bx(grass,-45,-0.08,-18,45,0,24));
      G.add(bx(sand,-16,0,0.4,16,0.04,4.4));
      for(let i=0;i<7;i++){const h=sph(hill2,10,-42+i*14,0,-30-(i%2)*6,1.5,0.52,0.9);h.castShadow=false;G.add(h);}
      house(G,-8,-10,6.4,4.6,"#f0d9a8","#a34a3a");house(G,0,-11.5,7,5.2,"#e8cfa4","#8c4a34");house(G,8,-10,6.4,4.4,"#f4e3bc","#a34a3a");
      for(let r=0;r<2;r++)for(let i=0;i<11;i++){
        const bag=sph(khaki,0.62,-6.5+i*1.3+(r%2)*0.6,0.34+r*0.52,3.9-r*0.15,1.15,0.62,0.8);G.add(bag);}
      for(let i=0;i<8;i++)G.add(bx(wood,-7+i*2,0,-2.6,-6.82+i*2,1.7,-2.42));
      G.add(bx(wood,-7.2,1.25,-2.58,7.2,1.42,-2.4));
      const b=new Batch();
      for(const [x,z,h] of [[-12,-5,7],[12,-5,8]] as const) prop(b,kit,"tree_cone",x,0,z,h);
      b.build(G,false);
      R.add(G);
    }
    // ---------- solemn street: empty chairs, candles ----------
    {
      const G=this.street;
      G.add(bx(sand,-45,-0.08,-18,45,0,24));
      house(G,-9.5,-7.5,6.4,4.6,"#e8d8b8","#8c4a34");house(G,-3.2,-9,7,5.2,"#dfcda8","#7a4a3a");
      house(G,3.4,-9,7,4.8,"#e8d8b8","#8c4a34");house(G,9.8,-7.5,6.4,4.4,"#dcc49c","#7a4a3a");
      for(let i=0;i<5;i++){const x=-4.4+i*2.2; // empty chairs in a row
        G.add(bx(wood,x-0.36,0.44,3.3,x+0.36,0.54,3.95));
        G.add(bx(wood,x-0.36,0.54,3.84,x+0.36,1.18,3.95));
        for(const lx of [-0.28,0.28])G.add(bx(dark,x+lx-0.05,0,3.4,x+lx+0.05,0.44,3.85));}
      for(let i=0;i<7;i++){const x=-4.8+i*1.6; // candles
        G.add(cyl(white,0.16,0.18,0.72,x,0.36,2.7,10));
        const fl=sph(yellow,0.16,x,0.92,2.7,0.8,1.5,0.8);fl.castShadow=false;this.candles.push(fl);G.add(fl);}
      R.add(G);
    }
    // ---------- petrol barrels + spark (analogy) ----------
    {
      const G=this.barrels;
      G.add(bx(planks,-18,-0.08,-10,18,0,18));
      G.add(bx(M("hallWall","#f2e2c4"),-18,0,-9.2,18,10,-8.7));
      for(const [x,z,col] of [[-3.4,-1.6,red],[-1.7,-2.2,blue],[0,-1.5,green],[1.7,-2.2,red],[3.4,-1.6,blue]] as const){
        G.add(cyl(col,0.78,0.78,2.1,x,1.05,z,18));
        G.add(cyl(steel,0.82,0.82,0.16,x,1.55,z,18));G.add(cyl(steel,0.82,0.82,0.16,x,0.55,z,18));
        G.add(cyl(dark,0.2,0.2,0.22,x,2.2,z,12));}
      const SP=this.spark;SP.position.set(0,3.6,-1.4);
      SP.add(sph(yellow,0.34,0,0,0,1,1,1));
      for(let i=0;i<8;i++){const a=i/8*Math.PI*2;const ray=bx(yellow,-0.06,0.35,-0.06,0.06,0.95,0.06);ray.rotation.z=a;SP.add(ray);}
      G.add(SP);
      R.add(G);
    }
    // ---------- the dog (3D, animated per shot) ----------
    {
      const D=this.dog;
      const body=sph(dogM,0.62,0,0.78,0,1.45,0.82,0.78);D.add(body);
      D.add(sph(white,0.4,0.55,0.62,0,1.1,0.7,0.7)); // chest patch
      const H=this.dogHead;H.position.set(0.95,1.12,0);
      H.add(sph(dogM,0.42,0,0,0,1,0.95,0.9));
      H.add(sph(dogD,0.24,0.38,-0.1,0,1.25,0.75,0.8)); // muzzle
      H.add(sph(dark,0.1,0.62,-0.04,0)); // nose
      for(const sz of [-1,1]){H.add(sph(dark,0.075,0.3,0.14,sz*0.24)); // eyes
        const ear=sph(dogD,0.24,-0.12,0.32,sz*0.3,0.7,1.25,0.45);ear.rotation.x=sz*0.35;H.add(ear);}
      const tongue=bx(M("tongue","#e87a8a"),0.42,-0.34,-0.09,0.72,-0.22,0.09);H.add(tongue);
      D.add(H);
      const T=this.dogTail;T.position.set(-0.88,0.98,0);
      const tail=cyl(dogD,0.09,0.13,0.85,-0.3,0.28,0,10);tail.rotation.z=0.9;T.add(tail);
      D.add(T);
      for(const [lx,lz] of [[0.58,0.3],[0.58,-0.3],[-0.58,0.3],[-0.58,-0.3]] as const){
        const leg=cyl(dogM,0.11,0.09,0.78,lx,0.39,lz,10);this.dogLegs.push(leg);D.add(leg);
        D.add(sph(white,0.13,lx+0.05,0.07,lz,1.3,0.6,1));}
      const collar=mesh(new THREE.TorusGeometry(0.36,0.07,8,20),red,0.72,1.02,0);collar.rotation.y=Math.PI/2;D.add(collar);
      R.add(D);
    }
    for(let i=0;i<5;i++){
      const bd=mesh(new THREE.ConeGeometry(0.22,0.85,6),dark,0,0,0);
      bd.castShadow=false;this.birds.push(bd);R.add(bd);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = ![5,6,7,11,12].includes(id);
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    this.border.visible = [1,2,3,4,13,14].includes(id);
    this.town.visible = id===8;
    this.hall.visible = [5,6,7,12].includes(id);
    this.trench.visible = id===9;
    this.street.visible = id===10;
    this.barrels.visible = id===11;
    this.coins.visible = id===12; // compensation discussed at League table; also fine in 13 via border
    this.docG.visible = [5,6,12].includes(id);
    this.flagGR.rotation.y = Math.sin(t*1.6)*0.06;
    this.flagBG.rotation.y = Math.sin(t*1.6+1)*0.06;
    this.clockHands.rotation.z = id===6 ? -(tau-22.394)*1.5 : id===7 ? -(tau-26.459)*0.9 : 0;
    this.spark.rotation.z = t*2.2;
    const sparkS = id===11 ? 0.75+0.45*smooth((tau-44.104)/1.4) : 1;
    this.spark.scale.setScalar(sparkS);
    this.candles.forEach((c,i)=>{const f=0.85+0.3*Math.sin(t*9+i*2.1);c.scale.set(0.8*f,1.5*(2-f)*0.72,0.8*f);});
    this.birds.forEach((bd,i)=>{
      bd.visible=id===13||id===14;
      if(!bd.visible) return;
      const cyc=((t*0.07)+i/5)%1;
      bd.position.set(-14+cyc*28, 7.6+Math.sin(t*2+i*2)*0.35+(i%3)*0.6, -13-i*1.4);
      bd.rotation.set(0,0,-Math.PI/2+Math.sin(t*7+i)*0.25);
    });
    // ---- dog animation ----
    {
      const D=this.dog; let show=true, x=0, z=2.6, yaw=-Math.PI/2, run=0, sit=0;
      if(id===1){const u=smooth((tau-1.2)/2.2);x=-3.4+u*6.8;z=2.7;yaw=0;run=u>0&&u<1?1:0;}
      else if(id===2){x=-0.4;z=3.1;yaw=-Math.PI/2;sit=1;}
      else if(id===3){const u=smooth((tau-9.8)/4.4);x=-5.2+u*9.6;z=2.9;yaw=0;run=1;}
      else if(id===4){x=4.6;z=3.0;yaw=Math.PI;sit=1;}
      else if(id===11){x=0;z=2.9;yaw=-Math.PI/2;sit=1;}
      else if(id===14){x=1.1;z=3.9;yaw=-Math.PI/2;sit=1;}
      else show=false;
      D.visible=show;
      if(show){
        const bob=run?Math.abs(Math.sin(t*11))*0.14:Math.sin(t*2.2)*0.02;
        D.scale.setScalar(0.74);D.position.set(x*0.85,bob,z);
        D.rotation.set(0,yaw,0);
        this.dogTail.rotation.y=Math.sin(t*(run?14:7))*0.55;
        this.dogHead.rotation.z=Math.sin(t*3)*0.06;
        this.dogLegs.forEach((leg,i)=>{leg.rotation.z=run?Math.sin(t*11+(i%2?Math.PI:0)+(i>1?0.5:0))*0.65:0;});
      }
    }

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
