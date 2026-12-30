'use strict';
const $ = id => document.getElementById(id),
  NS = 'http://www.w3.org/2000/svg',
  EPS = 1e-8,
  MAX = 300;
const fmt = (n, d = 2) => Number(n).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d });
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;
const norm = a => ((a % 360) + 360) % 360;
const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const defaultCode = id => 'S' + String(id).padStart(3, '0');
const code = id => project.stands.find(s => s.id === id)?.code || defaultCode(id);
const svg = $('map');
function make(tag, attrs = {}, parent) {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  if (parent) parent.appendChild(el);
  return el;
}
for (const [x, y, r] of [
  [10, 13, 1.1],
  [18, 8, 0.9],
  [30, 8, 1.1],
  [77, 8, 1],
  [91, 9, 1.2],
  [106, 15, 1.3],
  [110, 22, 0.9],
  [8, 28, 1.1],
  [10, 34, 0.8],
  [34, 32, 0.9],
  [51, 26, 1.2],
  [60, 22, 0.9],
  [88, 25, 0.85],
  [111, 44, 1.1],
  [110, 52, 0.95],
  [102, 58, 0.8],
  [105, 64, 1.2],
  [94, 70, 1],
  [82, 73, 0.9],
  [74, 69, 0.8],
  [55, 71, 1.2],
  [46, 70, 0.85],
  [16, 66, 1],
  [10, 58, 1.1],
  [28, 55, 0.85],
  [44, 59, 0.85],
])
  make('use', { href: '#tree', transform: `translate(${x} ${y}) scale(${r})` }, $('trees'));
function demo() {
  const data = [
    [18, 17, 6, 3, -12],
    [28, 15, 5, 3, -7],
    [38, 15, 6, 4, 0],
    [53, 13, 4, 4, 10],
    [62, 13, 6, 3, 8],
    [72, 14, 6, 4, 10],
    [82, 16, 5, 3, 17],
    [91, 19, 6, 3, 25],
    [19, 28, 4, 4, -10],
    [26, 27, 6, 3, 0],
    [38, 26, 5, 3, 12],
    [46, 32, 6, 3, 5],
    [60, 33, 6, 3, 0],
    [69, 31, 4, 4, -5],
    [78, 29, 6, 3, -12],
    [86, 34, 5, 3, -18],
    [15, 51, 5, 3, 15],
    [23, 52, 6, 3, 5],
    [34, 50, 6, 4, -3],
    [44, 51, 5, 3, 6],
    [55, 51, 6, 4, 12],
    [79, 48, 6, 4, 5],
    [89, 46, 5, 3, -8],
    [98, 44, 6, 3, -15],
    [22, 61, 4, 4, 0],
    [34, 61, 6, 3, 0],
    [52, 62, 6, 4, 8],
    [62, 60, 4, 3, -12],
    [79, 59, 6, 4, 0],
    [84.5, 59, 4, 4, 0],
    [15, 17, 3, 3, 0],
  ];
  return {
    version: 2,
    background: null,
    prefix: '',
    name: 'Parco dimostrativo — Edizione 01',
    minimum: 1.5,
    nextId: data.length + 1,
    stands: data.map(([x, y, w, h, a], i) => ({
      id: i + 1,
      x,
      y,
      w,
      h,
      a: norm(a),
      name: '',
      code: defaultCode(i + 1),
      locked: false,
    })),
  };
}
let group = new Set([1]),
  boxMode = false,
  viewRotation = null;
let project = demo(),
  selected = 1,
  history = [],
  future = [],
  view = { x: 0, y: 0, w: 120, h: 80 },
  mode = 'select',
  drag = null,
  analysis = null,
  toastTimer,
  scheduled = false;
