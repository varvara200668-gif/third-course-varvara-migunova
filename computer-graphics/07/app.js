const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const polygon = [
  { x: 2, y: 1 },
  { x: 7, y: 1 },
  { x: 6, y: 5 },
  { x: 2, y: 4 }
];

function translation(tx, ty) {
  return [[1, 0, tx], [0, 1, ty], [0, 0, 1]];
}

function scaling(sx, sy) {
  return [[sx, 0, 0], [0, sy, 0], [0, 0, 1]];
}

function rotation(degrees) {
  const angle = degrees * Math.PI / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}

function multiplyMatrices(a, b) {
  const result = Array.from({ length: 3 }, () => [0, 0, 0]);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) {
        result[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return result;
}

function transformPoint(matrix, point) {
  return {
    x: matrix[0][0] * point.x + matrix[0][1] * point.y + matrix[0][2],
    y: matrix[1][0] * point.x + matrix[1][1] * point.y + matrix[1][2]
  };
}

function buildMatrix(tx, ty, sx, sy, angle, cx, cy, order) {
  const center = translation(cx, cy);
  const back = translation(-cx, -cy);
  const s = multiplyMatrices(multiplyMatrices(center, scaling(sx, sy)), back);
  const r = multiplyMatrices(multiplyMatrices(center, rotation(angle)), back);
  const t = translation(tx, ty);
  if (order === 'A') return multiplyMatrices(multiplyMatrices(t, r), s);
  return multiplyMatrices(multiplyMatrices(r, t), s);
}

function format(value) {
  return (Math.abs(value) < 0.0005 ? 0 : value).toFixed(3);
}

function addRow(body, values) {
  const row = document.createElement('tr');
  for (const value of values) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.appendChild(cell);
  }
  body.appendChild(row);
}

function draw(transformed, center) {
  const all = [...polygon, ...transformed, center, { x: 0, y: 0 }];
  const xmin = Math.min(...all.map(p => p.x));
  const xmax = Math.max(...all.map(p => p.x));
  const ymin = Math.min(...all.map(p => p.y));
  const ymax = Math.max(...all.map(p => p.y));
  const scale = Math.min(28, (canvas.width - 60) / Math.max(1, xmax - xmin), (canvas.height - 60) / Math.max(1, ymax - ymin));
  const ox = canvas.width / 2 - (xmin / 2 + xmax / 2) * scale;
  const oy = canvas.height / 2 - (ymin / 2 + ymax / 2) * scale;
  const screen = p => ({ x: ox + p.x * scale, y: oy + p.y * scale });
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#ddd';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, oy);
  ctx.lineTo(canvas.width, oy);
  ctx.moveTo(ox, 0);
  ctx.lineTo(ox, canvas.height);
  ctx.stroke();
  ctx.fillStyle = '#555';
  ctx.font = '12px Arial';
  ctx.fillText('X', canvas.width - 16, oy - 6);
  ctx.fillText('Y', ox + 6, canvas.height - 8);
  ctx.fillText('0', ox + 5, oy - 5);

  function contour(points, color, width, dashed) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [5, 4] : []);
    ctx.beginPath();
    points.forEach((point, i) => {
      const p = screen(point);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    points.forEach((point, i) => {
      const p = screen(point);
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.fillText('P' + i + (dashed ? '' : "'"), p.x + 5, p.y + (dashed ? -7 : 14));
    });
  }

  contour(polygon, '#888', 2, true);
  contour(transformed, '#1466cc', 2, false);
  const c = screen(center);
  ctx.fillStyle = '#c22';
  ctx.fillRect(c.x - 4, c.y - 4, 8, 8);
  ctx.fillText('C', c.x + 7, c.y + 15);
}

function apply() {
  const values = ['tx', 'ty', 'sx', 'sy', 'angle', 'cx', 'cy'].map(id => {
    const value = document.getElementById(id).value.trim();
    return value === '' ? NaN : Number(value);
  });
  const message = document.getElementById('message');
  if (!values.every(Number.isFinite)) {
    message.textContent = 'Введите все параметры числами.';
    return;
  }
  const [tx, ty, sx, sy, angle, cx, cy] = values;
  const order = document.getElementById('order').value;
  const matrix = buildMatrix(tx, ty, sx, sy, angle, cx, cy, order);
  const transformed = polygon.map(p => transformPoint(matrix, p));
  if (!matrix.flat().every(Number.isFinite) || !transformed.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) {
    message.textContent = 'Слишком большие параметры.';
    return;
  }
  message.textContent = '';
  document.getElementById('formula').textContent = order === 'A' ? 'M = T · Rс · Sс' : 'M = Rс · T · Sс';
  const matrixBody = document.getElementById('matrix');
  matrixBody.replaceChildren();
  matrix.forEach(row => addRow(matrixBody, row.map(format)));
  const vertexBody = document.getElementById('vertices');
  vertexBody.replaceChildren();
  polygon.forEach((p, i) => addRow(vertexBody, ['P' + i, format(p.x), format(p.y), format(transformed[i].x), format(transformed[i].y)]));
  draw(transformed, { x: cx, y: cy });
}

function reset() {
  const defaults = { tx: 0, ty: 0, sx: 1, sy: 1, angle: 0, cx: 0, cy: 0 };
  Object.entries(defaults).forEach(([id, value]) => document.getElementById(id).value = value);
  document.getElementById('order').value = 'A';
  apply();
}

document.getElementById('apply').addEventListener('click', apply);
document.getElementById('reset').addEventListener('click', reset);
apply();
