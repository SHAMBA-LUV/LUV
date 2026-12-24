// The band models. Same maths as src/model.py; both read model/*.json and
// neither holds a constant or colour of its own.

export const DAY_MS = 86400000;

export function dayOf(model, date) {
  return Math.round((new Date(date).getTime() - Date.parse(model.epoch)) / DAY_MS);
}

export function dateOf(model, day) {
  return new Date(Date.parse(model.epoch) + day * DAY_MS).toISOString().slice(0, 10);
}

// Edges of a power-law model: base curve times ratio^(top_power - e).
function powerlawEdges(model, day) {
  const sinceGenesis = day + Math.round((Date.parse(model.epoch) - Date.parse(model.genesis)) / DAY_MS);
  const base = model.slope * Math.log10(sinceGenesis) + model.intercept;
  const step = Math.log10(model.ratio);
  return Array.from({ length: model.bands.length + 1 }, (_, e) => base + (model.top_power - e) * step);
}

// Edges of the in-house fit: ln(price) = a*ln(b+x)+c with equal bands in ln.
// x is the row index of the daily series (1 on the first priced day; the
// day after it is missing from the series).
function logfitEdges(model, day) {
  const n = day + Math.round((Date.parse(model.epoch) - Date.parse(model.first_priced_day)) / DAY_MS);
  const x = n >= 2 ? n : n <= 0 ? 1 : 2;
  const lnFit = model.a * Math.log(model.b + x) + model.c;
  const nb = model.bands.length;
  return Array.from({ length: nb + 1 }, (_, e) => (lnFit + (nb - 1 - e - model.band_offset) * model.band_width) / Math.LN10);
}

function directEdges(model, day) {
  if (model.kind === "powerlaw") return powerlawEdges(model, day);
  if (model.kind === "logfit") return logfitEdges(model, day);
  return null;
}

// log10 price of each band's centre curve, top band first.
export function centreLines(model, day) {
  const e = directEdges(model, day);
  if (e) {
    return model.bands.map((_, i) => (e[i] + e[i + 1]) / 2);
  }
  return model.bands.map((b) => b.slope * Math.log(day + b.offset) + model.intercept);
}

// log10 price of the band edges, top first (bands + 1 values). Inner edges
// are the geometric mean of neighbouring curves; the outer two mirror the
// nearest inner edge about the outer curve.
export function bandEdges(model, day) {
  const direct = directEdges(model, day);
  if (direct) return direct;
  const c = centreLines(model, day);
  const n = c.length;
  const edges = new Array(n + 1);
  for (let i = 1; i < n; i++) edges[i] = (c[i - 1] + c[i]) / 2;
  edges[0] = 2 * c[0] - edges[1];
  edges[n] = 2 * c[n - 1] - edges[n - 1];
  return edges;
}

// 0 is the top band, -1 above the rainbow, bands.length below it.
export function bandIndex(model, day, price) {
  const lp = Math.log10(price);
  let count = 0;
  for (const e of bandEdges(model, day)) if (e >= lp) count++;
  return count - 1;
}

export function bandName(model, index) {
  if (index < 0) return "Above the rainbow";
  if (index >= model.bands.length) return "Below the rainbow";
  return model.bands[index].label;
}

// Coins issued by a date under the emission schedule: the halvings that have
// happened, then one every 1458.33 days. Same arithmetic as supply_at() in
// src/rainbow.py; it runs about 0.5% above the chain.
const GENESIS_MS = Date.UTC(2009, 0, 3);
const HALVING_STEP_MS = 1458.33 * DAY_MS;
export function supplyAt(model, day) {
  const ms = Date.parse(model.epoch) + day * DAY_MS;
  if (ms <= GENESIS_MS) return 0;
  const bounds = [GENESIS_MS, ...model.halvings.filter((h) => !h.estimated).map((h) => Date.parse(h.date))];
  while (bounds.length < 34) bounds.push(bounds[bounds.length - 1] + HALVING_STEP_MS);
  let supply = 0;
  for (let e = 0; e < bounds.length - 1; e++) {
    const reward = 50 / 2 ** e;
    if (reward < 1e-9 || ms <= bounds[e]) break;
    supply += 210000 * reward * Math.min(1, (ms - bounds[e]) / (bounds[e + 1] - bounds[e]));
  }
  return Math.min(supply, 21e6);
}
