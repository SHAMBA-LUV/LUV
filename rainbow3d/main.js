import * as THREE from "./vendor/three.module.js";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { VRButton } from "./vendor/VRButton.js";
import { bandEdges, bandIndex, bandName, dateOf, dayOf, supplyAt } from "./rainbow.js";

// Layout, in metres. The chart is an arc around the origin, where a VR
// viewer stands; time runs left to right and height is log10 of price.
const RADIUS = 4;
const ARC = THREE.MathUtils.degToRad(150);
const FLOOR_Y = 0.35;
const TOP_Y = 3.0;
const SAMPLES = 600;
const BACKGROUND = 0x0d1117;

const $ = (id) => document.getElementById(id);
const usd = (v) =>
  v >= 1e12 ? `$${(v / 1e12).toFixed(2)}T` : v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 100 ? `$${Math.round(v).toLocaleString("en-US")}` : `$${v.toFixed(2)}`;

async function loadJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.json();
}

let original, modern, house, model, overlayModel, view, priceByDay, lastDay, backtest;
let endDay, logMin, logMax;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
// Band colours must reach the screen unchanged: sRGB out, no tone mapping.
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType("local-floor");
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(BACKGROUND);
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.05, 100);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.6, -2.2);
controls.enableDamping = true;
controls.minDistance = 0.5;
controls.maxDistance = 14;
let userMoved = false;
controls.addEventListener("start", () => (userMoved = true));

function frameCamera() {
  // Far enough back that both ends of the arc fit the window width.
  const halfWidth = RADIUS * Math.sin(ARC / 2) * 1.22;
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  const z = Math.max(3.2, halfWidth / tanH - RADIUS * Math.cos(ARC / 2));
  camera.position.set(0, 1.75, z);
  controls.update();
}

const floor = new THREE.GridHelper(12, 24, 0x1b2330, 0x161c26);
scene.add(floor);

// ---- mapping -------------------------------------------------------------

const angleOf = (day) => -ARC / 2 + (ARC * day) / endDay;
const heightOf = (lp) => FLOOR_Y + ((lp - logMin) / (logMax - logMin)) * (TOP_Y - FLOOR_Y);
function place(day, lp, r, out = new THREE.Vector3()) {
  const a = angleOf(day);
  return out.set(r * Math.sin(a), heightOf(lp), -r * Math.cos(a));
}

// ---- labels --------------------------------------------------------------

function textSprite(text, { color = "#e6edf3", height = 0.09, bold = false } = {}) {
  const px = 64;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `${bold ? "600 " : ""}${px}px system-ui, sans-serif`;
  ctx.font = font;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 16;
  canvas.height = px * 1.4;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 8, canvas.height / 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, toneMapped: false, depthTest: false }));
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
  sprite.renderOrder = 5;
  return sprite;
}

// ---- chart ---------------------------------------------------------------

// Polyline through the data points; the tube's rings sit exactly on them.
class PolyCurve extends THREE.Curve {
  constructor(points) {
    super();
    this.points = points;
  }
  getPoint(t, out = new THREE.Vector3()) {
    const f = THREE.MathUtils.clamp(t, 0, 1) * (this.points.length - 1);
    const i = Math.min(Math.floor(f), this.points.length - 2);
    return out.lerpVectors(this.points[i], this.points[i + 1], f - i);
  }
  getPointAt(u, out) {
    return this.getPoint(u, out);
  }
  getTangentAt(u, out = new THREE.Vector3()) {
    const d = 0.5 / (this.points.length - 1);
    return out.copy(this.getPoint(u + d)).sub(this.getPoint(u - d)).normalize();
  }
}

function line(points, material) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), material);
}

let chart = null;
let backdrop = null;