// Exact distance between two oriented rectangular footprints. SAT detects intersection;
// otherwise a minimum over vertex-to-edge projections gives the Euclidean distance.
function geom(s) {
  const r = (s.a * Math.PI) / 180,
    u = [Math.cos(r), Math.sin(r)],
    v = [-u[1], u[0]],
    p = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => [
      s.x + ((i * s.w) / 2) * u[0] + ((j * s.h) / 2) * v[0],
      s.y + ((i * s.w) / 2) * u[1] + ((j * s.h) / 2) * v[1],
    ]);
  return {
    s,
    u,
    v,
    p,
    minX: Math.min(...p.map(q => q[0])),
    maxX: Math.max(...p.map(q => q[0])),
    minY: Math.min(...p.map(q => q[1])),
    maxY: Math.max(...p.map(q => q[1])),
  };
}
function bboxDistance(a, b) {
  return Math.hypot(Math.max(0, a.minX - b.maxX, b.minX - a.maxX), Math.max(0, a.minY - b.maxY, b.minY - a.maxY));
}
function projection(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  const q = [a[0] + t * dx, a[1] + t * dy];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q };
}
function distance(a, b) {
  const dx = b.s.x - a.s.x,
    dy = b.s.y - a.s.y;
  let separated = false;
  for (const axis of [a.u, a.v, b.u, b.v]) {
    const rad = g =>
      (g.s.w / 2) * Math.abs(g.u[0] * axis[0] + g.u[1] * axis[1]) +
      (g.s.h / 2) * Math.abs(g.v[0] * axis[0] + g.v[1] * axis[1]);
    if (Math.abs(dx * axis[0] + dy * axis[1]) > rad(a) + rad(b) + EPS) {
      separated = true;
      break;
    }
  }
  if (!separated) return { d: 0, p: [a.s.x, a.s.y], q: [b.s.x, b.s.y] };
  let best = { d: Infinity };
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      let t = projection(a.p[i], b.p[j], b.p[(j + 1) % 4]);
      if (t.d < best.d) best = { d: t.d, p: a.p[i], q: t.q };
      t = projection(b.p[i], a.p[j], a.p[(j + 1) % 4]);
      if (t.d < best.d) best = { d: t.d, p: t.q, q: b.p[i] };
    }
  return best;
}
function assess() {
  const gs = project.stands.map(geom),
    bad = [],
    ids = new Set(),
    // The "nearest stand" hint only makes sense for a single selected stand.
    focus = group.size === 1 ? selected : null;
  let near = null;
  for (let i = 0; i < gs.length; i++)
    for (let j = i + 1; j < gs.length; j++) {
      const a = gs[i],
        b = gs[j],
        lower = bboxDistance(a, b),
        hasSelected = focus != null && (a.s.id === focus || b.s.id === focus);
      if (lower >= project.minimum + EPS && (!hasSelected || (near && lower > near.d + EPS))) continue;
      const d = distance(a, b),
        rec = { a: a.s.id, b: b.s.id, ...d };
      if (d.d < project.minimum - EPS) {
        bad.push(rec);
        ids.add(rec.a);
        ids.add(rec.b);
      }
      if (hasSelected && (!near || d.d < near.d)) near = rec;
    }
  bad.sort((a, b) => a.d - b.d || a.a - b.a || a.b - b.b);
  // Stands crossing the edge of the plan, even partly (1 cm tolerance): a warning apart from the distance rule.
  const { w, h } = bounds(),
    tol = 0.01,
    outside = new Set(
      gs.filter(g => g.minX < -tol || g.minY < -tol || g.maxX > w + tol || g.maxY > h + tol).map(g => g.s.id),
    );
  return { gs, bad, ids, near, outside };
}
function snapshot(p = project) {
  return { ...p, background: p.background ? { ...p.background } : null, stands: p.stands.map(s => ({ ...s })) };
}
function pushHistory(p) {
  history.push(p);
  if (history.length > 40) history.shift();
  future = [];
}
function saveHistory() {
  pushHistory(snapshot());
  $('undo').disabled = false;
  $('redo').disabled = true;
}
function notify(s) {
  $('toast').textContent = s;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2600);
}
function current() {
  return project.stands.find(s => s.id === selected);
}
function bounds() {
  const b = project.background;
  return b ? { w: b.pw * b.scale, h: b.ph * b.scale } : { w: 120, h: 80 };
}
function rotated(p, a = project.viewAngle || 0) {
  const r = (a * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}
function rectViewBounds(points) {
  const ps = points.map(p => rotated({ x: p[0], y: p[1] }));
  return {
    minX: Math.min(...ps.map(p => p.x)),
    maxX: Math.max(...ps.map(p => p.x)),
    minY: Math.min(...ps.map(p => p.y)),
    maxY: Math.max(...ps.map(p => p.y)),
  };
}
function fitted() {
  const b = bounds(),
    r = rectViewBounds([[0, 0], [b.w, 0], [b.w, b.h], [0, b.h], ...project.stands.flatMap(s => geom(s).p)]),
    w = Math.max(r.maxX - r.minX, (r.maxY - r.minY) * 1.5, 1) * 1.04,
    h = w / 1.5;
  return { x: (r.minX + r.maxX - w) / 2, y: (r.minY + r.maxY - h) / 2, w, h };
}
function cameraDraw() {
  const a = project.viewAngle || 0;
  $('world').setAttribute('transform', `rotate(${a})`);
  $('viewAngle').value = round(a, 2);
}
function rotateView(a, record = true) {
  if (!Number.isFinite(a)) return;
  const old = project.viewAngle || 0,
    a2 = round(norm(a), 2) % 360;
  if (a2 === old) return;
  const center = rotated({ x: view.x + view.w / 2, y: view.y + view.h / 2 }, -old);
  if (record) saveHistory();
  project.viewAngle = a2;
  cameraDraw();
  const p = rotated(center, a2);
  setView({ ...view, x: p.x - view.w / 2, y: p.y - view.h / 2 });
  mapDraw();
  drawMeasure();
  refreshGroup();
  if (record) queueBackup();
}
function screenPoint(e) {
  const p = svg.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  return p.matrixTransform(svg.getScreenCTM().inverse());
}
// Metres per screen pixel, exposed to CSS so that distance labels and dots keep a fixed on-screen size.
function updatePixelSize() {
  svg.style.setProperty('--px', 1 / (svg.getScreenCTM()?.a || 1));
}
function setView(v) {
  view = v;
  svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
  updatePixelSize();
  $('zoomLabel').textContent = Math.round((fitted().w / v.w) * 100) + '%';
  $('fineGrid').setAttribute('visibility', $('grid').checked && v.w < 46 ? 'visible' : 'hidden');
  if (analysis) drawHandle();
  overviewView();
}
function fit() {
  setView(fitted());
}
function zoom(f, center) {
  const w = Math.max(0.5, Math.min(Math.max(300, fitted().w * 5), view.w * f)),
    scale = w / view.w,
    h = view.h * scale,
    p = center || { x: view.x + view.w / 2, y: view.y + view.h / 2 };
  setView({ x: p.x - (p.x - view.x) * scale, y: p.y - (p.y - view.y) * scale, w, h });
}
function point(e) {
  return rotated(screenPoint(e), -(project.viewAngle || 0));
}
function modeSet(m) {
  mode = m;
  if (m !== 'select') boxMode = false;
  svg.classList.toggle('boxmode', boxMode);
  svg.classList.toggle('pan', m === 'pan');
  svg.classList.toggle('tool', m === 'calibrate' || m === 'measure' || (m === 'spacing' && spacing?.ref == null));
  for (const [id, on] of [
    ['selectMode', m === 'select' && !boxMode],
    ['boxMode', boxMode],
    ['panMode', m === 'pan'],
    ['measure', m === 'measure'],
    ['calibrate', m === 'calibrate'],
  ]) {
    $(id).classList.toggle('active', on);
    $(id).setAttribute('aria-pressed', on);
  }
  updateNote();
  if (analysis) drawHandle();
  updateMultiBar();
}
function mapDraw() {
  const { ids, bad, near } = analysis,
    bl = $('bufferLayer'),
    sl = $('standLayer'),
    ll = $('lineLayer'),
    labels = $('labelLayer');
  bl.replaceChildren();
  sl.replaceChildren();
  ll.replaceChildren();
  labels.replaceChildren();
  const ordered = [...project.stands].sort((a, b) => Number(group.has(a.id)) - Number(group.has(b.id)));
  for (const s of ordered) {
    const invalid = ids.has(s.id),
      tr = `translate(${s.x} ${s.y}) rotate(${s.a})`,
      m = project.minimum;
    if ($('buffers').checked)
      make(
        'rect',
        {
          x: -(s.w + m) / 2,
          y: -(s.h + m) / 2,
          width: s.w + m,
          height: s.h + m,
          rx: m / 2,
          transform: tr,
          'data-id': s.id,
          class: 'buffer' + (invalid ? ' invalid' : ''),
        },
        bl,
      );
    const g = make(
      'g',
      {
        class:
          'stand' +
          (invalid ? ' invalid' : '') +
          (group.has(s.id) ? ' selected' : '') +
          (s.color ? ' custom' : '') +
          (s.locked ? ' locked' : ''),
        'data-id': s.id,
        transform: tr,
        style: s.color ? '--stand-color:' + s.color : '',
      },
      sl,
    );
    make('rect', { x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, rx: 0, class: 'foot' }, g);
    if (analysis.outside.has(s.id))
      make('rect', { x: -s.w / 2, y: -s.h / 2, width: s.w, height: s.h, class: 'outsidemark' }, g);
    const tip = make('title', {}, g);
    tip.textContent = `${code(s.id)} ${s.name} · ${fmt(s.w, 1)} × ${fmt(s.h, 1)} m`;
    const label = make(
      'text',
      { x: s.x, y: s.y + 0.45, 'data-id': s.id, class: 'standlabel' + (invalid ? ' invalid' : '') },
      labels,
    );
    label.setAttribute('transform', `rotate(${-(project.viewAngle || 0)} ${s.x} ${s.y})`);
    label.textContent = code(s.id) + (s.locked ? ' •' : '');
    label.setAttribute('font-size', Math.min(1.65, Math.max(0.35, s.w / (Math.max(code(s.id).length, 3) * 0.65))));
    label.style.fontSize = label.getAttribute('font-size') + 'px';
    if (Math.min(s.w, s.h) >= 3.5) {
      const dim = make('tspan', { x: s.x, dy: '1.05', class: 'standdim' }, label);
      dim.textContent = `${round(s.w, 1)}×${round(s.h, 1)}`;
    }
  }
  // Violations: segment between the closest points (centres when overlapping), end dots and a distance label.
  // The selected stand's nearest-neighbour hint is drawn only when compliant, so that the checkbox alone
  // controls every red marker on the map.
  if ($('lines').checked) for (const p of bad.slice(0, 160)) drawGap(p, true, ll, labels);
  if (near && !spacing?.ref && near.d >= project.minimum - EPS) drawGap(near, false, ll, labels);
  drawSpacing();
  drawHandle();
  applyDim();
  overviewDraw();
}
function drawGap(p, isBad, lineLayer, labelLayer) {
  const overlap = p.d < EPS;
  make('line', { x1: p.p[0], y1: p.p[1], x2: p.q[0], y2: p.q[1], class: isBad ? 'violine' : 'nearline' }, lineLayer);
  if (isBad && !overlap)
    for (const [x, y] of [p.p, p.q]) make('circle', { cx: x, cy: y, r: 0.22, class: 'viodot' }, lineLayer);
  gapLabel(p, isBad ? 'bad' : '', overlap ? 'sovrapposti' : fmt(p.d) + ' m', labelLayer);
}
// Upright label just above the middle of a distance line.
function gapLabel(p, cls, text, layer) {
  const x = (p.p[0] + p.q[0]) / 2,
    y = (p.p[1] + p.q[1]) / 2,
    transform = `rotate(${-(project.viewAngle || 0)} ${x} ${y})`;
  make('text', { x, y, dy: '-0.7em', class: 'neartext ' + cls, transform }, layer).textContent = text;
}
// Re-render a list of buttons without losing keyboard focus on the item the user was on.
function renderKeepingFocus(container, html, attr) {
  const active = document.activeElement,
    key = container.contains(active) ? active.getAttribute(attr) : null;
  container.innerHTML = html;
  if (key != null) {
    const again = [...container.querySelectorAll(`[${attr}]`)].find(el => el.getAttribute(attr) === key);
    if (again) again.focus({ preventScroll: true });
  }
}
// Right panel tabs. Between 651 and 950 px the three sections sit side by side and the tabs are hidden (CSS).
const TABS = { select: 'Select', check: 'Check', list: 'List' };
function showTab(name) {
  for (const [key, id] of Object.entries(TABS)) {
    const on = key === name;
    $('pane' + id).classList.toggle('active', on);
    $('tab' + id).setAttribute('aria-selected', on);
    $('tab' + id).tabIndex = on ? 0 : -1;
  }
}
for (const [key, id] of Object.entries(TABS)) $('tab' + id).onclick = () => showTab(key);
$('tabs').addEventListener('keydown', e => {
  const keys = Object.keys(TABS),
    i = keys.findIndex(k => $('tab' + TABS[k]) === document.activeElement),
    to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: keys.length - 1 }[e.key];
  if (i < 0 || to === undefined) return;
  // Do not let the global shortcuts move the selected stand.
  e.preventDefault();
  e.stopPropagation();
  const next = keys[(to + keys.length) % keys.length];
  showTab(next);
  $('tab' + TABS[next]).focus();
});
function violationsDraw() {
  const bad = analysis.bad;
  renderKeepingFocus(
    $('violations'),
    bad
      .slice(0, 200)
      .map(
        p =>
          `<button type="button" class="violation" data-pair="${p.a}-${p.b}" data-a="${p.a}" data-b="${p.b}"><span>${esc(code(p.a))} ↔ ${esc(code(p.b))}</span><strong>${fmt(p.d)} m</strong></button>`,
      )
      .join('') + (bad.length > 200 ? `<p class="small">Prime 200 violazioni su ${bad.length}.</p>` : ''),
    'data-pair',
  );
  renderKeepingFocus(
    $('outside'),
    [...analysis.outside]
      .map(
        id =>
          `<button type="button" class="violation outside" data-id="${id}"><span>${esc(code(id))}</span><strong>fuori dalla planimetria</strong></button>`,
      )
      .join(''),
    'data-id',
  );
}
$('outside').onclick = e => {
  const b = e.target.closest('[data-id]');
  if (!b) return;
  select(+b.dataset.id);
  focusStands([+b.dataset.id]);
};
function listDraw() {
  updateSectors();
  updateFilterBadge();
  const list = $('standList'),
    filtered = filteredStands();
  $('listCount').textContent = `${filtered.length}/${project.stands.length}`;
  renderKeepingFocus(
    list,
    filtered
      .map(
        s =>
          `<button type="button" class="standentry${analysis.ids.has(s.id) ? ' invalid' : ''}${group.has(s.id) ? ' selected' : ''}" data-id="${s.id}" aria-pressed="${group.has(s.id)}" title="${esc(s.name || code(s.id))}"><span><strong>${esc(code(s.id))}${s.locked ? ' •' : ''}</strong>${s.name ? ' · ' + esc(s.name) : ''}</span><span>${fmt(s.w, 1)}×${fmt(s.h, 1)}</span></button>`,
      )
      .join('') || '<p class="small">Nessuno stand trovato.</p>',
    'data-id',
  );
  $('focusResults').disabled = $('selectResults').disabled = !filtered.length;
  $('focusSelection').disabled = !group.size;
  applyDim();
}
function inspectorDraw() {
  const s = current(),
    n = group.size;
  // The selection panel is contextual: guidance (0), inspector (1) or group tools (2+).
  $('noSelection').classList.toggle('hidden', n > 0);
  $('inspector').classList.toggle('hidden', !s || n !== 1);
  $('groupSection').classList.toggle('hidden', n < 2);
  $('selectedId').textContent = n > 1 ? n + ' stand selezionati' : s ? code(s.id) : 'nessuno stand';
  if (!s || n !== 1) return;
  $('standColor').value = s.color || '#6897af';
  $('editCode').value = s.code || defaultCode(s.id);
  $('lockStand').checked = !!s.locked;
  for (const id of ['editW', 'editH', 'editX', 'editY', 'editA', 'rotLeft', 'rotRight', 'delete'])
    $(id).disabled = !!s.locked;
  $('spaceFrom').disabled = !!s.locked || project.stands.length < 2 || !!spacing;
  $('delete').disabled ||= !!spacing;
  for (const [id, key] of [
    ['exhibitor', 'name'],
    ['editW', 'w'],
    ['editH', 'h'],
    ['editX', 'x'],
    ['editY', 'y'],
    ['editA', 'a'],
  ])
    if (document.activeElement !== $(id)) $(id).value = key === 'name' ? s[key] : round(s[key], 2);
  const p = analysis.near,
    e = $('nearest');
  if (!p) {
    e.className = 'status neutral';
    e.textContent = 'Nessun altro stand presente.';
  } else {
    const bad = p.d < project.minimum - EPS,
      other = p.a === s.id ? p.b : p.a;
    e.className = 'status' + (bad ? ' bad' : '');
    e.innerHTML = `<strong>${bad ? 'Distanza insufficiente' : 'Distanza rispettata'}</strong><br>Vicino: ${esc(code(other))} · ${fmt(p.d)} m${bad ? '<br>Mancano ' + fmt(project.minimum - p.d) + ' m' : ''}`;
  }
}
const outsideText = () => `${analysis.outside.size} stand fuori dalla planimetria`;
function refresh({ fast = false } = {}) {
  if (!fast) queueBackup();
  group = new Set([...group].filter(id => project.stands.some(s => s.id === id)));
  if (selected != null && !group.has(selected)) group = new Set([selected]);
  if (!current()) {
    selected = [...group][0] ?? null;
  }
  refreshGroup();
  analysis = assess();
  mapDraw();
  inspectorDraw();
  const n = project.stands.length,
    b = analysis.bad.length,
    out = analysis.outside.size;
  $('count').textContent = n;
  $('area').textContent = fmt(
    project.stands.reduce((a, s) => a + s.w * s.h, 0),
    1,
  );
  $('badCount').textContent = b;
  $('outLegend').classList.toggle('hidden', !out);
  $('checkBadge').textContent = b + out;
  $('checkBadge').className = 'badge' + (b ? '' : out ? ' warn' : ' hidden');
  $('badStands').textContent = analysis.ids.size;
  $('badMetric').className = 'metric ' + (b ? 'bad' : 'good');
  $('limitLabel').textContent = '≥ ' + fmt(project.minimum) + ' m';
  const status = $('overall');
  status.className = 'status' + (b ? ' bad' : out ? ' warn' : n < 2 ? ' neutral' : '');
  status.textContent = b
    ? `${b} coppie non conformi · ${analysis.ids.size} stand coinvolti${out ? ' · ' + outsideText() : ''}`
    : out
      ? (n < 2 ? '' : 'Distanze conformi · ') + outsideText()
      : n < 2
        ? 'Servono almeno due stand per verificare le distanze.'
        : 'Tutte le distanze tra stand sono conformi.';
  $('undo').disabled = !history.length;
  $('redo').disabled = !future.length;
  if (!fast) {
    violationsDraw();
    listDraw();
  } else if (scheduled === false) {
    // During drags the side lists are refreshed at most once per frame.
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      listDraw();
      violationsDraw();
    });
  }
}
function syncProject() {
  cameraDraw();
  $('projectName').value = project.name;
  $('minimum').value = project.minimum;
  $('prefix').value = project.prefix || '';
  drawBackground();
  refresh();
}
function select(id, toggle = false) {
  if (spacing && (toggle || id !== spacing.id)) finishSpacing(true);
  if (toggle && id != null) {
    if (group.has(id)) group.delete(id);
    else group.add(id);
    selected = [...group][0] ?? null;
  } else {
    selected = id;
    group = new Set(id == null ? [] : [id]);
  }
  refresh();
}
function edit(key, value) {
  const s = current();
  if (!s || s[key] === value) return;
  if (s.locked && ['x', 'y', 'w', 'h', 'a'].includes(key)) {
    notify('Stand bloccato.');
    return;
  }
  saveHistory();
  s[key] = value;
  // During «Distanzia» every geometric change keeps the stand at the chosen distance from the reference.
  if (spacing?.ref != null && ['x', 'y', 'w', 'h', 'a'].includes(key)) spacingFit();
  refresh();
}
function validNumber(el, min, max) {
  const n = el.valueAsNumber;
  if (!Number.isFinite(n) || n < min || n > max) {
    notify(`Valore non valido: inserire un numero tra ${min} e ${max}.`);
    return null;
  }
  return n;
}
function positionFree(s) {
  const g = geom(s);
  return project.stands.every(t => {
    const h = geom(t);
    return bboxDistance(g, h) >= project.minimum + EPS || distance(g, h).d >= project.minimum - EPS;
  });
}
function findSpot(s) {
  if (positionFree(s)) return s;
  const b = bounds(),
    step = Math.max(1, Math.min(4, Math.max(b.w, b.h) / 30)),
    candidates = [];
  for (let i = 0; i < 1200; i++) {
    const ring = Math.ceil(Math.sqrt(i + 1)),
      angle = i * 2.399963;
    const x = round(s.x + Math.cos(angle) * ring * step),
      y = round(s.y + Math.sin(angle) * ring * step);
    if (x - s.w / 2 >= 0 && x + s.w / 2 <= b.w && y - s.h / 2 >= 0 && y + s.h / 2 <= b.h) candidates.push([x, y]);
  }
  for (const [x, y] of candidates) {
    const t = { ...s, x, y };
    if (positionFree(t)) return t;
  }
  return s;
}
// Commercial numbering is independent of internal IDs. Reuse the first free
// positive number in the current series, including manually assigned padded codes.
function nextCode() {
  const prefix = (project.prefix || '').trim().replace(/-+$/, '');
  const stem = (prefix ? prefix + '-' : 'S').toUpperCase();
  const used = new Set();
  for (const s of project.stands) {
    const c = (s.code || defaultCode(s.id)).trim().toUpperCase();
    if (!c.startsWith(stem)) continue;
    const tail = c.slice(stem.length);
    if (/^[0-9]+$/.test(tail)) {
      const n = Number(tail);
      if (Number.isSafeInteger(n) && n > 0) used.add(n);
    }
  }
  let n = 1;
  while (used.has(n)) n++;
  return prefix ? prefix + '-' + n : defaultCode(n);
}
function add(w, h, source) {
  if (project.stands.length >= MAX) {
    notify('Limite del prototipo: 300 stand.');
    return;
  }
  saveHistory();
  let s = {
    id: project.nextId++,
    x: round(rotated({ x: view.x + view.w / 2, y: view.y + view.h / 2 }, -(project.viewAngle || 0)).x),
    y: round(rotated({ x: view.x + view.w / 2, y: view.y + view.h / 2 }, -(project.viewAngle || 0)).y),
    w,
    h,
    a: 0,
    name: '',
    locked: false,
  };
  s.code = nextCode();
  if (source) {
    // Place the copy next to the source along its own width axis, so rotated stands duplicate correctly.
    // Like "Duplica in serie", the copy is unlocked and has no exhibitor.
    const r = (source.a * Math.PI) / 180,
      d = source.w + project.minimum;
    s = {
      ...s,
      x: round(source.x + Math.cos(r) * d),
      y: round(source.y + Math.sin(r) * d),
      a: source.a,
      color: source.color || null,
    };
  }
  s = findSpot(s);
  project.stands.push(s);
  selected = s.id;
  group = new Set([s.id]);
  modeSet('select');
  showTab('select');
  const vp = rotated(s);
  if (vp.x < view.x || vp.x > view.x + view.w || vp.y < view.y || vp.y > view.y + view.h)
    setView({ ...view, x: vp.x - view.w / 2, y: vp.y - view.h / 2 });
  refresh();
  notify(
    source
      ? `${code(s.id)} creato come copia di ${code(source.id)}.`
      : `${code(s.id)} aggiunto. Trascinalo nella posizione desiderata.`,
  );
}
function restore(p) {
  const a = bounds(),
    oldAngle = project.viewAngle || 0;
  project = p;
  const b = bounds();
  if (!current()) selected = null;
  group = new Set(selected == null ? [] : [selected]);
  clearTool();
  syncProject();
  if (a.w !== b.w || a.h !== b.h || oldAngle !== (project.viewAngle || 0)) fit();
}
function undo() {
  if (spacing) return finishSpacing(true);
  if (!history.length || drag || keyRotation || viewRotation) return;
  future.push(snapshot());
  restore(history.pop());
  notify('Ultima modifica annullata.');
}
function redo() {
  if (spacing) return finishSpacing(true);
  if (!future.length || drag || keyRotation || viewRotation) return;
  history.push(snapshot());
  restore(future.pop());
  notify('Modifica ripristinata.');
}
let toolPoints = [],
  measureResult = null,
  keyRotation = null,
  spaceDown = false,
  calRefs = [],
  pendingRef = null;
