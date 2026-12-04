const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const width = 40;
const height = 30;
const scale = 15;

const polygons = [
  { points: [[5, 5], [30, 5], [30, 23], [5, 23]], seed: [10, 10] },
  { points: [[20, 3], [34, 24], [5, 24]], seed: [20, 15] },
  { points: [[10, 4], [28, 4], [35, 15], [20, 25], [5, 15]], seed: [20, 14] },
  { points: [[5, 4], [34, 4], [34, 24], [24, 24], [24, 12], [15, 12], [15, 24], [5, 24]], seed: [10, 10] }
].map(polygon => ({
  points: polygon.points.map(([x, y]) => ({ x, y })),
  seed: polygon.seed
}));

let grid = [];
let visitOrder = [];
let seed = [...polygons[3].seed];
let filled = false;

function emptyGrid() {
  return Array.from({ length: height }, () => Array(width).fill(0));
}

function inGrid(x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < width && y >= 0 && y < height;
}

function putPixel(x, y, value) {
  if (inGrid(x, y)) grid[y][x] = value;
}

function lineBresenham(x1, y1, x2, y2) {
  let x = x1;
  let y = y1;
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const sx = x1 < x2 ? 1 : -1;
  const sy = y1 < y2 ? 1 : -1;
  let error = dx - dy;

  while (true) {
    putPixel(x, y, 1);
    if (x === x2 && y === y2) break;
    const error2 = 2 * error;
    if (error2 > -dy) {
      error -= dy;
      x += sx;
    }
    if (error2 < dx) {
      error += dx;
      y += sy;
    }
  }
}

function buildContour(points, open = false) {
  grid = emptyGrid();
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    lineBresenham(a.x, a.y, b.x, b.y);
  }
  if (open) {
    const a = points[0];
    const b = points[1];
    const x = Math.round((a.x + b.x) / 2);
    const y = Math.round((a.y + b.y) / 2);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) putPixel(x + dx, y + dy, 0);
    }
  }
}

function floodFill(startX, startY) {
  const order = [];
  const queue = [];
  if (inGrid(startX, startY) && grid[startY][startX] === 0) {
    putPixel(startX, startY, 2);
    queue.push({ x: startX, y: startY });
  }
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i];
    order.push({ x, y });
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (inGrid(nx, ny) && grid[ny][nx] === 0) {
        putPixel(nx, ny, 2);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return order;
}

function getIntersections(points, y) {
  const xs = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a.y === b.y) continue;
    const yMin = Math.min(a.y, b.y);
    const yMax = Math.max(a.y, b.y);
    if (y < yMin || y >= yMax) continue;
    const x = a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y);
    xs.push(x);
  }
  xs.sort((a, b) => a - b);
  return xs;
}

function getIntervals(xs) {
  const intervals = [];
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const start = Math.ceil(xs[i]);
    const end = Math.floor(xs[i + 1]);
    if (start <= end) intervals.push([start, end]);
  }
  return intervals;
}

function scanlineFill(points) {
  let rows = 0;
  let checks = 0;
  const yMin = Math.max(0, Math.min(...points.map(p => p.y)));
  const yMax = Math.min(height - 1, Math.max(...points.map(p => p.y)));
  for (let y = yMin; y <= yMax; y++) {
    rows++;
    checks += points.length;
    const xs = getIntersections(points, y);
    for (const [start, end] of getIntervals(xs)) {
      for (let x = Math.max(0, start); x <= Math.min(width - 1, end); x++) {
        if (grid[y][x] === 0) putPixel(x, y, 2);
      }
    }
  }
  return { rows, checks };
}

function countFilled() {
  return grid.reduce((sum, row) => sum + row.filter(value => value === 2).length, 0);
}

function selectedPolygon() {
  return polygons[Number(document.getElementById('polygon').value)];
}

function selectedAlgorithm() {
  return document.getElementById('algorithm').value;
}

function rowNumber() {
  const input = document.getElementById('scan-y');
  const y = Number(input.value);
  return input.value !== '' && Number.isInteger(y) && y >= 0 && y < height ? y : null;
}

function addRow(body, values) {
  const row = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }
  body.append(row);
}

function showRow() {
  const body = document.getElementById('intersections');
  body.replaceChildren();
  const y = rowNumber();
  if (y === null) {
    addRow(body, ['Введите y от 0 до 29', '—', '—']);
    return;
  }
  const xs = getIntersections(selectedPolygon().points, y);
  const intervals = getIntervals(xs);
  addRow(body, [y, xs.map(x => Number(x.toFixed(2))).join(', ') || '—',
    intervals.map(([a, b]) => a + '..' + b).join(', ') || '—']);
}

function render() {
  const step = document.getElementById('step');
  const visible = selectedAlgorithm() === 'flood' && filled ? Number(step.value) : visitOrder.length;
  const shown = new Set(visitOrder.slice(0, visible).map(p => p.y * width + p.x));
  ctx.fillStyle = '#e4e9f0';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = grid[y][x];
      if (value === 2 && selectedAlgorithm() === 'flood' && !shown.has(y * width + x)) value = 0;
      ctx.fillStyle = ['#ffffff', '#222222', '#2456a6'][value];
      ctx.fillRect(x * scale, y * scale, scale - 1, scale - 1);
    }
  }
  if (selectedAlgorithm() === 'flood') {
    ctx.strokeStyle = '#cc2222';
    ctx.lineWidth = 2;
    ctx.strokeRect(seed[0] * scale + 2, seed[1] * scale + 2, scale - 5, scale - 5);
  } else {
    const y = rowNumber();
    if (y !== null) {
      ctx.fillStyle = '#e58a00';
      ctx.fillRect(0, y * scale + scale / 2, canvas.width, 2);
    }
  }
  document.getElementById('step-info').textContent = visible + ' / ' + visitOrder.length;
  document.getElementById('seed-info').textContent = 'Старт: (' + seed.join(', ') + '). Для Flood Fill выберите точку кликом по сетке.';
  showRow();
}