function buildChart(untilYear) {
  view = $("view").value;
  model = { modern, house }[view] ?? original;
  overlayModel = { overlay: modern, "overlay-house": house }[view] ?? null;
  if (chart) {
    chart.traverse((o) => {
      o.geometry?.dispose();
      o.material?.map?.dispose();
      o.material?.dispose();
    });
    scene.remove(chart);
  }
  chart = new THREE.Group();
  scene.add(chart);

  endDay = dayOf(model, `${untilYear}-12-31`);
  // One scale for every view, wide enough for all three models.
  const bottoms = [original, modern, house].map((m) => bandEdges(m, 0).at(-1));
  const tops = [original, modern, house].map((m) => bandEdges(m, endDay)[0]);
  logMin = Math.floor(Math.min(...bottoms));
  logMax = Math.max(...tops) + 0.15;

  // Bands: one unlit ribbon each, coloured straight from the model file.
  model.bands.forEach((band, b) => {
    const pos = new Float32Array((SAMPLES + 1) * 6);
    const index = [];
    const v = new THREE.Vector3();
    for (let s = 0; s <= SAMPLES; s++) {
      const day = (endDay * s) / SAMPLES;
      const e = bandEdges(model, day);
      place(day, e[b], RADIUS, v).toArray(pos, s * 6);
      place(day, e[b + 1], RADIUS, v).toArray(pos, s * 6 + 3);
      if (s < SAMPLES) index.push(s * 2, s * 2 + 1, s * 2 + 2, s * 2 + 1, s * 2 + 3, s * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setIndex(index);
    const mat = new THREE.MeshBasicMaterial({ color: band.color, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `band:${band.label}`;
    chart.add(mesh);
  });

  // Overlay: a second model's edges as white lines in front of the bands.
  // On the modern model the line through the cycle lows (top of its lowest
  // band) is solid.
  if (overlayModel) {
    const n = overlayModel.bands.length;
    for (let e = 0; e <= n; e++) {
      const pts = [];
      for (let s = 0; s <= 300; s++) {
        const day = (endDay * s) / 300;
        pts.push(place(day, bandEdges(overlayModel, day)[e], RADIUS - 0.015));
      }
      const outer = e === 0 || e === n;
      const mat =
        e === n - 1 && overlayModel.kind === "powerlaw"
          ? new THREE.LineBasicMaterial({ color: 0xffffff })
          : new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: outer ? 0.9 : 0.4, dashSize: 0.06, gapSize: 0.04 });
      const l = line(pts, mat);
      l.computeLineDistances();
      l.name = "overlay";
      chart.add(l);
    }
  }

  // Lows of lows: a ring at each turning point of the model in view.
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
  for (const low of lowsInView()) {
    const day = dayOf(original, low.date);
    if (day < 0 || day > lastDay) continue;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.04, 28), ringMat);
    place(day, Math.log10(low.price), RADIUS - 0.06, ring.position);
    ring.lookAt(0, ring.position.y, 0);
    ring.name = "low";
    chart.add(ring);
    const label = textSprite(low.label, { color: "#e6edf3", height: 0.07 });
    label.position.copy(ring.position).y -= 0.1;
    chart.add(label);
  }

  // Price: a white tube just in front of the bands.
  const pts = [];
  for (let day = 0; day <= lastDay; day++) {
    const p = priceByDay[day];
    if (p > 0) pts.push(place(day, Math.log10(p), RADIUS - 0.04));
  }
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(new PolyCurve(pts), pts.length - 1, 0.007, 5, false),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  );
  tube.name = "price";
  chart.add(tube);

  // Price grid and labels, one per power of ten.
  const gridMat = new THREE.LineBasicMaterial({ color: 0x2a3140 });
  for (let lp = logMin; lp <= logMax; lp++) {
    const arc = [];
    for (let s = 0; s <= 96; s++) arc.push(place((endDay * s) / 96, lp, RADIUS + 0.02));
    chart.add(line(arc, gridMat));
    const label = textSprite(lp >= 6 ? `$${10 ** (lp - 6)}M` : lp >= 3 ? `$${10 ** (lp - 3)}K` : `$${10 ** lp}`, { color: "#8b98a9" });
    label.position.copy(place(-endDay * 0.035, lp, RADIUS));
    chart.add(label);
  }

  // Years along the bottom.
  const startYear = new Date(model.epoch).getUTCFullYear();
  const step = untilYear - startYear > 22 ? 2 : 1;
  for (let y = startYear; y <= untilYear; y += step) {
    const label = textSprite(String(y), { color: "#8b98a9", height: 0.11 });
    label.position.copy(place(dayOf(model, `${y}-01-01`), logMin, RADIUS));
    label.position.y = FLOOR_Y - 0.12;
    chart.add(label);
  }

  // Halvings; estimated ones are dashed.
  for (const h of model.halvings) {
    const day = dayOf(model, h.date);
    if (day > endDay) continue;
    const seg = [place(day, logMin, RADIUS - 0.02), place(day, logMax, RADIUS - 0.02)];
    const mat = h.estimated
      ? new THREE.LineDashedMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, dashSize: 0.05, gapSize: 0.04 })
      : new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
    const l = line(seg, mat);
    if (h.estimated) l.computeLineDistances();
    chart.add(l);
    const label = textSprite(h.estimated ? "halving (est.)" : "halving", { color: "#8b98a9", height: 0.09 });
    label.position.copy(seg[1]).y += 0.08;
    chart.add(label);
  }

  // Legend board below the arc, readable in VR.
  chart.add(legendBoard());

  // Invisible sheet behind the chart that pointer and controller rays hit.
  backdrop = new THREE.Mesh(
    new THREE.CylinderGeometry(RADIUS, RADIUS, TOP_Y + 0.4, 96, 1, true, Math.PI - ARC / 2 - 0.1, ARC + 0.2),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })
  );
  backdrop.position.y = (TOP_Y + 0.4) / 2;
  backdrop.visible = false;
  chart.add(backdrop);
}