const MAX_REFS = 50;
const COARSE_POINTER = window.matchMedia?.('(pointer: coarse)').matches ?? false;
function drawHandle() {
  const layer = $('handleLayer');
  layer.replaceChildren();
  const s = current();
  if (
    !s ||
    s.locked ||
    group.size !== 1 ||
    boxMode ||
    !(mode === 'select' || (mode === 'spacing' && spacing?.ref != null))
  )
    return;
  const px = 1 / (svg.getScreenCTM()?.a || 1),
    r = Math.max(0.08, (COARSE_POINTER ? 12 : 7) * px),
    gap = (COARSE_POINTER ? 32 : 25) * px;
  const g = make('g', { transform: `translate(${s.x} ${s.y}) rotate(${s.a})` }, layer);
  make('line', { x1: 0, y1: -s.h / 2, x2: 0, y2: -s.h / 2 - gap, class: 'rotatearm' }, g);
  make('circle', { cx: 0, cy: -s.h / 2 - gap, r, class: 'rotatehandle', 'data-rotate': s.id }, g);
  make(
    'circle',
    { cx: s.x, cy: s.y, r: 2.5 * px, fill: 'white', stroke: '#173b57', 'stroke-width': px, 'pointer-events': 'none' },
    layer,
  );
}
function angleAt(p, s) {
  return (Math.atan2(p.y - s.y, p.x - s.x) * 180) / Math.PI;
}
function rotateAt(p, op) {
  const s = current();
  if (!s || s.locked || Math.hypot(p.x - s.x, p.y - s.y) < 0.001) return;
  const delta = angleAt(p, s) - op.startAngle,
    step = Number($('snap').value);
  let a = norm(op.base + delta);
  a = norm(round(step ? Math.round(a / step) * step : a, 2));
  if (a !== s.a) {
    s.a = a;
    if (spacing?.ref) spacingFit();
    op.moved = true;
    refresh({ fast: true });
  }
}
function beginRotate(p) {
  const s = current();
  return { original: snapshot(), base: s.a, startAngle: angleAt(p, s), moved: false };
}
function finishKey(cancel = false) {
  if (!keyRotation) return;
  const op = keyRotation;
  keyRotation = null;
  if (cancel && op.moved) {
    project = op.original;
    if (spacing) spacing.project = project;
  } else if (op.moved) pushHistory(op.original);
  refresh();
  updateNote();
}
function updateNote() {
  const n = $('toolNote'),
    b = project.background;
  n.className = 'toolnote' + (b && !b.calibrated ? ' warn' : '');
  n.textContent =
    mode === 'spacing'
      ? spacing?.ref == null
        ? `Distanzia ${spacing ? code(spacing.id) : ''}: clicca lo stand di riferimento sulla mappa o nell’elenco · Esc per annullare`
        : `Trascina: ${code(spacing.id)} scorre attorno a ${code(spacing.ref)} · R o maniglia: ruota · Alt: senza allineamenti · Invio conferma · Esc annulla`
      : mode === 'calibrate'
        ? `Calibrazione: clicca il ${toolPoints.length ? 'secondo' : 'primo'} punto noto. ${calRefs.length} misure raccolte. Esc per uscire senza applicare.`
        : mode === 'measure'
          ? `Righello: clicca il ${toolPoints.length ? 'secondo' : 'primo'} punto. ${measureResult ? 'Ultima distanza: ' + fmt(measureResult.d) + ' m. ' : ''}Esc per uscire.`
          : mode === 'pan'
            ? 'Sposta mappa: trascina per navigare · tieni R e muovi il mouse per ruotare la vista'
            : boxMode
              ? 'Riquadro: trascina per selezionare gli stand · Ctrl/Cmd aggiunge alla selezione'
              : keyRotation
                ? 'Rotazione R attiva · centro fisso · rilascia R per confermare'
                : b && !b.calibrated
                  ? 'Scala provvisoria: calibra la planimetria prima di posizionare gli stand.'
                  : 'Trascina gli stand · R o maniglia per ruotare · rotella per lo zoom · Spazio + trascina per navigare · ? per la guida';
}
function drawMeasure() {
  const l = $('measurementLayer');
  l.replaceChildren();
  const px = 1 / (svg.getScreenCTM()?.a || 1);
  if (mode === 'calibrate' && project.background) {
    const k = project.background.scale;
    calRefs.forEach((r, i) => {
      const [x1, y1, x2, y2] = [r.ax * k, r.ay * k, r.bx * k, r.by * k];
      make(
        'line',
        { x1, y1, x2, y2, stroke: '#087b68', 'stroke-width': 2 * px, 'stroke-dasharray': `${5 * px} ${3 * px}` },
        l,
      );
      for (const [x, y] of [
        [x1, y1],
        [x2, y2],
      ])
        make('circle', { cx: x, cy: y, r: 3.5 * px, fill: '#087b68', stroke: 'white', 'stroke-width': px }, l);
      const t = make(
        'text',
        {
          x: (x1 + x2) / 2,
          y: (y1 + y2) / 2 - 8 * px,
          'font-size': 12 * px,
          'text-anchor': 'middle',
          fill: '#075f51',
          stroke: 'white',
          'stroke-width': 3 * px,
          'paint-order': 'stroke',
        },
        l,
      );
      t.setAttribute('transform', `rotate(${-(project.viewAngle || 0)} ${(x1 + x2) / 2} ${(y1 + y2) / 2 - 8 * px})`);
      t.textContent = `#${i + 1} · ${fmt(r.meters)} m`;
    });
  }
  const points = measureResult ? [measureResult.a, measureResult.b] : toolPoints;
  for (const p of points)
    make('circle', { cx: p.x, cy: p.y, r: 4 * px, fill: '#1563af', stroke: 'white', 'stroke-width': px }, l);
  if (measureResult) {
    const { a, b, d } = measureResult;
    make(
      'line',
      {
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        stroke: '#1563af',
        'stroke-width': 2 * px,
        'stroke-dasharray': `${5 * px} ${3 * px}`,
      },
      l,
    );
    const t = make(
      'text',
      {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2 - 8 * px,
        'font-size': 13 * px,
        'text-anchor': 'middle',
        fill: '#155699',
        stroke: 'white',
        'stroke-width': 3 * px,
        'paint-order': 'stroke',
      },
      l,
    );
    t.setAttribute('transform', `rotate(${-(project.viewAngle || 0)} ${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - 8 * px})`);
    t.textContent = mode === 'calibrate' ? 'Nuova misura' : fmt(d) + ' m';
  }
}
function clearTool() {
  finishSpacing(true);
  boxMode = false;
  toolPoints = [];
  measureResult = null;
  calRefs = [];
  pendingRef = null;
  modeSet('select');
  drawMeasure();
}
function startTool(m) {
  if (m === 'calibrate' && !project.background) {
    notify('Importa prima una planimetria.');
    return;
  }
  if (m === 'measure' && project.background && !project.background.calibrated) {
    notify('Calibra prima la planimetria.');
    return;
  }
  finishSpacing(true);
  finishKey();
  toolPoints = [];
  measureResult = null;
  calRefs = [];
  pendingRef = null;
  modeSet(m);
  drawMeasure();
}
function toolClick(p) {
  if (mode === 'calibrate') {
    const b = bounds();
    if (p.x < 0 || p.y < 0 || p.x > b.w || p.y > b.h) {
      notify('Seleziona un punto dentro la planimetria.');
      return;
    }
    if (calRefs.length >= MAX_REFS) {
      notify('Limite di 50 misure: rivedi o applica quelle raccolte.');
      return;
    }
  }
  if (toolPoints.length === 0) {
    measureResult = null;
    toolPoints = [p];
  } else {
    const a = toolPoints[0],
      d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d < 1e-6) {
      notify('Scegli due punti distinti.');
      return;
    }
    measureResult = { a, b: p, d };
    toolPoints = [];
    if (mode === 'calibrate') {
      const k = project.background.scale;
      pendingRef = { ax: a.x / k, ay: a.y / k, bx: p.x / k, by: p.y / k };
      $('calMeters').value = '';
      openRefDialog();
    }
  }
  drawMeasure();
  updateNote();
}
// Spacing tool: place the selected stand (A) at an exact edge-to-edge distance from a reference stand (B).
// While the operation is open, A slides around B and can rotate on its own axis; nothing is stored in the
// project except A's final absolute position. The edge distance between two convex footprints equals the
// distance between A's centre and the Minkowski sum M = B ⊕ (−A), so valid centres lie exactly d away from M.
let spacing = null,
  spacingDistance = null;
