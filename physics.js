// ---------- Physics (SI units: meters, coulombs, newtons per coulomb) ----------

const k  = 8.99e9;   // Coulomb constant, N m² / C²

// The units of charge to choose from, in coulombs. One μC is 1000 nC, so its field is 1000 times as
// strong. With μC, fields are kept in 10³ N/C, so that the numbers and arrows are as easy to read as with nC.
const units = {
  nC: { charge: 1e-9, field: 1 },
  μC: { charge: 1e-6, field: 1000 },
};
let unit = "nC";

// Positions are in meters from the center of the play area: x right and y up on the page,
// and z out of the page towards you. The charges and the probe lie on the page, at z = 0.
let charges = [];                // each is { q, x, y, pieces }: q in nC or μC, pieces is how many were combined

// Where we measure the field. Give it a charge q and it is a test charge, which feels a force
// but is too small to change the field, so it is not in the list of charges.
const probe = { q: 0, x: 0, y: 0 };

// Coulomb's law, summed over the charges:  E = k q / r²,  pointing along r,
// where r goes from the charge to the point.
function electricField(point, sources = chargesInPlay()) {
  let Ex = 0, Ey = 0, Ez = 0, sizes = 0;
  for (const charge of sources) {
    const rx = point.x - charge.x;
    const ry = point.y - charge.y;
    const rz = point.z ?? 0;
    const r  = Math.hypot(rx, ry, rz);
    const E  = k * charge.q * units[unit].charge / r**2 / units[unit].field;   // in N/C or 10³ N/C
    Ex += E * rx / r;
    Ey += E * ry / r;
    Ez += E * rz / r;
    sizes += Math.abs(E);
  }
  const E = Math.hypot(Ex, Ey, Ez);
  return { Ex, Ey, Ez, E, uncancelled: E / sizes };   // uncancelled is near 0 where the fields cancel
}

// The charges in the play area. Like charges held at the same place count as one.
function chargesInPlay() {
  const sources = [];
  for (const { q, x, y } of charges.filter(inPlay)) {
    const same = sources.find(c => together(c, { x, y }));
    if (same) same.q += q;
    else sources.push({ q, x, y });
  }
  return sources;
}

// ---------- Field lines: paths in space that follow the direction of E ----------

// How many lines to draw for each nC, or each μC. It is the same for all charges in a picture, so that
// they can be compared, but it is smaller if there is a lot of charge, so that the lines don't crowd.
function linesPerCharge(sources) {
  const total = (sign) => sources.reduce((sum, c) => sum + Math.max(0, sign * c.q), 0);
  return Math.max(total(+1), total(-1)) > 6 ? 4 : 12;
}

const lineStart = 0.02;      // lines begin and end this far from a charge, meters
const farAway   = 1000;      // stop following a line here, meters

// Lines leave a charge evenly in all directions in space, so they spread out over spheres
// around it. A sphere's area grows as r², so the lines thin out as 1/r², just like E.
function fieldLines() {
  const sources = chargesInPlay();
  const sign = sources.reduce((sum, c) => sum + c.q, 0) < 0 ? -1 : 1;
  const lines = [];
  for (const charge of sources.filter(c => c.q * sign > 0)) {
    // Spread the lines around an axis along the field of the other charges. Then exactly the
    // right number go to each of the others, if all the charges are in a row.
    const others = electricField(charge, sources.filter(c => c !== charge));
    const axis   = others.E > 1e-6 ? Math.atan2(others.Ey, others.Ex) : 0;
    const pairs  = linesPerCharge(sources) * Math.abs(charge.q) / 2;     // on opposite sides of the axis
    for (let i = 0; i < 2 * pairs; i++) {
      const pair   = Math.floor(i / 2);
      const along  = 1 - (2 * pair + 1) / pairs;    // equal steps along the axis of a sphere
      const across = Math.sqrt(1 - along**2);       // cut off equal areas of its surface
      const around = (pair + 1.2) * 2.2 + (i % 2) * Math.PI;    // spread the pairs around it
      const side = across * Math.cos(around), up = across * Math.sin(around);
      lines.push(traceLine(charge, sources, {
        x: along * Math.cos(axis) - side * Math.sin(axis),
        y: along * Math.sin(axis) + side * Math.cos(axis),
        z: up }));
    }
  }
  return lines;
}

// Follow the field in small steps until the line reaches another charge or is far away.
function traceLine(charge, sources, direction) {
  let p = move({ ...charge, z: 0 }, { Ex: direction.x, Ey: direction.y, Ez: direction.z, E: 1 }, lineStart);
  const points = [{ ...charge, z: 0 }, p];
  for (let n = 0; n < 1500 && Math.hypot(p.x, p.y, p.z) < farAway; n++) {
    const nearby  = nearest(p, sources, Infinity), closest = distance(nearby, p);
    if (closest < 0.9 * lineStart) { points.push({ ...nearby, z: 0 }); break; }
    const here = electricField(p, sources);
    const step = Math.sign(charge.q) * closest * Math.min(0.1, 0.3 * here.uncancelled);
    const half = electricField(move(p, here, step / 2), sources);   // the direction halfway along
    if (!(half.E > 0)) break;                                       // the step keeps it accurate
    p = move(p, half, step);
    points.push(p);
  }
  return points;
}

// The point one step along the field from p
const move = (p, { Ex, Ey, Ez, E }, step) =>
  ({ x: p.x + step * Ex / E, y: p.y + step * Ey / E, z: p.z + step * Ez / E });

// ---------- Distances between points ----------

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const together = (a, b) => distance(a, b) < 0.001;

// The item in the list closest to a point, if any is within reach
function nearest(point, list, reach) {
  const close = list.filter(item => distance(item, point) < reach);
  return close.sort((a, b) => distance(a, point) - distance(b, point))[0];
}
