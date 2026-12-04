const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const tests = [
  [[200, 140], [370, 140], [380, 260], [210, 260]],
  [[20, 140], [100, 140], [100, 260], [20, 260]],
  [[50, 200], [250, 100], [250, 300]],
  [[80, 50], [300, 50], [300, 230], [80, 230]],
  [[50, 50], [550, 50], [550, 350], [50, 350]],
  [[150, 200], [300, 130], [380, 260]],
  [[150, 140], [350, 140], [350, 260], [150, 260]],
  [[80, 120], [500, 120], [500, 200], [300, 200], [300, 330], [80, 330]],
  [[20, 20], [200, 20], [20, 160]]
];

const stageNames = ["Исходный", "LEFT", "RIGHT", "TOP", "BOTTOM"];
let polygon = [];
let stages = [];
let rect = null;

function intersectVertical(a, b, xBoundary) {
  const t = (xBoundary - a.x) / (b.x - a.x);
  return { x: xBoundary, y: a.y + t * (b.y - a.y) };
}

function intersectHorizontal(a, b, yBoundary) {
  const t = (yBoundary - a.y) / (b.y - a.y);
  return { x: a.x + t * (b.x - a.x), y: yBoundary };
}

function clipAgainstBoundary(polygon, isInside, getIntersection) {
  const output = [];
  if (polygon.length === 0) return output;

  let s = polygon[polygon.length - 1];

  for (const p of polygon) {
    const sInside = isInside(s);
    const pInside = isInside(p);

    if (sInside && pInside) {
      output.push(p);
    } else if (sInside && !pInside) {
      output.push(getIntersection(s, p));
    } else if (!sInside && pInside) {
      output.push(getIntersection(s, p));
      output.push(p);
    }

    s = p;
  }

  return output;
}

function clipPolygon(polygon, rect) {
  let result = polygon;
  stages = [result];

  result = clipAgainstBoundary(result, p => p.x >= rect.xmin,
    (a, b) => intersectVertical(a, b, rect.xmin));
  stages.push(result);

  result = clipAgainstBoundary(result, p => p.x <= rect.xmax,
    (a, b) => intersectVertical(a, b, rect.xmax));
  stages.push(result);

  result = clipAgainstBoundary(result, p => p.y >= rect.ymin,
    (a, b) => intersectHorizontal(a, b, rect.ymin));
  stages.push(result);

  result = clipAgainstBoundary(result, p => p.y <= rect.ymax,
    (a, b) => intersectHorizontal(a, b, rect.ymax));
  stages.push(result);

  return result;
}

function readNumber(id) {
  const value = document.getElementById(id).value.trim();
  return value === "" ? NaN : Number(value);
}

function getRect() {
  const r = {
    xmin: readNumber("xmin"),
    xmax: readNumber("xmax"),
    ymin: readNumber("ymin"),
    ymax: readNumber("ymax")
  };

  if (!Object.values(r).every(Number.isFinite) ||
      r.xmin >= r.xmax || r.ymin >= r.ymax) {
    document.getElementById("message").textContent =
      "Ошибка: проверьте границы окна (xmin < xmax, ymin < ymax).";
    return null;
  }

  document.getElementById("message").textContent = "";
  return r;
}

function drawPolygon(points, color, width) {
  if (points.length === 0) return;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);

  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }

  ctx.closePath();
  ctx.stroke();

  for (const p of points) {
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
}

function drawStage() {
  if (rect === null || stages.length === 0) return;

  const index = Number(document.getElementById("stage").value);
  const points = stages[index];

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawPolygon(polygon, "#aaaaaa", 2);

  ctx.strokeStyle = "#222";
  ctx.lineWidth = 2;
  ctx.strokeRect(rect.xmin, rect.ymin,
    rect.xmax - rect.xmin, rect.ymax - rect.ymin);

  drawPolygon(points, "#1466cc", 3);

  document.getElementById("result").textContent =
    "Этап: " + stageNames[index] + ". Число вершин: " + points.length +
    (points.length === 0 ? ". Многоугольник полностью исключён." : ".");
}

function formatNumber(value) {
  return String(Number(value.toFixed(2)));
}

function showSteps() {
  const body = document.getElementById("stepsBody");
  body.replaceChildren();

  stages.forEach((points, i) => {
    const row = document.createElement("tr");
    const coordinates = points.map(p =>
      "(" + formatNumber(p.x) + "; " + formatNumber(p.y) + ")").join(", ");

    for (const value of [stageNames[i], points.length, coordinates || "—"]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }

    body.appendChild(row);
  });
}

function showClip() {
  const nextRect = getRect();
  if (nextRect === null) return;

  rect = nextRect;
  clipPolygon(polygon, rect);
  document.getElementById("stage").value = "4";
  showSteps();
  drawStage();
}

function loadTest() {
  const index = Number(document.getElementById("test").value);
  polygon = tests[index].map(([x, y]) => ({ x, y }));
  document.getElementById("xmin").value = 150;
  document.getElementById("xmax").value = 450;
  document.getElementById("ymin").value = 100;
  document.getElementById("ymax").value = 300;
  showClip();
}

document.getElementById("loadTest").addEventListener("click", loadTest);
document.getElementById("clip").addEventListener("click", showClip);
document.getElementById("stage").addEventListener("change", drawStage);

loadTest();