function convexHull(points) {
  const pts = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]),
    cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    half = list => {
      const h = [];
      for (const p of list) {
        while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-12) h.pop();
        h.push(p);
      }
      h.pop();
      return h;
    };
  return [...half(pts), ...half(pts.reverse())];
}
function spacingShape() {
  if (!spacing?.ref) return null;
  const a = project.stands.find(s => s.id === spacing.id),
    b = project.stands.find(s => s.id === spacing.ref);
  if (!a || !b) return null;
  const ga = geom(a),
    gb = geom(b),
    poly = convexHull(gb.p.flatMap(q => ga.p.map(p => [q[0] - (p[0] - a.x), q[1] - (p[1] - a.y)])));
  return { a, b, poly };
}
// Closest point to t among the centres that are exactly d away from the convex polygon (interior on the left).
function constrainTo(poly, t, d) {
  let best = null,
    inside = true;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length],
      pr = projection([t.x, t.y], a, b);
    if ((b[0] - a[0]) * (t.y - a[1]) - (b[1] - a[1]) * (t.x - a[0]) < 0) inside = false;
    if (!best || pr.d < best.d) best = { ...pr, a, b };
  }
  let dir;
  if (!inside && best.d > 1e-9) dir = [(t.x - best.q[0]) / best.d, (t.y - best.q[1]) / best.d];
  else {
    const ex = best.b[0] - best.a[0],
      ey = best.b[1] - best.a[1],
      len = Math.hypot(ex, ey);
    dir = [ey / len, -ex / len];
  }
  return { x: best.q[0] + d * dir[0], y: best.q[1] + d * dir[1] };
}
// When A is parallel or perpendicular to B, snap it to centres or edges aligned with B along the side it touches.
function spacingSnap({ a, b, poly }, c) {
  const rel = norm(a.a - b.a),
    off = rel % 90;
  if (Math.min(off, 90 - off) > 0.01) return c;
  const swap = Math.round(rel / 90) % 2 === 1,
    aw = (swap ? a.h : a.w) / 2,
    ah = (swap ? a.w : a.h) / 2,
    bw = b.w / 2,
    bh = b.h / 2,
    r = (b.a * Math.PI) / 180,
    u = [Math.cos(r), Math.sin(r)],
    v = [-u[1], u[0]],
    lx = (c.x - b.x) * u[0] + (c.y - b.y) * u[1],
    ly = (c.x - b.x) * v[0] + (c.y - b.y) * v[1],
    tol = 8 / (svg.getScreenCTM()?.a || 1),
    d = spacingDistance,
    nearest = (value, targets) => {
      const t = targets.reduce((m, t) => (Math.abs(value - t) < Math.abs(value - m) ? t : m));
      return Math.abs(value - t) < tol ? t : value;
    };
  let nx = lx,
    ny = ly;
  if (Math.abs(lx) >= bw + aw + d - 1e-6) ny = nearest(ly, [0, bh - ah, ah - bh]);
  else if (Math.abs(ly) >= bh + ah + d - 1e-6) nx = nearest(lx, [0, bw - aw, aw - bw]);
  else return c;
  const s = { x: b.x + nx * u[0] + ny * v[0], y: b.y + nx * u[1] + ny * v[1] },
    k = constrainTo(poly, s, d);
  return Math.hypot(k.x - s.x, k.y - s.y) < 1e-6 ? k : c;
}
// Moves A to the constrained position closest to target (default: where it is now). Does not redraw.
function spacingFit(target, snap = false) {
  const sh = spacingShape();
  if (!sh) return;
  let c = constrainTo(sh.poly, target || { x: sh.a.x, y: sh.a.y }, spacingDistance);
  if (snap) c = spacingSnap(sh, c);
  sh.a.x = c.x;
  sh.a.y = c.y;
}
function spacingBar() {
  const on = !!spacing,
    picked = on && spacing.ref != null;
  $('spaceBar').classList.toggle('hidden', !on);
  if (!on) return;
  $('spacePick').classList.toggle('hidden', picked);
  $('spaceSet').classList.toggle('hidden', !picked);
  $('spaceMatch').classList.toggle('hidden', !picked);
  $('spaceOk').classList.toggle('hidden', !picked);
  $('spaceTitle').textContent = 'Distanzia ' + code(spacing.id);
  if (!picked) return;
  $('spaceA').textContent = code(spacing.id);
  $('spaceB').textContent = code(spacing.ref);
  $('spaceMatch').textContent = 'Ruota come ' + code(spacing.ref);
  if (document.activeElement !== $('spaceDist')) $('spaceDist').value = round(spacingDistance, 2);
}
function startSpacing() {
  const s = current();
  if (!s || s.locked || group.size !== 1) return;
  if (project.stands.length < 2) {
    notify('Serve almeno un altro stand come riferimento.');
    return;
  }
  clearTool();
  spacingDistance ??= project.minimum;
  spacing = { id: s.id, ref: null, project, original: snapshot(), history: history.slice(), future: future.slice() };
  modeSet('spacing');
  spacingBar();
  refresh();
  svg.focus({ preventScroll: true });
}
function chooseRef(id) {
  if (!spacing) return;
  if (id === spacing.id) {
    notify('Scegli un altro stand come riferimento.');
    return;
  }
  spacing.ref = id;
  modeSet('spacing');
  spacingFit();
  spacingBar();
  refresh();
  svg.focus({ preventScroll: true });
}
function finishSpacing(cancel = false) {
  if (!spacing) return;
  const op = spacing,
    s = project.stands.find(t => t.id === op.id);
  spacing = null;
  keyRotation = null;
  // If the project was replaced meanwhile (file opened, undo…), just drop the operation.
  if (op.project === project) {
    const before = op.original.stands.find(t => t.id === op.id),
      moved = !!s && !!before && ['x', 'y', 'w', 'h', 'a'].some(k => s[k] !== before[k]);
    history = op.history;
    future = op.future;
    // Only the stand goes back: view rotation or other settings changed meanwhile stay as shown on screen.
    if (cancel) project.stands = project.stands.map(t => (t.id === op.id && before ? before : t));
    else if (moved) {
      pushHistory(op.original);
      notify(`${code(op.id)} posizionato a ${fmt(spacingDistance)} m da ${code(op.ref)}.`);
    }
  }
  spacingBar();
  modeSet('select');
  refresh();
}
function drawSpacing() {
  const l = $('spacingLayer');
  l.replaceChildren();
  const sh = spacingShape();
  if (!sh) return;
  const { a, b, poly } = sh,
    d = spacingDistance;
  make(
    'rect',
    {
      x: -b.w / 2,
      y: -b.h / 2,
      width: b.w,
      height: b.h,
      transform: `translate(${b.x} ${b.y}) rotate(${b.a})`,
      class: 'spacingref',
    },
    l,
  );
  // Track of A's centre: the polygon offset by d (straight sides joined by arcs).
  const n = poly.length,
    normal = i => {
      const p = poly[i],
        q = poly[(i + 1) % n],
        len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [(q[1] - p[1]) / len, -(q[0] - p[0]) / len];
    };
  let path = '';
  for (let i = 0; i < n; i++) {
    const m = normal(i),
      next = normal((i + 1) % n),
      p = poly[i],
      q = poly[(i + 1) % n],
      start = [p[0] + d * m[0], p[1] + d * m[1]],
      end = [q[0] + d * m[0], q[1] + d * m[1]],
      after = [q[0] + d * next[0], q[1] + d * next[1]];
    path += `${i ? 'L' : 'M'}${start[0]} ${start[1]}L${end[0]} ${end[1]}`;
    if (d > 0) path += `A${d} ${d} 0 0 1 ${after[0]} ${after[1]}`;
  }
  make('path', { d: path + 'Z', class: 'spacingtrack' }, l);
  const g = distance(geom(a), geom(b));
  make('line', { x1: g.p[0], y1: g.p[1], x2: g.q[0], y2: g.q[1], class: 'spacingdim' }, l);
  for (const [x, y] of [g.p, g.q]) make('circle', { cx: x, cy: y, r: 0.22, class: 'spacingdot' }, l);
  gapLabel(g, 'spacingtext', fmt(g.d) + ' m', l);
}
$('spaceFrom').onclick = startSpacing;
$('spaceOk').onclick = () => finishSpacing(false);
$('spaceCancel').onclick = () => finishSpacing(true);
$('spaceMatch').onclick = () => {
  const b = spacing && project.stands.find(s => s.id === spacing.ref);
  if (b) edit('a', b.a);
};
$('spaceDist').oninput = () => {
  const n = $('spaceDist').valueAsNumber;
  if (!spacing?.ref || !Number.isFinite(n) || n < 0 || n > 100) return;
  spacingDistance = n;
  spacingFit();
  refresh();
};
$('spaceDist').onchange = () => {
  const n = $('spaceDist').valueAsNumber;
  if (!Number.isFinite(n) || n < 0 || n > 100) notify('Valore non valido: inserire un numero tra 0 e 100.');
  $('spaceDist').value = round(spacingDistance, 2);
};
$('spaceDist').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    $('spaceDist').blur();
  }
});
svg.addEventListener('pointerdown', e => {
  if (e.button !== 0 && e.button !== 1) return;
  const g = e.target.closest('[data-id]'),
    handle = e.target.closest('[data-rotate]');
  if (['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) document.activeElement.blur();
  const p = point(e);
  lastScreen = screenPoint(e);
  lastClient = { clientX: e.clientX, clientY: e.clientY };
  if (keyRotation || viewRotation) return;
  if (mode === 'pan' || e.button === 1 || e.shiftKey || spaceDown) {
    drag = {
      type: 'pan',
      id: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      view: { ...view },
      scale: 1 / svg.getScreenCTM().a,
    };
  } else if (mode === 'calibrate' || mode === 'measure') {
    toolClick(p);
    svg.focus();
    e.preventDefault();
    return;
  } else if (mode === 'spacing') {
    if (spacing?.ref == null) {
      if (g) chooseRef(Number(g.dataset.id));
      e.preventDefault();
      return;
    }
    const s = current();
    if (!s) return;
    drag = handle
      ? { type: 'rotate', id: e.pointerId, ...beginRotate(p) }
      : { type: 'spacing', id: e.pointerId, start: p, cx: s.x, cy: s.y };
  } else if (boxMode) {
    drag = { type: 'box', id: e.pointerId, start: screenPoint(e), add: e.ctrlKey || e.metaKey };
  } else if (handle) {
    if (!current() || current().locked) return;
    drag = { type: 'rotate', id: e.pointerId, ...beginRotate(p) };
  } else if (g) {
    const id = Number(g.dataset.id);
    if (e.ctrlKey || e.metaKey) {
      select(id, true);
      showTab('select');
      svg.focus();
      e.preventDefault();
      return;
    }
    const collapseTo = group.has(id) && group.size > 1 ? id : null;
    if (!group.has(id)) select(id);
    const items = groupItems().filter(s => !s.locked);
    if (!items.length) {
      if (collapseTo != null) select(id);
      showTab('select');
      return;
    }
    drag = {
      type: 'group',
      id: e.pointerId,
      start: p,
      items: items.map(s => ({ id: s.id, x: s.x, y: s.y })),
      original: snapshot(),
      moved: false,
      collapseTo,
    };
    refresh();
  } else {
    if (!e.ctrlKey && !e.metaKey) select(null);
    return;
  }
  svg.setPointerCapture(e.pointerId);
  svg.classList.add('dragging');
  svg.focus({ preventScroll: true });
  e.preventDefault();
});
svg.addEventListener('pointermove', e => {
  const p = point(e);
  lastScreen = screenPoint(e);
  lastClient = { clientX: e.clientX, clientY: e.clientY };
  if (viewRotation) {
    const q = lastScreen,
      c = { x: view.x + view.w / 2, y: view.y + view.h / 2 };
    if (Math.hypot(q.x - c.x, q.y - c.y) > view.w * 0.01) {
      const a = (Math.atan2(q.y - c.y, q.x - c.x) * 180) / Math.PI;
      rotateView(viewRotation.base + a - viewRotation.start, false);
    }
    return;
  }
  if (keyRotation) {
    rotateAt(p, keyRotation);
    return;
  }
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.type === 'pan') {
    setView({
      ...drag.view,
      x: drag.view.x - (e.clientX - drag.clientX) * drag.scale,
      y: drag.view.y - (e.clientY - drag.clientY) * drag.scale,
    });
    drawMeasure();
    return;
  }
  if (drag.type === 'box') {
    const q = screenPoint(e),
      a = drag.start;
    drag.end = q;
    $('boxLayer').replaceChildren();
    make(
      'rect',
      { x: Math.min(a.x, q.x), y: Math.min(a.y, q.y), width: Math.abs(q.x - a.x), height: Math.abs(q.y - a.y) },
      $('boxLayer'),
    );
    return;
  }
  if (drag.type === 'rotate') {
    rotateAt(p, drag);
    return;
  }
  if (drag.type === 'spacing') {
    spacingFit({ x: drag.cx + p.x - drag.start.x, y: drag.cy + p.y - drag.start.y }, !e.altKey);
    refresh({ fast: true });
    return;
  }
  const dx = round(p.x - drag.start.x, 5),
    dy = round(p.y - drag.start.y, 5);
  for (const o of drag.items) {
    const s = project.stands.find(t => t.id === o.id);
    s.x = o.x + dx;
    s.y = o.y + dy;
  }
  drag.moved = drag.items.some(o => {
    const s = project.stands.find(t => t.id === o.id);
    return s.x !== o.x || s.y !== o.y;
  });
  refresh({ fast: true });
});
function endDrag(e, cancel = false) {
  if (!drag || e.pointerId !== drag.id) return;
  const op = drag;
  drag = null;
  if (op.type === 'box') {
    if (!cancel && op.end) {
      const a = op.start,
        b = op.end,
        ids = project.stands
          .filter(s => {
            const p = rotated(s);
            return (
              p.x >= Math.min(a.x, b.x) &&
              p.x <= Math.max(a.x, b.x) &&
              p.y >= Math.min(a.y, b.y) &&
              p.y <= Math.max(a.y, b.y)
            );
          })
          .map(s => s.id);
      group = new Set([...(op.add ? group : []), ...ids]);
      selected = [...group][0] ?? null;
      if (group.size) showTab('select');
    }
    $('boxLayer').replaceChildren();
  } else if (op.type === 'spacing') {
    if (cancel) spacingFit({ x: op.cx, y: op.cy });
  } else if (op.moved) {
    if (cancel) {
      project = op.original;
      if (spacing) spacing.project = project;
    } else pushHistory(op.original);
  } else if (op.type === 'group' && !cancel) {
    // A plain click (no movement) opens the stand's properties; on a multi-selection it selects just that stand.
    if (op.collapseTo != null) {
      selected = op.collapseTo;
      group = new Set([op.collapseTo]);
    }
    showTab('select');
  }
  svg.classList.remove('dragging');
  if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
  refresh();
}
svg.addEventListener('pointerup', e => endDrag(e));
svg.addEventListener('pointercancel', e => endDrag(e, true));
svg.addEventListener('lostpointercapture', e => endDrag(e));
svg.addEventListener(
  'wheel',
  e => {
    e.preventDefault();
    if (drag || keyRotation || viewRotation) return;
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, screenPoint(e));
    drawMeasure();
  },
  { passive: false },
);
$('selectMode').onclick = () => clearTool();
$('panMode').onclick = () => {
  clearTool();
  modeSet('pan');
};
$('zoomIn').onclick = () => {
  zoom(0.8);
  drawMeasure();
};
$('zoomOut').onclick = () => {
  zoom(1.25);
  drawMeasure();
};
$('fit').onclick = $('fitMenu').onclick = () => {
  fit();
  drawMeasure();
};
$('undo').onclick = undo;
$('redo').onclick = redo;
// Tool buttons toggle: pressing the active tool again leaves it.
$('calibrate').onclick = () => {
  if (mode !== 'calibrate') return openScaleDialog();
  if (
    calRefs.length &&
    !confirm(
      `Interrompere la calibrazione? ${calRefs.length === 1 ? 'La misura raccolta andrà persa' : 'Le ' + calRefs.length + ' misure raccolte andranno perse'}.`,
    )
  )
    return;
  clearTool();
};
$('measure').onclick = () => (mode === 'measure' ? clearTool() : startTool('measure'));
document.querySelectorAll('[data-w]').forEach(b => (b.onclick = () => add(+b.dataset.w, +b.dataset.h)));
$('addCustom').onclick = () => {
  const w = validNumber($('newW'), 0.5, 100),
    h = validNumber($('newH'), 0.5, 100);
  if (w !== null && h !== null) add(w, h);
};
$('minimum').onchange = () => {
  const n = validNumber($('minimum'), 0.1, 50);
  if (n === null) {
    $('minimum').value = project.minimum;
    return;
  }
  if (n !== project.minimum) {
    saveHistory();
    project.minimum = n;
    refresh();
  }
};
$('projectName').onchange = () => {
  const n = $('projectName').value.trim() || 'Progetto senza nome';
  if (n !== project.name) {
    saveHistory();
    project.name = n;
  }
  $('projectName').value = n;
  queueBackup();
};
for (const id of ['buffers', 'lines']) $(id).onchange = () => mapDraw();
$('grid').onchange = () => {
  $('gridOverlay').setAttribute('visibility', $('grid').checked ? 'visible' : 'hidden');
  setView(view);
  drawMeasure();
};
$('prefix').onchange = () => {
  const p = $('prefix').value.trim();
  if (p !== project.prefix) {
    saveHistory();
    project.prefix = p;
    refresh();
  }
};
$('editCode').onchange = () => {
  const s = current(),
    v = $('editCode').value.trim();
  if (!s) return;
  if (!v || project.stands.some(t => t.id !== s.id && code(t.id).toUpperCase() === v.toUpperCase())) {
    notify('Codice vuoto o già utilizzato.');
    $('editCode').value = code(s.id);
    return;
  }
  edit('code', v);
};
$('lockStand').onchange = () => edit('locked', $('lockStand').checked);
$('exhibitor').onchange = () => edit('name', $('exhibitor').value.trim());
for (const [id, k, min, max] of [
  ['editW', 'w', 0.5, 100],
  ['editH', 'h', 0.5, 100],
  ['editX', 'x', -10000, 10000],
  ['editY', 'y', -10000, 10000],
  ['editA', 'a', -360000, 360000],
])
  $(id).onchange = () => {
    const n = validNumber($(id), min, max),
      s = current();
    if (n === null || !s) {
      if (s) $(id).value = round(s[k], 2);
      return;
    }
    edit(k, k === 'a' ? norm(n) : n);
    $(id).value = round(s[k], 2);
  };
$('rotLeft').onclick = () => {
  const s = current();
  if (s) edit('a', norm(s.a - 15));
};
$('rotRight').onclick = () => {
  const s = current();
  if (s) edit('a', norm(s.a + 15));
};
$('duplicate').onclick = () => {
  const s = current();
  if (s) add(s.w, s.h, s);
};
function focusStands(ids) {
  const gs = project.stands.filter(s => ids.includes(s.id)).map(geom);
  if (!gs.length) return;
  const { minX, maxX, minY, maxY } = rectViewBounds(gs.flatMap(g => g.p)),
    w = Math.max(12, maxX - minX + 10, (maxY - minY + 10) * 1.5),
    h = w / 1.5;
  setView({ x: (minX + maxX - w) / 2, y: (minY + maxY - h) / 2, w, h });
}
$('standList').onclick = e => {
  const b = e.target.closest('[data-id]');
  if (b && spacing) chooseRef(+b.dataset.id);
  else if (b) {
    select(+b.dataset.id, e.ctrlKey || e.metaKey);
    if (!e.ctrlKey && !e.metaKey) focusStands([+b.dataset.id]);
  }
};
$('violations').onclick = e => {
  const b = e.target.closest('[data-a]');
  if (b) {
    const ids = [+b.dataset.a, +b.dataset.b];
    selected = ids[0];
    group = new Set(ids);
    refresh();
    focusStands(ids);
  }
};
$('search').oninput = filtersChanged;
$('search').addEventListener('search', filtersChanged);
$('resetDemo').onclick = () => {
  if (!confirm('Ricaricare il progetto dimostrativo? Le modifiche correnti saranno sostituite (puoi annullare).'))
    return;
  saveHistory();
  project = demo();
  selected = 1;
  group = new Set([1]);
  cameraDraw();
  clearTool();
  fit();
  syncProject();
  markSaved();
};
$('clearBtn').onclick = () => {
  if (!confirm('Eliminare tutti gli stand, inclusi quelli bloccati? Puoi annullare questa operazione.')) return;
  saveHistory();
  project.stands = [];
  selected = null;
  group.clear();
  syncProject();
};
const isTyping = el => ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName);
// Elements whose native keyboard activation (Space/Enter) must not be hijacked.
const isActivatable = el => ['BUTTON', 'SUMMARY', 'A'].includes(el?.tagName);
function closeMenus(except) {
  for (const d of document.querySelectorAll('details.menu[open]')) if (d !== except) d.open = false;
}
document.addEventListener('keydown', e => {
  const active = document.activeElement;
  if (e.key === 'Escape') {
    if (viewRotation) finishView(true);
    else if (keyRotation) finishKey(true);
    else if (drag) endDrag({ pointerId: drag.id }, true);
    else if (document.querySelector('details.menu[open]')) {
      const open = document.querySelector('details.menu[open]');
      closeMenus();
      open.querySelector('summary').focus();
    } else if (document.querySelector('dialog[open]')) return;
    else if (isTyping(active)) {
      // Leave the field (committing its value) without touching the selection.
      if (active.type !== 'search' || !active.value) active.blur();
    } else if (spacing) finishSpacing(true);
    else {
      clearTool();
      select(null);
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (document.querySelector('dialog[open]') || e.repeat) return;
    if (isTyping(active)) active.blur(); // commit the value being typed
    $('saveBtn').click();
    return;
  }
  if (isTyping(active) || document.querySelector('dialog[open]')) return;
  const k = e.key.toLowerCase();
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    openHelp();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && k === 'z') {
    e.preventDefault();
    e.shiftKey ? redo() : undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && k === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && k === 'a' && mode === 'select') {
    e.preventDefault();
    selectAll();
    return;
  }
  if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !isActivatable(active)) {
    e.preventDefault();
    spaceDown = true;
    return;
  }
  if (k === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    openSearch();
    return;
  }
  if (k === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !drag && mode === 'pan') {
    e.preventDefault();
    if (!e.repeat && !viewRotation) {
      const c = { x: view.x + view.w / 2, y: view.y + view.h / 2 },
        p = lastClient ? screenPoint(lastClient) : { x: c.x + 1, y: c.y };
      viewRotation = {
        center: c,
        start: (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI,
        base: project.viewAngle || 0,
        original: snapshot(),
      };
    }
    return;
  }
  if (e.key === 'Enter' && spacing?.ref != null && !drag && !isActivatable(active)) {
    e.preventDefault();
    finishSpacing(false);
    return;
  }
  const s = current();
  if (!s || drag || viewRotation || !(mode === 'select' || (mode === 'spacing' && spacing?.ref != null))) return;
  if (k === 'r' && !s.locked && group.size === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (!keyRotation && !e.repeat) {
      const p = lastClient ? point(lastClient) : { x: s.x, y: s.y - 1 };
      keyRotation = beginRotate(Math.hypot(p.x - s.x, p.y - s.y) < 0.001 ? { x: s.x, y: s.y - 1 } : p);
      updateNote();
    }
    return;
  }
  if (keyRotation) return;
  if (spacing && (e.key === 'Delete' || e.key === 'Backspace')) return;
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteGroup();
  } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const d = e.shiftKey ? 1 : 0.25,
      items = groupItems().filter(s => !s.locked);
    if (!items.length) return;
    const delta = rotated(
      {
        x: e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0,
        y: e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0,
      },
      -(project.viewAngle || 0),
    );
    if (spacing) {
      spacingFit({ x: s.x + delta.x, y: s.y + delta.y });
      refresh();
      return;
    }
    saveHistory();
    for (const s of items) {
      s.x = round(s.x + delta.x);
      s.y = round(s.y + delta.y);
    }
    refresh();
  }
});
document.addEventListener('keyup', e => {
  if (e.key.toLowerCase() === 'r') {
    finishKey();
    finishView();
  }
  if (e.code === 'Space') spaceDown = false;
});
window.addEventListener('blur', () => {
  finishKey();
  finishView();
  spaceDown = false;
});
function download(name, content, type) {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function filename() {
  return (
    project.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 80) || 'progetto'
  );
}
// Unsaved changes: compare with the last saved or opened project. The image is compared apart (same string, so it is
// instant) to keep this cheap with heavy plans.
let savedKey = null,
  savedImage = null,
  dirty = false;
