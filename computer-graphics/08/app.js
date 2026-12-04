const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const near = 0.1;
const orthoScale = 40;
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
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle = '#1466cc';
  ctx.lineWidth = 2;
  let visible = 0;
  let clippedCount = 0;
  for (const [i,j] of model.edges) {
    const a = points[i], b = points[j];
    const clipped = clipEdgeNear(a,b,near);
    if (!clipped) continue;
    const pa = project(clipped[0]), pb = project(clipped[1]);
    if (!pa || !pb) continue;
    if (a.z < near || b.z < near) clippedCount++;
    ctx.beginPath();
    ctx.moveTo(pa.x,pa.y);
    ctx.lineTo(pb.x,pb.y);
    ctx.stroke();
    visible++;
  }
  document.getElementById('status').textContent = `Рёбер после отсечения: ${visible} из ${model.edges.length}. Обрезано ближней плоскостью: ${clippedCount}. near = ${near}.`;
  const index = Number(document.getElementById('vertex').value);
  const original = model.vertices[index];
  const point = points[index];
  const screen = project(point);
  if (screen) {
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(screen.x,screen.y,4,0,2*Math.PI);
    ctx.fill();
  }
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
  const defaults = {angleX: 0, angleY: 0, angleZ: 0, scale: 1, distance: 5, focal: 200, model: 'cube', projection: 'ortho'};
  for (const [id,v] of Object.entries(defaults)) document.getElementById(id).value = v;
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
document.getElementById('vertex').addEventListener('change', drawScene);
document.getElementById('play').addEventListener('click', () => setPlaying(!playing));
document.getElementById('reset').addEventListener('click', reset);
reset();
requestAnimationFrame(frame);
