/* ============================================================
   نمره‌یار — لایه تجربه سه‌بعدی (Three.js)
   - پس‌زمینه تعاملی با ذرات و احجام هندسی
   - کارت‌های کلاس با مارپیچ سه‌بعدی چرخان
   - جایگزین خودکار برای دستگاه‌های ضعیف یا بدون WebGL
   ============================================================ */
import * as THREE from "./vendor/three.module.min.js";

const root = document.documentElement;
const smallScreen = window.innerWidth < 760;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lowPower = (navigator.hardwareConcurrency || 8) <= 2 || navigator.deviceMemory === 1;
const CARD_COLORS = { blue: 0x4b8dff, turquoise: 0x22e0d0, purple: 0x9b5cff, violet: 0xb96bff };

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
}
if (!webglAvailable()) { root.classList.remove("webgl"); }
else {
  try { init(); } catch (err) { console.warn("3D effects disabled:", err); root.classList.remove("webgl"); }
}

function init() {
  const bg = initBackground();
  root.classList.add("webgl");
  const cards = new Map();
  let rafId = 0, lastTime = 0, heroVisible = true;

  function initCard(el) {
    if (el.dataset.fxReady) return;
    el.dataset.fxReady = "1";
    const canvas = el.querySelector(".spiral-canvas");
    if (!canvas) return;
    let inst;
    try { inst = createSpiral(canvas, CARD_COLORS[el.dataset.accent] || CARD_COLORS.blue); }
    catch (err) { el.classList.add("no-3d"); return; }
    inst.el = el;
    inst.visible = true;
    inst.tx = 0; inst.ty = 0; inst.cx = 0; inst.cy = 0;
    cards.set(canvas, inst);
    if (el._fxIO) el._fxIO.disconnect();
    if ("IntersectionObserver" in window) {
      el._fxIO = new IntersectionObserver(entries => {
        for (const e of entries) inst.visible = e.isIntersecting;
      }, { rootMargin: "140px" });
      el._fxIO.observe(el);
    }
    if (!reducedMotion) {
      if (window.matchMedia("(hover:hover)").matches) {
        el.addEventListener("pointermove", ev => {
          const r = el.getBoundingClientRect();
          const x = (ev.clientX - r.left) / r.width * 2 - 1;
          const y = (ev.clientY - r.top) / r.height * 2 - 1;
          inst.tx = Math.max(-1, Math.min(1, x));
          inst.ty = Math.max(-1, Math.min(1, y));
          el.style.setProperty("--rx", (-inst.ty * 7).toFixed(2) + "deg");
          el.style.setProperty("--ry", (inst.tx * 9).toFixed(2) + "deg");
        });
        el.addEventListener("pointerleave", () => {
          inst.tx = 0; inst.ty = 0;
          el.style.setProperty("--rx", "0deg");
          el.style.setProperty("--ry", "0deg");
        });
      }
    }
    canvas.addEventListener("webglcontextlost", ev => {
      ev.preventDefault();
      el.classList.add("no-3d");
      disposeCard(canvas, cards);
    });
    resizeCard(inst);
  }

  function scan(node) {
    if (node.nodeType !== 1) return;
    if (node.matches && node.matches(".class-card")) initCard(node);
    node.querySelectorAll && node.querySelectorAll(".class-card:not([data-fx-ready])").forEach(initCard);
  }

  function prune() {
    for (const [canvas, inst] of cards) {
      if (!inst.el.isConnected) disposeCard(canvas, cards);
    }
  }

  // Mount initial cards and watch for cards rendered later (overview page, re-renders)
  document.querySelectorAll(".class-card").forEach(initCard);
  if ("MutationObserver" in window) {
    new MutationObserver(list => {
      let removed = false;
      for (const m of list) {
        m.addedNodes.forEach(scan);
        if (m.removedNodes.length) removed = true;
      }
      if (removed) prune();
    }).observe(document.body, { childList: true, subtree: true });
  }

  // Pause the main background animation when the page is in a background tab
  document.addEventListener("visibilitychange", () => {
    if (reducedMotion) return;
    if (document.hidden) { cancelAnimationFrame(rafId); rafId = 0; }
    else if (!rafId) { lastTime = 0; rafId = requestAnimationFrame(loop); }
  });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      bg.resize();
      for (const inst of cards.values()) resizeCard(inst);
      if (reducedMotion) drawStatic(0);
    }, 160);
  });

  if (reducedMotion) { drawStatic(0); return; }

  function drawStatic(t) {
    bg.render(t);
    for (const inst of cards.values()) if (inst.visible) inst.render(t, 0, 0);
  }

  function loop(ts) {
    rafId = requestAnimationFrame(loop);
    if (document.hidden) return;
    const t = ts / 1000;
    const dt = lastTime ? Math.min(0.05, t - lastTime) : 0.016;
    lastTime = t;
    bg.render(t);
    for (const inst of cards.values()) {
      if (!inst.visible) continue;
      const k = 1 - Math.pow(0.001, dt); // smooth pointer easing
      inst.cx += (inst.tx - inst.cx) * k;
      inst.cy += (inst.ty - inst.cy) * k;
      inst.render(t, inst.cx, inst.cy);
    }
  }
  rafId = requestAnimationFrame(loop);
}