// Turning points for the view: the modern model's own cycle lows, or the
// lows under the original rainbow measured against "Bitcoin is dead".
function lowsInView() {
  if (view === "house") return [];
  if (view === "modern")
    return modern.anchors.map((a) => ({ date: a.date, price: a.price, label: a.provisional ? `${a.date} (provisional)` : a.date }));
  return backtest.turning_points.map((t) => ({
    date: t.low_date,
    price: t.low_price,
    label: t.absolute_bottom ? `${t.low_date} absolute bottom` : t.low_date,
  }));
}

function legendBoard() {
  const rows = model.bands.length;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 56 * rows + 24;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0d1117";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = "34px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  model.bands.forEach((b, i) => {
    const y = 12 + i * 56;
    ctx.fillStyle = b.color;
    ctx.fillRect(16, y + 8, 40, 40);
    ctx.fillStyle = "#e6edf3";
    ctx.fillText(b.label, 76, y + 29);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const h = 0.62;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry((h * canvas.width) / canvas.height, h),
    new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
  );
  // Past the right-hand end of the arc, turned to face the viewer.
  const a = ARC / 2 + 0.22;
  board.position.set(RADIUS * 0.8 * Math.sin(a), 1.35, -RADIUS * 0.8 * Math.cos(a));
  board.lookAt(0, 1.35, 0);
  board.name = "legend";
  return board;
}

// ---- readout -------------------------------------------------------------

const raycaster = new THREE.Raycaster();
const marker = new THREE.Mesh(
  new THREE.SphereGeometry(0.022, 16, 12),
  new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
);
marker.visible = false;
scene.add(marker);
const hair = line([new THREE.Vector3(), new THREE.Vector3()], new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
hair.visible = false;
hair.frustumCulled = false;
scene.add(hair);

// What the ray is pointing at: the day, the price level under the ray, and
// the actual price and band on that day if there is one.
function probe() {
  const hit = raycaster.intersectObject(backdrop, false)[0];
  if (!hit) return null;
  const p = hit.point;
  const day = Math.round(((Math.atan2(p.x, -p.z) + ARC / 2) / ARC) * endDay);
  if (day < 0 || day > endDay) return null;
  const level = 10 ** (logMin + ((p.y - FLOOR_Y) / (TOP_Y - FLOOR_Y)) * (logMax - logMin));
  const price = day <= lastDay ? priceByDay[day] : NaN;
  const has = price > 0;
  return {
    day,
    date: dateOf(model, day),
    level,
    levelBand: bandName(model, bandIndex(model, day, level)),
    price: has ? price : null,
    band: has ? bandName(model, bandIndex(model, day, price)) : null,
    cap: has ? price * supplyAt(original, day) : null,
    modernBand: has && overlayModel ? bandName(overlayModel, bandIndex(overlayModel, day, price)) : null,
    point: p,
  };
}

function showMarker(r) {
  marker.visible = hair.visible = !!r;
  if (!r) return;
  const pos = hair.geometry.attributes.position;
  pos.setXYZ(0, ...place(r.day, logMin, RADIUS - 0.03).toArray());
  pos.setXYZ(1, ...place(r.day, logMax, RADIUS - 0.03).toArray());
  pos.needsUpdate = true;
  if (r.price) place(r.day, Math.log10(r.price), RADIUS - 0.04, marker.position);
  else marker.visible = false;
}

const tip = $("tip");
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener("pointermove", (e) => {
  if (renderer.xr.isPresenting) return;
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const r = probe();
  showMarker(r);
  if (!r) return (tip.style.display = "none");
  tip.innerHTML = r.price
    ? `<b>${r.date}</b> &nbsp;BTC ${usd(r.price)} &nbsp;<b>${r.band}</b>${r.modernBand ? ` <span>· ${overlayName()}:</span> <b>${r.modernBand}</b>` : ""}<br><span>market cap ${usd(r.cap)} · pointer at ${usd(r.level)}: ${r.levelBand}</span>`
    : `<b>${r.date}</b> &nbsp;<span>projected</span><br><span>pointer at ${usd(r.level)}:</span> <b>${r.levelBand}</b>`;
  tip.style.display = "block";
  const w = tip.offsetWidth;
  tip.style.left = `${Math.min(Math.max(8, e.clientX + 14), window.innerWidth - w - 8)}px`;
  tip.style.top = `${Math.max(8, e.clientY - 58)}px`;
});
renderer.domElement.addEventListener("pointerleave", () => {
  tip.style.display = "none";
  showMarker(null);
});

// VR: a ray from each controller and a text panel near where it points.
const vrCanvas = document.createElement("canvas");
vrCanvas.width = 1024;
vrCanvas.height = 160;
const vrTex = new THREE.CanvasTexture(vrCanvas);
vrTex.colorSpace = THREE.SRGBColorSpace;
const vrPanel = new THREE.Sprite(new THREE.SpriteMaterial({ map: vrTex, toneMapped: false, depthTest: false }));
vrPanel.scale.set(1.28, 0.2, 1);
vrPanel.renderOrder = 6;
vrPanel.visible = false;
scene.add(vrPanel);
let vrKey = "";

function drawVrPanel(r) {
  const key = `${view}|${r.day}|${r.levelBand}`;
  if (key === vrKey) return;
  vrKey = key;
  const ctx = vrCanvas.getContext("2d");
  ctx.fillStyle = "rgba(13,17,23,0.9)";
  ctx.fillRect(0, 0, vrCanvas.width, vrCanvas.height);
  ctx.fillStyle = "#e6edf3";
  ctx.textBaseline = "middle";
  ctx.font = "600 52px system-ui, sans-serif";
  ctx.fillText(r.price ? `${r.date}   BTC ${usd(r.price)}   ${r.band}` : `${r.date}   projected`, 24, 50);
  ctx.font = "40px system-ui, sans-serif";
  ctx.fillStyle = "#8b98a9";
  ctx.fillText(`pointing at ${usd(r.level)}: ${r.levelBand}`, 24, 116);
  vrTex.needsUpdate = true;
}

const controllers = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  c.add(line([new THREE.Vector3(), new THREE.Vector3(0, 0, -6)], new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4 })));
  c.visible = false;
  c.addEventListener("connected", () => (c.visible = true));
  c.addEventListener("disconnected", () => (c.visible = false));
  rig.add(c);
  return c;
});
const rayMatrix = new THREE.Matrix4();

