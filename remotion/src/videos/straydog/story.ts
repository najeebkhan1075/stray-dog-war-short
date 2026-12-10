// War of the Stray Dog (1925). Timed to words.json (211 words, 63.750 s).
export const FPS = 30; export const TOTAL = 1913; export const D0 = 0.0;
export const PARK: V3 = [150, D0, -150]; export const POND_AT: V3 = [150, D0, -150];
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const EXPLODE = 28.609; export const HIT = 15.499; export const FLAK = 44.104; export const PATCH = 26.459; export const KETTLE = 61.871;
export type Light = "day" | "golden"; export type Crowd = "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 119, light: "day", crowd: "none", tau: (t) => t },
  { id: 2, a: 119, b: 283, light: "day", crowd: "none", tau: (t) => t },
  { id: 3, a: 283, b: 438, light: "day", crowd: "none", tau: (t) => t },
  { id: 4, a: 438, b: 574, light: "day", crowd: "none", tau: (t) => t },
  { id: 5, a: 574, b: 672, light: "day", crowd: "none", tau: (t) => t },
  { id: 6, a: 672, b: 794, light: "day", crowd: "none", tau: (t) => t },
  { id: 7, a: 794, b: 947, light: "day", crowd: "none", tau: (t) => t },
  { id: 8, a: 947, b: 1058, light: "day", crowd: "none", tau: (t) => t },
  { id: 9, a: 1058, b: 1172, light: "day", crowd: "none", tau: (t) => t },
  { id: 10, a: 1172, b: 1323, light: "day", crowd: "none", tau: (t) => t },
  { id: 11, a: 1323, b: 1458, light: "day", crowd: "none", tau: (t) => t },
  { id: 12, a: 1458, b: 1666, light: "day", crowd: "none", tau: (t) => t },
  { id: 13, a: 1666, b: 1805, light: "golden", crowd: "none", tau: (t) => t },
  { id: 14, a: 1805, b: 1913, light: "golden", crowd: "none", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 3: 8, 5: 8, 7: 8, 9: 8, 11: 8, 13: 8, 14: 8 };
