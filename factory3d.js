/* Dark Factory floor: a live isometric scene of the incident line.
   Loaded by app.js with import(), only when the section is near the screen and
   the device has a real GPU. Draws only when something moves: no idle loop.
   three.js r170 is vendored in vendor/ (MIT, see vendor/three.LICENSE): the
   page's CSP allows scripts from this origin only.
   Every string goes in through textContent. */
import * as THREE from './vendor/three.module.min.js';

const C = { bg: 0x090c12, frame: 0x3d6a85, line: 0x1c2230, fill: 0x0e131c, bad: 0xff7a70,
  warn: 0xf5c05a, ok: 0x5ee0c0, dim: 0x323b52, hot: 0xff5a4d, crate: 0x1a0f10 };
const X = [-9.5, -5.7, -1.9, 1.9, 5.7, 9.5];
const START = -11, END = X[5] + 1.7;

function hms(ms) { return new Date(ms).toISOString().slice(11, 19); }
function day(ms) { return new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
function span(s) {
  if (s == null) return '';
  if (s < 3600) return Math.floor(s / 60) + 'm ' + ('0' + (s % 60)).slice(-2) + 's';
  return Math.floor(s / 3600) + 'h ' + ('0' + Math.floor((s % 3600) / 60)).slice(-2) + 'm';
}

export function mount(root, df, opts) {
  const stage = root.querySelector('.ff__stage');
  const clock = root.querySelector('.ff__clock');
  const say = root.querySelector('.ff__say');
  const lampEl = root.querySelector('.ff__lamp');
  const done = root.querySelector('.ff__done');
  const play = root.querySelector('.ff__play');
  const reduced = opts && opts.reduced;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.bg);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const floor = new THREE.Group();
  scene.add(floor);

  // A box is a dark fill with hairline edges: the design language has no shadow and no glow.
  function box(w, h, d, x, y, z, edge, parent) {
    const g = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: C.fill, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: edge == null ? C.frame : edge }));
    m.add(e); m.position.set(x, y, z); m.userData.edge = e; (parent || floor).add(m); return m;
  }
  function edge(o, c) { o.userData.edge.material.color.set(c); }
  const lines = [];
  function seg(a, b) { lines.push(new THREE.Vector3(...a), new THREE.Vector3(...b)); }
  for (let i = -12; i <= 12; i += 2) seg([i, 0, -5], [i, 0, 5]);
  for (let k = -5; k <= 5; k += 2) seg([-12, 0, k], [12, 0, k]);
  for (let x = -11; x <= 11; x += 0.8) seg([x, 0.3, -0.7], [x, 0.3, 0.7]);
  floor.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: C.line })));
  const rails = [];
  [-0.7, 0.7].forEach(z => rails.push(new THREE.Vector3(-11, 0.3, z), new THREE.Vector3(11, 0.3, z)));
  floor.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rails), new THREE.LineBasicMaterial({ color: C.dim })));

  // stations
  const st = {};
  st.sense = box(1.6, 1.0, 2.2, X[0], 0.5, -2.2);
  [-0.5, 0, 0.5].forEach((o, i) => box(0.08, 0.9 + i * 0.25, 0.08, X[0] + o, 1.4 + i * 0.12, -2.2));
  st.wait = box(1.8, 1.4, 1.8, X[1], 0.7, -2.2);
  box(0.25, 2.0, 0.25, X[2], 1.0, -1.05); box(0.25, 2.0, 0.25, X[2], 1.0, 1.05);
  st.bar = box(0.18, 0.18, 2.4, X[2], 1.5, 0);
  st.bay = box(2.6, 2.2, 2.6, X[3], 1.1, -2.6);
  box(0.5, 0.5, 0.5, X[3] - 0.6, 0.25, 1.3);
  const arm = new THREE.Group(); arm.position.set(X[3] - 0.6, 0.5, 1.3); floor.add(arm);
  box(0.22, 1.6, 0.22, 0, 0.8, 0, null, arm); box(1.2, 0.18, 0.18, 0.55, 1.55, 0, null, arm);
  st.scan = box(0.2, 2.2, 2.6, X[4], 1.1, 0); st.scanTop = box(0.2, 0.2, 2.6, X[4], 2.2, 0);
  box(2.4, 0.15, 1.4, X[5], 0.9, -2.2);
  st.booth = box(1.8, 1.6, 1.8, X[3] + 2.2, 0.8, 4.0, C.dim);
  st.chair = box(0.5, 0.5, 0.5, X[3] + 2.2, 0.25, 4.0, C.dim);

  // The shelf holds one box for each real incident of the last 30 days, in its result colour.
  const shelf = (df.incidents || []).filter(i => !i.drill).slice(0, 8).reverse();
  shelf.forEach((inc, n) => {
    const col = inc.outcome === 'fixed' ? C.ok : inc.outcome === 'asked' ? C.warn : C.bad;
    box(0.42, 0.42, 0.42, X[5] - 0.9 + (n % 4) * 0.6, 1.19 + Math.floor(n / 4) * 0.5, -2.2, col);
  });

  const crate = box(0.8, 0.8, 0.8, END, 0.75, 0, C.ok);
  crate.material.color.set(C.crate);

  // labels: HTML over the canvas, in the design fonts
  const L = [
    ['Sense', 'alerts, jobs, deploys', X[0] - 1.4, 1.6, -0.6],
    ['Wait 5 min', 'noise clears itself', X[1], 2.2, -2.2],
    ['Safety gate', 'no deletes, money or messages', X[2], 2.8, 0],
    ['Agent bay', 'finds the cause, fixes it', X[3], 3.0, -2.6],
    ['Verify', 'the factory checks, not the agent', X[4], 3.0, 0],
    ['Closed', 'logged and published', X[5], 2.4, -2.2],
    ['Human booth', 'empty unless the agent asks', X[3] + 2.2, 2.0, 4.0],
  ].map(([t, s, x, y, z]) => {
    const d = document.createElement('div'); d.className = 'ff__lbl'; d.setAttribute('aria-hidden', 'true');
    const b = document.createElement('b'); b.textContent = t;
    const sp = document.createElement('span'); sp.textContent = s;
    d.appendChild(b); d.appendChild(sp); stage.appendChild(d);
    return { d, p: new THREE.Vector3(x, y, z) };
  });

  // camera: whole floor on a wide screen; on a phone it follows the incident
  let yaw = 0.34, target = 0.34, camX = 0;
  function frame() {
    const w = stage.clientWidth, h = stage.clientHeight, aspect = w / h, phone = w < 560;
    const half = phone ? 6.2 : 12.6;
    const fx = phone ? Math.max(-7, Math.min(7.5, crate.position.x)) : 0;
    camX += (fx - camX) * 0.12;
    cam.left = -half; cam.right = half; cam.top = half / aspect; cam.bottom = -half / aspect;
    cam.position.set(camX + Math.sin(yaw) * 30, 20, Math.cos(yaw) * 30);
    cam.lookAt(camX, 0.6, 0.4);
    cam.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    for (const l of L) {
      const v = l.p.clone().project(cam);
      l.d.style.left = ((v.x + 1) / 2 * w) + 'px';
      l.d.style.top = ((1 - v.y) / 2 * h - 14) + 'px';
    }
    return Math.abs(fx - camX) > 0.01;
  }

  // the story: the real times of the latest incident, compressed to about 11 s
  const inc = df.latest;
  const ms = k => (inc && inc[k] ? Date.parse(inc[k]) : null);
  const steps = [];
  if (inc) {
    const asked = ms('asked');
    steps.push({ at: ms('opened'), x: X[0], lab: 0, c: C.bad, text: inc.what + '. A sensor sees it.' });
    steps.push({ at: ms('opened'), x: X[1], lab: 1, c: C.bad, text: 'Still red: not noise. It goes on the line.' });
    if (ms('guard')) steps.push({ at: ms('guard'), x: X[2], lab: 2, c: C.bad, gate: true, text: 'Safety gate: no approval needed.' });
    steps.push({ at: ms('started') || ms('opened'), x: X[3], lab: 3, c: C.warn, agent: true, text: 'The agent works on the cause.' });
    if (asked) steps.push({ at: asked, x: X[3], lab: 6, c: C.warn, agent: true, booth: true, text: 'The agent asks me a question.' });
    steps.push({ at: ms('ended') || ms('closed'), x: X[4], lab: 4, c: C.ok,
      text: (inc.commit ? 'Fix shipped, commit ' + inc.commit + '. ' : '') + 'The factory checks it cleared.' });
    steps.push({ at: ms('closed'), x: END, lab: 5, c: C.ok, end: true, text: 'Closed. Logged. Published.' });
    steps.forEach((s, i) => { s.t = [0, 1.6, 3.2, 4.6, 7.6, 9.4, 10.8][i] || i * 1.6; });
    const last = steps[steps.length - 1]; last.t = steps[steps.length - 2].t + 1.8;
  }

  const LAMP = {
    'lights-out': ['Lights out', ''], 'working': ['Agent on the floor', 'is-warn'], 'waiting': ['Waiting on me', 'is-wait'] };
  function setLamp(state) {
    const l = LAMP[state] || LAMP['lights-out'];
    lampEl.textContent = l[0]; lampEl.className = 'ff__lamp ' + l[1];
  }
  function mark(lab, hot) {
    L.forEach((l, n) => { l.d.classList.toggle('is-on', n === lab); l.d.classList.toggle('is-hot', n === lab && !!hot); });
  }

  // the live state, shown when no replay runs
  function rest() {
    const live = df.lamp || 'lights-out';
    setLamp(live);
    mark(-1);
    st.bar.position.y = 1.5;
    edge(st.bay, live === 'lights-out' ? C.frame : C.warn);
    edge(st.booth, live === 'waiting' ? C.hot : C.dim);
    edge(st.chair, live === 'waiting' ? C.hot : C.dim);
    if (live === 'lights-out') {
      crate.position.x = END; edge(crate, C.ok);
      say.textContent = 'Lights out. Nothing is broken, and nobody is on the floor.';
    } else {
      crate.position.x = X[3]; edge(crate, C.warn);
      say.textContent = live === 'waiting' ? 'An agent is waiting on my answer.' : 'Something broke. An agent is fixing it now.';
    }
    if (inc) clock.textContent = 'Last incident ' + day(ms('opened'));
  }

  let t0 = 0, running = false, raf = 0, visible = true, settle = 0;
  function tick(now) {
    raf = 0;
    yaw += (target - yaw) * 0.15;
    let moving = Math.abs(target - yaw) > 0.0005;
    if (running) {
      moving = true;
      const t = (now - t0) / 1000;
      let i = 0;
      for (let n = 0; n < steps.length; n++) if (t >= steps[n].t) i = n;
      const cur = steps[i], next = steps[i + 1];
      const k = next ? Math.min(1, (t - cur.t) / (next.t - cur.t)) : 1;
      const fromX = i === 0 ? START : steps[i - 1].x;
      crate.position.x = fromX + (cur.x - fromX) * Math.min(1, k * 1.8);
      edge(crate, cur.c);
      const at = next ? cur.at + (next.at - cur.at) * k : cur.at;
      clock.textContent = hms(at) + ' UTC · ' + day(at);
      say.textContent = cur.text;
      mark(cur.lab, cur.c === C.bad || cur.booth);
      st.bar.position.y = i >= 2 ? 2.3 : 1.5;
      arm.rotation.y = cur.agent ? Math.sin(t * 6) * 0.8 : 0;
      edge(st.bay, cur.agent ? C.warn : C.frame);
      edge(st.booth, cur.booth ? C.hot : C.dim); edge(st.chair, cur.booth ? C.hot : C.dim);
      edge(st.scan, cur.lab === 4 ? C.ok : C.frame); edge(st.scanTop, cur.lab === 4 ? C.ok : C.frame);
      setLamp(cur.end ? 'lights-out' : cur.booth ? 'waiting' : 'working');
      if (cur.end && t > cur.t + 1.2) {
        running = false;
        const verdict = inc.outcome === 'fixed' ? 'no human' : inc.outcome === 'asked' ? 'after my answer' : 'handed to me';
        done.textContent = '';
        const b = document.createElement('b');
        b.textContent = inc.outcome === 'gave-up' ? 'Not fixed' : 'Fixed in ' + span(inc.took_s);
        done.appendChild(b); done.appendChild(document.createTextNode(' · ' + verdict));
        done.hidden = false;
        play.disabled = false;
        settle = now + 700;
        rest();
        say.textContent = 'Closed. Logged. Published.';
      }
    } else if (df.lamp === 'working' && visible && !reduced) {
      arm.rotation.y = Math.sin(now / 1000 * 2) * 0.6; moving = true;  // live: the agent is at work
    }
    const panning = frame();
    renderer.render(scene, cam);
    if (visible && (moving || panning || now < settle)) raf = requestAnimationFrame(tick);
  }
  function wake() { settle = performance.now() + 250; if (!raf && visible) raf = requestAnimationFrame(tick); }

  function replay() {
    if (!inc) return;
    done.hidden = true; play.disabled = true;
    crate.position.x = START; t0 = performance.now(); running = true;
    if (reduced) { t0 -= 60000; }  // reduced motion: jump to the end state
    wake();
  }
  play.addEventListener('click', replay);
  if (!inc) play.hidden = true;

  // drag to turn, inside a small range so the line always reads left to right
  let drag = null;
  stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: target }; });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    target = Math.max(-0.2, Math.min(0.9, drag.y - (e.clientX - drag.x) * 0.006)); wake();
  });
  window.addEventListener('pointerup', () => { drag = null; });

  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) wake(); }).observe(stage);
  new ResizeObserver(() => wake()).observe(stage);

  root.classList.add('is-3d');
  rest();
  frame(); renderer.render(scene, cam);
  // The first time the floor is on screen, and only when lights are out, replay the latest incident once.
  if (inc && (df.lamp || 'lights-out') === 'lights-out' && !reduced) setTimeout(replay, 500);
}