/* ---------------- پس‌زمینه ---------------- */
function initBackground() {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) return { render: () => {}, resize: () => {} };
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  const dprCap = smallScreen || lowPower ? 1.25 : 1.75;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 90);
  camera.position.set(0, 0, 15);

  scene.add(new THREE.AmbientLight(0x6f86ff, 1.1));
  const key = new THREE.DirectionalLight(0x7fb0ff, 2.4); key.position.set(5, 7, 9); scene.add(key);
  const rim = new THREE.DirectionalLight(0xa855f7, 1.6); rim.position.set(-8, -3, 5); scene.add(rim);
  const teal = new THREE.PointLight(0x22e0d0, 55, 45); teal.position.set(9, 3, 6); scene.add(teal);

  // ذرات شناور
  const count = smallScreen || lowPower ? 150 : 360;
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const palette = [new THREE.Color(0x4b8dff), new THREE.Color(0x22e0d0), new THREE.Color(0x9b5cff), new THREE.Color(0xc46bff), new THREE.Color(0xbfd4ff)];
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 44;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 26;
    pos[i * 3 + 2] = -Math.random() * 20 + 3;
    const c = palette[i % palette.length];
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.13, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  }));
  scene.add(particles);

  const shapes = [];
  function addShape(geometry, color, opacity, x, y, z, opts = {}) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const mat = opts.solid
      ? new THREE.MeshStandardMaterial({ color: 0x0a1438, emissive: color, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.7, flatShading: true })
      : new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity, depthWrite: false });
    const mesh = new THREE.Mesh(geometry, mat);
    group.add(mesh);
    if (opts.wireOverlay) {
      group.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: opts.wireColor || color, wireframe: true, transparent: true, opacity: opts.wireOverlay, depthWrite: false })));
    }
    scene.add(group);
    shapes.push({ group, mesh, baseY: y, phase: Math.random() * Math.PI * 2, sx: (0.08 + Math.random() * 0.14) * (Math.random() < 0.5 ? -1 : 1), sy: 0.1 + Math.random() * 0.16, amp: 0.22 + Math.random() * 0.3, baseRot: mesh.rotation.clone() });
  }

  addShape(new THREE.IcosahedronGeometry(1.45, 0), 0x4b8dff, 0.55, -6.2, 3.4, -3, { solid: true, wireOverlay: 0.6, wireColor: 0x66a3ff });
  addShape(new THREE.OctahedronGeometry(1.15, 0), 0x22e0d0, 0.55, 6.3, -2.6, -2, { solid: true, wireOverlay: 0.65, wireColor: 0x7ff2e8 });
  addShape(new THREE.TorusGeometry(1.35, 0.3, 10, 30), 0x9b5cff, 0.36, 6.2, 4.6, -7);
  addShape(new THREE.DodecahedronGeometry(1.15, 0), 0xc46bff, 0.42, -5.6, -3.9, -3, { solid: true, wireOverlay: 0.45, wireColor: 0xc99cff });
  if (!smallScreen && !lowPower) {
    addShape(new THREE.TetrahedronGeometry(1.05, 0), 0x22e0d0, 0.34, -9.2, -0.4, -8);
    addShape(new THREE.TorusKnotGeometry(2, 0.42, 84, 10), 0x9b5cff, 0.15, -5.4, -3.4, -13);
    addShape(new THREE.SphereGeometry(5, 16, 10), 0x4b8dff, 0.07, 0, 0, -16);
  }

  const pointer = { x: 0, y: 0 };
  if (!reducedMotion && window.matchMedia("(hover:hover)").matches) {
    window.addEventListener("pointermove", ev => {
      pointer.x = (ev.clientX / window.innerWidth) * 2 - 1;
      pointer.y = (ev.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }
  let cx = 0, cy = 0;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
  }
  resize();

  function render(t) {
    cx += (pointer.x - cx) * 0.035;
    cy += (pointer.y - cy) * 0.035;
    camera.position.x = cx * 1.1;
    camera.position.y = -cy * 0.7;
    camera.lookAt(0, 0, -4);
    particles.rotation.y = t * 0.018;
    particles.rotation.x = Math.sin(t * 0.08) * 0.04;
    for (const s of shapes) {
      s.mesh.rotation.x = s.baseRot.x + t * s.sx;
      s.mesh.rotation.y = s.baseRot.y + t * s.sy;
      s.group.position.y = s.baseY + Math.sin(t * 0.45 + s.phase) * s.amp;
    }
    renderer.render(scene, camera);
  }
  return { render, resize };
}

/* ---------------- مارپیچ سه‌بعدی کارت کلاس ---------------- */
function createSpiral(canvas, accentHex) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !smallScreen, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  const dprCap = smallScreen ? 1.25 : 1.7;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 30);
  camera.position.set(0, 0, 7.4);

  scene.add(new THREE.AmbientLight(0x9fb4ff, 0.95));
  const key = new THREE.DirectionalLight(accentHex, 2.8); key.position.set(2.5, 3, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 1.2); fill.position.set(-3, -1.5, 3); scene.add(fill);

  const spin = new THREE.Group();
  scene.add(spin);

  // مارپیچ اصلی
  const POINTS = 64, TURNS = 2.15;
  const helixPts = [];
  for (let i = 0; i < POINTS; i++) {
    const f = i / (POINTS - 1);
    const a = f * Math.PI * 2 * TURNS;
    const r = 1.02 - 0.26 * Math.sin(Math.PI * f);
    helixPts.push(new THREE.Vector3(Math.cos(a) * r, -1.72 + f * 3.44, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(helixPts);

  const tubeMat = new THREE.MeshStandardMaterial({ color: accentHex, emissive: accentHex, emissiveIntensity: 1.05, metalness: 0.55, roughness: 0.28 });
  spin.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.05, 6, false), tubeMat));

  // مهره‌های نورانی روی مارپیچ
  const beadGeo = new THREE.SphereGeometry(0.115, 10, 8);
  const BEADS = 30;
  const beads = new THREE.InstancedMesh(beadGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: accentHex, emissiveIntensity: 1.7, roughness: 0.25, metalness: 0.25 }), BEADS);
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  for (let i = 0; i < BEADS; i++) {
    const p = curve.getPointAt(i / (BEADS - 1));
    const s = 0.72 + 0.5 * Math.sin((i / BEADS) * Math.PI);
    dummy.position.copy(p);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    beads.setMatrixAt(i, dummy.matrix);
    tmpColor.setHex(i % 3 === 0 ? 0xffffff : accentHex);
    beads.setColorAt(i, tmpColor);
  }
  beads.instanceMatrix.needsUpdate = true;
  if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
  spin.add(beads);

  // حلقه‌های مداری
  const ringMatA = new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.55, depthWrite: false });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.014, 6, 72), ringMatA);
  ringA.rotation.x = 1.15; ringA.rotation.y = 0.35;
  spin.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.011, 6, 72), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.32, depthWrite: false }));
  ringB.rotation.x = -0.85; ringB.rotation.z = 0.55;
  spin.add(ringB);

  // هسته
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: accentHex, emissiveIntensity: 0.95, metalness: 0.5, roughness: 0.2, flatShading: true }));
  scene.add(core);
  const coreWire = new THREE.Mesh(new THREE.IcosahedronGeometry(0.46, 0), new THREE.MeshBasicMaterial({ color: accentHex, wireframe: true, transparent: true, opacity: 0.4, depthWrite: false }));
  scene.add(coreWire);

  spin.rotation.x = 0.16;

  function resizeCard(inst) {
    const w = inst.canvas.clientWidth || inst.el.clientWidth || 180;
    const h = inst.canvas.clientHeight || 120;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.fov = w / Math.max(h, 1) < 1 ? 46 : 38;
    camera.updateProjectionMatrix();
  }

  const inst = {
    el: null, canvas, visible: true, tx: 0, ty: 0, cx: 0, cy: 0,
    resize: resizeCard,
    render(t, px, py) {
      spin.rotation.y = t * 0.75 + px * 1.15;
      spin.rotation.x = 0.16 - py * 0.45;
      spin.position.y = Math.sin(t * 0.9) * 0.07;
      ringA.rotation.z = t * 0.5;
      ringB.rotation.z = -t * 0.4;
      core.rotation.x = t * 0.6; core.rotation.y = t * 0.85;
      core.scale.setScalar(1 + Math.sin(t * 1.8) * 0.06);
      coreWire.rotation.x = -t * 0.4; coreWire.rotation.y = -t * 0.55;
      renderer.render(scene, camera);
    },
    dispose() {
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch {}
    }
  };
  inst.canvas = canvas;
  return inst;
}

function resizeCard(inst) {
  try { inst.resize(inst); } catch {}
}

function disposeCard(canvas, cards) {
  const inst = cards.get(canvas);
  if (!inst) return;
  cards.delete(canvas);
  if (inst.el && inst.el._fxIO) { inst.el._fxIO.disconnect(); inst.el._fxIO = null; }
  try { inst.dispose(); } catch {}
}
