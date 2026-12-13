/**
 * Museum engine: a small hand-written WebGL2 renderer for the walk-through gallery.
 * It builds three halls from simple maths (no model files), lights them with
 * skylight / glass-wall sun patches, mirrors the scene for the polished floor,
 * and moves a camera along a spline that stops at every framed work.
 */

type V3 = [number, number, number];
type Side = 1 | -1;

export interface MuseumWorkInput {
  image: string;
  title: string;
  discipline: string;
  year: string;
}

export interface MuseumOptions {
  projects: MuseumWorkInput[];
  wall: string;
  floor: string;
  stone: string;
  frame: string;
  accent: string;
  ink: string;
  mount: string;
  rooms: string[];
  closing: string;
  fontFamily: string;
  onReady?: () => void;
  onActive?: (index: number) => void;
  onMove?: (progress: number, x: number, z: number, yaw: number) => void;
}

export interface MuseumPlan {
  walls: [number, number][][];
  solids: [number, number, number, number][];
  circles: [number, number, number][];
  plinths: [number, number, number][];
  route: [number, number][];
  works: { x: number; z: number; nx: number; nz: number; w: number; s: number }[];
}

export interface MuseumApi {
  nudge(delta: number, free?: boolean, reach?: number): void;
  fling(velocity: number): void;
  hold(): void;
  pointer(x: number, y: number): void;
  look(yaw: number, pitch: number): void;
  jump(s: number): void;
  goTo(index: number): void;
  goToStart(): void;
  goToEnd(): void;
  stepWork(dir: number): number;
  walkTo(x: number, y: number): boolean;
  pick(x: number, y: number): number;
  focus(index: number): Promise<void>;
  setInset(fraction: number): void;
  release(): Promise<void>;
  plan(): MuseumPlan;
  destroy(): void;
}

interface Cam {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}

interface Work {
  c: V3;
  n: V3;
  w: number;
  h: number;
  m: number;
  label: "side" | "below";
  side: 0 | Side;
  cam: [number, number];
  i: number;
  src: string;
  title: string;
  meta: string;
  tex: WebGLTexture | null;
  aspect: number;
  labelTex: WebGLTexture | null;
  s: number;
}

const HEIGHT = 7.2;
const EYE = 1.62;
const TAU = Math.PI * 2;

const MAT = {
  WALL: 0,
  FLOOR: 1,
  CEIL: 2,
  PORTAL: 3,
  FRAME: 4,
  BENCH: 5,
  ROCK: 6,
  RING: 7,
  SCULPT: 8,
  SKY: 9,
  BRONZE: 10,
  FIN: 11,
  GARDEN: 12,
  PLINTH: 13,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function parseColor(value: string): V3 {
  const rgb = /rgba?\(([^)]+)\)/.exec(value || "");
  if (rgb?.[1]) {
    const p = rgb[1].split(",").map((v) => parseFloat(v) / 255);
    return [p[0] ?? 0.5, p[1] ?? 0.5, p[2] ?? 0.5];
  }
  const raw = (value || "#888").replace("#", "");
  const hex =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw;
  return [0, 2, 4].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255) as V3;
}
const linear = (c: V3) => c.map((v) => v ** 2.2) as V3;
const glsl = (c: V3) => `vec3(${c.map((v) => v.toFixed(4)).join(",")})`;