function projectKey() {
  const b = project.background;
  return JSON.stringify({ ...project, background: b ? { ...b, data: '' } : null });
}
function markSaved() {
  savedKey = projectKey();
  savedImage = project.background?.data;
  updateDirty();
}
function updateDirty() {
  if (savedKey === null) return;
  dirty = project.background?.data !== savedImage || projectKey() !== savedKey;
  $('dirtyDot').hidden = !dirty;
  $('saveBtn').title =
    (dirty ? 'Ci sono modifiche non salvate. ' : '') + 'Scarica il progetto in un file JSON (Ctrl/Cmd + S)';
  document.title = (dirty ? '• ' : '') + 'Expo Booth Planner';
}
window.addEventListener('beforeunload', e => {
  if (dirty) e.preventDefault();
});
$('saveBtn').onclick = () => {
  finishKey();
  finishView();
  download(filename() + '.json', JSON.stringify(project, null, 2), 'application/json');
  markSaved();
  notify('File progetto generato.');
};
$('loadBtn').onclick = () => $('file').click();
function validate(raw) {
  if (
    !raw ||
    ![1, 2].includes(raw.version) ||
    !Array.isArray(raw.stands) ||
    raw.stands.length > MAX ||
    typeof raw.name !== 'string' ||
    !Number.isFinite(raw.minimum) ||
    raw.minimum < 0.1 ||
    raw.minimum > 50
  )
    throw Error('Formato progetto non valido.');
  const seen = new Set(),
    codes = new Set(),
    stands = raw.stands.map(s => {
      if (
        !s ||
        !Number.isSafeInteger(s.id) ||
        s.id < 1 ||
        seen.has(s.id) ||
        !['x', 'y', 'w', 'h', 'a'].every(k => Number.isFinite(s[k])) ||
        Math.abs(s.x) > 10000 ||
        Math.abs(s.y) > 10000 ||
        s.w < 0.5 ||
        s.h < 0.5 ||
        s.w > 100 ||
        s.h > 100
      )
        throw Error('Stand non valido o ID duplicato.');
      seen.add(s.id);
      const c = raw.version === 1 ? defaultCode(s.id) : typeof s.code === 'string' ? s.code.trim() : '';
      if (!c || c.length > 32 || codes.has(c.toUpperCase())) throw Error('Codice stand non valido o duplicato.');
      codes.add(c.toUpperCase());
      return {
        code: c,
        color: typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color) ? s.color : null,
        locked: raw.version === 2 && s.locked === true,
        id: s.id,
        x: s.x,
        y: s.y,
        w: s.w,
        h: s.h,
        a: norm(s.a),
        name: typeof s.name === 'string' ? s.name.slice(0, 100) : '',
      };
    });
  const next = Math.max(0, ...seen) + 1;
  if (!Number.isSafeInteger(next)) throw Error('ID non valido.');
  return {
    version: 2,
    viewAngle: Number.isFinite(raw.viewAngle) ? norm(raw.viewAngle) : 0,
    background: raw.version === 2 ? validateBackground(raw.background) : null,
    prefix: raw.version === 2 && typeof raw.prefix === 'string' ? raw.prefix.slice(0, 20) : '',
    name: raw.name.slice(0, 120),
    minimum: raw.minimum,
    nextId:
      Number.isSafeInteger(raw.nextId) && raw.nextId >= next && raw.nextId < Number.MAX_SAFE_INTEGER
        ? raw.nextId
        : next,
    stands,
  };
}
$('file').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 100e6) throw Error('File progetto oltre 100 MB.');
    const p = validate(JSON.parse(await f.text()));
    if (p.background) {
      const im = await decodeImage(p.background.data);
      if (im.naturalWidth !== p.background.pw || im.naturalHeight !== p.background.ph)
        throw Error('Dimensioni sfondo incoerenti.');
    }
    saveHistory();
    project = p;
    selected = null;
    group.clear();
    cameraDraw();
    clearTool();
    fit();
    syncProject();
    markSaved();
    notify('Progetto caricato.');
  } catch (err) {
    notify('Impossibile aprire il progetto: ' + err.message);
  } finally {
    e.target.value = '';
  }
};
const csvField = s => '"' + String(s).replace(/"/g, '""') + '"';
function safeCell(s) {
  return /^[\s]*[=+@\-]/.test(s) ? "'" + s : s;
}
$('csvBtn').onclick = () => {
  const rows = [
    [
      'Codice_stand',
      'ID_interno',
      'Bloccato',
      'Espositore',
      'Larghezza_m',
      'Profondita_m',
      'Area_m2',
      'Centro_X_m',
      'Centro_Y_m',
      'Rotazione_gradi',
      'Distanza_min_richiesta_m',
      'Conforme_distanze',
      'Colore',
    ],
  ];
  for (const s of project.stands)
    rows.push([
      safeCell(code(s.id)),
      s.id,
      s.locked ? 'SI' : 'NO',
      safeCell(s.name),
      fmt(s.w),
      fmt(s.h),
      fmt(s.w * s.h),
      fmt(s.x),
      fmt(s.y),
      fmt(s.a, 1),
      fmt(project.minimum),
      analysis.ids.has(s.id) ? 'NO' : project.stands.length < 2 ? 'N/D' : 'SI',
      s.color || '',
    ]);
  download(
    filename() + '.csv',
    '\ufeff' + rows.map(r => r.map(csvField).join(';')).join('\r\n'),
    'text/csv;charset=utf-8',
  );
};
let beforePrintView = null;
window.addEventListener('beforeprint', () => {
  beforePrintView = { ...view };
  $('printName').textContent = project.name;
  $('printInfo').textContent =
    `${project.stands.length} stand · Distanza minima ${fmt(project.minimum)} m · ${analysis.bad.length} coppie fuori regola${analysis.outside.size ? ' · ' + outsideText() : ''} · ${project.background ? (project.background.calibrated ? 'Scala calibrata' : 'ATTENZIONE: scala provvisoria') : 'Parco dimostrativo'} · controllo solo tra stand`;
  setView(fitted());
});
window.addEventListener('afterprint', () => {
  if (beforePrintView) setView(beforePrintView);
  beforePrintView = null;
});
$('printBtn').onclick = () => window.print();
// Importazione locale: tutte le immagini vengono rasterizzate per sicurezza e portabilità.
function validateBackground(b) {
  if (b == null) return null;
  if (
    !b ||
    typeof b.data !== 'string' ||
    !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.data) ||
    b.data.length > 85e6 ||
    !Number.isInteger(b.pw) ||
    !Number.isInteger(b.ph) ||
    b.pw < 1 ||
    b.ph < 1 ||
    b.pw > 12000 ||
    b.ph > 12000 ||
    b.pw * b.ph > 36e6 ||
    !Number.isFinite(b.scale) ||
    b.scale <= 0 ||
    Math.max(b.pw, b.ph) * b.scale > 10000 ||
    !Number.isFinite(b.opacity) ||
    b.opacity < 0 ||
    b.opacity > 1
  )
    throw Error('Planimetria incorporata non valida.');
  return {
    data: b.data,
    pw: b.pw,
    ph: b.ph,
    scale: b.scale,
    opacity: b.opacity,
    calibrated: b.calibrated === true,
    name: String(b.name || 'Planimetria').slice(0, 200),
    source: cleanSource(b.source),
    calibration: cleanCalibration(b.calibration, b.calibrated === true),
  };
}
let mapState = null;
function drawBackground() {
  const b = project.background,
    layer = $('backgroundLayer'),
    dim = bounds();
  $('park').setAttribute('display', b ? 'none' : 'inline');
  $('mapDecor').setAttribute('display', b ? 'none' : 'inline');
  if (b) {
    let img = layer.firstElementChild;
    if (!img) {
      img = make('image', {}, layer);
    }
    if (img.getAttribute('href') !== b.data) img.setAttribute('href', b.data);
    for (const [k, v] of Object.entries({
      x: 0,
      y: 0,
      width: dim.w,
      height: dim.h,
      opacity: b.opacity,
      preserveAspectRatio: 'none',
    }))
      img.setAttribute(k, v);
  } else layer.replaceChildren();
  for (const id of ['gridOverlay', 'fineGrid']) {
    const g = $(id);
    g.setAttribute('width', dim.w);
    g.setAttribute('height', dim.h);
  }
  $('opacity').disabled = !b;
  $('opacity').value = b ? Math.round(b.opacity * 100) : 100;
  $('opacityLabel').textContent = $('opacity').value + '%';
  $('calibrate').disabled = !b;
  $('scale').textContent = b && !b.calibrated ? 'Griglia provvisoria · calibrare' : 'Griglia 5 m · scala metrica';
  // The section is only needed until the plan is ready: fold it then, but leave the user's own choice alone.
  const state = b ? (b.calibrated ? 'ready' : 'provisional') : 'none';
  if (state !== mapState) $('mapBox').open = state !== 'ready';
  mapState = state;
  $('mapInfo').textContent = b
    ? `${b.name} · ${fmt(dim.w, 1)} × ${fmt(dim.h, 1)} m · ${b.calibrated ? calibrationLabel(b) : 'scala provvisoria'}`
    : 'Parco demo · 120 × 80 m · scala nota';
  updateNote();
}
function decodeImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(Error('Immagine non leggibile.'));
    im.src = src;
  });
}
async function imageFromFile(f) {
  const ext = f.name.split('.').pop().toLowerCase(),
    type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
  if (!type) throw Error('Formato immagine non supportato.');
  const url = URL.createObjectURL(new Blob([await f.arrayBuffer()], { type }));
  try {
    const im = await decodeImage(url),
      w = im.naturalWidth,
      h = im.naturalHeight;
    if (!w || !h) throw Error('Dimensioni immagine non valide.');
    const scale = Math.min(ext === 'svg' ? 4 : 1, 10000 / Math.max(w, h), Math.sqrt(24e6 / (w * h)));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(im, 0, 0, c.width, c.height);
    return {
      data: c.toDataURL('image/png'),
      pw: c.width,
      ph: c.height,
      name: f.name,
      source: {
        kind: ext === 'svg' ? 'svg' : 'raster',
        pixelWidth: w,
        pixelHeight: h,
        ...(ext === 'svg' ? svgPhysical(await f.text()) : {}),
      },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
// Opens a <form method="dialog"> dialog and resolves with the value of the button used to close it.
function ask(dialog) {
  return new Promise(resolve => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });
}
async function applyMap(b) {
  const bg = validateBackground({ ...b, scale: 120 / Math.max(b.pw, b.ph), opacity: 1, calibrated: false });
  if (project.stands.length) {
    const n = project.stands.length;
    $('importCount').textContent = n === 1 ? '1 stand' : n + ' stand';
    const choice = await ask($('importDialog'));
    if (choice !== 'keep' && choice !== 'clear') {
      notify('Importazione annullata.');
      return;
    }
    saveHistory();
    if (choice === 'clear') {
      project.stands = [];
      selected = null;
    }
  } else saveHistory();
  project.background = bg;
  project.viewAngle = 0;
  cameraDraw();
  if (!selected) group.clear();
  clearTool();
  syncProject();
  fit();
  openScaleDialog();
}
$('importMap').onclick = () => $('mapFile').click();
$('mapFile').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    if (f.size > 60e6) throw Error('File oltre 60 MB.');
    await applyMap(await imageFromFile(f));
  } catch (err) {
    notify('Importazione: ' + err.message);
  } finally {
    e.target.value = '';
  }
};
let opacityBefore = null;
$('opacity').oninput = () => {
  if (!project.background) return;
  if (opacityBefore === null) opacityBefore = snapshot();
  project.background.opacity = +$('opacity').value / 100;
  drawBackground();
};
$('opacity').onchange = () => {
  if (opacityBefore) {
    pushHistory(opacityBefore);
    opacityBefore = null;
    refresh();
  }
};
// Pixel-space reference lengths are independent of provisional map scale.
function refLength(r) {
  return Math.hypot(r.bx - r.ax, r.by - r.ay);
}
function estimateRefs(refs) {
  const numerator = refs.reduce((a, r) => a + refLength(r) * r.meters, 0),
    denominator = refs.reduce((a, r) => a + refLength(r) ** 2, 0);
  return numerator / denominator;
}
function pendingMeasurement() {
  if (!pendingRef) return null;
  const meters = $('calMeters').valueAsNumber;
  return positive(meters) && meters >= 0.01 ? { ...pendingRef, meters } : null;
}
function updateMultiBar() {
  const on = mode === 'calibrate';
  $('multiBar').classList.toggle('hidden', !on);
  $('multiCount').textContent = `${calRefs.length} ${calRefs.length === 1 ? 'misura raccolta' : 'misure raccolte'}`;
  $('multiReview').disabled = !calRefs.length;
}
function openRefDialog() {
  $('pendingRef').classList.toggle('hidden', !pendingRef);
  $('calCancel').textContent = pendingRef ? 'Scarta nuova misura' : 'Torna alla mappa';
  renderRefs();
  $('calDialog').showModal();
}
function renderRefs() {
  const pending = pendingMeasurement(),
    refs = pending ? [...calRefs, pending] : calRefs,
    scale = estimateRefs(refs),
    valid = refs.length > 0 && validScale(scale),
    container = $('refRows');
  container.replaceChildren();
  if (refs.length) {
    const table = document.createElement('table');
    const header = table.insertRow();
    for (const label of ['Rif.', 'Nota (m)', 'Stimata (m)', 'Scost.', '']) {
      const th = document.createElement('th');
      th.textContent = label;
      header.append(th);
    }
    refs.forEach((r, i) => {
      const row = table.insertRow(),
        pred = refLength(r) * scale,
        err = (pred / r.meters - 1) * 100;
      for (const value of [
        i < calRefs.length ? '#' + (i + 1) : 'Nuova',
        fmt(r.meters),
        fmt(pred),
        (err > 0 ? '+' : '') + fmt(err) + '%',
      ]) {
        row.insertCell().textContent = value;
      }
      if (Math.abs(err) > 2) row.cells[3].className = 'warn';
      const cell = row.insertCell();
      if (i < calRefs.length) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '×';
        btn.title = 'Rimuovi misura ' + (i + 1);
        btn.setAttribute('aria-label', btn.title);
        btn.onclick = () => {
          calRefs.splice(i, 1);
          renderRefs();
          drawMeasure();
          updateMultiBar();
        };
        cell.append(btn);
      }
    });
    container.append(table);
  }
  const summary = $('refSummary');
  summary.className = 'status ' + (!refs.length ? 'neutral' : !valid ? 'bad' : '');
  if (valid) {
    const b = project.background,
      max = Math.max(...refs.map(r => Math.abs((refLength(r) * scale) / r.meters - 1) * 100));
    summary.textContent =
      `${refs.length} ${refs.length === 1 ? 'misura' : 'misure'} · Dimensioni reali: ${fmt(b.pw * scale)} × ${fmt(b.ph * scale)} m · Scostamento massimo: ${fmt(max)}%` +
      (refs.length === 1
        ? ' · Con una sola misura non è possibile stimare la coerenza.'
        : max > 2
          ? ' · Attenzione: verifica le misure evidenziate.'
          : '');
    if (max > 2) summary.className = 'status bad';
  } else
    summary.textContent = refs.length ? 'Scala fuori dai limiti supportati.' : 'Inserisci una distanza reale positiva.';
  $('calOk').disabled = !valid || (!!pendingRef && !pending);
  $('calMore').disabled = (!!pendingRef && !pending) || refs.length >= MAX_REFS;
  $('calMore').textContent = pendingRef ? 'Registra e aggiungi altra misura' : 'Aggiungi altra misura';
}
function leaveRefDialog(keep) {
  if (keep && pendingRef) {
    const r = pendingMeasurement();
    if (!r) return false;
    calRefs.push(r);
  }
  pendingRef = null;
  measureResult = null;
  toolPoints = [];
  $('calDialog').close();
  drawMeasure();
  updateNote();
  updateMultiBar();
  return true;
}
$('calMeters').oninput = renderRefs;
$('calMore').onclick = () => leaveRefDialog(true);
$('calCancel').onclick = () => leaveRefDialog(false);
$('calDialog').addEventListener('cancel', e => {
  e.preventDefault();
  leaveRefDialog(false);
});
$('multiReview').onclick = () => {
  pendingRef = null;
  measureResult = null;
  toolPoints = [];
  drawMeasure();
  openRefDialog();
};
$('multiAbort').onclick = clearTool;
$('calForm').onsubmit = e => {
  e.preventDefault();
  const pending = pendingMeasurement(),
    refs = pending ? [...calRefs, pending] : [...calRefs];
  if ((pendingRef && !pending) || !refs.length) return;
  const scale = estimateRefs(refs);
  if (!validScale(scale)) {
    notify('Scala fuori dai limiti supportati.');
    return;
  }
  $('calDialog').close();
  applyCalibration(scale, { method: 'points', distance: refs[0].meters, references: refs });
};
$('reuseRefs').onclick = () => {
  const refs = project.background?.calibration?.references;
  if (!refs?.length) return;
  $('scaleDialog').close();
  startTool('calibrate');
  calRefs = refs.map(r => ({ ...r }));
  drawMeasure();
  updateNote();
  updateMultiBar();
  openRefDialog();
};