function probeControllers() {
  for (const c of controllers) {
    if (!c.visible) continue;
    rayMatrix.identity().extractRotation(c.matrixWorld);
    raycaster.ray.origin.setFromMatrixPosition(c.matrixWorld);
    raycaster.ray.direction.set(0, 0, -1).applyMatrix4(rayMatrix);
    const r = probe();
    if (r) return r;
  }
  return null;
}

// ---- page ----------------------------------------------------------------

const overlayName = () => (overlayModel === house ? "in-house" : "modern");

function fillPage() {
  const n = backtest.now;
  const m = backtest.modern;
  const where = (band) => `${/^(Above|Below)/.test(band) ? "" : "in "}<b>${band}</b>`;
  const signed = (v, d = 0) => `${v > 0 ? "+" : ""}${v.toFixed(d)}%`;
  const pct = (v) => `${v.toFixed(1)}%`;
  $("legend").innerHTML =
    model.bands.map((b) => `<li><i style="background:${b.color}"></i>${b.label}</li>`).join("") +
    (overlayModel ? `<li><i style="border-top:2px dashed #fff;height:0"></i>${overlayModel === house ? "In-house" : "Modern"} bands</li>` : "") +
    (view === "house" ? "" : `<li><i style="border:2px solid #fff;border-radius:50%;background:none"></i>Low of lows</li>`);
  const names = { original: "Original", modern: "Modern", house: "In-house" };
  $("verdict").innerHTML =
    "<tr><th>Fitted before</th><th>Days after</th><th>Original</th><th>Modern</th><th>In-house</th><th>Held most</th></tr>" +
    backtest.verdict.map((r) => `<tr><td>${r.cutoff}</td><td>${r.days}</td><td>${pct(r.original)}</td><td>${pct(r.modern)}</td><td>${pct(r.house)}</td><td>${names[r.best]}</td></tr>`).join("");

  if (view === "house") {
    const h = backtest.house;
    $("now").innerHTML = `${n.date}: <b>${usd(n.price)}</b>, ${where(h.now.band)}. In-house bands span ${usd(h.now.rainbow_bottom)} to ${usd(h.now.rainbow_top)}.`;
    $("bt").innerHTML =
      "<tr><th>Fitted before</th><th>Days after</th><th>Above</th><th>Inside</th><th>Below</th><th>Original 9 inside</th></tr>" +
      h.held_out.map((r) => `<tr><td>${r.cutoff}</td><td>${r.days}</td><td>${pct(r.above_pct)}</td><td>${pct(r.inside_pct)}</td><td>${pct(r.below_pct)}</td><td>${pct(r.original_inside_pct)}</td></tr>`).join("");
    $("btNote").textContent = `In-house bands: ln(price) = ${h.a.toFixed(4)} × ln(${h.b.toFixed(2)} + day index) ${h.c.toFixed(3)}, a regression on ${h.n.toLocaleString("en-US")} daily closes through ${h.fitted_through} (R² ${h.r2.toFixed(3)}). Each row refits only on prices before the date and scores the days after it, next to the original nine bands over the same days.`;
    $("tp").innerHTML =
      "<tr><th>Window</th><th>Days</th><th>Above</th><th>Inside</th><th>Below</th></tr>" +
      h.current_fit.map((r) => `<tr><td>${r.window}</td><td>${r.days}</td><td>${pct(r.above_pct)}</td><td>${pct(r.inside_pct)}</td><td>${pct(r.below_pct)}</td></tr>`).join("");
    $("tpNote").textContent = "The published fit over each window. It was fitted on most of these days, so this table shows fit, not prediction.";
    return;
  }

  if (view === "modern") {
    $("now").innerHTML = `${n.date}: <b>${usd(n.price)}</b>, ${where(m.now.band)}. Modern bands span ${usd(m.now.rainbow_bottom)} to ${usd(m.now.rainbow_top)}; the line through the lows is at ${usd(m.now.low_line)}.`;
    $("bt").innerHTML =
      "<tr><th>Fitted before</th><th>Lows</th><th>Days after</th><th>Inside</th><th>Below</th><th>Original 9 inside</th></tr>" +
      m.held_out.map((r) => `<tr><td>${r.cutoff}</td><td>${r.anchors}</td><td>${r.days}</td><td>${pct(r.inside_pct)}</td><td>${pct(r.below_pct)}</td><td>${pct(r.original_inside_pct)}</td></tr>`).join("");
    $("btNote").textContent = `Modern bands: Price = 10^(${m.slope.toFixed(4)} × log10(days since 2009-01-03) ${m.intercept.toFixed(4)}), a line through ${m.anchors.length} cycle lows (R² ${m.r2.toFixed(3)}), refitted when data is added. Each row fits only on prices before the date and scores the days after it, next to the original nine bands over the same days.`;
    $("tp").innerHTML =
      "<tr><th>Cycle low</th><th>Close</th><th></th></tr>" +
      m.anchors.map((a) => `<tr><td>${a.date}</td><td>${usd(a.price)}</td><td>${a.provisional ? "provisional" : ""}</td></tr>`).join("");
    $("tpNote").textContent = "A cycle low is a close with no lower close within 180 days either side. A low is provisional until 180 days have passed after it.";
    return;
  }

  $("now").innerHTML = `${n.date}: <b>${usd(n.price)}</b>, ${where(n.band)}, ${signed(n.vs_dead_curve_pct)} against the Bitcoin is dead curve. Original nine bands end at ${usd(n.original_bottom)}; with Bitcoin is dead, ${usd(n.rainbow_bottom)}.`;
  $("bt").innerHTML =
    "<tr><th>Window</th><th>Days</th><th>Above</th><th>Inside 9</th><th>Inside 10</th><th>Below</th><th>vs HODL</th></tr>" +
    backtest.original
      .map((r) => `<tr><td>${r.window}</td><td>${r.days}</td><td>${pct(r.above_pct)}</td><td>${pct(r.original_inside_pct)}</td><td>${pct(r.inside_pct)}</td><td>${pct(r.below_pct)}</td><td>${signed(r.median_price_vs_middle_pct)}</td></tr>`)
      .join("");
  $("btNote").textContent = 'Share of days the price closed above, inside or below the fixed bands. "Inside 9" is the original rainbow alone; "Inside 10" adds Bitcoin is dead. "vs HODL" is the median price against the HODL! curve. Nothing is refitted.';
  $("tp").innerHTML =
    "<tr><th>Low of lows</th><th>Close</th><th>vs dead curve</th><th>Days under</th><th>Rebound to peak</th></tr>" +
    backtest.turning_points
      .map((t) => `<tr><td>${t.low_date}${t.absolute_bottom ? " (absolute bottom)" : ""}</td><td>${usd(t.low_price)}</td><td>${signed(t.low_vs_dead_curve_pct, 1)}</td><td>${t.days_under}${t.ongoing ? ", ongoing" : ""}</td><td>${signed(t.rebound_to_peak_pct)}${t.ongoing ? " so far" : ""}</td></tr>`)
      .join("");
  $("tpNote").textContent = "Each row is a spell of closes under the original nine bands. The low of lows is the close furthest below the Bitcoin is dead curve; the rebound runs from that close to the highest close before the next spell. The absolute bottom is the deepest low against the curve. An ongoing spell has no confirmed low yet.";
}

