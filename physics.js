// ----- Physics (SI units: meters, coulombs, newtons per coulomb) -----

const k  = 8.99e9;   // Coulomb constant, N m² / C²

// The units of charge to choose from, in coulombs. One μC is 1000 nC, so its
// field is 1000 times as strong. With μC, fields are kept in 10³ N/C, so that
// the numbers and arrows are as easy to read as with nC.
const units = {
  nC: { charge: 1e-9, field: 1 },
  μC: { charge: 1e-6, field: 1000 },
};
let unit = "nC";

// Positions are in meters from the center of the play area: x right and y up on
// the page, and z out of the page towards you. The charges and the probe lie on
// the page, at z = 0. Each charge is { q, x, y, pieces }: q is in nC or μC, and
// pieces is how many were combined.
let charges = [];

// Where we measure the field. Give it a charge q and it is a test charge, which
// feels a force but is too small to change the field, so it is not in the list
// of charges.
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
    // In N/C or 10³ N/C
    const E  = k * charge.q * units[unit].charge / r**2 / units[unit].field;
    Ex += E * rx / r;
    Ey += E * ry / r;
    Ez += E * rz / r;
    sizes += Math.abs(E);
  }
  const E = Math.hypot(Ex, Ey, Ez);
  // uncancelled is near 0 where the fields cancel
  return { Ex, Ey, Ez, E, uncancelled: E / sizes };
}

// The charges in the play area. Like charges held at the same place count as
// one.
function chargesInPlay() {
  const sources = [];
  for (const { q, x, y } of charges.filter(inPlay)) {
    const same = sources.find(c => together(c, { x, y }));
    if (same) same.q += q;
    else sources.push({ q, x, y });
  }
  return sources;
}

// ----- Field lines: paths in space that follow the direction of E -----

// How many lines to draw for each nC, or each μC. It is the same for all
// charges, so that they can be compared. It must be a multiple of 4, because
// charges come in steps of 0.5 and lines are drawn in pairs.
let linesPerCharge = 12;

// Lines begin and end this far from a charge, meters
const lineStart = 0.02;
const farAway   = 1000;      // stop following a line here, meters

// Lines leave a charge evenly in all directions in space, so they spread out
// over spheres around it. A sphere's area grows as r², so the lines thin out as
// 1/r², just like E.
function fieldLines() {
  const sources = chargesInPlay();
  const net  = sources.reduce((sum, c) => sum + c.q, 0);
  const sign = net < 0 ? -1 : 1;
  // Do all lines from these charges go far away, or all to the same charge?
  // Then each charge has the right number, however its lines are arranged.
  const opposite = sources.filter(c => c.q * sign < 0).length;
  const anyWay   = opposite === 0 || (opposite === 1 && net === 0);
  const lines = sources.filter(c => c.q * sign > 0).flatMap(charge => {
    const count = linesPerCharge * Math.abs(charge.q);
    const others = electricField(charge, sources.filter(c => c !== charge));
    const directions = anyWay && solids[count] ? solidDirections(solids[count])
                                               : evenDirections(count, others);
    return directions.map(direction =>
      ({ charge, direction, points: traceLine(charge, sources, direction) }));
  });
  if (!anyWay) correctCounts(lines, sources, net);
  return lines.map(line => line.points);
}

// By Gauss's law, the number of lines that end on a charge is proportional to
// the charge, and the number that go far away is proportional to the net
// charge. If too many lines end in one place and too few in another, turn one
// of the first toward one of the second until it ends in the right place too.
function correctCounts(lines, sources, net) {
  // Where a line ends: a charge, or undefined if it goes far away
  const endOf = (points) => nearest(points.at(-1), sources, lineStart);
  lines.forEach(line => line.end = endOf(line.points));
  const extra = (end) => lines.filter(line => line.end === end).length -
    linesPerCharge * Math.abs(end ? end.q : net);

  // Turn line a toward line b, and also a little past it.
  const turnToward = (a, b) => [0.2, 0.4, 0.6, 0.8, 1.2, 1.4].some(part => {
    const direction = between(a.direction, b.direction, part);
    const points = traceLine(a.charge, sources, direction);
    if (endOf(points) !== b.end) return false;
    return Object.assign(a, { direction, points, end: b.end });
  });

  for (let tries = 0; tries < 50; tries++) {
    // A line can only move between two places that get lines from the same
    // charge, so sometimes it takes a few moves. Count the moves from each
    // place to one with too few lines.
    const moves = new Map();
    let next = lines.filter(line => extra(line.end) < 0);
    for (let count = 0; next.length > 0; count++) {
      next.forEach(line => moves.set(line.end, count));
      const charges = lines.filter(line => moves.has(line.end))
        .map(line => line.charge);
      next = lines.filter(line =>
        !moves.has(line.end) && charges.includes(line.charge));
    }
    // Try the lines that are closest together first
    const pairs = lines.filter(a => extra(a.end) > 0).flatMap(a =>
      lines.filter(b =>
        b.charge === a.charge && moves.get(b.end) < moves.get(a.end))
        .map(b => ({ a, b, apart: distance(a.direction, b.direction) })));
    pairs.sort((p, q) => p.apart - q.apart);
    if (!pairs.some(({ a, b }) => turnToward(a, b))) return;
  }
}

