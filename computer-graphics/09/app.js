const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const near = 0.1;
const orthoScale = 70;
const depth = new Float64Array(canvas.width * canvas.height);
const models = {
  cube: {
    vertices: [
      {x: -1, y: -1, z: -1}, {x: 1, y: -1, z: -1},
      {x: 1, y: 1, z: -1}, {x: -1, y: 1, z: -1},
      {x: -1, y: -1, z: 1}, {x: 1, y: -1, z: 1},
      {x: 1, y: 1, z: 1}, {x: -1, y: 1, z: 1}
    ],
    edges: [[0,1], [1,2], [2,3], [3,0], [4,5], [5,6], [6,7], [7,4], [0,4], [1,5], [2,6], [3,7]]
  },
  pyramid: {
    vertices: [
      {x: -1, y: -1, z: -1}, {x: 1, y: -1, z: -1},
      {x: 1, y: -1, z: 1}, {x: -1, y: -1, z: 1},
      {x: 0, y: 1, z: 0}
    ],
    edges: [[0,1], [1,2], [2,3], [3,0], [0,4], [1,4], [2,4], [3,4]]
  }
};

const quads = [[0,3,2,1], [4,5,6,7], [0,1,5,4], [3,7,6,2], [0,4,7,3], [1,2,6,5]];
models.cube.triangles = quads.flatMap(([a,b,c,d], face) => [
  {indices: [a,b,c], face}, {indices: [a,c,d], face}
]);
models.pyramid.triangles = [
  {indices: [0,1,2], face: 0}, {indices: [0,2,3], face: 0},
  {indices: [0,4,1], face: 1}, {indices: [1,4,2], face: 2},
  {indices: [2,4,3], face: 3}, {indices: [3,4,0], face: 4}
];

function translation3D(tx, ty, tz) {
  return [[1,0,0,tx], [0,1,0,ty], [0,0,1,tz], [0,0,0,1]];
}

function scaling3D(sx, sy, sz) {
  return [[sx,0,0,0], [0,sy,0,0], [0,0,sz,0], [0,0,0,1]];
}

function rotationX(degrees) {
  const a = degrees * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [[1,0,0,0], [0,c,-s,0], [0,s,c,0], [0,0,0,1]];
}

function rotationY(degrees) {
  const a = degrees * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [[c,0,s,0], [0,1,0,0], [-s,0,c,0], [0,0,0,1]];
}

function rotationZ(degrees) {
  const a = degrees * Math.PI / 180;
  const c = Math.cos(a), s = Math.sin(a);
  return [[c,-s,0,0], [s,c,0,0], [0,0,1,0], [0,0,0,1]];
}

function multiply4(a, b) {
  const result = Array.from({length: 4}, () => [0,0,0,0]);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      for (let k = 0; k < 4; k++) {
        result[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return result;
}

function transform3D(m, p) {
  const v = [p.x, p.y, p.z, 1];
  const r = [0,0,0,0];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      r[i] += m[i][j] * v[j];
    }
  }
  return {x: r[0], y: r[1], z: r[2], w: r[3]};
}

function modelMatrix(ax, ay, az, scale, distance) {
  return [translation3D(0,0,distance), rotationZ(az), rotationY(ay), rotationX(ax), scaling3D(scale,scale,scale)].reduce(multiply4);
}

function projectOrtho(p, width, height, scale) {
  return {x: width / 2 + scale * p.x, y: height / 2 - scale * p.y};
}

function projectPerspective(p, width, height, focal) {
  if (p.z < near) return null;
  return {x: width / 2 + focal * p.x / p.z, y: height / 2 - focal * p.y / p.z};
}

function clipEdgeNear(a, b, near = 0.1) {
  const inA = a.z >= near;
  const inB = b.z >= near;
  if (!inA && !inB) return null;
  if (inA && inB) return [a,b];
  const t = (near - a.z) / (b.z - a.z);
  const cut = {x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: near};
  return inA ? [a,cut] : [cut,b];
}