export const FLASH_AT = 119;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k * 1.5, look[1] + (pos[1] - look[1]) * k * 1.35, look[2] + (pos[2] - look[2]) * k * 1.5], look, ...rest });
const S1a=(f:number)=>dolly([4.2, 3.4, 10.5],[0, 1.9, 0],pushK(f,0,0.0017),{fov:45,roll:0});
const S1b=(f:number)=>dolly([-3.6, 3.15, 9.7],[0, 1.8, 0],pushK(f,59,0.0017),{fov:43,roll:0.035});
const S2a=(f:number)=>dolly([-5.5, 4.2, 12],[0, 2.0, 0],pushK(f,119,0.0017),{fov:45,roll:0});
const S2b=(f:number)=>dolly([4.7, 3.95, 11.2],[0, 1.9, 0],pushK(f,201,0.0017),{fov:43,roll:-0.035});
const S3a=(f:number)=>dolly([3.8, 3.8, 11],[0, 1.8, 0],pushK(f,283,0.0017),{fov:45,roll:0});
const S3b=(f:number)=>dolly([-3.2, 3.55, 10.2],[0, 1.7, 0],pushK(f,360,0.0017),{fov:43,roll:0.035});
const S4a=(f:number)=>dolly([-3.2, 3.2, 9.5],[0, 1.7, 0],pushK(f,438,0.0017),{fov:45,roll:0});
const S4b=(f:number)=>dolly([2.7, 2.95, 8.7],[0, 1.6, 0],pushK(f,506,0.0017),{fov:43,roll:-0.035});
const S5a=(f:number)=>dolly([2.6, 3.8, 11],[0, 1.9, 0],pushK(f,574,0.0017),{fov:45,roll:0});
const S5b=(f:number)=>dolly([-4.1, 3.55, 10.2],[0, 1.8, 0],pushK(f,623,0.0017),{fov:43,roll:0.035});
const S6a=(f:number)=>dolly([-5.2, 4.0, 12],[0, 1.9, 0],pushK(f,672,0.0017),{fov:45,roll:0});
const S6b=(f:number)=>dolly([4.4, 3.75, 11.2],[0, 1.8, 0],pushK(f,733,0.0017),{fov:43,roll:-0.035});
const S7a=(f:number)=>dolly([4.6, 3.9, 11.5],[0, 1.9, 0],pushK(f,794,0.0017),{fov:45,roll:0});
const S7b=(f:number)=>dolly([-3.9, 3.65, 10.7],[0, 1.8, 0],pushK(f,870,0.0017),{fov:43,roll:0.035});
const S8a=(f:number)=>dolly([-6, 4.6, 13],[0, 2.0, 0],pushK(f,947,0.0017),{fov:45,roll:0});
const S8b=(f:number)=>dolly([5.1, 4.35, 12.2],[0, 1.9, 0],pushK(f,1002,0.0017),{fov:43,roll:-0.035});
const S9a=(f:number)=>dolly([1.2, 3.4, 11],[0, 1.8, 0],pushK(f,1058,0.0017),{fov:45,roll:0});
const S9b=(f:number)=>dolly([-1.0, 3.15, 10.2],[0, 1.7, 0],pushK(f,1115,0.0017),{fov:43,roll:-0.035});
const S10a=(f:number)=>dolly([-3.6, 3.5, 10.5],[0, 1.9, 0],pushK(f,1172,0.0017),{fov:45,roll:0});
const S10b=(f:number)=>dolly([3.1, 3.25, 9.7],[0, 1.8, 0],pushK(f,1247,0.0017),{fov:43,roll:-0.035});
const S11a=(f:number)=>dolly([4.4, 3.9, 11.5],[0, 1.9, 0],pushK(f,1323,0.0017),{fov:45,roll:0});
const S11b=(f:number)=>dolly([-3.7, 3.65, 10.7],[0, 1.8, 0],pushK(f,1390,0.0017),{fov:43,roll:0.035});
const S12a=(f:number)=>dolly([-4.8, 4.2, 12],[0, 2.1, 0],pushK(f,1458,0.0017),{fov:45,roll:0});
const S12b=(f:number)=>dolly([4.1, 3.95, 11.2],[0, 2.0, 0],pushK(f,1562,0.0017),{fov:43,roll:-0.035});
const S13a=(f:number)=>dolly([5, 4.2, 12],[0, 2.0, 0],pushK(f,1666,0.0017),{fov:45,roll:0});
const S13b=(f:number)=>dolly([-4.2, 3.95, 11.2],[0, 1.9, 0],pushK(f,1735,0.0017),{fov:43,roll:0.035});
const S14a=(f:number)=>dolly([-4.4, 3.6, 11],[0, 2.0, 0],pushK(f,1805,0.0017),{fov:45,roll:0});
const S14b=(f:number)=>dolly([3.7, 3.35, 10.2],[0, 1.9, 0],pushK(f,1859,0.0017),{fov:43,roll:-0.035});
const CAMS: Record<number, Key[]> = {
 1:[{f:0,s:S1a},{f:59,dur:26,s:S1b}],
 2:[{f:119,s:S2a},{f:201,dur:26,s:S2b}],
 3:[{f:283,s:S3a},{f:360,dur:26,s:S3b}],
 4:[{f:438,s:S4a},{f:506,dur:26,s:S4b}],
 5:[{f:574,s:S5a},{f:623,dur:26,s:S5b}],
 6:[{f:672,s:S6a},{f:733,dur:26,s:S6b}],
 7:[{f:794,s:S7a},{f:870,dur:26,s:S7b}],
 8:[{f:947,s:S8a},{f:1002,dur:26,s:S8b}],
 9:[{f:1058,s:S9a},{f:1115,dur:26,s:S9b}],
 10:[{f:1172,s:S10a},{f:1247,dur:26,s:S10b}],
 11:[{f:1323,s:S11a},{f:1390,dur:26,s:S11b}],
 12:[{f:1458,s:S12a},{f:1562,dur:26,s:S12b}],
 13:[{f:1666,s:S13a},{f:1735,dur:26,s:S13b}],
 14:[{f:1805,s:S14a},{f:1859,dur:26,s:S14b}],
};
const KICKS: [number, number][] = [[HIT, 0.45], [EXPLODE, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(SHOTS[id - 1].tau(T(f)));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
{f:0,cInf:7,focus:()=>[0,2.0,0]},
{f:119,cInf:0,focus:()=>[0,2.0,0]},
{f:283,cInf:6,focus:()=>[0,2.0,0]},
{f:438,cInf:10,focus:()=>[0,2.0,0]},
{f:574,cInf:5,focus:()=>[0,2.0,0]},
{f:672,cInf:6,focus:()=>[0,2.0,0]},
{f:794,cInf:0,focus:()=>[0,2.0,0]},
{f:947,cInf:6,focus:()=>[0,2.0,0]},
{f:1058,cInf:0,focus:()=>[0,2.0,0]},
{f:1172,cInf:9,focus:()=>[0,2.0,0]},
{f:1323,cInf:8,focus:()=>[0,2.0,0]},
{f:1458,cInf:6,focus:()=>[0,2.0,0]},
{f:1666,cInf:5,focus:()=>[0,2.0,0]},
{f:1805,cInf:6,focus:()=>[0,2.0,0]},
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