async function start() {
  const [m, mod, hse, p, b] = await Promise.all([
    loadJson("./model/rainbow.json"),
    loadJson("./model/modern.json"),
    loadJson("./model/house.json"),
    loadJson("./data/prices.json"),
    loadJson("./data/backtest.json"),
  ]);
  original = model = m;
  modern = mod;
  house = hse;
  backtest = b;
  lastDay = p.prices[p.prices.length - 1][0];
  priceByDay = new Float64Array(lastDay + 1).fill(NaN);
  for (const [d, v] of p.prices) priceByDay[d] = v;

  const slider = $("until");
  const rebuild = () => {
    $("untilOut").textContent = slider.value;
    buildChart(+slider.value);
    fillPage();
    // For checks from the console: render a frame and read pixels back.
    window.rainbowChart = { renderer, scene, camera, model, probe, raycaster };
  };
  rebuild();
  frameCamera();
  slider.addEventListener("input", rebuild);
  $("view").addEventListener("change", rebuild);

  document.body.appendChild(VRButton.createButton(renderer));
  const desktopPose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  renderer.xr.addEventListener("sessionstart", () => {
    desktopPose.position.copy(camera.position);
    desktopPose.quaternion.copy(camera.quaternion);
    controls.enabled = false;
    tip.style.display = "none";
  });
  renderer.xr.addEventListener("sessionend", () => {
    camera.position.copy(desktopPose.position);
    camera.quaternion.copy(desktopPose.quaternion);
    controls.enabled = true;
    vrPanel.visible = false;
    showMarker(null);
  });

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (!userMoved) frameCamera();
  });

  renderer.setAnimationLoop(() => {
    if (renderer.xr.isPresenting) {
      const r = probeControllers();
      showMarker(r);
      vrPanel.visible = !!r;
      if (r) {
        drawVrPanel(r);
        vrPanel.position.copy(r.point).multiplyScalar(0.8);
        vrPanel.position.y = r.point.y + 0.22;
      }
    } else {
      controls.update();
    }
    renderer.render(scene, camera);
  });

}

start().catch((e) => {
  const box = $("err");
  box.style.display = "block";
  box.textContent = `Could not load the chart: ${e.message}. Serve the repository root (python -m http.server) and open /web/.`;
  console.error(e);
});