function edge(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function barycentric(a, b, c, p) {
  const area = edge(a, b, c);
  if (Math.abs(area) < 1e-12) return null;
  return {wa: edge(b,c,p) / area, wb: edge(c,a,p) / area, wc: edge(a,b,p) / area};
}

function depthAt(weights, a, b, c, perspective) {
  const {wa, wb, wc} = weights;
  return perspective ? 1 / (wa / a.z + wb / b.z + wc / c.z) : wa * a.z + wb * b.z + wc * c.z;
}

function putPixel(pixels, width, x, y, color) {
  const i = 4 * (y * width + x);
  pixels[i] = color[0];
  pixels[i + 1] = color[1];
  pixels[i + 2] = color[2];
  pixels[i + 3] = 255;
}

function rasterTriangle(a, b, c, color, image, depth, perspective) {
  if (Math.abs(edge(a,b,c)) < 1e-12) return 0;
  const width = image.width, height = image.height;
  const left = Math.max(0, Math.floor(Math.min(a.x,b.x,c.x)));
  const right = Math.min(width - 1, Math.ceil(Math.max(a.x,b.x,c.x)));
  const top = Math.max(0, Math.floor(Math.min(a.y,b.y,c.y)));
  const bottom = Math.min(height - 1, Math.ceil(Math.max(a.y,b.y,c.y)));
  let passed = 0;
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const weights = barycentric(a,b,c,{x: x + 0.5, y: y + 0.5});
      if (weights.wa < -1e-9 || weights.wb < -1e-9 || weights.wc < -1e-9) continue;
      const z = depthAt(weights,a,b,c,perspective);
      const index = y * width + x;
      if (Number.isFinite(z) && z > 0 && z < depth[index]) {
        depth[index] = z;
        putPixel(image.data,width,x,y,color);
        passed++;
      }
    }
  }
  return passed;
}

function cutNear(a, b, near) {
  const t = (near - a.z) / (b.z - a.z);
  return {x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: near};
}

function clipPolygonNear(vertices, near) {
  const output = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i], b = vertices[(i + 1) % vertices.length];
    const insideA = a.z >= near, insideB = b.z >= near;
    if (insideA && insideB) output.push(b);
    else if (insideA && !insideB) output.push(cutNear(a,b,near));
    else if (!insideA && insideB) output.push(cutNear(a,b,near),b);
  }
  return output;
}

function triangulateFan(vertices) {
  const result = [];
  for (let i = 1; i + 1 < vertices.length; i++) result.push([vertices[0],vertices[i],vertices[i+1]]);
  return result;
}

function colorValue(id) {
  const hex = document.getElementById(id).value;
  return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
}

function createFrame() {
  const image = ctx.createImageData(canvas.width,canvas.height);
  image.data.fill(255);
  depth.fill(Infinity);
  return image;
}

function renderTriangles(triangles, project, perspective, image) {
  let count = 0, passed = 0;
  for (const triangle of triangles) {
    const clipped = clipPolygonNear(triangle.points,near);
    for (const part of triangulateFan(clipped)) {
      const screen = part.map(p => ({...project(p), z: p.z}));
      count++;
      passed += rasterTriangle(...screen,triangle.color,image,depth,perspective);
    }
  }
  return {count, passed};
}

function overlapTriangles() {
  return [
    {points: [{x:-1.4,y:-1,z:3},{x:1.4,y:-1,z:3},{x:0,y:1.3,z:3}], color: [220,50,50]},
    {points: [{x:-2,y:-1.5,z:6},{x:4,y:-1.5,z:6},{x:1,y:2,z:6}], color: [45,95,210]}
  ];
}

function value(id) {
  const input = document.getElementById(id);
  return input.value.trim() === '' ? NaN : Number(input.value);
}

function format(x) {
  return Math.abs(x) < 0.0005 ? '0.000' : x.toFixed(3);
}

function addRow(body, values) {
  const row = document.createElement('tr');
  for (const v of values) {
    const cell = document.createElement('td');
    cell.textContent = v;
    row.appendChild(cell);
  }
  body.appendChild(row);
}

function selectedModel() {
  return models[document.getElementById('model').value];
}

function updateVertices() {
  const select = document.getElementById('vertex');
  select.replaceChildren();
  selectedModel().vertices.forEach((_, i) => {
    const option = document.createElement('option');
    option.value = i;
    option.textContent = 'P' + i;
    select.appendChild(option);
  });
}