const positive = n => typeof n === 'number' && Number.isFinite(n) && n > 0;
function cleanSource(s) {
  if (!s || !['raster', 'svg', 'pdf'].includes(s.kind)) return null;
  const result = { kind: s.kind };
  for (const k of ['pixelWidth', 'pixelHeight', 'mmWidth', 'mmHeight', 'page'])
    if (positive(s[k]) && s[k] <= 1e7) result[k] = s[k];
  return result;
}
function cleanCalibration(c, calibrated) {
  if (!calibrated) return null;
  if (!c || !['points', 'ratio', 'dimensions', 'legacy'].includes(c.method)) return { method: 'legacy' };
  const result = { method: c.method };
  for (const k of ['ratio', 'paperWidth', 'paperHeight', 'dpi', 'sourcePixels', 'meters', 'distance'])
    if (positive(c[k])) result[k] = c[k];
  if (['paper', 'dpi', 'auto'].includes(c.reference)) result.reference = c.reference;
  if (['width', 'height'].includes(c.axis)) result.axis = c.axis;
  if (c.method === 'points' && Array.isArray(c.references)) {
    const refs = c.references
      .slice(0, 50)
      .filter(
        r =>
          r &&
          ['ax', 'ay', 'bx', 'by'].every(k => Number.isFinite(r[k]) && r[k] >= 0 && r[k] <= 12000) &&
          positive(r.meters) &&
          Math.hypot(r.bx - r.ax, r.by - r.ay) > 1e-9,
      )
      .map(r => ({ ax: r.ax, ay: r.ay, bx: r.bx, by: r.by, meters: r.meters }));
    if (refs.length) result.references = refs;
  }
  return result;
}
function svgPhysical(text) {
  try {
    const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    const mm = v => {
      const m = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(mm|cm|in|pt|pc|q)\s*$/i.exec(v || '');
      return m
        ? Number(m[1]) * { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, q: 0.25 }[m[2].toLowerCase()]
        : null;
    };
    const w = mm(root.getAttribute('width')),
      h = mm(root.getAttribute('height'));
    return positive(w) && positive(h) ? { mmWidth: w, mmHeight: h } : {};
  } catch {
    return {};
  }
}
function calibrationLabel(b) {
  const c = b.calibration;
  return c?.method === 'ratio' && positive(c.ratio)
    ? 'scala 1:' + c.ratio.toLocaleString('it-IT', { useGrouping: false, maximumFractionDigits: 8 })
    : c?.method === 'dimensions'
      ? 'calibrata · dimensione nota'
      : c?.method === 'points'
        ? c.references?.length > 1
          ? 'calibrata · ' + c.references.length + ' misure'
          : 'calibrata · due punti'
        : 'calibrata';
}
const paperSizes = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
function openScaleDialog() {
  const b = project.background;
  if (!b) {
    notify('Importa prima una planimetria.');
    return;
  }
  finishKey();
  clearTool();
  const c = b.calibration || {},
    s = b.source || {};
  const auto = positive(s.mmWidth) && positive(s.mmHeight);
  $('calMethod').value = ['ratio', 'dimensions'].includes(c.method) ? c.method : 'points';
  $('scaleRatio').value = c.ratio || 500;
  $('paperFormat').value = 'custom';
  $('paperOrientation').value = b.pw >= b.ph ? 'landscape' : 'portrait';
  $('paperWidth').value = c.paperWidth || '';
  $('paperHeight').value = c.paperHeight || '';
  $('sourcePixels').value = c.sourcePixels || (s.kind === 'raster' ? s.pixelWidth || '' : '');
  $('sourceDpi').value = c.dpi || '';
  $('realAxis').value = c.axis || 'width';
  $('realMeters').value = c.meters || '';
  $('paperMethod').querySelector('[value="auto"]').disabled = !auto;
  $('paperMethod').value = c.reference && !(c.reference === 'auto' && !auto) ? c.reference : auto ? 'auto' : 'paper';
  $('reuseRefs').classList.toggle('hidden', !c.references?.length);
  $('scaleSource').textContent = b.name + ' · ' + (b.calibrated ? calibrationLabel(b) : 'scala da definire');
  $('autoPaper').textContent = auto
    ? `${s.kind === 'pdf' ? 'Pagina PDF (area visibile)' : 'Dimensioni dichiarate nello SVG'}: ${fmt(s.mmWidth)} × ${fmt(s.mmHeight)} mm`
    : 'Nessuna dimensione fisica disponibile.';
  updateScaleDialog();
  $('scaleDialog').showModal();
}
function usePaperFormat() {
  const dims = paperSizes[$('paperFormat').value];
  if (dims) {
    const [w, h] = $('paperOrientation').value === 'portrait' ? [dims[1], dims[0]] : dims;
    $('paperWidth').value = w;
    $('paperHeight').value = h;
  }
  updateScaleDialog();
}
function proposedCalibration() {
  const b = project.background,
    method = $('calMethod').value;
  if (!b) throw Error('Importa prima una planimetria.');
  if (method === 'dimensions') {
    const axis = $('realAxis').value,
      m = $('realMeters').valueAsNumber;
    if (!positive(m)) throw Error('Inserisci una dimensione reale positiva.');
    return { scale: m / (axis === 'width' ? b.pw : b.ph), meta: { method, axis, meters: m } };
  }
  const ratio = $('scaleRatio').valueAsNumber,
    reference = $('paperMethod').value;
  if (!positive(ratio) || ratio < 1) throw Error('Inserisci un denominatore di scala valido (almeno 1).');
  let w, h, dpi, px;
  if (reference === 'auto') {
    w = b.source?.mmWidth;
    h = b.source?.mmHeight;
  } else if (reference === 'dpi') {
    dpi = $('sourceDpi').valueAsNumber;
    px = $('sourcePixels').valueAsNumber;
    if (!positive(dpi) || !Number.isSafeInteger(px) || px < 1)
      throw Error('Inserisci DPI e larghezza originale in pixel validi.');
    w = (px * 25.4) / dpi;
  } else {
    w = $('paperWidth').valueAsNumber;
    h = $('paperHeight').value === '' ? undefined : $('paperHeight').valueAsNumber;
  }
  if (!positive(w) || (h !== undefined && !positive(h))) throw Error('Inserisci dimensioni fisiche positive.');
  if (positive(h) && Math.abs(w / h / (b.pw / b.ph) - 1) > 0.005)
    throw Error(
      'Proporzioni non coerenti con la tavola (oltre 0,5%). Controlla formato, orientamento e ritagli; oppure usa i due punti.',
    );
  return {
    scale: (w * ratio) / 1000 / b.pw,
    meta: {
      method: 'ratio',
      ratio,
      reference,
      paperWidth: w,
      ...(positive(h) ? { paperHeight: h } : {}),
      ...(reference === 'dpi' ? { dpi, sourcePixels: px } : {}),
    },
  };
}
function validScale(scale) {
  const b = project.background,
    max = Math.max(b.pw, b.ph) * scale;
  return positive(scale) && max >= 0.01 && max <= 10000;
}
function updateScaleDialog() {
  const method = $('calMethod').value,
    ref = $('paperMethod').value;
  for (const [id, show] of [
    ['pointsFields', method === 'points'],
    ['ratioFields', method === 'ratio'],
    ['dimensionFields', method === 'dimensions'],
    ['paperFields', ref === 'paper'],
    ['dpiFields', ref === 'dpi'],
    ['autoPaper', ref === 'auto'],
    ['scalePreview', method !== 'points'],
  ])
    $(id).classList.toggle('hidden', !show);
  const button = $('scaleApply'),
    preview = $('scalePreview');
  button.textContent = method === 'points' ? 'Seleziona i punti' : 'Applica scala';
  button.disabled = false;
  if (method === 'points') return;
  try {
    const { scale, meta } = proposedCalibration();
    if (!validScale(scale)) throw Error('Dimensioni fuori dai limiti supportati (0,01–10.000 m).');
    const b = project.background;
    preview.className = 'status';
    preview.textContent =
      `Dimensioni reali: ${fmt(b.pw * scale)} × ${fmt(b.ph * scale)} m` +
      (meta.method === 'ratio' ? ` · 1 cm sulla tavola = ${fmt(meta.ratio / 100)} m` : '');
  } catch (e) {
    preview.className = 'status bad';
    preview.textContent = e.message;
    button.disabled = true;
  }
}
function applyCalibration(scale, meta) {
  if (!validScale(scale)) {
    notify('Scala fuori dai limiti supportati.');
    return;
  }
  saveHistory();
  project.background.scale = scale;
  project.background.calibrated = true;
  project.background.calibration = cleanCalibration(meta, true);
  clearTool();
  syncProject();
  fit();
  notify('Scala calibrata. Verifica con il righello.');
}
for (const id of ['calMethod', 'scaleRatio', 'paperMethod', 'sourcePixels', 'sourceDpi', 'realAxis', 'realMeters'])
  $(id).addEventListener('input', updateScaleDialog);
for (const id of ['paperWidth', 'paperHeight'])
  $(id).addEventListener('input', () => {
    $('paperFormat').value = 'custom';
    updateScaleDialog();
  });
$('paperFormat').onchange = usePaperFormat;
$('paperOrientation').onchange = usePaperFormat;
document.querySelectorAll('[data-ratio]').forEach(
  el =>
    (el.onclick = () => {
      $('scaleRatio').value = el.dataset.ratio;
      updateScaleDialog();
    }),
);
$('scaleCancel').onclick = () => $('scaleDialog').close();
$('scaleForm').onsubmit = e => {
  e.preventDefault();
  if ($('calMethod').value === 'points') {
    $('scaleDialog').close();
    startTool('calibrate');
    return;
  }
  try {
    const { scale, meta } = proposedCalibration();
    if (!validScale(scale)) throw Error('Scala fuori dai limiti.');
    $('scaleDialog').close();
    applyCalibration(scale, meta);
  } catch (e) {
    notify(e.message);
  }
};

// Productivity tools — all changes are local and atomic in history.
let lastScreen = null,
  lastClient = null;