export function createMuseum(canvas: HTMLCanvasElement, opts: MuseumOptions): MuseumApi | null {
  const gl = canvas.getContext("webgl2", {
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;

  const wallCol = glsl(linear(parseColor(opts.wall)));
  const floorCol = glsl(linear(parseColor(opts.floor)));
  const stoneCol = glsl(linear(parseColor(opts.stone)));
  const frameCol = glsl(linear(parseColor(opts.frame)));
  const accentCol = glsl(linear(parseColor(opts.accent)));
  const mountCol = parseColor(opts.mount);

  /* ---------- floor plan: two wavy side walls ---------- */

  // [z, half width] control points; the walls swell into three halls.
  const PROFILE: Record<string, [number, number][]> = {
    "1": [
      [10, 11],
      [-6, 11],
      [-14, 11.4],
      [-30, 5.5],
      [-42, 10.6],
      [-56, 5.5],
      [-68, 11],
      [-77.8, 6.5],
      [-80, 6.5],
    ],
    "-1": [
      [10, 11],
      [-8, 11.5],
      [-30, 5.5],
      [-42, 10.8],
      [-56, 5.5],
      [-68, 11],
      [-77.8, 6.5],
      [-80, 6.5],
    ],
  };

  const halfWidth = (side: Side, z: number): number => {
    const pts = PROFILE[String(side)]!;
    if (z >= pts[0]![0]) return pts[0]![1];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      if (z >= b[0]) {
        const t = (a[0] - z) / (a[0] - b[0]);
        const k = 0.5 - 0.5 * Math.cos(Math.PI * t);
        return a[1] + (b[1] - a[1]) * k;
      }
    }
    return pts[pts.length - 1]![1];
  };
  const slope = (side: Side, z: number) =>
    (halfWidth(side, z + 0.02) - halfWidth(side, z - 0.02)) / 0.04;
  const wallAt = (side: Side, z: number) => {
    const hw = halfWidth(side, z);
    const sl = slope(side, z);
    const l = Math.hypot(1, sl);
    return {
      x: side * hw,
      z,
      l,
      n: [-side / l, 0, sl / l] as V3,
      t: [(side * sl) / l, 0, 1 / l] as V3,
    };
  };
  // Walk a distance along the wall surface starting from z.
  const walkWall = (side: Side, z: number, dist: number) => {
    let r = z;
    const step = dist / 24;
    for (let i = 0; i < 24; i++) r += side * step * wallAt(side, r).t[2];
    return wallAt(side, r);
  };

  const END_CORNER = { x: 4.3, z: -77.8, r: 2.2 };
  const hasWall = (side: Side, z: number) => side < 0 || z <= -6;

  type Box = [number, number, number, number, number, number, number];
  const solidBoxes: Box[] = [
    [-12, 12, 10, 11, 0, HEIGHT, MAT.WALL],
    [-12, 12, -81, -80, 0, HEIGHT, MAT.WALL],
    [11, 12, -6.6, -6, 0, HEIGHT, MAT.WALL],
  ];
  const portals: [number, number, number][] = [];
  const rocks: [number, number, number, number][] = [
    [-8.7, 0.5, 1.5, 1.1],
    [-9.2, -14, 1.35, 0.8],
    [9.4, -41, 1.3, -0.8],
  ];
  const plinths: [number, number, number, number][] = [
    [1, -8, 3.5, 0.58],
    [3.6, -42, 2.7, 0.46],
  ];
  const skylights: [number, number, number, number][] = [
    [1, -8, 7, 9.5],
    [0, -42, 5.5, 7.5],
    [0, -68, 5.5, 7],
  ];

  const boxes: Box[] = solidBoxes.slice();
  // glass wall mullions
  for (let z = -6; z <= 10.01; z += 3.2) boxes.push([10.94, 11.08, z - 0.07, z + 0.07, 0, HEIGHT, MAT.BRONZE]);
  for (const y of [0.06, 2.9, 7.12]) boxes.push([10.94, 11.08, -6, 10, y - 0.05, y + 0.05, MAT.BRONZE]);
  // hanging fins outside the glass
  for (let i = 0; i < 23; i++) {
    const z = -5.7 + i * 0.7;
    const y0 = 1.3 + 2.5 * (0.5 + 0.5 * Math.sin(i * 2.4 + 1));
    boxes.push([11.32, 11.62, z - 0.09, z + 0.09, y0, 7.6, MAT.FIN]);
  }
  // benches
  for (const [x0, x1, z0, z1] of [
    [8.1, 9.3, -3.2, 1.2],
    [-1.9, 1.9, -73.3, -72.5],
  ] as [number, number, number, number][]) {
    boxes.push([x0, x1, z0, z1, 0.34, 0.47, MAT.BENCH]);
    const alongX = x1 - x0 > z1 - z0;
    for (const k of [0.08, 0.92]) {
      if (alongX) boxes.push([x0 + (x1 - x0) * k - 0.06, x0 + (x1 - x0) * k + 0.06, z0 + 0.05, z1 - 0.05, 0, 0.34, MAT.BENCH]);
      else boxes.push([x0 + 0.05, x1 - 0.05, z0 + (z1 - z0) * k - 0.06, z0 + (z1 - z0) * k + 0.06, 0, 0.34, MAT.BENCH]);
    }
  }
  // stacked-block sculpture in hall two
  for (const [dx, dz, sx, sz, y, h] of [
    [-1, 0.3, 1.3, 1, 0, 0.8],
    [0.45, -0.3, 1.2, 1.1, 0, 0.72],
    [-0.2, 0.75, 0.95, 0.75, 0, 0.55],
    [-0.55, 0.1, 0.9, 0.8, 0.8, 0.58],
    [0.5, -0.25, 0.75, 0.7, 0.72, 0.46],
    [0, 0, 0.55, 0.5, 1.38, 0.34],
  ] as [number, number, number, number, number, number][]) {
    boxes.push([3.6 + dx - sx / 2, 3.6 + dx + sx / 2, -42 + dz - sz / 2, -42 + dz + sz / 2, 0.46 + y, 0.46 + y + h, MAT.SCULPT]);
  }

  /* ---------- works on the walls ---------- */

  const tangentOf = (n: V3): V3 => [n[2], 0, -n[0]];

  type Placement = Pick<Work, "c" | "n" | "w" | "h" | "m" | "label" | "side" | "cam">;
  const hang = (side: Side, z: number, y: number, w: number, h: number): Placement => {
    const at = wallAt(side, z);
    const n = at.n;
    const t = tangentOf(n);
    // push the flat frame out until its edges clear the curved wall
    let out = 0;
    for (const k of [-0.5, -0.25, 0.25, 0.5]) {
      const px = at.x + t[0] * k * w;
      const pz = at.z + t[2] * k * w;
      const o = wallAt(side, pz);
      out = Math.max(out, (-(o.x - px) * side) / o.l);
    }
    out += 0.012;
    return {
      c: [at.x + n[0] * out, y, at.z + n[2] * out],
      n,
      w,
      h,
      m: 0.08,
      label: "side",
      side,
      cam: [at.x + n[0] * 5 + at.t[0] * 2.6, at.z + n[2] * 5 + at.t[2] * 2.6],
    };
  };

  const placements: Placement[] = [
    hang(1, -9, 2.55, 2.2, 2.8),
    hang(1, -13.5, 2.45, 2.8, 2.2),
    hang(1, -18, 2.55, 3.2, 2.5),
    hang(1, -22.5, 2.55, 2.6, 2.6),
    hang(-1, -41, 2.45, 2.4, 2.1),
    hang(-1, -45, 2.55, 2.1, 2.7),
    hang(-1, -49, 2.55, 3, 2.4),
    hang(-1, -53, 2.45, 2.2, 2.1),
    hang(1, -66, 2.5, 3, 2.4),
    hang(1, -71, 2.5, 3, 2.4),
    hang(-1, -70, 2.5, 3.2, 2.5),
    { c: [0, 2.95, -80], n: [0, 0, 1], w: 8, h: 4.6, m: 0, label: "below", side: 0, cam: [0, -67.5] },
  ];

  const works: Work[] = opts.projects.slice(0, placements.length).map((p, i) => ({
    ...placements[i]!,
    i,
    src: p.image,
    title: p.title || "",
    meta: [p.discipline, p.year].filter(Boolean).join(", "),
    tex: null,
    aspect: 1,
    labelTex: null,
    s: 0,
  }));

  /* ---------- the walking route ---------- */

  type Way = [number, number, number, number?];
  const yawTo = (p: Placement) => Math.atan2(p.c[0] - p.cam[0], -(p.c[2] - p.cam[1]));
  const stop = (i: number): Way => {
    const p = placements[i]!;
    return [p.cam[0], p.cam[1], yawTo(p), i];
  };
  const ways: Way[] = [
    [-3.2, 9, 0.2],
    [2.6, 3, 0.5],
    stop(0),
    stop(1),
    stop(2),
    stop(3),
    [2.4, -26.5, 0.15],
    [-1.2, -31, -0.2],
    [-3.6, -36, -0.55],
    stop(4),
    stop(5),
    stop(6),
    stop(7),
    [-2, -52.5, -0.2],
    [1.2, -56, 0.15],
    [3.4, -60, 0.45],
    stop(8),
    stop(9),
    [0.2, -66.2, 0],
    stop(10),
    [-2.2, -66.6, -0.3],
    stop(11),
  ];
  const catmull = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

  interface Node {
    x: number;
    z: number;
    yaw: number;
    stop: number | undefined;
    s: number;
  }
  const route: Node[] = [];
  for (let i = 0; i < ways.length - 1; i++) {
    const a = ways[Math.max(0, i - 1)]!;
    const b = ways[i]!;
    const c = ways[i + 1]!;
    const d = ways[Math.min(ways.length - 1, i + 2)]!;
    for (let k = 0; k < 28; k++) {
      const t = k / 28;
      route.push({
        x: catmull(a[0], b[0], c[0], d[0], t),
        z: catmull(a[1], b[1], c[1], d[1], t),
        yaw: catmull(a[2], b[2], c[2], d[2], t),
        stop: k === 0 ? b[3] : undefined,
        s: 0,
      });
    }
  }
  const lastWay = ways[ways.length - 1]!;
  route.push({ x: lastWay[0], z: lastWay[1], yaw: lastWay[2], stop: lastWay[3], s: 0 });
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!;
    const b = route[i]!;
    b.s = a.s + Math.hypot(b.x - a.x, b.z - a.z);
  }
  for (const node of route) {
    if (node.stop !== undefined) {
      const w = works[node.stop];
      if (w) w.s = node.s;
    }
  }
  const MAX = route[route.length - 1]!.s;
  const stops = works.map((w) => w.s);

  const sampleRoute = (s: number) => {
    let lo = 0;
    let hi = route.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (route[mid]!.s <= s) lo = mid;
      else hi = mid;
    }
    const a = route[lo]!;
    const b = route[hi]!;
    const t = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: a.yaw + (b.yaw - a.yaw) * t };
  };

  /* ---------- geometry ---------- */

  // 8 floats per vertex: position, normal, material, wall-u
  const verts: number[] = [];
  const quad = (a: V3, b: V3, c: V3, d: V3, n: V3, mat: number) => {
    for (const p of [a, b, c, a, c, d]) verts.push(p[0], p[1], p[2], n[0], n[1], n[2], mat, 0);
  };
  const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, mat: number) => {
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], mat);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], mat);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], mat);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], mat);
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], mat);
    quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], mat);
  };
  // A surface from a (u, v) -> point function; normals come from finite differences.
  const surface = (
    fn: (u: number, v: number) => V3,
    nu: number,
    nv: number,
    mat: number,
    centre: ((u: number, v: number) => V3) | null,
    eps = 0.004,
  ) => {
    const vertex = (u: number, v: number): number[] => {
      const p = fn(u, v);
      const pu1 = fn(u + eps, v);
      const pu0 = fn(u - eps, v);
      const pv1 = fn(u, Math.min(1, v + eps));
      const pv0 = fn(u, Math.max(0, v - eps));
      const du: V3 = [pu1[0] - pu0[0], pu1[1] - pu0[1], pu1[2] - pu0[2]];
      const dv: V3 = [pv1[0] - pv0[0], pv1[1] - pv0[1], pv1[2] - pv0[2]];
      let n: V3 = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]];
      const len = Math.hypot(n[0], n[1], n[2]) || 1;
      n = [n[0] / len, n[1] / len, n[2] / len];
      if (centre) {
        const c = centre(u, v);
        if (n[0] * (p[0] - c[0]) + n[1] * (p[1] - c[1]) + n[2] * (p[2] - c[2]) < 0) n = [-n[0], -n[1], -n[2]];
      }
      return [p[0], p[1], p[2], n[0], n[1], n[2], mat, 0];
    };
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const q = [
          vertex(i / nu, j / nv),
          vertex((i + 1) / nu, j / nv),
          vertex((i + 1) / nu, (j + 1) / nv),
          vertex(i / nu, (j + 1) / nv),
        ];
        for (const k of [0, 1, 2, 0, 2, 3]) verts.push(...q[k]!);
      }
    }
  };
  const wallStrip = (a: { x: number; z: number; n: V3 }, b: { x: number; z: number; n: V3 }, u0: number, u1: number) => {
    for (const [p, y, u] of [
      [a, 0, u0],
      [b, 0, u1],
      [b, 7.22, u1],
      [a, 0, u0],
      [b, 7.22, u1],
      [a, 7.22, u0],
    ] as [{ x: number; z: number; n: V3 }, number, number][]) {
      verts.push(p.x, y, p.z, p.n[0], 0, p.n[2], MAT.WALL, u);
    }
  };

  solidBoxes.forEach((b) => box(...b));

  for (const side of [1, -1] as Side[]) {
    let u = 200 * side;
    for (let z = side > 0 ? -6 : 10; z > -80; z -= 0.25) {
      const z1 = Math.max(-80, z - 0.25);
      const a = wallAt(side, z);
      const b = wallAt(side, z1);
      const u1 = u + Math.hypot(a.x - b.x, a.z - b.z);
      wallStrip(a, b, u, u1);
      u = u1;
    }
  }

  boxes.slice(solidBoxes.length).forEach((b) => box(...b));

  for (const [cx, cz, r] of portals) {
    surface((u, v) => [cx + r * Math.cos(u * TAU), v * HEIGHT, cz + r * Math.sin(u * TAU)], 36, 1, MAT.PORTAL, (_u, v) => [cx, v * HEIGHT, cz]);
  }

  // standing stones
  for (const [cx, cz, r, lean] of rocks) {
    const radius = (u: number, v: number) => {
      const a = u * TAU;
      return r * (1.12 - 0.42 * v) + 0.16 * Math.sin(a * 3 + v * 5 + cx) + 0.1 * Math.sin(a * 7 - v * 9 + cz) + 0.06 * Math.sin(a * 13 + v * 17);
    };
    const axis = (v: number): V3 => [cx + lean * v * v, v * 7.4, cz + 0.3 * v];
    surface(
      (u, v) => {
        const c = axis(v);
        const rr = radius(u, v);
        return [c[0] + rr * Math.cos(u * TAU), c[1], c[2] + rr * Math.sin(u * TAU)];
      },
      44,
      26,
      MAT.ROCK,
      (_u, v) => axis(v),
    );
  }

  // round plinths (lathe of a short profile)
  for (const [cx, cz, r, h] of plinths) {
    const prof: [number, number][] = [
      [0, h],
      [r - 0.06, h],
      [r, h - 0.05],
      [r, 0.06],
      [r - 0.08, 0.05],
      [r - 0.08, 0],
    ];
    const at = (v: number): [number, number] => {
      const f = v * (prof.length - 1);
      const i = Math.min(prof.length - 2, Math.floor(f));
      const t = f - i;
      const a = prof[i]!;
      const b = prof[i + 1]!;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    };
    surface(
      (u, v) => {
        const p = at(v);
        return [cx + p[0] * Math.cos(u * TAU), p[1], cz + p[0] * Math.sin(u * TAU)];
      },
      72,
      10,
      MAT.PLINTH,
      (_u, v) => [cx, Math.min(at(v)[1], h * 0.5), cz],
      0.001,
    );
  }

  // the looping stone sculpture in hall one
  {
    const cx = 1;
    const cz = -8;
    const scale = 1.02;
    const turn = 0.5;
    const place = (x: number, y: number, z: number): V3 => [
      cx + (x * Math.cos(turn) + z * Math.sin(turn)) * scale,
      0.56 + y * scale,
      cz + (-x * Math.sin(turn) + z * Math.cos(turn)) * scale,
    ];
    const spine = (a: number): V3 => [1.2 * Math.sin(a) + 0.16 * Math.sin(2 * a), 2.42 + 2.05 * Math.cos(a), 0.34 * Math.sin(2 * a)];
    surface(
      (u, v) => {
        const a = u * TAU;
        const c = spine(a);
        const thick = 0.36 + 0.56 * (0.5 - 0.5 * Math.cos(a)) ** 2.4;
        const b = v * TAU;
        const sx = Math.sin(a);
        const sy = Math.cos(a) * 0.86;
        const l = Math.hypot(sx, sy);
        return place(c[0] + (sx / l) * thick * Math.cos(b), Math.max(-0.03, c[1] + (sy / l) * thick * Math.cos(b)), c[2] + thick * 1.1 * Math.sin(b));
      },
      112,
      28,
      MAT.SCULPT,
      (u) => {
        const c = spine(u * TAU);
        return place(c[0], c[1], c[2]);
      },
      0.002,
    );
  }

  // stepped rings around each skylight
  const ringProfile: [number, number][] = [
    [1.42, 0],
    [1.37, 0],
    [1.34, 0.05],
    [1.32, 0.22],
    [1.27, 0.26],
    [1.21, 0.26],
    [1.18, 0.31],
    [1.16, 0.5],
    [1.11, 0.54],
    [1.06, 0.54],
    [1.03, 0.6],
    [1, 1.05],
  ];
  for (const [cx, cz, rx, rz] of skylights) {
    const at = (v: number): [number, number] => {
      const f = v * (ringProfile.length - 1);
      const i = Math.min(ringProfile.length - 2, Math.floor(f));
      const t = f - i;
      const k = t * t * (3 - 2 * t);
      const a = ringProfile[i]!;
      const b = ringProfile[i + 1]!;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    };
    surface(
      (u, v) => {
        const p = at(v);
        const a = u * TAU;
        return [cx + rx * p[0] * Math.cos(a), HEIGHT + p[1], cz + rz * p[0] * Math.sin(a)];
      },
      84,
      33,
      MAT.RING,
      (u, v) => {
        const p = at(v);
        const a = u * TAU;
        return [cx + rx * (p[0] + 0.4) * Math.cos(a), HEIGHT + p[1] + 1, cz + rz * (p[0] + 0.4) * Math.sin(a)];
      },
      0.003,
    );
  }

  // picture frames: four bars in the work's own orientation
  const bar = (c: V3, t: V3, n: V3, a0: number, a1: number, y0: number, y1: number, d0: number, d1: number, mat: number) => {
    const P = (a: number, y: number, d: number): V3 => [c[0] + t[0] * a + n[0] * d, c[1] + y, c[2] + t[2] * a + n[2] * d];
    const tp: V3 = [t[0], 0, t[2]];
    const tn: V3 = [-t[0], 0, -t[2]];
    const np: V3 = [n[0], 0, n[2]];
    const nn: V3 = [-n[0], 0, -n[2]];
    quad(P(a0, y0, d1), P(a1, y0, d1), P(a1, y1, d1), P(a0, y1, d1), np, mat);
    quad(P(a1, y0, d0), P(a0, y0, d0), P(a0, y1, d0), P(a1, y1, d0), nn, mat);
    quad(P(a1, y0, d1), P(a1, y0, d0), P(a1, y1, d0), P(a1, y1, d1), tp, mat);
    quad(P(a0, y0, d0), P(a0, y0, d1), P(a0, y1, d1), P(a0, y1, d0), tn, mat);
    quad(P(a0, y1, d1), P(a1, y1, d1), P(a1, y1, d0), P(a0, y1, d0), [0, 1, 0], mat);
    quad(P(a0, y0, d0), P(a1, y0, d0), P(a1, y0, d1), P(a0, y0, d1), [0, -1, 0], mat);
  };
  for (const w of works) {
    const t = tangentOf(w.n);
    const hw = w.w / 2 + 0.035;
    const hh = w.h / 2 + 0.035;
    const th = 0.041;
    const back = -0.3;
    const front = 0.085;
    bar(w.c, t, w.n, -hw, hw, hh - th, hh, back, front, MAT.FRAME);
    bar(w.c, t, w.n, -hw, hw, -hh, -hh + th, back, front, MAT.FRAME);
    bar(w.c, t, w.n, -hw, -hw + th, -hh + th, hh - th, back, front, MAT.FRAME);
    bar(w.c, t, w.n, hw - th, hw, -hh + th, hh - th, back, front, MAT.FRAME);
  }

  // floor, ceiling, sky and the garden backdrop behind the glass
  quad([-14, 0, 14], [34, 0, 14], [34, 0, -84], [-14, 0, -84], [0, 1, 0], MAT.FLOOR);
  quad([-14, HEIGHT, -84], [14, HEIGHT, -84], [14, HEIGHT, 14], [-14, HEIGHT, 14], [0, -1, 0], MAT.CEIL);
  quad([-14, 8.25, 14], [14, 8.25, 14], [14, 8.25, -84], [-14, 8.25, -84], [0, -1, 0], MAT.SKY);
  quad([34, -1, 40], [34, -1, -40], [34, 22, -40], [34, 22, 40], [-1, 0, 0], MAT.GARDEN);

  // rounded corners beside the end wall
  for (const side of [1, -1] as Side[]) {
    let u = 900 * side;
    const corner = (i: number) => {
      const a = ((i / 20) * Math.PI) / 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return { x: side * (END_CORNER.x + END_CORNER.r * c), z: END_CORNER.z - END_CORNER.r * s, n: [-side * c, 0, s] as V3 };
    };
    for (let i = 0; i < 20; i++) {
      const a = corner(i);
      const b = corner(i + 1);
      const u1 = u + Math.hypot(a.x - b.x, a.z - b.z);
      wallStrip(a, b, u, u1);
      u = u1;
    }
  }

  // soft shadow + light pool painted on the wall behind each frame (7 floats per vertex)
  const halo: number[] = [];
  for (const w of works) {
    const fw = w.w + 1.7;
    const fh = w.h + 1.7;
    const segs = w.side ? 18 : 1;
    const point = (i: number, j: number): number[] => {
      const a = (i / segs - 0.5) * fw;
      const y = (j - 0.5) * fh;
      if (!w.side) {
        const t = tangentOf(w.n);
        return [w.c[0] + t[0] * a + w.n[0] * 0.03, w.c[1] + y, w.c[2] + t[2] * a + w.n[2] * 0.03, a, y, w.w, w.h];
      }
      const at = walkWall(w.side, w.c[2], a);
      return [at.x + at.n[0] * 0.03, w.c[1] + y, at.z + at.n[2] * 0.03, a, y, w.w, w.h];
    };
    for (let i = 0; i < segs; i++) {
      for (const [a, b] of [
        [i, 0],
        [i + 1, 0],
        [i + 1, 1],
        [i, 0],
        [i + 1, 1],
        [i, 1],
      ] as [number, number][]) {
        halo.push(...point(a, b));
      }
    }
  }

  const haloVao = gl.createVertexArray();
  const haloBuf = gl.createBuffer();
  const haloCount = halo.length / 7;
  gl.bindVertexArray(haloVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, haloBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(halo), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 28, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 28, 20);

  const sceneCount = verts.length / 8;
  const sceneVao = gl.createVertexArray();
  const sceneBuf = gl.createBuffer();
  gl.bindVertexArray(sceneVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, sceneBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
  verts.length = 0;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 32, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 24);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 32, 28);

  const quadVao = gl.createVertexArray();
  const quadBuf = gl.createBuffer();
  gl.bindVertexArray(quadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  /* ---------- distance-to-wall map, used for shadows and soft corners ---------- */

  const SW = 168;
  const SH = 588;
  const sdf = new Float32Array(SW * SH);
  for (let j = 0; j < SH; j++) {
    for (let i = 0; i < SW; i++) {
      const x = -14 + ((i + 0.5) / SW) * 28;
      const z = -84 + ((j + 0.5) / SH) * 98;
      let d = 1e9;
      for (const b of solidBoxes) {
        const dx = Math.abs(x - (b[0] + b[1]) / 2) - (b[1] - b[0]) / 2;
        const dz = Math.abs(z - (b[2] + b[3]) / 2) - (b[3] - b[2]) / 2;
        d = Math.min(d, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0));
      }
      for (const side of [1, -1] as Side[]) {
        if (hasWall(side, z)) {
          const at = wallAt(side, clamp(z, -80, 10));
          d = Math.min(d, (halfWidth(side, z) - side * x) / at.l);
        }
      }
      for (const r of rocks) d = Math.min(d, Math.hypot(x - r[0], z - r[1]) - r[2]);
      if (Math.abs(x) > END_CORNER.x && z < END_CORNER.z) {
        d = Math.min(d, END_CORNER.r - Math.hypot(Math.abs(x) - END_CORNER.x, z - END_CORNER.z));
      }
      sdf[j * SW + i] = d;
    }
  }
  const sdfTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, sdfTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, SW, SH, 0, gl.RED, gl.FLOAT, sdf);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);

  /* ---------- shaders ---------- */

  const program = (vsSrc: string, fsSrc: string) => {
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(prog));
    return prog;
  };
  const uniforms = <K extends string>(prog: WebGLProgram, names: K[]) => {
    const out = {} as Record<K, WebGLUniformLocation | null>;
    for (const n of names) out[n] = gl.getUniformLocation(prog, n);
    return out;
  };

  const skylightConst = skylights.map((s) => `vec4(${s.map((v) => v.toFixed(2)).join(",")})`).join(",");

  const sceneProg = program(
    `#version 300 es
    precision highp float; layout(location=0) in vec3 a_p; layout(location=1) in vec3 a_n; layout(location=2) in float a_m; layout(location=3) in float a_u;
    uniform mat4 u_vp; uniform float u_my; out vec3 v_p; out vec3 v_n; out float v_u; flat out int v_m;
    void main(){ v_p=a_p; v_n=a_n; v_u=a_u; v_m=int(a_m+.5); gl_Position=u_vp*vec4(a_p.x,a_p.y*u_my,a_p.z,1.); }`,
    `#version 300 es
    precision highp float; in vec3 v_p; in vec3 v_n; in float v_u; flat in int v_m; out vec4 o;
    uniform sampler2D u_sdf, u_refl; uniform vec3 u_eye; uniform vec2 u_res; uniform float u_my, u_fade, u_q;
    const float H=${HEIGHT.toFixed(2)};
    const vec4 OC[3]=vec4[3](${skylightConst});
    const vec3 L=normalize(vec3(.72,.66,.34)), L2=normalize(vec3(-.74,.86,.3));
    const vec3 SUN=vec3(1.,.84,.6)*5.4, SKY=vec3(.92,.88,.82), BOUNCE=vec3(.92,.74,.52);
    float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=.5,v=0.; for(int i=0;i<4;i++){ v+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return v; }
    float sdf(vec2 q){ return texture(u_sdf,vec2((q.x+14.)/28.,(q.y+84.)/98.)).r; }
    float ov(vec2 q){ float m=9.; for(int i=0;i<3;i++) m=min(m,length((q-OC[i].xy)/OC[i].zw)); return m; }
    float g_w=0.;
    float mull(vec2 q){ vec2 a=vec2(.82,.57); float u=abs(fract(dot(q,a)/1.75)-.5)*1.75, v=abs(fract(dot(q,vec2(-a.y,a.x))/5.2)-.5)*5.2, w=.022+g_w; return mix(smoothstep(.047-w,.047+w,min(u,v)),.92,smoothstep(.1,.42,g_w)); }
    float roofLight(vec3 p,vec3 d){ vec2 r=p.xz+d.xz/d.y*(H+.6-p.y); float e=ov(r), b=.025+(H-p.y)*.008; float a=1.-smoothstep(1.-b,1.+b,e); if(a<.002) return 0.;
      return a*(.62+.38*smoothstep(.34,.58,fbm(r*.85+4.)))*mull(r); }
    float wideLight(vec3 p,vec3 d){ vec2 r=p.xz+d.xz/d.y*(H+.6-p.y); float e=ov(r), b=.05+(H-p.y)*.012; float a=1.-smoothstep(1.-b,1.+b,e); if(a<.002) return 0.;
      float bars=smoothstep(.18,.5,abs(sin(dot(r,vec2(.82,.57))*1.05))); return a*bars*(.6+.4*smoothstep(.34,.6,fbm(r*.7+4.))); }
    float glassLight(vec3 p){ float t=(11.-p.x)/L.x; if(t<0.) return 0.; vec3 q=p+L*t; if(q.z>10.||q.z<-6.||q.y>H) return 0.;
      float f=abs(fract((q.z+5.7)/.7+.5)-.5)*.7, b=abs(fract((q.z+6.)/3.2+.5)-.5)*3.2, y=abs(q.y-2.9);
      return smoothstep(.1-g_w,.17+g_w,f)*smoothstep(.06-g_w,.1+g_w,b)*smoothstep(.04-g_w,.08+g_w,y); }
    float shadow(vec3 p){ float r=1.,t=.05; for(int i=0;i<12;i++){ vec3 q=p+L*t; if(q.y>H||q.x>11.) break; float d=sdf(q.xz); r=min(r,8.*d/t); if(r<.01) return 0.; t+=clamp(d,.07,.8); } return clamp(r,0.,1.); }
    float caster(vec3 p,vec2 c,float rad,float top){ vec2 l=L.xz; float t=dot(c-p.xz,l)/dot(l,l); if(t<0.) return 1.; vec3 q=p+L*t; if(q.y>top) return 1.; float soft=.12+t*.06; return smoothstep(rad-soft,rad+soft,length(q.xz-c)); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    vec3 finish(vec3 c){ c=aces(c*.9); c=mix(c,c*c*(3.-2.*c),.34); c=pow(c,vec3(1./2.2));
      c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.; return mix(vec3(.97,.93,.86),c,u_fade); }
    void main(){
      vec3 p=v_p, n=normalize(v_n); if(u_my<0. && p.y<.002) discard;
      g_w=min(length(fwidth(p))*.7,.8); float fineK=1.-smoothstep(.012,.05,g_w);
      if(v_m==2 && ov(p.xz)<1.42) discard;
      if(v_m==9){ vec2 q=p.xz; vec3 s=mix(vec3(.62,.8,1.05),vec3(1.5,1.55,1.6),smoothstep(.42,.74,fbm(q*.13+2.)));
        float leaf=smoothstep(.56-g_w*.4,.62+g_w*.4,fbm(q*.95+vec2(1.,7.))+.17*sin(q.x*.33+q.y*.2)); vec3 lc=mix(vec3(.52,.5,.14),vec3(1.15,.98,.42),vn(q*5.));
        s=mix(s,lc,leaf*.92); s=mix(vec3(.08,.07,.06),s*1.25,mull(q)); o=vec4(finish(s),1.); return; }
      if(v_m==12){ float y=p.y; vec3 s=mix(vec3(1.25,1.3,1.32),vec3(.55,.76,1.02),clamp(y/15.,0.,1.));
        vec3 bld=vec3(1.25,1.14,.98)*(.86+.14*step(.5,fract(p.z*.42))); float b=(1.-step(4.6+1.4*sin(p.z*.19),y))*step(-9.,-abs(p.z-14.)+1.); s=mix(s,bld,b);
        float tr=smoothstep(.5,.6,fbm(vec2(p.z*.2,y*.24)+3.)+(3.4-y)*.1+.08*sin(p.z*.4)); vec3 tc=mix(vec3(.3,.34,.13),vec3(.86,.78,.34),vn(vec2(p.z,y)*1.6));
        s=mix(s,tc,tr); s=mix(s,vec3(1.18,1.05,.86),smoothstep(.6,.1,y)); o=vec4(finish(s),1.); return; }
      vec3 alb=${wallCol}; float gloss=0.; vec3 glow=vec3(0.);
      if(v_m==0||v_m==3){ vec2 w=vec2(abs(v_u)>.5?v_u:p.x+p.z,p.y); float row=floor(w.y/.92); vec2 c=vec2(w.x/1.84+.5*mod(row,2.),w.y/.92); vec2 id=floor(c), f=fract(c);
        float tone=h21(id*.137+1.3); float jt=min(min(f.x,1.-f.x)*1.84,min(f.y,1.-f.y)*.92);
        alb*=(.95+.09*tone)*(.94+.14*fbm(w*vec2(1.2,6.)+tone*9.)); alb*=mix(1.,.975+.05*smoothstep(.42,.68,fbm(w*vec2(9.,17.)+tone*5.)),fineK); alb*=mix(1.,mix(.74,1.,smoothstep(0.,.012+g_w*.8,jt)),mix(.35,1.,fineK)); }
      else if(v_m==1){ if(p.x>11.15){ alb=vec3(.86,.76,.6)*(.86+.2*fbm(p.xz*.7)); float g=abs(fract(p.x/1.6+.5)-.5)*1.6; alb*=mix(1.,mix(.8,1.,smoothstep(0.,.02+g_w,g)),mix(.3,1.,fineK)); }
        else { float f=fbm(p.xz*.42); alb=${floorCol}*(.9+.2*f); float sp=fbm(p.xz*19.), sp2=fbm(p.xz*33.+3.); float near=1.-smoothstep(4.,13.,length(u_eye-p)); alb*=1.+near*(.05*smoothstep(.52,.7,sp)-.05*smoothstep(.56,.72,sp2)); gloss=1.; } }
      else if(v_m==2){ alb=${wallCol}*1.04; }
      else if(v_m==4){ alb=${frameCol}*(.8+.4*fbm(vec2(p.x+p.z,p.y)*vec2(3.,48.))); }
      else if(v_m==5){ alb=${accentCol}*(.62+.3*fbm(vec2(p.x*2.2+p.z*.2,p.z*24.+p.x*7.))); }
      else if(v_m==6){ vec2 w=vec2(atan(n.z,n.x)*1.5+p.x*.2,p.y); float e=.035; float hA=fbm(w*1.5)+.42*fbm(w*5.2), hX=fbm((w+vec2(e,0.))*1.5)+.42*fbm((w+vec2(e,0.))*5.2), hY=fbm((w+vec2(0.,e))*1.5)+.42*fbm((w+vec2(0.,e))*5.2);
        vec3 t=normalize(cross(vec3(0.,1.,0.),n)); n=normalize(n-(t*(hX-hA)+vec3(0.,1.,0.)*(hY-hA))/e*.24); alb=${stoneCol}*(.5+.56*hA); }
      else if(v_m==7){ float riser=1.-abs(n.y); alb=${wallCol}*(.84+.2*abs(n.y)); glow=vec3(1.,.72,.42)*pow(riser,3.)*.95; }
      else if(v_m==8){ float vein=abs(fbm(vec2(p.x+p.z,p.y)*2.6)-.5); alb=${stoneCol}*(.84+.16*fbm(vec2(p.x-p.z,p.y)*1.5))*mix(.91,1.,smoothstep(.0,.035,vein)); }
      else if(v_m==10){ alb=vec3(.035,.03,.026); }
      else if(v_m==11){ alb=${accentCol}*(.9+.3*fbm(vec2(p.z*16.,p.y*.9))); glow=${accentCol}*.22; }
      else if(v_m==13){ alb=${stoneCol}*(.96+.18*fbm(p.xz*vec2(1.3,2.1)+p.y)); }
      float d0=sdf(p.xz+n.xz*.5);
      float ao= n.y>.5 ? smoothstep(-.02,1.1,sdf(p.xz)) : n.y<-.5 ? smoothstep(-.02,1.8,sdf(p.xz)) : clamp(d0/.5,0.,1.)*smoothstep(-.1,.7,p.y)*smoothstep(-.1,.8,H-p.y);
      if(v_m>=6 && v_m<=8 || v_m==13) ao=.72+.28*smoothstep(0.,1.2,p.y);
      ao=.36+.64*ao;
      if(v_m==1&&p.x<11.){ ao*=mix(.58,1.,smoothstep(3.5,3.86,length(p.xz-vec2(1.,-8.))))*mix(.58,1.,smoothstep(2.7,3.05,length(p.xz-vec2(3.6,-42.)))); }
      float pool=1.-smoothstep(.72,2.3,ov(p.xz));
      vec3 amb=mix(BOUNCE,SKY,n.y*.5+.5)*(.43+.4*pool)*ao;
      float ndl=max(dot(n,L),0.), s=0.;
      if(ndl>0.){ s=max(roofLight(p,L),glassLight(p)); if(s>.004){ s*=shadow(p+n*.05); if(v_m!=8) s*=caster(p,vec2(1.,-8.),1.28,5.4)*caster(p,vec2(3.6,-42.),1.15,2.2); } }
      vec3 c=alb*(amb+SUN*ndl*s*.66);
      if(n.x<-.5 && v_m!=4){ c+=alb*vec3(1.,.82,.58)*wideLight(p,L2)*max(dot(n,L2),0.)*1.9; }
      c+=glow;
      vec3 V=normalize(u_eye*vec3(1.,u_my,1.)-vec3(p.x,p.y*u_my,p.z));
      if(gloss>.9 && u_my>0.){
        vec2 uv=gl_FragCoord.xy/u_res; float dist=length(u_eye-p);
        float wob=(fbm(p.xz*1.5)-.5)*.004, lod=clamp(.7+dist*.07,0.,3.2);
        vec3 r=pow(textureLod(u_refl,uv+vec2(wob,wob*.6),lod).rgb,vec3(2.2));
        c=mix(c,r,.055+.5*pow(1.-max(V.y,0.),4.2));
      }
      float dist=length(u_eye-p); c=mix(c,vec3(.8,.68,.53),(1.-exp(-dist*.0066))*.24);
      if(u_q>.62 && u_my>0.){ g_w=.04; vec3 ro=u_eye, rd=(p-ro)/dist; float span=min(dist,20.), st=span/7., a=0.;
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        for(int i=0;i<7;i++){ vec3 q=ro+rd*(float(i)+j)*st; a+=roofLight(q,L); }
        c+=vec3(1.,.86,.64)*a/7.*(span/20.)*.13; }
      o=vec4(finish(c),1.);
    }`,
  );
  const sceneU = uniforms(sceneProg, ["u_vp", "u_my", "u_sdf", "u_refl", "u_eye", "u_res", "u_fade", "u_q"]);

  const quadVs = `#version 300 es
    precision highp float; layout(location=0) in vec2 a_q; uniform mat4 u_vp; uniform vec3 u_c,u_r,u_u; uniform float u_my; out vec2 v; out float v_y;
    void main(){ v=a_q*.5+.5; vec3 p=u_c+a_q.x*u_r+a_q.y*u_u; v_y=p.y; gl_Position=u_vp*vec4(p.x,p.y*u_my,p.z,1.); }`;

  const picProg = program(
    quadVs,
    `#version 300 es
    precision highp float; in vec2 v; in float v_y; uniform sampler2D u_t; uniform vec2 u_cover,u_inset; uniform float u_fade,u_my; uniform vec3 u_mount; out vec4 o;
    void main(){ if(u_my<0. && v_y<.002) discard;
      vec2 e=(v-.5)/(.5-u_inset); vec2 b=abs(e)-1.; float bev=max(b.x*(.5-u_inset.x),b.y*(.5-u_inset.y)); float aa=max(fwidth(bev),.0004);
      vec3 pic=texture(u_t,clamp(e,-1.,1.)*.5*u_cover+.5).rgb*(.97+.05*(1.-dot(e,e)*.3));
      vec3 mnt=u_mount*(.94+.06*v.y)*mix(.76,1.,smoothstep(0.,max(.006,aa*2.),bev));
      vec3 c=u_inset.x>0.?mix(pic,mnt,smoothstep(-aa,aa,bev)):pic;
      o=vec4(mix(vec3(.97,.93,.86),c,u_fade),1.); }`,
  );
  const picU = uniforms(picProg, ["u_vp", "u_c", "u_r", "u_u", "u_my", "u_t", "u_cover", "u_inset", "u_fade", "u_mount"]);

  const haloProg = program(
    `#version 300 es
    precision highp float; layout(location=0) in vec3 a_p; layout(location=1) in vec2 a_l; layout(location=2) in vec2 a_s; uniform mat4 u_vp; out vec2 v_l; out vec2 v_s;
    void main(){ v_l=a_l; v_s=a_s; gl_Position=u_vp*vec4(a_p,1.); }`,
    `#version 300 es
    precision highp float; in vec2 v_l; in vec2 v_s; uniform float u_fade; out vec4 o;
    float box(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
    void main(){ vec2 p=v_l, u_size=v_s; float sh=(1.-smoothstep(-.02,.18,box(p+vec2(0.,.06),u_size*.5)))*.3;
      float r=length(p*vec2(.82,1.)/(u_size*.5+.75)); float pool=pow(max(1.-r,0.),1.8)*.16*u_fade;
      o=vec4(vec3(1.,.88,.68)*pool*(1.-sh),sh*u_fade); }`,
  );
  const haloU = uniforms(haloProg, ["u_vp", "u_fade"]);

  const textProg = program(
    quadVs,
    `#version 300 es
    precision highp float; in vec2 v; uniform sampler2D u_t; uniform vec2 u_span; uniform float u_fade; out vec4 o;
    void main(){ vec4 t=texture(u_t,vec2(mix(u_span.x,u_span.y,v.x),1.-v.y)); o=t*u_fade; }`,
  );
  const textU = uniforms(textProg, ["u_vp", "u_c", "u_r", "u_u", "u_my", "u_t", "u_fade", "u_span"]);

  /* ---------- textures: photographs and painted lettering ---------- */

  let destroyed = false;
  let dirty = true;
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const upload = (source: TexImageSource, flip: boolean) => {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !flip);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.activeTexture(gl.TEXTURE0);
    return tex;
  };

  // The loader hides once the first frame is drawn and the first four photos are in.
  let waiting = works.filter((w) => w.src).slice(0, 4).length;
  let firstFrame = false;
  let readySent = false;
  const maybeReady = () => {
    if (!destroyed && !readySent && firstFrame && waiting <= 0) {
      readySent = true;
      opts.onReady?.();
    }
  };
  works.forEach((w, i) => {
    if (!w.src) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    const settle = () => {
      if (i < 4) {
        waiting--;
        maybeReady();
      }
    };
    img.onload = () => {
      if (destroyed) return;
      w.tex = upload(img, true);
      w.aspect = img.naturalWidth / img.naturalHeight;
      dirty = true;
      settle();
    };
    img.onerror = settle;
    img.src = w.src;
  });

  const font = opts.fontFamily || "Inter, Helvetica, Arial, sans-serif";
  const ink = opts.ink || "#141311";
  interface Seg {
    c: V3;
    r: V3;
    u: V3;
    a: number;
    b: number;
  }
  const wallTexts: { tex: WebGLTexture | null; segs: Seg[] }[] = [];

  const paint = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const cv = document.createElement("canvas");
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = ink;
    ctx.textBaseline = "top";
    draw(ctx);
    return cv;
  };
  const fit = (ctx: CanvasRenderingContext2D, text: string, max: number, start: number, weight: number) => {
    let size = start;
    do {
      ctx.font = `${weight} ${size}px ${font}`;
      if (ctx.measureText(text).width <= max) break;
      size -= 2;
    } while (size > 14);
    return size;
  };

  const paintTexts = () => {
    if (destroyed) return;
    for (const w of works) {
      const cv = paint(640, 280, (ctx) => {
        const size = fit(ctx, w.title, 620, 64, 500);
        ctx.font = `500 ${size}px ${font}`;
        ctx.fillText(w.title, 4, 8);
        ctx.globalAlpha = 0.68;
        ctx.font = `400 40px ${font}`;
        ctx.fillText(w.meta, 4, size + 30);
      });
      if (w.labelTex) gl.deleteTexture(w.labelTex);
      w.labelTex = upload(cv, false);
    }
    for (const t of wallTexts) if (t.tex) gl.deleteTexture(t.tex);
    wallTexts.length = 0;

    // lettering bent along the curved wall in 16 short pieces
    const bend = (tex: WebGLTexture | null, side: Side, z: number, half: number, halfH: number, y: number) => {
      const segs: Seg[] = [];
      for (let i = 0; i < 16; i++) {
        const a = walkWall(side, z, -half + (2 * half * i) / 16);
        const b = walkWall(side, z, -half + (2 * half * (i + 1)) / 16);
        const off = 0.03;
        segs.push({
          c: [(a.x + b.x) / 2 + ((a.n[0] + b.n[0]) / 2) * off, y, (a.z + b.z) / 2 + ((a.n[2] + b.n[2]) / 2) * off],
          r: [(b.x - a.x) / 2, 0, (b.z - a.z) / 2],
          u: [0, halfH, 0],
          a: i / 16,
          b: (i + 1) / 16,
        });
      }
      wallTexts.push({ tex, segs });
    };
    const roomName = (name: string | undefined, side: Side, z: number) => {
      if (!name) return;
      const cv = paint(1600, 260, (ctx) => {
        ctx.textAlign = "center";
        const size = fit(ctx, name, 1540, 190, 500);
        ctx.font = `500 ${size}px ${font}`;
        ctx.fillText(name, 800, (260 - size) / 2);
      });
      bend(upload(cv, false), side, z, 1.75, 455 / 1600, 4.85);
    };
    roomName(opts.rooms[1], 1, -26.5);
    roomName(opts.rooms[2], 1, -53);
    if (opts.closing) {
      const words = opts.closing.split(" ");
      const lines: string[] = [];
      let line = "";
      const cv = paint(1600, 1000, (ctx) => {
        ctx.font = `500 150px ${font}`;
        for (const word of words) {
          const next = line ? `${line} ${word}` : word;
          if (ctx.measureText(next).width > 1520 && line) {
            lines.push(line);
            line = word;
          } else line = next;
        }
        lines.push(line);
        lines.slice(0, 5).forEach((l, i) => ctx.fillText(l, 20, 30 + i * 172));
      });
      bend(upload(cv, false), 1, -47, 2.7, 1.69, 2.75);
    }
    dirty = true;
  };
  paintTexts();
  void document.fonts?.ready?.then(paintTexts);

  /* ---------- mirror buffer for the polished floor ---------- */

  let reflTex: WebGLTexture | null = null;
  const reflFbo = gl.createFramebuffer();
  const reflDepth = gl.createRenderbuffer();
  let reflW = 0;
  let reflH = 0;
  const sizeMirror = (w: number, h: number) => {
    reflW = Math.max(2, w >> 1);
    reflH = Math.max(2, h >> 1);
    if (reflTex) gl.deleteTexture(reflTex);
    reflTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, reflTex);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(reflW, reflH))) + 1, gl.RGBA8, reflW, reflH);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindRenderbuffer(gl.RENDERBUFFER, reflDepth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, reflW, reflH);
    gl.bindFramebuffer(gl.FRAMEBUFFER, reflFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, reflTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, reflDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };

  /* ---------- camera and motion state ---------- */

  const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

  let target = 0; // where the visitor asked to be, in metres along the route
  let mid = 0;
  let pos = 0; // where the camera is
  let ptrX = 0;
  let ptrY = 0;
  let sPtrX = 0;
  let sPtrY = 0;
  let lookYaw = 0;
  let lookPitch = 0;
  let sLookYaw = 0;
  let sLookPitch = 0;
  let viewW = 1;
  let viewH = 1;
  let quality = coarse ? 0.75 : 1;
  let avgDt = 0.016;
  let lastDrop = 0;
  let speed = 0;
  let raf = 0;
  let lastT = 0;
  let visible = true;
  let activeIdx = -2;
  let fade = reduced ? 1 : 0;
  let fadeStart = 0;
  let flingV = 0;
  let wheelMode = true;
  let releaseFrom: Cam | null = null;
  let inset = 0;
  let insetTarget = 0;
  let focusFrom: Cam | null = null;
  let focusStart = 0;
  let focusDur = 1;
  let focused = -1;
  let focusAmt = 0;
  let amtFrom = 0;
  let amtTo = 0;
  let relStart = 0;
  let relDur = 1;
  let pending: (() => void) | null = null;
  const cam: Cam = { x: 0, y: EYE, z: 9, yaw: 0, pitch: 0 };
  let vp = new Float32Array(16);
  let fov = 1.05;
  let aspect = 1;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 1.6) * quality;
    const w = Math.max(2, Math.round(rect.width * scale));
    const h = Math.max(2, Math.round(rect.height * scale));
    if (canvas.width !== w || canvas.height !== h || !reflTex) {
      canvas.width = w;
      canvas.height = h;
      viewW = w;
      viewH = h;
      sizeMirror(w, h);
    }
    dirty = true;
  };

  // Where the camera stands to look straight at one work.
  const focusCam = (w: Work): Cam => {
    const t = Math.tan(fov / 2);
    const free = Math.max(0.3, 1 - insetTarget);
    const dist = Math.max(w.h / (2 * t * 0.7), w.w / (2 * t * aspect * free * 0.76)) + 0.1;
    return { x: w.c[0] + w.n[0] * dist, y: w.c[1], z: w.c[2] + w.n[2] * dist, yaw: Math.atan2(-w.n[0], w.n[2]), pitch: 0 };
  };

  const basis = () => {
    const cp = Math.cos(cam.pitch);
    const f: V3 = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp];
    const l = Math.hypot(f[2], f[0]);
    const r: V3 = [-f[2] / l, 0, f[0] / l];
    const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { f, r, u };
  };
  const buildVP = () => {
    const { f, r, u } = basis();
    const e: V3 = [cam.x, cam.y, cam.z];
    const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const k = 1 / Math.tan(fov / 2);
    // `inset` slides the picture sideways so it stays centred beside an open page
    const proj = [k / aspect, 0, 0, 0, 0, k, 0, 0, inset, 0, 140.22 / -139.78, -1, 0, 0, 61.6 / -139.78, 0];
    const view = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1];
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let row = 0; row < 4; row++) {
        let sum = 0;
        for (let i = 0; i < 4; i++) sum += proj[i * 4 + row]! * view[c * 4 + i]!;
        out[c * 4 + row] = sum;
      }
    }
    return out;
  };

  const drawQuad = (U: { u_c: WebGLUniformLocation | null; u_r: WebGLUniformLocation | null; u_u: WebGLUniformLocation | null }, c: V3, r: V3, u: V3) => {
    gl.uniform3fv(U.u_c, c);
    gl.uniform3fv(U.u_r, r);
    gl.uniform3fv(U.u_u, u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const drawScene = (mirror: boolean) => {
    const my = mirror ? -1 : 1;
    gl.useProgram(sceneProg);
    gl.bindVertexArray(sceneVao);
    gl.uniformMatrix4fv(sceneU.u_vp, false, vp);
    gl.uniform1f(sceneU.u_my, my);
    gl.uniform1i(sceneU.u_sdf, 2);
    gl.uniform1i(sceneU.u_refl, 0);
    gl.uniform3f(sceneU.u_eye, cam.x, cam.y, cam.z);
    gl.uniform2f(sceneU.u_res, viewW, viewH);
    gl.uniform1f(sceneU.u_fade, fade);
    gl.uniform1f(sceneU.u_q, mirror || coarse ? 0 : quality);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mirror ? null : reflTex);
    gl.drawArrays(gl.TRIANGLES, 0, sceneCount);
    gl.bindVertexArray(quadVao);

    if (!mirror) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -2);
      gl.useProgram(haloProg);
      gl.uniformMatrix4fv(haloU.u_vp, false, vp);
      gl.uniform1f(haloU.u_fade, fade);
      gl.bindVertexArray(haloVao);
      gl.drawArrays(gl.TRIANGLES, 0, haloCount);
      gl.bindVertexArray(quadVao);
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.useProgram(picProg);
    gl.uniformMatrix4fv(picU.u_vp, false, vp);
    gl.uniform1f(picU.u_my, my);
    gl.uniform1i(picU.u_t, 0);
    gl.uniform1f(picU.u_fade, fade);
    gl.uniform3fv(picU.u_mount, mountCol);
    for (const w of works) {
      if (!w.tex) continue;
      const t = tangentOf(w.n);
      const inner = (w.w - w.m * 2) / (w.h - w.m * 2);
      gl.bindTexture(gl.TEXTURE_2D, w.tex);
      gl.uniform2f(picU.u_cover, w.aspect > inner ? inner / w.aspect : 1, w.aspect > inner ? 1 : w.aspect / inner);
      gl.uniform2f(picU.u_inset, w.m / w.w, w.m / w.h);
      drawQuad(picU, [w.c[0] + w.n[0] * 0.058, w.c[1], w.c[2] + w.n[2] * 0.058], [(t[0] * w.w) / 2, 0, (t[2] * w.w) / 2], [0, w.h / 2, 0]);
    }

    if (!mirror) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-1, -2);
      gl.useProgram(textProg);
      gl.uniformMatrix4fv(textU.u_vp, false, vp);
      gl.uniform1f(textU.u_my, 1);
      gl.uniform1i(textU.u_t, 0);
      gl.uniform1f(textU.u_fade, fade);
      gl.uniform2f(textU.u_span, 0, 1);
      for (const w of works) {
        if (!w.labelTex) continue;
        const t = tangentOf(w.n);
        const half = 0.2;
        const halfH = (half * 280) / 640;
        const along = w.label === "side" ? w.w / 2 + 0.34 : half - w.w / 2;
        const y = w.label === "side" ? w.c[1] - w.h / 2 + halfH : w.c[1] - w.h / 2 - halfH - 0.1;
        gl.bindTexture(gl.TEXTURE_2D, w.labelTex);
        if (w.side) {
          const at = walkWall(w.side, w.c[2], along);
          const wt = tangentOf(at.n);
          drawQuad(textU, [at.x + at.n[0] * 0.036, y, at.z + at.n[2] * 0.036], [wt[0] * half, 0, wt[2] * half], [0, halfH, 0]);
        } else {
          drawQuad(textU, [w.c[0] + t[0] * along + w.n[0] * 0.036, y, w.c[2] + t[2] * along + w.n[2] * 0.036], [t[0] * half, 0, t[2] * half], [0, halfH, 0]);
        }
      }
      for (const text of wallTexts) {
        gl.bindTexture(gl.TEXTURE_2D, text.tex);
        for (const s of text.segs) {
          gl.uniform2f(textU.u_span, s.a, s.b);
          drawQuad(textU, s.c, s.r, s.u);
        }
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const rawDt = (now - lastT) / 1000 || 0.016;
    const dt = Math.min(0.1, rawDt);
    lastT = now;
    if (!visible) return;

    // drop resolution a step when frames run slow while walking
    if (rawDt < 0.6 && speed > 0.05) {
      avgDt += (rawDt - avgDt) * 0.08;
      if (avgDt > 0.026 && quality > 0.5 && now - lastDrop > 900) {
        quality = Math.max(0.5, quality * 0.84);
        lastDrop = now;
        avgDt = 0.016;
        resize();
      }
    }

    let done: (() => void) | null = null;
    let released = false;
    const before = pos;

    if (flingV) {
      const next = clamp(target + flingV * dt, 0, MAX);
      flingV = focused >= 0 || next === 0 || next === MAX ? 0 : flingV * Math.exp(-dt * 2.6);
      if (Math.abs(flingV) < 0.25) flingV = 0;
      target = next;
      dirty = true;
    }

    if (reduced) {
      mid = pos = target;
      sPtrX = ptrX;
      sPtrY = ptrY;
    } else {
      mid += (target - mid) * (1 - Math.exp(-dt * 20));
      const gap = Math.abs(mid - pos);
      const limit = (wheelMode ? Math.min(10, 5 + gap * 2.4) : Math.min(4.6, 2.9 + gap * 0.2)) * dt;
      pos += clamp((mid - pos) * (1 - Math.exp(-dt * 14)), -limit, limit);
      sPtrX += (ptrX - sPtrX) * (1 - Math.exp(-dt * 3));
      sPtrY += (ptrY - sPtrY) * (1 - Math.exp(-dt * 3));
      if (fade < 1) {
        fadeStart ||= now;
        fade = Math.min(1, (now - fadeStart) / 1500);
        dirty = true;
      }
    }
    sLookYaw += (lookYaw - sLookYaw) * (1 - Math.exp(-dt * 6));
    sLookPitch += (lookPitch - sLookPitch) * (1 - Math.exp(-dt * 6));
    if (Math.abs(target - pos) > 0.04) {
      lookYaw *= Math.exp(-dt * 1.8);
      lookPitch *= Math.exp(-dt * 1.8);
    }
    speed = Math.abs(pos - before) / Math.max(dt, 0.001);

    if (inset !== insetTarget) {
      inset = reduced ? insetTarget : inset + (insetTarget - inset) * (1 - Math.exp(-dt * 5.2));
      if (Math.abs(insetTarget - inset) < 6e-4) inset = insetTarget;
      dirty = true;
    }

    let focusK = 1;
    let focusDone = false;
    if (focusFrom) {
      const t = reduced ? 1 : clamp((now - focusStart) / (focusDur * 1000), 0, 1);
      focusK = easeInOut(t);
      dirty = true;
      focusDone = t >= 1;
    }
    if (relStart) {
      const t = reduced ? 1 : clamp((now - relStart) / (relDur * 1000), 0, 1);
      focusAmt = amtFrom + (amtTo - amtFrom) * easeInOut(t);
      dirty = true;
      if (t >= 1) {
        relStart = 0;
        focusAmt = amtTo;
        done = pending;
        pending = null;
        released = amtTo === 0;
      }
    }

    const still =
      Math.abs(target - pos) < 8e-4 &&
      Math.abs(ptrX - sPtrX) < 0.001 &&
      Math.abs(ptrY - sPtrY) < 0.001 &&
      Math.abs(lookYaw - sLookYaw) < 0.001 &&
      Math.abs(lookPitch - sLookPitch) < 0.001;
    if (!dirty && still) return;
    dirty = false;

    aspect = viewW / viewH;
    fov = aspect < 0.8 ? 1.3 : aspect < 1.2 ? 1.16 : 1.04;

    const here = sampleRoute(clamp(pos, 0, MAX));
    const walk: Cam = { x: here.x, y: EYE, z: here.z, yaw: here.yaw - sPtrX * 0.13 + sLookYaw, pitch: 0.035 + sPtrY * 0.05 + sLookPitch };
    const blend = (a: Cam, b: Cam, k: number, lift = 0) => {
      cam.x = a.x + (b.x - a.x) * k;
      cam.y = a.y + (b.y - a.y) * k + lift;
      cam.z = a.z + (b.z - a.z) * k;
      cam.yaw = a.yaw + (b.yaw - a.yaw) * k;
      cam.pitch = a.pitch + (b.pitch - a.pitch) * k;
    };
    if (focused >= 0 && releaseFrom) {
      blend(releaseFrom, walk, 1 - focusAmt);
    } else if (focused >= 0) {
      const to = focusCam(works[focused]!);
      const k = focusFrom ? focusK : focusAmt;
      blend(focusFrom || walk, to, k, Math.sin(k * Math.PI) * 0.08);
    } else {
      Object.assign(cam, walk);
    }
    vp = buildVP();

    let near = -2;
    let best = 2.4;
    if (pos < 1.1) near = -1;
    else {
      for (const w of works) {
        const d = Math.abs(pos - w.s);
        if (d < best) {
          best = d;
          near = w.i;
        }
      }
    }
    if (near !== activeIdx) {
      activeIdx = near;
      opts.onActive?.(near);
    }
    opts.onMove?.(clamp(pos / MAX, 0, 1), walk.x, walk.z, cam.yaw);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, reflFbo);
    gl.viewport(0, 0, reflW, reflH);
    gl.clearColor(0.9, 0.82, 0.7, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawScene(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, reflTex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.viewport(0, 0, viewW, viewH);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawScene(false);

    if (!firstFrame) {
      firstFrame = true;
      maybeReady();
    }
    if (focusDone) {
      focusFrom = null;
      done = pending;
      pending = null;
    }
    if (released) {
      focused = -1;
      releaseFrom = null;
      dirty = true;
    }
    done?.();
  };

  const resizeObs = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
  resizeObs?.observe(canvas);
  const viewObs =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((entries) => {
          visible = entries[0]?.isIntersecting ?? true;
          dirty = true;
        })
      : null;
  viewObs?.observe(canvas);
  resize();
  raf = requestAnimationFrame(frame);

  /* ---------- picking: what is under the pointer ---------- */

  const rayBox = (o: V3, d: V3, b: Box) => {
    let t0 = 0;
    let t1 = 1e9;
    for (const [axis, lo, hi] of [
      [0, b[0], b[1]],
      [1, b[4], b[5]],
      [2, b[2], b[3]],
    ] as [0 | 1 | 2, number, number][]) {
      if (Math.abs(d[axis]) < 1e-6) {
        if (o[axis] < lo || o[axis] > hi) return 1e9;
        continue;
      }
      let a = (lo - o[axis]) / d[axis];
      let c = (hi - o[axis]) / d[axis];
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a);
      t1 = Math.min(t1, c);
      if (t0 > t1) return 1e9;
    }
    return t0;
  };
  const rayCylinder = (o: V3, d: V3, c: [number, number, number]) => {
    const ox = o[0] - c[0];
    const oz = o[2] - c[1];
    const a = d[0] * d[0] + d[2] * d[2];
    const b = 2 * (ox * d[0] + oz * d[2]);
    const cc = ox * ox + oz * oz - c[2] * c[2];
    const disc = b * b - 4 * a * cc;
    if (disc < 0 || a < 1e-8) return 1e9;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    return t > 0 ? t : 1e9;
  };
  const rayFrom = (x: number, y: number) => {
    const { f, r, u } = basis();
    const t = Math.tan(fov / 2);
    const sx = (x + inset) * t * aspect;
    const sy = y * t;
    const d: V3 = [f[0] + r[0] * sx + u[0] * sy, f[1] + r[1] * sx + u[1] * sy, f[2] + r[2] * sx + u[2] * sy];
    const l = Math.hypot(d[0], d[1], d[2]);
    return { o: [cam.x, cam.y, cam.z] as V3, d: [d[0] / l, d[1] / l, d[2] / l] as V3 };
  };
  const blocked = (o: V3, d: V3, dist: number) => {
    for (const b of solidBoxes) if (rayBox(o, d, b) < dist - 0.2) return true;
    for (const p of portals) if (rayCylinder(o, d, p) < dist - 0.2) return true;
    for (const r of rocks) if (rayCylinder(o, d, [r[0], r[1], r[2]]) < dist - 0.2) return true;
    for (let t = 0.3; t < dist - 0.3; t += 0.25) {
      const x = o[0] + d[0] * t;
      const z = o[2] + d[2] * t;
      const side: Side = x > 0 ? 1 : -1;
      if (hasWall(side, z) && Math.abs(x) > halfWidth(side, z) + 0.02) return true;
    }
    const t = rayCylinder(o, d, [1, -8, 1.3]);
    return t < dist - 0.2 && o[1] + d[1] * t < 5.4;
  };
  const pick = (x: number, y: number) => {
    const { o, d } = rayFrom(x, y);
    let hit = -1;
    let best = 1e9;
    for (const w of works) {
      const facing = d[0] * w.n[0] + d[2] * w.n[2];
      if (facing >= -1e-4) continue;
      const px = w.c[0] + w.n[0] * 0.058;
      const pz = w.c[2] + w.n[2] * 0.058;
      const t = ((px - o[0]) * w.n[0] + (pz - o[2]) * w.n[2]) / facing;
      if (t <= 0 || t >= best) continue;
      const local: V3 = [o[0] + d[0] * t - px, o[1] + d[1] * t - w.c[1], o[2] + d[2] * t - pz];
      const tan = tangentOf(w.n);
      if (Math.abs(local[0] * tan[0] + local[2] * tan[2]) <= w.w / 2 && Math.abs(local[1]) <= w.h / 2) {
        hit = w.i;
        best = t;
      }
    }
    return hit < 0 || blocked(o, d, best) ? -1 : hit;
  };

  const travelTo = (s: number) => {
    flingV = 0;
    wheelMode = false;
    target = clamp(s, 0, MAX);
    lookYaw = lookPitch = 0;
    dirty = true;
  };

  return {
    nudge(delta, free, reach = 2.4) {
      if (focused < 0) {
        const next = target + delta;
        wheelMode = true;
        target = clamp(free ? next : clamp(next, pos - reach, pos + reach), 0, MAX);
        dirty = true;
      }
    },
    fling(velocity) {
      if (!reduced && focused < 0) {
        wheelMode = true;
        flingV = clamp(velocity, -7, 7);
        dirty = true;
      }
    },
    hold() {
      if (flingV) {
        flingV = 0;
        target = clamp(target, pos - 0.35, pos + 0.35);
        dirty = true;
      }
    },
    pointer(x, y) {
      if (!reduced) {
        ptrX = x;
        ptrY = y;
      }
    },
    look(yaw, pitch) {
      if (focused < 0) {
        lookYaw = clamp(lookYaw + yaw, -1.25, 1.25);
        lookPitch = clamp(lookPitch + pitch, -0.32, 0.32);
        dirty = true;
      }
    },
    jump(s) {
      flingV = 0;
      target = mid = pos = clamp(s, 0, MAX);
      fade = 1;
      dirty = true;
    },
    goTo(index) {
      const w = works[index];
      if (w) travelTo(w.s);
    },
    goToStart() {
      travelTo(0);
    },
    goToEnd() {
      travelTo(MAX);
    },
    stepWork(dir) {
      if (!stops.length) return -1;
      let next = -1;
      if (dir > 0) {
        next = stops.findIndex((s) => s > target + 0.6);
        if (next < 0) next = stops.length - 1;
      } else {
        for (let i = stops.length - 1; i >= 0; i--) {
          if (stops[i]! < target - 0.6) {
            next = i;
            break;
          }
        }
        if (next < 0) {
          travelTo(0);
          return -1;
        }
      }
      travelTo(stops[next]!);
      return next;
    },
    walkTo(x, y) {
      const { o, d } = rayFrom(x, y);
      if (d[1] >= -0.02) return false;
      const t = -o[1] / d[1];
      const fx = o[0] + d[0] * t;
      const fz = o[2] + d[2] * t;
      if (fx > 11 || blocked(o, d, t)) return false;
      let best = 1e9;
      let s = target;
      for (const node of route) {
        const dd = (node.x - fx) ** 2 + (node.z - fz) ** 2;
        if (dd < best) {
          best = dd;
          s = node.s;
        }
      }
      target = clamp(s, 0, MAX);
      dirty = true;
      return true;
    },
    pick,
    focus(index) {
      return new Promise<void>((resolve) => {
        const w = works[index];
        if (!w) return resolve();
        if (pending) {
          const p = pending;
          pending = null;
          p();
        }
        const to = focusCam(w);
        const dist = Math.hypot(to.x - cam.x, to.z - cam.z);
        focusFrom = { ...cam };
        focusStart = performance.now();
        focusDur = clamp(dist / 7, 1, 2.6);
        releaseFrom = null;
        relStart = 0;
        focused = index;
        focusAmt = 1;
        amtFrom = 1;
        amtTo = 1;
        target = mid = pos = w.s;
        lookYaw = lookPitch = sLookYaw = sLookPitch = 0;
        pending = resolve;
        dirty = true;
      });
    },
    setInset(fraction) {
      insetTarget = clamp(fraction || 0, 0, 0.7);
      dirty = true;
    },
    release() {
      return new Promise<void>((resolve) => {
        if (focused < 0) return resolve();
        if (pending) {
          const p = pending;
          pending = null;
          p();
        }
        focusFrom = null;
        releaseFrom = { ...cam };
        focusAmt = 1;
        target = mid = pos = clamp(works[focused]!.s, 0, MAX);
        lookYaw = lookPitch = sLookYaw = sLookPitch = 0;
        amtFrom = 1;
        amtTo = 0;
        relDur = 0.9;
        relStart = performance.now();
        pending = resolve;
        dirty = true;
      });
    },
    plan() {
      const outline = (side: Side) => {
        const pts: [number, number][] = [];
        for (let z = side > 0 ? -6 : 10; z >= -80; --z) pts.push([side * halfWidth(side, z), z]);
        pts.length = pts.filter((p) => p[1] >= END_CORNER.z).length;
        for (let i = 0; i <= 8; i++) {
          const a = ((i / 8) * Math.PI) / 2;
          pts.push([side * (END_CORNER.x + END_CORNER.r * Math.cos(a)), END_CORNER.z - END_CORNER.r * Math.sin(a)]);
        }
        return pts;
      };
      return {
        walls: [outline(1), outline(-1)],
        solids: [
          [-11, 11, 10, 10.6],
          [-4.3, 4.3, -80.4, -80],
        ],
        circles: [...portals, ...rocks.map((r) => [r[0], r[1], r[2]] as [number, number, number])],
        plinths: plinths.map((p) => [p[0], p[1], p[2]] as [number, number, number]),
        route: route.filter((_n, i) => i % 4 === 0).map((n) => [n.x, n.z] as [number, number]),
        works: works.map((w) => ({ x: w.c[0], z: w.c[2], nx: w.n[0], nz: w.n[2], w: w.w, s: w.s })),
      };
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      resizeObs?.disconnect();
      viewObs?.disconnect();
    },
  };
}