function drawScene() {
  const ax = value('angleX'), ay = value('angleY'), az = value('angleZ');
  const scale = value('scale'), distance = value('distance'), focal = value('focal');
  if (![ax, ay, az, scale, distance, focal].every(Number.isFinite) || scale < 0.1 || scale > 5 || distance < 0 || distance > 20 || focal < 10 || focal > 1000) {
    document.getElementById('message').textContent = 'Проверьте параметры. Масштаб 0.1–5, расстояние 0–20, f 10–1000.';
    return;
  }
  document.getElementById('message').textContent = '';
  const model = selectedModel();
  const matrix = modelMatrix(ax, ay, az, scale, distance);
  const points = model.vertices.map(p => transform3D(matrix, p));
  const perspective = document.getElementById('projection').value === 'perspective';
  const project = p => p.z < near ? null : perspective ? projectPerspective(p, canvas.width, canvas.height, focal) : projectOrtho(p, canvas.width, canvas.height, orthoScale);
  const image = createFrame();
  const mode = document.getElementById('mode').value;
  const overlap = document.getElementById('overlap').checked;
  const reverse = document.getElementById('reverse').checked;
  const palette = [colorValue('colorA'),colorValue('colorB'),[90,175,115],[231,178,67],[158,113,190],[60,172,180]];
  let triangles = overlap ? overlapTriangles() : model.triangles.map(t => ({points: t.indices.map(i => points[i]), color: palette[t.face]}));
  if (reverse) triangles.reverse();
  let visible = 0;
  let count = 0;
  let passed = 0;
  if (mode === 'solid' || overlap) {
    ({count,passed} = renderTriangles(triangles,project,perspective,image));
    ctx.putImageData(image,0,0);
  } else {
    ctx.putImageData(image,0,0);
    ctx.strokeStyle = '#1466cc';
    ctx.lineWidth = 2;
    for (const [i,j] of model.edges) {
      const clipped = clipEdgeNear(points[i],points[j],near);
      if (!clipped) continue;
      const a = project(clipped[0]), b = project(clipped[1]);
      ctx.beginPath();
      ctx.moveTo(a.x,a.y);
      ctx.lineTo(b.x,b.y);
      ctx.stroke();
      visible++;
    }
    for (const t of triangles) count += triangulateFan(clipPolygonNear(t.points,near)).length;
  }
  document.getElementById('status').textContent = `Треугольников после отсечения: ${count}. Пикселей, прошедших проверку глубины: ${passed}.` + (mode === 'wire' && !overlap ? ` Рёбер: ${visible}.` : '');
  const middle = Math.floor(canvas.height / 2) * canvas.width + Math.floor(canvas.width / 2);
  document.getElementById('overlapStatus').textContent = overlap ? `Порядок: ${reverse ? 'дальний → ближний' : 'ближний → дальний'}. Цвет в центре: ${Array.from(image.data.slice(middle*4,middle*4+3)).join(', ')}. Z = ${depth[middle].toFixed(3)}.` : '';
  const index = Number(document.getElementById('vertex').value);
  const original = model.vertices[index];
  const point = points[index];
  const screen = project(point);
  const body = document.getElementById('vertices');
  body.replaceChildren();
  addRow(body, ['Исходная', format(original.x), format(original.y), format(original.z), '1']);
  addRow(body, ['После матрицы', format(point.x), format(point.y), format(point.z), format(point.w)]);
  addRow(body, screen ? ['Экранная', format(screen.x), format(screen.y), '—', '—'] : ['Невидима', '—', '—', '—', '—']);
  const matrixBody = document.getElementById('matrix');
  matrixBody.replaceChildren();
  matrix.forEach(row => addRow(matrixBody, row.map(format)));
}

let playing = false;
let lastTime = null;
let animationAngle = 0;

function setPlaying(state) {
  playing = state;
  lastTime = null;
  animationAngle = value('angleY');
  document.getElementById('play').textContent = playing ? 'Пауза' : 'Запуск вращения';
}

function frame(timestamp) {
  if (playing) {
    if (lastTime !== null && Number.isFinite(animationAngle)) {
      animationAngle = (animationAngle + 30 * (timestamp - lastTime) / 1000) % 360;
      document.getElementById('angleY').value = animationAngle.toFixed(2);
      drawScene();
    }
    lastTime = timestamp;
  }
  requestAnimationFrame(frame);
}

function reset() {
  setPlaying(false);
  const defaults = {angleX: 0, angleY: 0, angleZ: 0, scale: 1, distance: 5, focal: 200, model: 'cube', projection: 'ortho', mode: 'solid', colorA: '#df6754', colorB: '#477ec9'};
  for (const [id,v] of Object.entries(defaults)) document.getElementById(id).value = v;
  document.getElementById('overlap').checked = false;
  document.getElementById('reverse').checked = false;
  updateVertices();
  drawScene();
}

for (const id of ['angleX','angleY','angleZ','scale','distance','focal']) {
  document.getElementById(id).addEventListener('input', () => {
    if (id === 'angleY' && playing) animationAngle = value('angleY');
    drawScene();
  });
}
document.getElementById('model').addEventListener('change', () => { updateVertices(); drawScene(); });
document.getElementById('projection').addEventListener('change', drawScene);
for (const id of ['mode','colorA','colorB','overlap','reverse']) document.getElementById(id).addEventListener('change',drawScene);
document.getElementById('vertex').addEventListener('change', drawScene);
document.getElementById('play').addEventListener('click', () => setPlaying(!playing));
document.getElementById('reset').addEventListener('click', reset);
reset();
requestAnimationFrame(frame);
