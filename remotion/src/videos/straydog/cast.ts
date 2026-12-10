// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so townsfolk in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, INK, bodyFront, bodySide, swingKid, soldier, townsfolk, OFFICER, KID, PARENT, fxNote, fxBurst, fxPuff, fxStars, fxCreak, fxRing, fxBlob, fxShadow, fxContact, fxPlank, fxDrum, fxSplash,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, POND_AT, SHOTS, smooth, clamp01, EXPLODE,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const SOLDIER = [0, 1, 2, 3].map((v) => soldier(v));
const BARE = [0, 1, 2, 3].map((v) => soldier(v, { hat: null }));
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = { 7: [28.609], 10: [41.367] };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };


// War of the Stray Dog cast: Greek soldiers (olive-khaki, blue-white flag side),
// Bulgarian sentries/defenders (grey-green), officers, diplomats, Petrich
// civilians, League delegates. Deaths are never shown: shot 10 is an empty
// street with civilians bowing heads; the fallen soldier is not drawn.
const SKINS2=["#ffe2c2","#f5c9a0","#ecd0b6","#c99067"];
const GREEK=(v=0,extra:object={}):Outfit=>({jacket:"#6a6a3f",pants:"#57573a",boots:"#3a2a20",hat:"cap",cap:"#4f5a35",belt:"#e8e0c8",buttons:"#d9dde0",rifle:true,skin:SKINS2[v%4],...(v%4===1?{moustache:"#4a3426"}:{}),...extra});
const BULG=(v=0,extra:object={}):Outfit=>({jacket:"#4c5a4a",pants:"#3f4a42",boots:"#2e241c",hat:"cap",cap:"#37473a",belt:"#c9b896",buttons:"#c9cdd0",rifle:true,skin:SKINS2[(v+1)%4],...(v%4===3?{moustache:"#2a201a"}:{}),...extra});
const OFFICER_G=(v=0):Outfit=>GREEK(v,{rifle:false,sword:true,buttons:"#e8c45a",moustache:"#3a2a1c",build:"stout"});
const OFFICER_B=(v=0):Outfit=>BULG(v,{rifle:false,sword:true,buttons:"#e8c45a",moustache:"#2a201a",build:"stout"});
const DIPLOMAT=(v=0):Outfit=>({jacket:["#2e3448","#3a2f3f","#24343a","#46342a"][v%4],pants:"#2b2b33",boots:"#241a14",hat:v%2?"tophat":"hair",hair:"#3a2c20",buttons:"#e8c45a",skin:SKINS2[v%4],...(v%3===0?{moustache:"#4a3426"}:{})});
const CIVILIAN=(v=0):Outfit=>({jacket:["#8c5a3a","#5d7a3a","#7a3b4a","#3f6fb5"][v%4],pants:"#4a3b30",boots:"#3a2a20",hat:v%2?"bonnet":"hair",hair:"#2a1e16",dress:v%2?["#a34a5a","#d9a441"][v%4>>1]:undefined,skin:SKINS2[v%4]});
const put=(t:number,cam:CamInfo,out:Stage,i:number,o:Outfit,okey:string,xIn:number,y:number,z:number,expr:any,mode:any="stand",scaleIn=1.05,wave?:number,roll=0,phaseOff=0)=>{ const scale=scaleIn*1.08; const x=xIn*0.82;
  out.places.push({...person(cam,{i,o,okey},x,y,z,{side:false,mirror:false},
    {mode,expr,blink:lidAt(t,i),look:0,phase:((t*1.15+phaseOff)%1+1)%1,...(wave!==undefined?{wave}:{})},{},scale),roll});
  if(y<0.15&&mode!=="sit") blob(out,x,y,z,scale);
};
const row=(t:number,cam:CamInfo,out:Stage,list:[number,number,number][],mk:(v:number)=>Outfit,key:string,expr:any,scale=1.0,mode:any="stand")=>{
  list.forEach(([x,y,z],i)=>put(t,cam,out,100+i*3+key.length,mk(i),`${key}${i%4}`,x,y,z,Array.isArray(expr)?expr[i%expr.length]:expr,mode,scale,undefined,0,i*0.13));
};
export const stage=(id:number,t:number,cam:CamInfo,_x:number):Stage=>{
  const out:Stage={places:[],fx:[]};const s=SHOTS[id-1],tau=s.tau(t);LNAME=s.light;findSun(cam,SUN);
  if(id===1){ // hook: dog crosses border stone (3D dog in world), armies either side
    row(t,cam,out,[[-4.8,0,1.8],[-3.2,0,2.4],[-1.8,0,1.6]],(v)=>GREEK(v),"greek","shock",1.1);
    row(t,cam,out,[[2.0,0,1.6],[3.6,0,2.4],[5.2,0,1.8]],(v)=>BULG(v),"bulg","shock",1.1);
    put(t,cam,out,301,OFFICER_G(0),"offg",-4.4,0,-0.6,"stern","stand",1.12,Math.sin(t*5)*0.4+0.5);
    put(t,cam,out,302,OFFICER_B(1),"offb",4.6,0,-0.6,"stern","stand",1.12);
  } else if(id===2){ // setting: tense frontier near Petrich, flags, patrols
    row(t,cam,out,[[-5,0,1.6],[-3.4,0,2.3],[-1.9,0,1.5]],(v)=>GREEK(v),"greek",["stern","neutral","nervous"],1.08,"march");
    row(t,cam,out,[[2.1,0,1.5],[3.7,0,2.3],[5.3,0,1.6]],(v)=>BULG(v),"bulg",["nervous","stern","neutral"],1.08,"march");
    row(t,cam,out,[[-0.7,0,-1.8],[0.9,0,-2.0]],(v)=>CIVILIAN(v),"civ","nervous",1.0);
  } else if(id===3){ // chase across Demir Kapia pass (dog + soldier run in world/cast)
    const u=smooth((tau-9.417)/5.0);
    put(t,cam,out,401,GREEK(0),"greek0",-4.6+u*6.4,0,2.3,"shock","march",1.18,undefined,0,0);
    row(t,cam,out,[[3.4,0,0.8],[5.0,0,1.4]],(v)=>BULG(v),"bulg","shock",1.1);
    row(t,cam,out,[[-5.6,0,-0.8],[-4.0,0,-1.4]],(v)=>GREEK(v+1),"greek","nervous",1.02);
  } else if(id===4){ // sentries fired (distant, no body shown); Greek claim at outpost
    const claim=tau>16.562;
    row(t,cam,out,[[2.6,0,1.8],[4.2,0,2.4],[5.6,0,1.6]],(v)=>BULG(v),"bulg",claim?"nervous":"shock",1.12);
    put(t,cam,out,301,OFFICER_G(0),"offg",-2.8,0,2.2,"stern","stand",1.16,Math.sin(t*6)*0.45+0.5);
    row(t,cam,out,[[-5.0,0,1.4],[-1.2,0,1.6]],(v)=>GREEK(v+2),"greek",["shock","nervous"],1.08);
    if(!claim){const u=(t*0.8)%1; out.fx.push({key:`burst${q(u,24)}`,cw:420,ch:420,draw:(p)=>fxBurst(p,q(u,24)),x:4.2,y:3.4,z:2.2,w:1.7,h:1.7});}
  } else if(id===5){ // misunderstanding: joint inquiry offered at table
    put(t,cam,out,501,DIPLOMAT(0),"dip0",-2.2,0,1.8,"neutral","stand",1.14,Math.sin(t*4)*0.4+0.5);
    put(t,cam,out,502,DIPLOMAT(1),"dip1",2.2,0,1.8,"nervous","stand",1.14);
    put(t,cam,out,302,OFFICER_B(1),"offb",4.4,0,1.2,"neutral","stand",1.1);
    put(t,cam,out,301,OFFICER_G(0),"offg",-4.4,0,1.2,"stern","stand",1.1);
  } else if(id===6){ // ultimatum: document, clock, 48 hours
    put(t,cam,out,301,OFFICER_G(0),"offg",-1.8,0,2.0,"stern","stand",1.18,Math.sin(t*5)*0.5+0.5);
    put(t,cam,out,501,DIPLOMAT(2),"dip2",1.8,0,2.0,"nervous","stand",1.14);
    row(t,cam,out,[[-4.6,0,1.2],[4.6,0,1.2]],(v)=>v?BULG(v):GREEK(v),"mix","stern",1.05);
  } else if(id===7){ // luckily diplomats / unluckily distrust, troops move
    const unlucky=tau>28.609;
    put(t,cam,out,501,DIPLOMAT(0),"dip0",-2.4,0,2.2,unlucky?"nervous":"relief","stand",1.14,unlucky?undefined:Math.sin(t*4)*0.4+0.5);
    put(t,cam,out,502,DIPLOMAT(1),"dip1",2.4,0,2.2,unlucky?"shock":"neutral","stand",1.14);
    const walk=smooth((tau-28.609)/2.6);
    row(t,cam,out,[[-5.4+walk*1.6,0,0.6],[-3.8+walk*1.6,0,-0.4]],(v)=>GREEK(v),"greek",unlucky?"stern":"neutral",1.05,"march");
    row(t,cam,out,[[5.4-walk*1.6,0,0.6],[3.8-walk*1.6,0,-0.4]],(v)=>BULG(v),"bulg",unlucky?"stern":"neutral",1.05,"march");
  } else if(id===8){ // Greek troops cross into Bulgaria, advance on Petrich
    const u=smooth((tau-31.553)/3.4);
    for(let r=0;r<2;r++) for(let c=0;c<4;c++)
      put(t,cam,out,100+r*4+c,GREEK(c+r),`greek${(c+r)%4}`,-5.4+c*2.2+u*3.2,0,2.6-r*2.0,"stern","march",1.08,undefined,0,c*0.12+r*0.3);
    put(t,cam,out,301,OFFICER_G(0),"offg",5.4,0,2.4,"stern","march",1.14);
  } else if(id===9){ // defenders dug in, reinforcements to hills
    row(t,cam,out,[[-4.8,0,2.2],[-2.4,0,2.7],[0,0,2.9],[2.4,0,2.7],[4.8,0,2.2]],(v)=>BULG(v),"bulg",["stern","nervous","stern","nervous","stern"],1.1);
    row(t,cam,out,[[-3.6,0,-1.6],[0,0,-2.0],[3.6,0,-1.6]],(v)=>CIVILIAN(v),"civ","nervous",1.0,"march");
    put(t,cam,out,302,OFFICER_B(1),"offb",0,0,0.6,"stern","stand",1.14,Math.sin(t*5)*0.4+0.5);
  } else if(id===10){ // brief but not harmless: solemn empty street, bowed heads, candles in world
    row(t,cam,out,[[-3.4,0,2.2],[-1.1,0,2.6],[1.2,0,2.6],[3.5,0,2.2]],(v)=>CIVILIAN(v),"civ",["pained","dazed","pained","dazed"],1.12);
    put(t,cam,out,502,DIPLOMAT(1),"dip1",0,0,-0.8,"dazed","stand",1.1);
  } else if(id===11){ // spark in petrol room analogy: officers + barrels in world
    put(t,cam,out,301,OFFICER_G(0),"offg",-3.2,0,2.0,"nervous","stand",1.14);
    put(t,cam,out,302,OFFICER_B(1),"offb",3.2,0,2.0,"nervous","stand",1.14);
    row(t,cam,out,[[-5.2,0,1.2],[5.2,0,1.2]],(v)=>v?BULG(v):GREEK(v),"mix","shock",1.05);
    const u=(t*0.6)%1; out.fx.push({key:`burst${q(u,24)}`,cw:420,ch:420,draw:(p)=>fxBurst(p,q(u,24),"#ffd27a"),x:0,y:3.8,z:1.6,w:2.0,h:2.0});
  } else if(id===12){ // League of Nations ceasefire, hours before larger attack
    for(let i=0;i<5;i++) put(t,cam,out,600+i,DIPLOMAT(i),`dip${i%4}`,-4.8+i*2.4,0,1.9,i===2?"stern":"neutral","stand",1.1,i===2?Math.sin(t*5)*0.5+0.5:undefined);
    row(t,cam,out,[[-3.6,0,-1.4],[3.6,0,-1.4]],(v)=>v?BULG(v):GREEK(v),"mix","nervous",1.02);
  } else if(id===13){ // withdraw + pay, both accepted; troops march home golden
    const u=smooth((tau-55.549)/4.2);
    for(let c=0;c<4;c++) put(t,cam,out,100+c,GREEK(c),`greek${c%4}`,3.8-c*2.2-u*3.4,0,2.5,"relief","march",1.08,undefined,0,c*0.12);
    put(t,cam,out,501,DIPLOMAT(0),"dip0",-2.0,0,0.8,"relief","stand",1.12,Math.sin(t*4)*0.4+0.5);
    put(t,cam,out,502,DIPLOMAT(1),"dip1",2.0,0,0.8,"relief","stand",1.12);
    row(t,cam,out,[[4.8,0,1.4]],(v)=>BULG(v),"bulg","neutral",1.05);
  } else if(id===14){ // callback golden: dog at border stone, handshake, calm
    put(t,cam,out,301,OFFICER_G(0),"offg",-2.6,0,2.0,"relief","stand",1.14,Math.sin(t*4)*0.35+0.5);
    put(t,cam,out,302,OFFICER_B(1),"offb",2.6,0,2.0,"relief","stand",1.14);
    row(t,cam,out,[[-5.0,0,1.4],[5.0,0,1.4]],(v)=>CIVILIAN(v+1),"civ","smile",1.05);
    const u=(t*0.4)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:0,y:2.2+u*1.4,z:2.6,w:1.4+u,h:1.4+u,soft:true});
  }
  return out;
};
export const splashFx=(_tau:number,_out:Stage)=>{};
export const sparkFx=(_tau:number,_out:Stage,_bx:number)=>{};
export { FPS };