// The direction that is some part of the way from a to b
function between(a, b, part) {
  const [x, y, z] = ["x", "y", "z"].map(axis =>
    a[axis] + part * (b[axis] - a[axis]));
  const size = Math.hypot(x, y, z);
  return { x: x / size, y: y / size, z: z / size };
}

// With 4, 8, 12 or 20 lines, they can go through the corners of a regular
// solid: a tetrahedron, a cube, an icosahedron or a dodecahedron. Its corners
// are in rings around an axis that points out of the page. Each ring has a
// number of corners, a height from -1 to 1, and the angle of its first corner.
const solids = {
  4:  [[1, 1, 0], [3, -1/3, 90]],
  8:  [[1, 1, 0], [3, 1/3, 90], [3, -1/3, 30], [1, -1, 0]],
  12: [[1, 1, 0], [5, 0.4472, 90], [5, -0.4472, 54], [1, -1, 0]],
  20: [[5, 0.7947, 90], [5, 0.1876, 90], [5, -0.1876, 54], [5, -0.7947, 54]],
};
function solidDirections(rings) {
  return rings.flatMap(([corners, z, first]) =>
    Array.from({ length: corners }, (_, i) => {
      const angle  = (first + 360 * i / corners) * Math.PI / 180;
      const across = Math.sqrt(1 - z**2);
      return { x: across * Math.cos(angle), y: across * Math.sin(angle), z };
    }));
}

// Otherwise, spread the lines around an axis along the field of the other
// charges. Then exactly the right number go to each of the others, if all the
// charges are in a row.
function evenDirections(count, others) {
  const axis = others.E > 1e-6 ? Math.atan2(others.Ey, others.Ex) : 0;
  const pairs = count / 2;               // on opposite sides of the axis
  return Array.from({ length: count }, (_, i) => {
    const pair   = Math.floor(i / 2);
    // Equal steps along the axis of a sphere cut off equal areas of its surface
    const along  = 1 - (2 * pair + 1) / pairs;
    const across = Math.sqrt(1 - along**2);
    // Spread the pairs around it
    const around = (pair + 1.2) * 2.2 + (i % 2) * Math.PI;
    const side = across * Math.cos(around), up = across * Math.sin(around);
    return { x: along * Math.cos(axis) - side * Math.sin(axis),
             y: along * Math.sin(axis) + side * Math.cos(axis),
             z: up };
  });
}

// Follow the field in small steps until the line reaches another charge or is
// far away.
function traceLine(charge, sources, direction) {
  const { x, y, z } = direction;
  let p = move({ ...charge, z: 0 }, { Ex: x, Ey: y, Ez: z, E: 1 }, lineStart);
  const points = [{ ...charge, z: 0 }, p];
  for (let n = 0; n < 1500 && Math.hypot(p.x, p.y, p.z) < farAway; n++) {
    const nearby  = nearest(p, sources, Infinity);
    const closest = distance(nearby, p);
    if (closest < 0.9 * lineStart) { points.push({ ...nearby, z: 0 }); break; }
    const here = electricField(p, sources);
    const step = Math.sign(charge.q) * closest *
      Math.min(0.1, 0.3 * here.uncancelled);
    // The direction halfway along
    const half = electricField(move(p, here, step / 2), sources);
    // The step keeps it accurate
    if (!(half.E > 0)) break;
    p = move(p, half, step);
    points.push(p);
  }
  return points;
}

// The point one step along the field from p
const move = (p, { Ex, Ey, Ez, E }, step) =>
  ({ x: p.x + step * Ex / E, y: p.y + step * Ey / E, z: p.z + step * Ez / E });

// ----- Distances between points -----

const distance = (a, b) =>
  Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const together = (a, b) => distance(a, b) < 0.001;

// The item in the list closest to a point, if any is within reach
function nearest(point, list, reach) {
  const close = list.filter(item => distance(item, point) < reach);
  return close.sort((a, b) => distance(a, point) - distance(b, point))[0];
}
