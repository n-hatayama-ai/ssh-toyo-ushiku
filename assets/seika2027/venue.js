/* 会場への道のり（3D）
   学校3Dモデル（Blender で作った campus.glb）を使い、スクロールに合わせてカメラが
   全景 → 正門 → 講堂 → 3号館2階 → 3号館3階 と移動する。会場の建物・階だけライム色で光らせる。
   座標は Blender と同じ (x=東, y=北, z=上, m)。three.js では (x, z, -y)。 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const sec = document.getElementById('venue');
const stage = sec.querySelector('.v-stage');
const pinsEl = sec.querySelector('.v-pins');
const steps = [...sec.querySelectorAll('.v-step')];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x, y, z) => new THREE.Vector3(x, z, -y);
const FH = 3.9;            // 階高
const LIME = 0xd7ff3b;

/* ---------- 3号館3階の平面図（スクロールの最後に出す） ---------- */
{
  const rooms = [   // 名前, x0, x1, 区分（data.py の SAN_S[3] と同じ）
    ['1J', 45, 54.5, 1], ['1K', 54.5, 64, 1], ['', 64, 68, 0], ['3演習室A', 68, 77, 1], ['2K', 77, 85.5, 1], ['3K', 85.5, 94, 1]];
  const y0 = 82, y1 = 95, yc0 = 95, yc1 = 98, yn1 = 104, sx = 10, X = x => (x - 39) * sx, Y = y => (yn1 - y) * sx;
  let s = `<rect x="0" y="0" width="${55 * sx}" height="${22 * sx}" rx="6" class="pl"/>`;
  s += `<rect x="${X(39)}" y="${Y(yc1)}" width="${55 * sx}" height="${(yc1 - yc0) * sx}" class="co"/>`;
  s += `<text x="${X(40.5)}" y="${Y(yc1) + 21}" class="cn">廊下</text>`;
  s += `<rect x="${X(39) + 3}" y="${Y(y1) + 3}" width="${6 * sx - 6}" height="${13 * sx - 6}" rx="4" class="sv"/><text x="${X(42)}" y="${Y(88.5)}" class="sn">階段</text>`;
  for (const [n, a, b, on] of rooms) {
    s += `<rect x="${X(a) + 3}" y="${Y(y1) + 3}" width="${(b - a) * sx - 6}" height="${13 * sx - 6}" rx="4" class="${on ? 'po' : 'sv'}"/>`;
    s += `<text x="${(X(a) + X(b)) / 2}" y="${Y(88.5)}" class="${on ? 'pn' : 'sn'}"${n.length > 3 ? ' style="font-size:.72em"' : ''}>${n || 'WC'}</text>`;
  }
  s += `<rect x="${X(39) + 3}" y="${Y(yn1) + 3}" width="${55 * sx - 6}" height="${6 * sx - 6}" rx="4" class="sv"/>`;
  s += `<text x="${X(66.5)}" y="${Y(101) + 6}" class="sn">階段・WC など</text>`;
  s += `<text x="${55 * sx / 2}" y="${22 * sx + 34}" class="dir">↓ 南（グラウンド側）</text>`;
  sec.querySelector('.v-plan').innerHTML = `<svg viewBox="-4 -4 ${55 * sx + 8} ${22 * sx + 48}" role="img" aria-label="3号館3階の平面図。ポスター発表の教室は 1J・1K・3演習室A・2K・3K の5教室">${s}</svg>`;
}