function groupItems() {
  return [...group].map(id => project.stands.find(s => s.id === id)).filter(Boolean);
}
function refreshGroup() {
  const items = groupItems(),
    n = items.length,
    unlocked = items.filter(s => !s.locked).length;
  $('groupCount').textContent =
    n - unlocked
      ? `${n - unlocked} di ${n} bloccati: restano fermi e non vengono eliminati.`
      : 'Nessuno stand bloccato.';
  for (const id of ['groupLock', 'groupUnlock', 'applyGroupColor', 'resetGroupColor', 'renumber', 'clearSelect'])
    $(id).disabled = !n;
  $('groupLock').disabled = !unlocked;
  $('groupUnlock').disabled = unlocked === n;
  $('groupDelete').disabled = !unlocked;
  $('alignGroup').disabled = unlocked < 2;
  $('series').disabled = n !== 1 || project.stands.length >= MAX;
}
function finishView(cancel = false) {
  if (!viewRotation) return;
  const op = viewRotation;
  viewRotation = null;
  if ((project.viewAngle || 0) !== op.base) {
    if (cancel) rotateView(op.base, false);
    else pushHistory(op.original);
  }
  refresh();
}
$('viewLeft').onclick = () => rotateView((project.viewAngle || 0) - 15);
$('viewRight').onclick = () => rotateView((project.viewAngle || 0) + 15);
$('viewReset').onclick = () => rotateView(0);
$('viewAngle').onchange = () => {
  const a = $('viewAngle').valueAsNumber;
  if (Number.isFinite(a)) rotateView(a);
  cameraDraw();
};
$('boxMode').onclick = $('boxModeAlt').onclick = () => {
  const enable = !boxMode;
  clearTool();
  boxMode = enable;
  modeSet('select');
  updateNote();
};
function selectAll() {
  group = new Set(project.stands.map(s => s.id));
  selected = [...group][0] ?? null;
  showTab('select');
  refresh();
}
$('allSelect').onclick = selectAll;
$('clearSelect').onclick = () => select(null);
function groupEdit(fn, items = groupItems()) {
  if (!items.length) return;
  saveHistory();
  items.forEach(fn);
  refresh();
}
$('groupLock').onclick = () => groupEdit(s => (s.locked = true));
$('groupUnlock').onclick = () => groupEdit(s => (s.locked = false));
$('applyGroupColor').onclick = () => groupEdit(s => (s.color = $('groupColor').value));
$('resetGroupColor').onclick = () => groupEdit(s => (s.color = null));
$('standColor').onchange = () => edit('color', $('standColor').value);
$('colorReset').onclick = () => edit('color', null);
function deleteGroup() {
  const ids = new Set(
    groupItems()
      .filter(s => !s.locked)
      .map(s => s.id),
  );
  if (!ids.size) {
    notify('Nessuno stand sbloccato.');
    return;
  }
  if (ids.size > 1 && !confirm('Eliminare ' + ids.size + ' stand sbloccati?')) return;
  saveHistory();
  project.stands = project.stands.filter(s => !ids.has(s.id));
  group = new Set([...group].filter(id => !ids.has(id)));
  selected = [...group][0] ?? null;
  refresh();
}
$('groupDelete').onclick = deleteGroup;
$('delete').onclick = deleteGroup;
$('alignGroup').onclick = () => {
  const items = groupItems().filter(s => !s.locked);
  if (items.length < 2) return;
  const type = $('alignMode').value;
  if (type === 'angle') {
    const angle = items[0].a;
    groupEdit(s => (s.a = angle), items);
    return;
  }
  const axis = ['left', 'right', 'x'].includes(type) ? 'x' : 'y',
    vals = items.map(s => {
      const b = rectViewBounds(geom(s).p);
      return type === 'left'
        ? b.minX
        : type === 'right'
          ? b.maxX
          : type === 'top'
            ? b.minY
            : type === 'bottom'
              ? b.maxY
              : rotated(s)[axis];
    }),
    target = ['left', 'top'].includes(type)
      ? Math.min(...vals)
      : ['right', 'bottom'].includes(type)
        ? Math.max(...vals)
        : vals[0];
  saveHistory();
  items.forEach((s, i) => {
    const d = target - vals[i],
      p = rotated({ x: axis === 'x' ? d : 0, y: axis === 'y' ? d : 0 }, -(project.viewAngle || 0));
    s.x = round(s.x + p.x, 5);
    s.y = round(s.y + p.y, 5);
  });
  refresh();
  notify('Allineamento completato. Controlla le distanze.');
};
function seriesPlan() {
  const s = groupItems()[0],
    n = $('seriesCount').valueAsNumber,
    gap = $('seriesGap').valueAsNumber;
  if (
    group.size !== 1 ||
    !s ||
    !Number.isInteger(n) ||
    n < 1 ||
    n + project.stands.length > MAX ||
    !Number.isFinite(gap) ||
    gap < 0 ||
    gap > 1000
  )
    throw Error('Controlla numero di copie, distanza e limite di 300 stand.');
  const dir = $('seriesDir').value,
    horiz = ['left', 'right'].includes(dir),
    sign = ['left', 'up'].includes(dir) ? -1 : 1,
    d = (horiz ? s.w : s.h) + gap,
    rad = (s.a * Math.PI) / 180,
    dx = sign * d * (horiz ? Math.cos(rad) : -Math.sin(rad)),
    dy = sign * d * (horiz ? Math.sin(rad) : Math.cos(rad));
  const copies = Array.from({ length: n }, (_, i) => ({
    ...s,
    x: s.x + (i + 1) * dx,
    y: s.y + (i + 1) * dy,
    name: '',
    locked: false,
  }));
  if (copies.some(t => Math.abs(t.x) > 10000 || Math.abs(t.y) > 10000))
    throw Error('Posizioni fuori dai limiti del progetto.');
  return { copies, length: (n + 1) * (horiz ? s.w : s.h) + n * gap };
}
function previewSeries() {
  try {
    const p = seriesPlan();
    $('seriesPreview').textContent =
      p.copies.length +
      ' copie · lunghezza totale ' +
      fmt(p.length) +
      ' m · ' +
      (+$('seriesGap').value < project.minimum
        ? 'Attenzione: distanza sotto il minimo.'
        : 'Verifica collisioni con gli altri stand dopo la creazione.');
    $('seriesApply').disabled = false;
  } catch (e) {
    $('seriesPreview').textContent = e.message;
    $('seriesApply').disabled = true;
  }
}
$('series').onclick = () => {
  $('seriesSource').textContent = 'Da ' + code(groupItems()[0].id) + ' · le copie sono sbloccate e senza espositore.';
  $('seriesGap').value = project.minimum;
  previewSeries();
  $('seriesDialog').showModal();
};
for (const id of ['seriesCount', 'seriesGap', 'seriesDir']) $(id).oninput = previewSeries;
$('seriesForm').onsubmit = e => {
  e.preventDefault();
  try {
    const { copies } = seriesPlan();
    saveHistory();
    const ids = [];
    for (const s of copies) {
      s.id = project.nextId++;
      s.code = nextCode();
      project.stands.push(s);
      ids.push(s.id);
    }
    group = new Set(ids);
    selected = ids[0];
    $('seriesDialog').close();
    refresh();
    focusStands(ids);
  } catch (e) {
    notify(e.message);
  }
};
function renPlan() {
  const items = groupItems(),
    start = $('renStart').valueAsNumber,
    pad = $('renPad').valueAsNumber,
    prefix = $('renPrefix').value.trim().replace(/-+$/, '');
  if (
    !items.length ||
    !Number.isInteger(start) ||
    start < 1 ||
    start > 999999 ||
    !Number.isInteger(pad) ||
    pad < 1 ||
    pad > 6
  )
    throw Error('Numerazione non valida.');
  const taken = new Set(project.stands.filter(s => !group.has(s.id)).map(s => s.code.toUpperCase()));
  const codes = items.map((s, i) => (prefix ? prefix + '-' : '') + String(start + i).padStart(pad, '0'));
  if (codes.some(c => c.length > 32 || taken.has(c.toUpperCase())))
    throw Error('Uno o più codici sono già utilizzati da stand esterni alla selezione.');
  return { items, codes };
}
function renPreview() {
  try {
    const p = renPlan();
    $('renPreview').textContent = p.codes.length + ' codici · ' + p.codes[0] + ' → ' + p.codes.at(-1);
    $('renApply').disabled = false;
  } catch (e) {
    $('renPreview').textContent = e.message;
    $('renApply').disabled = true;
  }
}
$('renumber').onclick = () => {
  $('renPrefix').value = project.prefix || '';
  renPreview();
  $('renumberDialog').showModal();
};
for (const id of ['renPrefix', 'renStart', 'renPad']) $(id).oninput = renPreview;
$('renumberForm').onsubmit = e => {
  e.preventDefault();
  try {
    const { items, codes } = renPlan();
    saveHistory();
    items.forEach((s, i) => (s.code = codes[i]));
    $('renumberDialog').close();
    refresh();
  } catch (e) {
    notify(e.message);
  }
};
// 2.2: all filters are presentation-only. Geometry assessment always uses project.stands.
const collator = new Intl.Collator('it', { numeric: true, sensitivity: 'base' });
const fold = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('it');
function sectorOf(s) {
  const c = s.code.trim();
  if (/^S\d+$/i.test(c)) return 'S';
  const m = /^(.+?)-\d+$/.exec(c);
  return m ? m[1].toLocaleUpperCase('it') : '~';
}
function updateSectors() {
  const el = $('sectorFilter'),
    old = el.value,
    values = [...new Set(project.stands.map(sectorOf))].sort(collator.compare);
  if (old && !values.includes(old)) values.push(old);
  const key = JSON.stringify(values);
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.replaceChildren(new Option('Tutti i settori', ''));
  for (const v of values) el.add(new Option(v === '~' ? 'Senza prefisso numerico' : v === 'S' ? 'S · standard' : v, v));
  el.value = old;
}
function filteredStands() {
  const q = fold($('search').value.trim()),
    sector = $('sectorFilter').value,
    status = $('statusFilter').value,
    sort = $('sortFilter').value;
  const result = project.stands.filter(s => {
    if (q && !q.split(/\s+/).every(t => fold(s.code + ' ' + s.name).includes(t))) return false;
    if (sector && sectorOf(s) !== sector) return false;
    const bad = analysis?.ids.has(s.id);
    return (
      !status ||
      { bad, good: !bad, locked: s.locked, unlocked: !s.locked, assigned: !!s.name.trim(), unassigned: !s.name.trim() }[
        status
      ]
    );
  });
  if (sort !== 'original')
    result.sort(
      (a, b) =>
        (sort === 'name' ? collator.compare(a.name || '\uffff', b.name || '\uffff') : 0) ||
        collator.compare(a.code, b.code),
    );
  return result;
}
function applyDim() {
  const on = $('dimOthers').checked,
    ids = on ? new Set(filteredStands().map(s => s.id)) : null;
  for (const layer of ['standLayer', 'bufferLayer', 'labelLayer']) {
    const nodes = $(layer).children;
    for (const node of nodes) {
      const id = Number(node.dataset.id);
      node.classList.toggle('dimmed', !!ids && id > 0 && !ids.has(id) && !group.has(id));
    }
  }
}
function filtersChanged() {
  listDraw();
  overviewDraw();
}
for (const id of ['sectorFilter', 'statusFilter', 'sortFilter', 'dimOthers']) $(id).onchange = filtersChanged;
$('clearFilters').onclick = () => {
  $('search').value = '';
  $('sectorFilter').value = '';
  $('statusFilter').value = '';
  $('sortFilter').value = 'code';
  $('dimOthers').checked = false;
  filtersChanged();
};
$('selectResults').onclick = () => {
  const ids = filteredStands().map(s => s.id);
  if (!ids.length) return;
  clearTool();
  group = new Set(ids);
  selected = ids[0];
  refresh();
  notify(ids.length + ' stand selezionati.');
};
$('focusResults').onclick = () => focusStands(filteredStands().map(s => s.id));
$('focusSelection').onclick = () => focusStands([...group]);
$('search').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    e.preventDefault();
    const result = filteredStands();
    if (result.length === 1) {
      clearTool();
      select(result[0].id);
      focusStands([result[0].id]);
    } else if (result.length) focusStands(result.map(s => s.id));
  }
});
function openSearch() {
  if (document.querySelector('.workspace').classList.contains('focus-mode')) $('focusMode').click();
  showTab('list');
  $('search').focus({ preventScroll: true });
  $('search').scrollIntoView({ block: 'nearest' });
  $('search').select();
}
$('findBtn').onclick = openSearch;
function updateFilterBadge() {
  const n = [
    $('sectorFilter').value,
    $('statusFilter').value,
    $('sortFilter').value !== 'code',
    $('dimOthers').checked,
  ].filter(Boolean).length;
  $('filterBadge').textContent = n;
  $('filterBadge').classList.toggle('hidden', !n);
  $('filterBadge').setAttribute('aria-label', n === 1 ? '1 filtro attivo' : n + ' filtri attivi');
}

// Dropdown menus (<details class="menu">): one open at a time, closed by an outside click or after a choice.
for (const menu of document.querySelectorAll('details.menu'))
  menu.addEventListener('toggle', () => {
    if (menu.open) closeMenus(menu);
  });
document.addEventListener('pointerdown', e => {
  for (const d of document.querySelectorAll('details.menu[open]')) if (!d.contains(e.target)) d.open = false;
});
for (const b of document.querySelectorAll('.menulist button')) b.addEventListener('click', () => closeMenus());