function reset() {
  const open = document.getElementById('open');
  open.disabled = selectedAlgorithm() !== 'flood';
  if (open.disabled) open.checked = false;
  buildContour(selectedPolygon().points, open.checked);
  visitOrder = [];
  filled = false;
  const step = document.getElementById('step');
  step.max = 0;
  step.value = 0;
  step.disabled = true;
  document.getElementById('result').textContent = '';
  render();
}

function fill() {
  reset();
  filled = true;
  if (selectedAlgorithm() === 'flood') {
    visitOrder = floodFill(...seed);
    const step = document.getElementById('step');
    step.max = visitOrder.length;
    step.value = visitOrder.length;
    step.disabled = visitOrder.length === 0;
    document.getElementById('result').textContent = 'Закрашено пикселей: ' + countFilled() + '; обработано клеток: ' + visitOrder.length;
  } else {
    const stats = scanlineFill(selectedPolygon().points);
    document.getElementById('result').textContent = 'Закрашено пикселей: ' + countFilled() + '; строк: ' + stats.rows + '; проверок рёбер: ' + stats.checks;
  }
  render();
}

const tests = [
  [0, 'scanline', 14, false, [10, 10]],
  [1, 'scanline', 15, false, [20, 15]],
  [2, 'scanline', 14, false, [20, 14]],
  [3, 'scanline', 18, false, [10, 10]],
  [0, 'scanline', 5, false, [10, 10]],
  [3, 'scanline', 12, false, [10, 10]],
  [3, 'flood', 18, false, [10, 10]],
  [3, 'flood', 18, false, [1, 1]],
  [3, 'flood', 18, true, [10, 10]]
];

function loadTest() {
  const [polygon, algorithm, y, open, start] = tests[Number(document.getElementById('test').value)];
  document.getElementById('polygon').value = polygon;
  document.getElementById('algorithm').value = algorithm;
  document.getElementById('scan-y').value = y;
  document.getElementById('open').checked = open;
  seed = [...start];
  fill();
}

function compare() {
  const polygon = selectedPolygon();
  const savedGrid = grid;
  buildContour(polygon.points);
  const contour = grid;
  const fresh = () => contour.map(row => row.slice());
  const flood = () => floodFill(...polygon.seed);
  const scan = () => scanlineFill(polygon.points);
  function measure(algorithm) {
    const start = performance.now();
    for (let i = 0; i < 200; i++) {
      grid = fresh();
      algorithm();
    }
    return performance.now() - start;
  }
  grid = fresh();
  const order = flood();
  const floodCount = countFilled();
  grid = fresh();
  const stats = scan();
  const scanCount = countFilled();
  measure(flood);
  measure(scan);
  const body = document.getElementById('times');
  body.replaceChildren();
  const times = [];
  for (let i = 0; i < 5; i++) {
    let a;
    let b;
    if (i % 2 === 0) {
      a = measure(flood);
      b = measure(scan);
    } else {
      b = measure(scan);
      a = measure(flood);
    }
    times.push([a, b]);
    addRow(body, [i + 1, a.toFixed(3), b.toFixed(3)]);
  }
  const mean = index => times.reduce((sum, row) => sum + row[index], 0) / times.length;
  const comparison = document.getElementById('comparison');
  comparison.replaceChildren();
  addRow(comparison, ['Flood Fill', floodCount, order.length + ' клеток', mean(0).toFixed(3)]);
  addRow(comparison, ['Scanline', scanCount, stats.rows + ' строк, ' + stats.checks + ' проверок рёбер', mean(1).toFixed(3)]);
  document.getElementById('compare-info').textContent = 'Одинаковый замкнутый контур, старт внутри. Время включает копирование растра, без отрисовки Canvas. Шаги методов имеют разный смысл.';
  grid = savedGrid;
}

document.getElementById('polygon').addEventListener('change', () => {
  seed = [...selectedPolygon().seed];
  reset();
});
document.getElementById('algorithm').addEventListener('change', reset);
document.getElementById('open').addEventListener('change', reset);
document.getElementById('fill').addEventListener('click', fill);
document.getElementById('reset').addEventListener('click', reset);
document.getElementById('step').addEventListener('input', render);
document.getElementById('scan-y').addEventListener('input', render);
document.getElementById('load-test').addEventListener('click', loadTest);
document.getElementById('compare').addEventListener('click', compare);
canvas.addEventListener('click', event => {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left - canvas.clientLeft) * width / canvas.clientWidth);
  const y = Math.floor((event.clientY - rect.top - canvas.clientTop) * height / canvas.clientHeight);
  if (!inGrid(x, y)) return;
  seed = [x, y];
  reset();
});
reset();