/* ---------- カメラの立ち位置（各ステップ） ---------- */
const NE = (t, dist, el, az = 40) => {   // 対象 t を、方位 az・仰角 el・距離 dist から見る
  const a = az * Math.PI / 180, e = el * Math.PI / 180;
  return [t[0] + dist * Math.cos(e) * Math.sin(a), t[1] + dist * Math.cos(e) * Math.cos(a), t[2] + dist * Math.sin(e)];
};
const shot = (t, dist, el, az) => ({ tgt: t, pos: NE(t, dist, el, az) });
const SHOTS = [
  { tgt: [-30, 40, 0], pos: [-250, -330, 250] },   // 全景
  shot([-92, -62, 0], 220, 34, 215),                 // 正門
  shot([30, 95, 6], 250, 32, 210),                   // 講堂
  shot([58, 92, 6], 230, 34, 118),                   // 3号館2階（南からだと北館に、北からだと特別教室棟に隠れるので東南東から）
  shot([48, 94, 8], 250, 38, 125),                   // 3号館3階＋講堂前
];
/* 各ステップで光らせるもの・印 */
const HL = { route: [1], kodo: [2, 4], lec: [3], f3: [4], san: [3, 4] };
const PINS = [
  { id: 'gate', p: [-104, -78, 3], t: '正門', on: [1] },
  { id: 'kodo', p: [25.5, 104, 19], t: '講堂', s: '受付（保護者）・開会・口頭発表', on: [2] },
  { id: 'lec', p: [54.5, 88.5, 2 * FH], t: 'レクチャールーム（3号館2階）', s: '受付（教育関係者）', on: [3] },
  { id: 'f3', p: [69.5, 88.5, 3 * FH], t: '3号館3階', s: 'ポスター発表（5教室）', on: [4] },
  { id: 'kmae', p: [25.5, 92, 9.5], t: '講堂前', s: 'ポスター発表（1か所）', on: [4] },
];

let started = false;
const io0 = new IntersectionObserver(es => { if (es[0].isIntersecting && !started) { started = true; io0.disconnect(); init(); } }, { rootMargin: '900px 0px' });
io0.observe(sec);