// Generic close buttons inside dialogs.
for (const b of document.querySelectorAll('dialog [data-close]')) b.onclick = () => b.closest('dialog').close();
function openHelp() {
  closeMenus();
  $('helpDialog').showModal();
}
$('helpBtn').onclick = openHelp;
$('focusMode').onclick = () => {
  const on = document.querySelector('.workspace').classList.toggle('focus-mode');
  $('focusMode').setAttribute('aria-pressed', on);
  $('focusMode').classList.toggle('active', on);
  requestAnimationFrame(overviewView);
};
const overviewSvg = $('overview');
function overviewVisible(on) {
  $('overviewCard').classList.toggle('hidden', !on);
  $('overviewToggle').classList.toggle('active', on);
  $('overviewToggle').setAttribute('aria-pressed', on);
  if (on) overviewDraw();
}
$('overviewToggle').onclick = () => overviewVisible($('overviewCard').classList.contains('hidden'));
$('overviewClose').onclick = () => overviewVisible(false);
function overviewDraw() {
  if ($('overviewCard').classList.contains('hidden')) return;
  const f = fitted(),
    a = project.viewAngle || 0;
  overviewSvg.setAttribute('viewBox', `${f.x} ${f.y} ${f.w} ${f.h}`);
  $('overviewWorld').setAttribute('transform', `rotate(${a})`);
  $('overviewPark').setAttribute('display', project.background ? 'none' : 'inline');
  $('overviewBackground').setAttribute('display', project.background ? 'inline' : 'none');
  const l = $('overviewStands');
  l.replaceChildren();
  const dim = $('dimOthers').checked ? new Set(filteredStands().map(s => s.id)) : null;
  for (const s of project.stands) {
    const bad = analysis?.ids.has(s.id),
      sel = group.has(s.id);
    make(
      'rect',
      {
        x: -s.w / 2,
        y: -s.h / 2,
        width: s.w,
        height: s.h,
        transform: `translate(${s.x} ${s.y}) rotate(${s.a})`,
        fill: bad ? '#cd6660' : s.color || '#6897af',
        stroke: sel ? '#173d32' : 'none',
        'stroke-width': sel ? 1.1 : 0,
        'vector-effect': 'non-scaling-stroke',
        opacity: dim && !dim.has(s.id) && !bad && !sel ? 0.25 : 1,
      },
      l,
    );
  }
  overviewView();
}
function overviewView() {
  const win = $('overviewWindow');
  if (!win) return;
  const a = project.viewAngle || 0,
    f = fitted();
  if (!$('overviewCard').classList.contains('hidden')) {
    overviewSvg.setAttribute('viewBox', `${f.x} ${f.y} ${f.w} ${f.h}`);
    $('overviewWorld').setAttribute('transform', `rotate(${a})`);
    const m = svg.getScreenCTM(),
      r = svg.getBoundingClientRect();
    let x = view.x,
      y = view.y,
      w = view.w,
      h = view.h;
    if (m && r.width && r.height) {
      const p = screenPoint({ clientX: r.left, clientY: r.top }),
        q = screenPoint({ clientX: r.right, clientY: r.bottom });
      x = p.x;
      y = p.y;
      w = q.x - p.x;
      h = q.y - p.y;
    }
    for (const [k, v] of Object.entries({ x, y, width: w, height: h })) win.setAttribute(k, v);
  }
  const px = svg.getScreenCTM()?.a;
  if (px > 0) {
    const max = 100 / px,
      pow = 10 ** Math.floor(Math.log10(max)),
      meters = [5, 2, 1].map(n => n * pow).find(n => n <= max) || pow / 2;
    $('scaleLine').style.width = meters * px + 'px';
    $('scaleText').textContent =
      fmt(meters, meters < 1 ? Math.min(6, Math.max(1, -Math.floor(Math.log10(meters)))) : 0) +
      ' m' +
      (project.background && !project.background.calibrated ? ' · provv.' : '');
  }
}
function navigateOverview(e) {
  if (drag || keyRotation || viewRotation) return;
  const m = overviewSvg.getScreenCTM();
  if (!m) return;
  const p = overviewSvg.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  const q = p.matrixTransform(m.inverse());
  setView({ ...view, x: q.x - view.w / 2, y: q.y - view.h / 2 });
  drawMeasure();
}
overviewSvg.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  e.preventDefault();
  overviewSvg.setPointerCapture(e.pointerId);
  navigateOverview(e);
});
overviewSvg.addEventListener('pointermove', e => {
  if (overviewSvg.hasPointerCapture(e.pointerId)) navigateOverview(e);
});
overviewSvg.addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  e.preventDefault();
  e.stopPropagation();
  setView({
    ...view,
    x: view.x + view.w * 0.15 * (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0),
    y: view.y + view.h * 0.15 * (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0),
  });
  drawMeasure();
});
function mapResized() {
  updatePixelSize();
  overviewView();
}
if (window.ResizeObserver) new ResizeObserver(mapResized).observe(svg);
else window.addEventListener('resize', mapResized);
// Image export: a clean JPEG/PNG of the plan (background, stand footprints and codes), oriented like the view.
// Indicators (buffers, grid, distances, selection, tools) are deliberately left out.
const EXPORT_MAX_PIXELS = 16e6;
function exportArea() {
  return document.querySelector('input[name="exportArea"]:checked')?.value || 'all';
}
// JPEG is the default (much lighter); PNG keeps the codes perfectly sharp.
function exportFormat() {
  return document.querySelector('input[name="exportFormat"]:checked')?.value === 'png' ? 'png' : 'jpeg';
}
// Rectangle to export, in view (rotated) coordinates, i.e. metres.
function exportRect(area) {
  if (area === 'view') {
    const r = svg.getBoundingClientRect();
    if (r.width && r.height) {
      const p = screenPoint({ clientX: r.left, clientY: r.top }),
        q = screenPoint({ clientX: r.right, clientY: r.bottom });
      return { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y };
    }
    return { ...view };
  }
  const b = bounds(),
    r = rectViewBounds([[0, 0], [b.w, 0], [b.w, b.h], [0, b.h], ...project.stands.flatMap(s => geom(s).p)]),
    m = Math.max(r.maxX - r.minX, r.maxY - r.minY) * 0.02;
  return { x: r.minX - m, y: r.minY - m, w: r.maxX - r.minX + 2 * m, h: r.maxY - r.minY + 2 * m };
}
function exportSize(rect, longSide) {
  const k = longSide / Math.max(rect.w, rect.h);
  let w = Math.round(rect.w * k),
    h = Math.round(rect.h * k);
  const reduced = w * h > EXPORT_MAX_PIXELS;
  if (reduced) {
    const f = Math.sqrt(EXPORT_MAX_PIXELS / (w * h));
    w = Math.floor(w * f);
    h = Math.floor(h * f);
  }
  return { w: Math.max(1, w), h: Math.max(1, h), reduced };
}
// Stand-alone SVG with inline styles (page CSS does not apply once the SVG is rasterised).
function buildExportSvg(rect, w, h) {
  const a = project.viewAngle || 0,
    b = project.background,
    dim = bounds(),
    strokeMeters = ((1.25 * Math.max(w, h)) / 2400) * (rect.w / w);
  const root = make('svg', {
    viewBox: `${rect.x} ${rect.y} ${rect.w} ${rect.h}`,
    width: w,
    height: h,
    'font-family': 'Inter, system-ui, -apple-system, "Segoe UI", Arial, sans-serif',
  });
  const world = make('g', { transform: `rotate(${a})` }, root);
  if (b)
    make(
      'image',
      { href: b.data, x: 0, y: 0, width: dim.w, height: dim.h, opacity: b.opacity, preserveAspectRatio: 'none' },
      world,
    );
  else {
    make('defs', {}, root).append($('tree').cloneNode(true));
    world.append($('park').cloneNode(true), $('mapDecor').cloneNode(true));
  }
  const labels = make('g', {}, world);
  for (const s of project.stands) {
    const g = make('g', { transform: `translate(${s.x} ${s.y}) rotate(${s.a})` }, world);
    make(
      'rect',
      {
        x: -s.w / 2,
        y: -s.h / 2,
        width: s.w,
        height: s.h,
        fill: s.color || '#6897af',
        'fill-opacity': 0.92,
        stroke: '#32566b',
        'stroke-width': strokeMeters,
      },
      g,
    );
    const c = code(s.id),
      fs = Math.min(1.65, Math.max(0.35, s.w / (Math.max(c.length, 3) * 0.65)));
    make(
      'text',
      {
        x: s.x,
        y: s.y + fs * 0.35,
        transform: `rotate(${-a} ${s.x} ${s.y})`,
        'font-size': fs,
        'font-weight': 700,
        'text-anchor': 'middle',
        fill: '#fff',
        stroke: '#31566b',
        'stroke-width': fs * 0.1,
        'stroke-linejoin': 'round',
        'paint-order': 'stroke',
      },
      labels,
    ).textContent = c;
  }
  world.append(labels);
  return root;
}
function drawScaleBar(ctx, w, h, metersPerPixel) {
  const k = Math.max(w, h) / 2400,
    target = w * 0.18 * metersPerPixel,
    pow = 10 ** Math.floor(Math.log10(target)),
    meters = [5, 2, 1].map(n => n * pow).find(n => n <= target) || pow,
    len = meters / metersPerPixel,
    provisional = project.background && !project.background.calibrated,
    label =
      fmt(meters, meters < 1 ? Math.min(6, Math.max(1, -Math.floor(Math.log10(meters)))) : 0) +
      ' m' +
      (provisional ? ' · scala provvisoria' : ''),
    pad = 14 * k,
    font = 26 * k,
    tick = 9 * k;
  ctx.font = `600 ${font}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
  const boxW = Math.max(len, ctx.measureText(label).width) + 2 * pad,
    boxH = pad + font + 8 * k + tick + pad,
    x = 24 * k,
    y = h - 24 * k - boxH;
  ctx.fillStyle = 'rgba(255,255,255,0.93)';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, boxW, boxH, 6 * k);
  else ctx.rect(x, y, boxW, boxH);
  ctx.fill();
  ctx.fillStyle = '#20342f';
  ctx.textBaseline = 'top';
  ctx.fillText(label, x + pad, y + pad);
  const by = y + boxH - pad;
  ctx.strokeStyle = '#20342f';
  ctx.lineWidth = 2 * k;
  ctx.beginPath();
  ctx.moveTo(x + pad, by - tick);
  ctx.lineTo(x + pad, by);
  ctx.lineTo(x + pad + len, by);
  ctx.lineTo(x + pad + len, by - tick);
  ctx.stroke();
}
function exportPreview() {
  const rect = exportRect(exportArea()),
    { w, h, reduced } = exportSize(rect, +$('exportSize').value),
    b = project.background;
  $('exportPreview').textContent =
    `${w} × ${h} px · area ${fmt(rect.w, 1)} × ${fmt(rect.h, 1)} m` +
    (reduced ? ' · risoluzione ridotta al limite di 16 megapixel' : '') +
    (exportFormat() === 'png' ? ' · PNG: massima nitidezza, file più pesante' : '') +
    (b && !b.calibrated ? ' · Scala provvisoria: la barra di scala è indicativa.' : '');
  $('exportApply').textContent = exportFormat() === 'png' ? 'Scarica PNG' : 'Scarica JPEG';
}
async function exportImage() {
  const rect = exportRect(exportArea()),
    format = exportFormat(),
    { w, h } = exportSize(rect, +$('exportSize').value),
    svgText = new XMLSerializer().serializeToString(buildExportSvg(rect, w, h)),
    url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  $('exportApply').disabled = true;
  notify('Generazione immagine…');
  try {
    const img = await decodeImage(url),
      canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = project.background ? '#ffffff' : '#e8ede5';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    if ($('exportScale').checked) drawScaleBar(ctx, w, h, rect.w / w);
    const blob = await new Promise((resolve, reject) =>
      canvas.toBlob(b => (b ? resolve(b) : reject(Error('memoria insufficiente'))), `image/${format}`, 0.9),
    );
    download(filename() + (format === 'png' ? '.png' : '.jpg'), blob);
    $('exportDialog').close();
    notify(`Immagine esportata (${format.toUpperCase()}): ${w} × ${h} px.`);
  } catch (e) {
    notify('Esportazione non riuscita: ' + (e?.message || e));
  } finally {
    URL.revokeObjectURL(url);
    $('exportApply').disabled = false;
  }
}
$('imageBtn').onclick = () => {
  finishKey();
  finishView();
  closeMenus();
  exportPreview();
  $('exportDialog').showModal();
};
for (const el of document.querySelectorAll('#exportForm input, #exportForm select'))
  el.addEventListener('change', exportPreview);
$('exportForm').onsubmit = e => {
  e.preventDefault();
  exportImage();
};
// Recovery: a single emergency snapshot in IndexedDB, not a replacement for the JSON project file.
const DB_NAME = 'ExpoBoothPlannerRecovery',
  LEGACY_DB_NAME = 'OutdoorFairPlannerRecovery';
let db = null,
  backupReady = false,
  backupBlocked = false,
  backupBusy = false,
  backupTimer = null,
  backupBaseline = '',
  backupStored = null;
// state: '' active · 'pending' writing · 'blocked' a copy awaits a decision · 'off' paused · 'error'
function setBackupStatus(short, state = '', detail = '') {
  $('backupStatus').textContent = short;
  $('backupBar').dataset.state = state;
  $('backupBar').querySelector('summary').title = detail || short;
  $('backupDetail').textContent = detail;
}
function dbOpen(name = DB_NAME) {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) return reject(Error('IndexedDB non disponibile'));
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('drafts');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Archivio bloccato'));
  });
}
function dbOp(mode, fn, database = db) {
  return new Promise((resolve, reject) => {
    const tx = database.transaction('drafts', mode);
    let result;
    const req = fn(tx.objectStore('drafts'));
    req.onsuccess = () => {
      result = req.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = tx.onabort = () => reject(tx.error || req.error || Error('Archivio non disponibile'));
  });
}
// Earlier versions used another database name (shared by every page on the same origin,
// e.g. all GitHub Pages sites of one account). Move that copy once, then remove the old database.
async function migrateLegacyBackup() {
  try {
    if (!indexedDB.databases || !(await indexedDB.databases()).some(d => d.name === LEGACY_DB_NAME)) return null;
    const legacy = await dbOpen(LEGACY_DB_NAME);
    let record = null;
    try {
      record = await dbOp('readonly', s => s.get('latest'), legacy);
    } finally {
      legacy.close();
    }
    if (record) await dbOp('readwrite', s => s.put(record, 'latest'));
    indexedDB.deleteDatabase(LEGACY_DB_NAME);
    return record || null;
  } catch {
    return null;
  }
}
function backupControls() {
  $('recoverBackup').hidden = $('discardBackup').hidden = !backupStored;
  $('recoverBackup').disabled = $('discardBackup').disabled = backupBusy;
}
function backupStamp(r) {
  return new Date(r.at).toLocaleString('it-IT');
}
function backupTime(r) {
  return new Date(r.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}
function showBlockedStatus() {
  setBackupStatus(
    'Copia di recupero da gestire',
    'blocked',
    `Copia del ${backupStamp(backupStored)} («${backupStored.name}»). Il recupero automatico è sospeso finché non la recuperi o la scarti.`,
  );
}
function showActiveStatus(detail = 'In attesa di modifiche da salvare.') {
  if (!$('autosave').checked)
    setBackupStatus('Recupero sospeso', 'off', 'Il recupero automatico è disattivato. Salva il progetto in JSON.');
  else if (backupBlocked) showBlockedStatus();
  else setBackupStatus('Recupero locale attivo', '', detail);
}
async function initBackup() {
  backupBaseline = JSON.stringify(project);
  try {
    db = await dbOpen();
    backupStored = (await dbOp('readonly', s => s.get('latest'))) || (await migrateLegacyBackup());
  } catch (e) {
    $('autosave').checked = false;
    $('autosave').disabled = true;
    setBackupStatus(
      'Recupero locale non disponibile',
      'error',
      'Questo browser non consente la copia di emergenza. Salva il progetto in JSON manualmente.',
    );
    return;
  }
  backupReady = true;
  backupBlocked = !!backupStored;
  backupControls();
  if (!backupStored) {
    showActiveStatus();
    queueBackup();
    return;
  }
  // A previous session left a copy: ask right away instead of silently pausing the autosave.
  showBlockedStatus();
  $('recoveryInfo').textContent =
    `Progetto «${backupStored.name}», copiato nel browser il ${backupStamp(backupStored)}.`;
  if (document.querySelector('dialog[open]')) return;
  const choice = await ask($('recoveryDialog'));
  if (choice === 'recover') await recoverBackup(false);
  else if (choice === 'discard') await discardBackup(false);
}
function queueBackup() {
  updateDirty();
  if (!backupReady || backupBlocked || !$('autosave').checked) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(saveBackup, 850);
}
async function saveBackup() {
  if (!backupReady || backupBlocked || !$('autosave').checked) return;
  if (backupBusy || drag || keyRotation || viewRotation) {
    queueBackup();
    return;
  }
  const data = JSON.stringify(project);
  if (data === backupBaseline) return;
  backupBusy = true;
  backupControls();
  setBackupStatus('Salvataggio copia…', 'pending');
  try {
    const record = { name: project.name, at: Date.now(), data, view: { ...view } };
    await dbOp('readwrite', s => s.put(record, 'latest'));
    backupStored = record;
    backupBaseline = data;
    setBackupStatus('Copia locale · ' + backupTime(record), '', 'Ultima copia di emergenza: ' + backupStamp(record));
  } catch (e) {
    setBackupStatus(
      'Copia locale non riuscita',
      'error',
      'Spazio o permessi insufficienti nel browser. Salva il progetto in JSON manualmente.',
    );
  } finally {
    backupBusy = false;
    backupControls();
  }
}
$('autosave').onchange = () => {
  if (!$('autosave').checked) clearTimeout(backupTimer);
  showActiveStatus('Recupero automatico attivo.');
  queueBackup();
};
async function recoverBackup(confirmFirst = true) {
  if (!backupStored || backupBusy) return;
  if (
    confirmFirst &&
    !confirm('Ripristinare la copia locale? Le modifiche attuali saranno sostituite (puoi annullare).')
  )
    return;
  backupBusy = true;
  backupControls();
  try {
    const r = backupStored,
      p = validate(JSON.parse(r.data));
    if (p.background) {
      const im = await decodeImage(p.background.data);
      if (im.naturalWidth !== p.background.pw || im.naturalHeight !== p.background.ph) throw Error('Sfondo incoerente');
    }
    saveHistory();
    project = p;
    selected = null;
    group.clear();
    clearTool();
    cameraDraw();
    fit();
    syncProject();
    const v = r.view;
    if (v && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(v[k])) && v.w > 0 && v.h > 0) setView(v);
    backupBaseline = JSON.stringify(project);
    backupBlocked = false;
    showActiveStatus('Copia del ' + backupStamp(r) + ' recuperata.');
    notify('Copia locale recuperata.');
  } catch (e) {
    setBackupStatus('Recupero non riuscito', 'error', 'Recupero non riuscito: ' + e.message);
  } finally {
    backupBusy = false;
    backupControls();
    queueBackup();
  }
}
async function discardBackup(confirmFirst = true) {
  if (
    !backupStored ||
    backupBusy ||
    (confirmFirst && !confirm('Eliminare la copia di emergenza locale? I file JSON esportati non saranno modificati.'))
  )
    return;
  backupBusy = true;
  backupControls();
  try {
    await dbOp('readwrite', s => s.delete('latest'));
    const wasBlocked = backupBlocked;
    backupStored = null;
    backupBlocked = false;
    if (!wasBlocked) backupBaseline = JSON.stringify(project);
    showActiveStatus('Copia precedente eliminata.');
    if (wasBlocked) queueBackup();
  } catch (e) {
    setBackupStatus('Errore copia locale', 'error', 'Impossibile eliminare la copia locale.');
  } finally {
    backupBusy = false;
    backupControls();
  }
}
$('recoverBackup').onclick = () => recoverBackup();
$('discardBackup').onclick = () => discardBackup();
// Attempt a committed pending write when leaving the tab; the browser may terminate before it completes.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveBackup();
});

modeSet('select');
cameraDraw();
fit();
syncProject();
markSaved();
initBackup();