function init() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { stage.classList.add('nogl'); return; }
  const mobile = innerWidth < 760;
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
  renderer.shadowMap.enabled = !mobile; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x050607, 300, 820);
  const camera = new THREE.PerspectiveCamera(34, 1, 2, 2000);
  scene.add(new THREE.HemisphereLight(0xdfe7ee, 0x1a1d20, 1.0));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.0);
  { const az = 215 * Math.PI / 180, el = 42 * Math.PI / 180; sun.position.copy(V(Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)).multiplyScalar(420)); }
  sun.castShadow = !mobile; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 10, far: 1100 });
  sun.shadow.bias = -.0003; sun.shadow.normalBias = .6;
  scene.add(sun);

  /* 光らせる箱（建物の中が見えるよう、壁を通して描く） */
  const hl = {};
  const glow = (id, x0, x1, y0, y1, z0, z1, fill = .16) => {
    const g = new THREE.Group(), geo = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0);
    const m1 = new THREE.MeshBasicMaterial({ color: LIME, transparent: true, opacity: fill, depthTest: false, depthWrite: false });
    const m2 = new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 1, depthTest: false });
    g.add(new THREE.Mesh(geo, m1)); g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), m2));
    g.position.copy(V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); g.renderOrder = 10; g.children.forEach(c => c.renderOrder = 10);
    g.userData = { m: [m1, m2], base: [fill, 1], a: 0 }; g.visible = false; scene.add(g); (hl[id] ||= []).push(g);
  };
  glow('kodo', 12.7, 38.3, 67.5, 127, 0, 18);
  glow('san', 39, 94, 82, 104, 0, 4 * FH + .6, .04);
  glow('lec', 45, 64, 82, 95, FH, 2 * FH, .32);
  glow('f3', 39, 94, 82, 104, 2 * FH, 3 * FH, .3);
  // 正門からの通路（ライムの線）
  {
    const pth = [[-104, -78], [-92, -40], [-80, -10], [-66, 12], [-50, 26], [-30, 32]];
    const geo = new THREE.BufferGeometry().setFromPoints(pth.map(([x, y]) => V(x, y, .6)));
    const m = new THREE.LineBasicMaterial({ color: LIME, transparent: true, opacity: 1, depthTest: false });
    const ln = new THREE.Line(geo, m); ln.renderOrder = 10; ln.userData = { m: [m], base: [1], a: 0 }; ln.visible = false; scene.add(ln); hl.route = [ln];
    hl.gate = [];
  }

  /* 印（HTML） */
  for (const P of PINS) {
    const d = document.createElement('div'); d.className = 'v-pin';
    d.innerHTML = `<div class="v-tag"><b>${P.t}</b>${P.s ? `<small>${P.s}</small>` : ''}</div><i></i>`;
    pinsEl.append(d); P.el = d; P.v = V(...P.p);
  }

  /* モデル */
  const bar = sec.querySelector('.v-load i');
  new GLTFLoader().load('assets/seika2027/campus.glb', g => {
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m.name === 'turf') m.color.set('#55a251');   // 人工芝（Blenderの縞模様は書き出されないので色だけ）
      if (m.name === 'ground') o.castShadow = false;
    });
    scene.add(g.scene); stage.classList.add('ready'); kick();
  }, e => { if (e.total) bar.style.width = (e.loaded / e.total * 100) + '%'; }, () => stage.classList.add('nogl'));

  /* スクロール → ステップ */
  const N = SHOTS.length;
  let prog = 0, cur = { pos: V(...SHOTS[0].pos), tgt: V(...SHOTS[0].tgt) }, running = false;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const measure = () => {
    // .v-step は1つ100vh。ステップ j の文字がちょうど画面にあるとき prog = j
    const r = sec.querySelector('.v-scroll').getBoundingClientRect();
    prog = Math.min(N - 1, Math.max(0, -r.top / innerHeight));
  };
  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 1 ? 52 : 34; camera.updateProjectionMatrix(); kick();
  };
  addEventListener('resize', resize); resize();
  addEventListener('scroll', () => { measure(); kick(); }, { passive: true });
  measure();

  const tmp = new THREE.Vector3();
  function frame() {
    // ステップ間：前半は止まり、後半でゆっくり移動
    const i = Math.min(N - 2, Math.floor(prog)), f = prog - i, t = ease(Math.min(1, Math.max(0, (f - .25) / .6)));
    const A = SHOTS[i], B = SHOTS[i + 1];
    const pos = V(...A.pos).lerp(V(...B.pos), t), tgt = V(...A.tgt).lerp(V(...B.tgt), t);
    // 全景から正門へは、遠回りしすぎないよう少し上を通る
    if (i === 0) pos.y += Math.sin(Math.PI * t) * 30;
    const k = RM ? 1 : .09;
    cur.pos.lerp(pos, k); cur.tgt.lerp(tgt, k);
    camera.position.copy(cur.pos); camera.lookAt(cur.tgt);
    const step = Math.round(prog);
    steps.forEach((s, j) => s.classList.toggle('on', j === step));
    let moving = cur.pos.distanceTo(pos) > .05 || cur.tgt.distanceTo(tgt) > .05;
    // 光
    for (const [id, arr] of Object.entries(hl)) {
      const want = (HL[id] || []).includes(step) ? 1 : 0;
      for (const g of arr) {
        const u = g.userData; u.a += (want - u.a) * (RM ? 1 : .12); if (Math.abs(want - u.a) > .01) moving = true;
        g.visible = u.a > .01; u.m.forEach((m, j) => m.opacity = u.base[j] * u.a * (id === 'f3' || id === 'lec' ? (.75 + .25 * Math.sin(performance.now() / 380)) : 1));
        if (g.visible && (id === 'f3' || id === 'lec')) moving = true;
      }
    }
    renderer.render(scene, camera);
    // 印
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const P of PINS) {
      const on = P.on.includes(step);
      tmp.copy(P.v).project(camera);
      const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
      P.el.style.transform = `translate(${x}px, ${y}px)`;
      P.el.classList.toggle('on', on && tmp.z < 1 && x > 20 && x < w - 20 && y > 40 && y < h - 20);
    }
    if (moving && running) requestAnimationFrame(frame); else idle = true;
  }
  let idle = true;
  function kick() { if (running && idle) { idle = false; requestAnimationFrame(frame); } }
  new IntersectionObserver(es => { running = es[0].isIntersecting; if (running) kick(); }, { rootMargin: '100px 0px' }).observe(sec);
}
