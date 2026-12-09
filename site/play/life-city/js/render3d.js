// The 3D view of the city (Three.js). The game keeps its 2D world and logic; this file shows it in 3D:
// - the ground comes from the same cached 2D map pieces (roads, grass, base...), laid on the floor,
// - buildings, walls, trees and lamps are raised from the map data,
// - every frame the game's normal drawing code runs, but people and vehicles are caught and shown as
//   3D models, while flat things (markers, explosions, shots, smoke) are drawn on a moving floor layer,
// - names and chat bubbles are placed on the screen above the 3D scene.
(function () {
  'use strict';
  const LC = window.LC;
  const R3 = (LC.R3 = {});
  let THREE = null, ok = false, failed = false;
  let renderer, scene, camera, sun, hemi, gl;
  let ground, overlay, ovCanvas, ovCtx, ovTex;
  const OV = 768, OVW = 1536;            // floor layer: pixels, world units
  let ox = 0, oy = 0;                    // world corner of the floor layer
  const S = OV / OVW;
  let tx = 0, ty = 0, th = 0, dist = 560, tp = false; // camera target, distance, behind-the-back view
  let dark = 0;
  const v3 = () => new THREE.Vector3();
  let tmpV;

  R3.ready = function () {
    if (ok) return true;
    if (failed || !window.THREE) return false;
    try { init(); ok = true; } catch (e) { failed = true; console.warn('3D off', e); }
    return ok;
  };
  R3.active = false;
  let pr = 1, frameN = 0, ema = 16, lastTune = 0, slowFor = 0; // sharpness of the picture, tuned to the phone's speed
  const PR_MAX = Math.min(window.devicePixelRatio || 1, 1.4), PR_MIN = 0.6;
  let lastShadow = null;

  // ---------------- setup ----------------
  function init() {
    THREE = window.THREE;
    tmpV = v3();
    gl = document.createElement('canvas');
    gl.id = 'game3d';
    gl.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:none';
    const top = document.getElementById('game');
    top.parentNode.insertBefore(gl, top);
    renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(pr = Math.min(window.devicePixelRatio || 1, 1));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    window.addEventListener('resize', () => { renderer.setSize(window.innerWidth, window.innerHeight, false); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix(); });
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#9fd3ef');
    scene.fog = new THREE.Fog('#9fd3ef', 1500, 3200);
    camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 10, 6000);
    hemi = new THREE.HemisphereLight('#dbeafe', '#4b5d3a', 1.4);
    scene.add(hemi);
    sun = new THREE.DirectionalLight('#fff4dc', 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera; sc.left = -950; sc.right = 950; sc.top = 950; sc.bottom = -950; sc.near = 10; sc.far = 3000;
    sun.shadow.bias = -0.0015;
    scene.add(sun); scene.add(sun.target);
    // the sea under everything
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshLambertMaterial({ color: '#1e6f8f' }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -3; scene.add(sea);
    ground = new THREE.Group(); scene.add(ground);
    // the moving floor layer
    ovCanvas = document.createElement('canvas'); ovCanvas.width = ovCanvas.height = OV;
    ovCtx = ovCanvas.getContext('2d');
    ovTex = new THREE.CanvasTexture(ovCanvas); ovTex.colorSpace = THREE.SRGBColorSpace; ovTex.premultiplyAlpha = true;
    ovTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    overlay = new THREE.Mesh(new THREE.PlaneGeometry(OVW, OVW), new THREE.MeshBasicMaterial({ map: ovTex, transparent: true, premultipliedAlpha: true, depthWrite: false, fog: false }));
    overlay.rotation.x = -Math.PI / 2; overlay.renderOrder = 2; scene.add(overlay);
    buildCity();
  }

  // ---------------- textures ----------------
  function windowTex(night) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = night ? '#000' : '#fff'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      if (night) g.fillStyle = Math.random() < 0.55 ? '#ffd27a' : '#000';
      else g.fillStyle = '#5b7c99';
      g.fillRect(6 + x * 32, 8 + y * 32, 20, 18);
      if (!night) { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(6 + x * 32, 8 + y * 32, 8, 18); }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  let WIN_DAY, WIN_NIGHT;
  const nightMats = [];
  const shade = (hex, f) => { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + f))); return c; };

  // ---------------- static city ----------------
  // All buildings are joined into two big shapes (walls with windows, and plain parts) so the phone
  // draws the whole city in two steps instead of hundreds.
  const Mw = { pos: [], nor: [], uv: [], col: [], idx: [], n: 0 }, Ms = { pos: [], nor: [], uv: [], col: [], idx: [], n: 0 };
  let meshW = null, meshS = null;
  function addGeo(M, geo, mtx, color, uvf, keep) {
    const P = geo.attributes.position, Nn = geo.attributes.normal, U = geo.attributes.uv, I = geo.index;
    const nm = new THREE.Matrix3().getNormalMatrix(mtx), v = new THREE.Vector3(), base = M.n;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mtx); M.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); M.nor.push(v.x, v.y, v.z);
      let u = U ? U.getX(i) : 0, w = U ? U.getY(i) : 0;
      if (uvf) [u, w] = uvf(i, u, w);
      M.uv.push(u, w); M.col.push(color.r, color.g, color.b);
    }
    M.n += P.count;
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }];
    for (const g of groups) { if (keep && !keep(g.materialIndex)) continue; for (let k = g.start; k < g.start + g.count; k++) M.idx.push(base + (I ? I.getX(k) : k)); }
    geo.dispose();
    return { M, start: base, count: P.count };
  }
  const mtxAt = (x, y, z, ry, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(sx || 1, sy || 1, sz || 1));
  // a building: walls (with or without windows) + a flat roof
  function building(x0, y0, x1, y1, h, wallC, roofC, windows, y) {
    const w = x1 - x0, d = y1 - y0, cx = (x0 + x1) / 2, cz = (y0 + y1) / 2, yb = y || 0;
    const mtx = mtxAt(cx, yb + h / 2, cz);
    const ry = Math.max(1, Math.round(h / 30));
    const uvf = (i, u, v) => {
      if (!windows) return [0.02, 0.02];
      const f = (i / 4) | 0, width = f < 2 ? d : w;
      return [u * Math.max(1, Math.round(width / 34)), v * ry];
    };
    const r1 = addGeo(windows ? Mw : Ms, new THREE.BoxGeometry(w, h, d), mtx, new THREE.Color(wallC), uvf, (g) => g !== 2 && g !== 3);
    const r2 = addGeo(Ms, new THREE.BoxGeometry(w, h, d), mtx, new THREE.Color(roofC), null, (g) => g === 2);
    const rec = { x0, y0, x1, y1, h: yb + h, ranges: [r1, r2], wallC, faded: false, ghost: null };
    if (h > 20) blds.push(rec);
    return rec;
  }
  function finishCity() {
    const make = (M, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(M.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(M.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(M.col, 3));
      g.setIndex(M.idx); g.computeBoundingSphere();
      M.orig = g.attributes.position.array.slice();
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m);
      M.mesh = m; M.pos = M.nor = M.uv = M.col = M.idx = null;
      return m;
    };
    const wm = new THREE.MeshLambertMaterial({ map: WIN_DAY, emissiveMap: WIN_NIGHT, emissive: new THREE.Color('#ffcf73'), emissiveIntensity: 0, vertexColors: true });
    nightMats.push(wm);
    meshW = make(Mw, wm);
    meshS = make(Ms, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }
  const blds = [];
  // buildings between the camera and the player turn see-through: the solid one is folded away
  // and a glassy copy stands in its place
  function setFaded(b, f) {
    b.faded = f;
    for (const r of b.ranges) {
      const a = r.M.mesh.geometry.attributes.position, arr = a.array;
      for (let i = r.start * 3; i < (r.start + r.count) * 3; i += 3) {
        if (f) { arr[i] = (b.x0 + b.x1) / 2; arr[i + 1] = -500; arr[i + 2] = (b.y0 + b.y1) / 2; }
        else { arr[i] = r.M.orig[i]; arr[i + 1] = r.M.orig[i + 1]; arr[i + 2] = r.M.orig[i + 2]; }
      }
      a.needsUpdate = true;
    }
    if (f && !b.ghost) {
      b.ghost = new THREE.Mesh(new THREE.BoxGeometry(b.x1 - b.x0, b.h, b.y1 - b.y0), new THREE.MeshLambertMaterial({ color: b.wallC, transparent: true, opacity: 0.25, depthWrite: false }));
      b.ghost.position.set((b.x0 + b.x1) / 2, b.h / 2, (b.y0 + b.y1) / 2); scene.add(b.ghost);
    }
    if (b.ghost) b.ghost.visible = f;
  }
  function fadeBlockers() {
    const c = camera.position, hx = tx, hy = th + 14, hz = ty;
    const mx0 = Math.min(c.x, hx) - 30, mx1 = Math.max(c.x, hx) + 30, mz0 = Math.min(c.z, hz) - 30, mz1 = Math.max(c.z, hz) + 30;
    for (const b of blds) {
      let f = false;
      if (b.x1 > mx0 && b.x0 < mx1 && b.y1 > mz0 && b.y0 < mz1) {
        for (let i = 1; i < 12 && !f; i++) {
          const k = i / 12, px = c.x + (hx - c.x) * k, py = c.y + (hy - c.y) * k, pz = c.z + (hz - c.z) * k;
          if (py < b.h && px > b.x0 - 8 && px < b.x1 + 8 && pz > b.y0 - 8 && pz < b.y1 + 8) f = true;
        }
      }
      if (f !== b.faded) setFaded(b, f);
    }
  }
  function buildCity() {
    WIN_DAY = windowTex(false); WIN_NIGHT = windowTex(true);
    for (const lot of LC.lots) for (const b of lot.buildings) {
      const w = b.x1 - b.x0, d = b.y1 - b.y0;
      if (b.house) {
        const h = 30; b.h3 = h + 22;
        const rec = building(b.x0, b.y0, b.x1, b.y1, h, '#eadfca', b.roof, true);
        const hd = Math.hypot(w, d);
        rec.ranges.push(addGeo(Ms, new THREE.ConeGeometry(hd / 2 * 1.02, 22, 4, 1), mtxAt((b.x0 + b.x1) / 2, h + 11, (b.y0 + b.y1) / 2, Math.PI / 4, w / hd * 1.41, 1, d / hd * 1.41), new THREE.Color(b.roof)));
        rec.h = h + 22;
        continue;
      }
      let h = 48, wallC = shade(b.roof, 0.25);
      if (b.tower) h = 130 + ((b.seed | 0) % 6) * 38;
      else if (b.big) { h = 85; wallC = new THREE.Color('#e5e7eb'); }
      else if (b.shop) h = 44;
      b.h3 = h;
      const rec = building(b.x0, b.y0, b.x1, b.y1, h, wallC, b.roof, true);
      if (b.tower) { // things on the roof
        const r = LC.rng(b.seed | 0);
        for (let i = 0; i < 3; i++) {
          const ax = b.x0 + 20 + r() * (w - 60), ay = b.y0 + 20 + r() * (d - 60);
          rec.ranges.push(addGeo(Ms, new THREE.BoxGeometry(26, 12, 20), mtxAt(ax + 13, h + 6, ay + 10), new THREE.Color('#cbd5e1')));
        }
      }
      if (b.shop) rec.ranges.push(addGeo(Ms, new THREE.BoxGeometry(w * 0.7, 8, 3), mtxAt((b.x0 + b.x1) / 2, h - 10, b.y1 + 2), new THREE.Color(b.roof)));
    }
    for (const b of LC.EXTRA_BUILDINGS || []) building(b.x0, b.y0, b.x1, b.y1, b.h, b.glass ? '#9cc3dd' : b.wall || shade(b.roof, 0.2), b.roof, !b.hangar);
    for (const wl of LC.WALLS || []) building(wl.x0, wl.y0, wl.x1, wl.y1, 26, wl.c || '#57534e', wl.c || '#57534e', false);
    finishCity();
    // trees
    const trees = LC.trees || [];
    if (trees.length) {
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(2, 3, 16, 6), new THREE.MeshLambertMaterial({ color: '#6b4423' }), trees.length);
      const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#2f8a3e', flatShading: true }), trees.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
      trees.forEach((t, i) => {
        m.makeTranslation(t.x, 8, t.y); trunk.setMatrixAt(i, m);
        const r = t.r * 1.15; q.setFromEuler(new THREE.Euler(0, t.c * 6, 0)); sc.set(r, r * 1.15, r); p.set(t.x, 16 + r * 0.9, t.y);
        m.compose(p, q, sc); crown.setMatrixAt(i, m);
        crown.setColorAt(i, new THREE.Color(t.c < 0.5 ? '#2f7d3b' : '#3d9a46'));
      });
      trunk.castShadow = crown.castShadow = true;
      scene.add(trunk, crown);
    }
    // street lamps
    const lamps = LC.lamps || [];
    if (lamps.length) {
      const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1.4, 34, 5), new THREE.MeshLambertMaterial({ color: '#374151' }), lamps.length);
      lampHead = new THREE.InstancedMesh(new THREE.SphereGeometry(3.2, 8, 6), new THREE.MeshLambertMaterial({ color: '#fef3c7', emissive: new THREE.Color('#ffd27a'), emissiveIntensity: 0 }), lamps.length);
      const m = new THREE.Matrix4();
      lamps.forEach((l, i) => { m.makeTranslation(l.x, 17, l.y); pole.setMatrixAt(i, m); m.makeTranslation(l.x, 35, l.y); lampHead.setMatrixAt(i, m); });
      scene.add(pole, lampHead);
    }
    // parked army vehicles (they are painted flat in the 2D map too, the 3D ones stand on top)
    for (const p of LC.ARMY_PARKED || []) { const g = makeModel('veh', p.type); setVeh(g, p.x, p.y, p.a, p.type, {}, 0); g.visible = true; scene.add(g); }
  }
  let lampHead = null;

  // ground pieces: the 2D map, cut in squares, laid on the floor
  const tiles = new Map();
  function updateGround() {
    const CH = LC.CH, gx = ox + OVW / 2, gy = oy + OVW / 2, RR = tp ? 1400 : 1300;
    const ix0 = Math.floor((gx - RR) / CH), ix1 = Math.floor((gx + RR) / CH), iy0 = Math.floor((gy - RR) / CH), iy1 = Math.floor((gy + RR) / CH);
    let made = 0;
    for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
      const k = ix + ',' + iy;
      let t = tiles.get(k);
      if (!t) {
        if (made >= 2) continue;
        made++;
        const tex = new THREE.CanvasTexture(LC.chunkCanvas(ix, iy));
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
        t = new THREE.Mesh(new THREE.PlaneGeometry(CH, CH), new THREE.MeshLambertMaterial({ map: tex }));
        t.rotation.x = -Math.PI / 2; t.position.set(ix * CH + CH / 2, 0, iy * CH + CH / 2); t.receiveShadow = true;
        ground.add(t); tiles.set(k, t);
      }
      t.userData.seen = performance.now();
    }
    if (tiles.size > 90) {
      const old = [...tiles.entries()].sort((a, b) => a[1].userData.seen - b[1].userData.seen).slice(0, tiles.size - 90);
      for (const [k, t] of old) { ground.remove(t); t.geometry.dispose(); t.material.map.dispose(); t.material.dispose(); tiles.delete(k); }
    }
  }

  // ---------------- models for people and vehicles ----------------
  const lam = (c, extra) => new THREE.MeshLambertMaterial(Object.assign({ color: c }, extra || {}));
  const mesh = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.castShadow = true; return m; };
  const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function makePerson() {
    const g = new THREE.Group();
    const skin = lam('#e0ac69'), shirt = lam('#2563eb'), pants = lam('#1f2937'), hair = lam('#1f1300');
    const legL = mesh(BOX(3, 9, 3), pants, 0, 4.5, -2), legR = mesh(BOX(3, 9, 3), pants, 0, 4.5, 2);
    const body = mesh(new THREE.CylinderGeometry(4, 4.6, 10, 8), shirt, 0, 13.5, 0);
    const armL = mesh(BOX(2.4, 8, 2.4), skin, 0, 13, -5.2), armR = mesh(BOX(2.4, 8, 2.4), skin, 0, 13, 5.2);
    const head = mesh(new THREE.SphereGeometry(3.6, 10, 8), skin, 0.4, 21.5, 0);
    const top = mesh(new THREE.SphereGeometry(3.9, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hair, 0, 22, 0);
    const cap = mesh(BOX(4, 1, 5), hair, 3.5, 23, 0);
    const cloth = mesh(new THREE.ConeGeometry(5.2, 8, 10, 1, true), lam('#ffffff', { side: THREE.DoubleSide }), -0.5, 20, 0);
    const band = mesh(new THREE.TorusGeometry(3.4, 0.8, 5, 12), lam('#111827'), 0, 24.3, 0); band.rotation.x = Math.PI / 2;
    g.add(legL, legR, body, armL, armR, head, top, cap, cloth, band);
    g.userData = { skin, shirt, hair, legL, legR, armL, armR, top, cap, cloth, band };
    return g;
  }
  function setPerson(g, e) {
    const s = LC.SKINS[(e.skin | 0) % LC.SKINS.length], u = g.userData;
    u.skin.color.set(s.skin);
    u.shirt.color.set((e.job && LC.UNIFORM[e.job]) || s.shirt);
    const army = e.job === 'army', police = e.job === 'police';
    u.hair.color.set(army ? '#4b5320' : police ? '#1e3a8a' : s.head === 3 || s.head === 4 ? '#ffffff' : s.hair);
    u.top.visible = s.head !== 3 && s.head !== 4 || army || police;
    u.cap.visible = s.head === 2 || police;
    u.cloth.visible = (s.head === 3 || s.head === 4 || s.head === 5) && !army && !police;
    u.cloth.material.color.set(s.head === 4 ? '#e11d48' : s.head === 5 ? s.hair : '#ffffff');
    u.band.visible = (s.head === 3 || s.head === 4) && !army && !police;
    if (Math.abs(e.x - tx) + Math.abs(e.y - ty) > 380) { u.top.visible = u.cap.visible = u.cloth.visible = u.band.visible = false; u.armL.visible = u.armR.visible = false; }
    else u.armL.visible = u.armR.visible = true;
    const sw = Math.sin(e.walk || 0) * 0.6;
    u.legL.rotation.z = sw; u.legR.rotation.z = -sw; u.armL.rotation.z = -sw * 0.8; u.armR.rotation.z = sw * 0.8;
    g.position.set(e.x, 0, e.y); g.rotation.set(0, -e.a, 0);
    g.scale.setScalar((e.sc || 1) * (tp ? 0.8 : 1.25));
  }

  // one kind of model per vehicle family
  function family(type) {
    const d = LC.VEH[type] || LC.VEH.car_city;
    if (d.mil) {
      if (d.air === 'jet') return 'jet';
      if (d.mil === 'drone') return 'drone';
      if (d.air) return 'heli';
      if (d.mil === 'boat') return 'boat';
      if (d.mil === 'mech') return 'mech';
      if (['tank', 'heavy', 'laser', 'howitzer'].includes(d.mil)) return 'tank';
      return 'milcar';
    }
    if (d.kind === 'bus') return 'bus';
    if (d.van || d.kind) return 'van';
    return 'car';
  }
  function wheels(g, L, W, xs, r) {
    const geo = new THREE.CylinderGeometry(r, r, 3.4, 10), mat = lam('#111111');
    for (const x of xs) for (const z of [-W / 2, W / 2]) { const w = mesh(geo, mat, x, r, z); w.rotation.x = Math.PI / 2; w.userData.small = true; g.add(w); }
  }
  function makeModel(kind, type) {
    const d = LC.VEH[type] || LC.VEH.car_city, L = d.L, W = d.Wd, fam = family(type);
    const g = new THREE.Group(), body = lam(d.color), dark = lam('#1e293b'), glass = lam('#1e3a5f', { emissive: new THREE.Color('#0c1a2e') });
    const u = { body, fam, parts: {} };
    if (fam === 'car' || fam === 'van' || fam === 'bus' || fam === 'milcar') {
      const H = fam === 'bus' ? 22 : fam === 'van' ? 16 : fam === 'milcar' ? 13 : 8;
      wheels(g, L, W, fam === 'bus' ? [L * 0.33, -L * 0.33] : [L * 0.3, -L * 0.3], 4.5);
      g.add(mesh(BOX(L, H, W), body, 0, 4 + H / 2, 0));
      if (fam === 'car') {
        const cab = mesh(BOX(L * 0.48, 7, W * 0.84), glass, -L * 0.06, 4 + H + 3.5, 0); g.add(cab);
        const roof = mesh(BOX(L * 0.4, 1.2, W * 0.86), body, -L * 0.08, 4 + H + 7.4, 0); g.add(roof);
      } else if (fam === 'van') {
        g.add(mesh(BOX(4, H * 0.45, W * 0.86), glass, L / 2 - 1, 4 + H * 0.72, 0));
      } else if (fam === 'bus') {
        g.add(mesh(BOX(L * 0.92, 6, W + 0.6), glass, 0, 4 + H * 0.68, 0));
      } else {
        g.add(mesh(BOX(L * 0.3, 7, W * 0.8), glass, L * 0.12, 4 + H + 3, 0));
        const top = new THREE.Group(); top.position.set(-L * 0.15, 4 + H, 0);
        if (d.mil === 'launcher' || d.mil === 'sam' || d.mil === 'hyper') top.add(mesh(BOX(L * 0.5, 9, W * 0.75), d.mil === 'hyper' ? lam('#e2e8f0') : lam('#3f3f2a'), 0, 6, 0));
        else top.add(mesh(new THREE.CylinderGeometry(1.2, 1.2, 18, 6), dark, 9, 4, 0)).rotation.z = Math.PI / 2;
        g.add(top); u.parts.turret = top;
      }
      if (d.lights) { const bar = mesh(BOX(4, 2.2, W * 0.7), lam('#ef4444', { emissive: new THREE.Color('#ef4444'), emissiveIntensity: 0 }), fam === 'car' ? -L * 0.08 : L * 0.25, 4 + H + (fam === 'car' ? 8.6 : 1.2), 0); g.add(bar); u.parts.bar = bar; }
      if (d.taxi) g.add(mesh(BOX(5, 3, 9), lam('#fde047', { emissive: new THREE.Color('#fde047'), emissiveIntensity: 0.3 }), -L * 0.08, 4 + H + 9.5, 0));
      // head and tail lights
      const hl = lam('#fef9c3', { emissive: new THREE.Color('#fff3b0'), emissiveIntensity: 0.2 }), tl = lam('#7f1d1d', { emissive: new THREE.Color('#ef4444'), emissiveIntensity: 0.2 });
      for (const z of [-W / 2 + 3, W / 2 - 3]) for (const m of [mesh(BOX(1, 2.5, 4), hl, L / 2 + 0.3, 4 + H * 0.6, z), mesh(BOX(1, 2.5, 4), tl, -L / 2 - 0.3, 4 + H * 0.6, z)]) { m.userData.small = true; g.add(m); }
      u.hl = hl; u.tl = tl;
    } else if (fam === 'tank') {
      g.add(mesh(BOX(L, 9, 10), dark, 0, 4.5, -W / 2 + 5), mesh(BOX(L, 9, 10), dark, 0, 4.5, W / 2 - 5));
      g.add(mesh(BOX(L - 6, 9, W - 16), body, 0, 9, 0));
      const tur = new THREE.Group(); tur.position.set(d.mil === 'howitzer' ? -L * 0.1 : -2, 14, 0);
      tur.add(mesh(BOX(26, 9, W * 0.58), lam(shade(d.color, 0.08)), 0, 4.5, 0));
      const barrel = mesh(new THREE.CylinderGeometry(d.mil === 'laser' ? 2.4 : 1.8, 2.2, L * (d.mil === 'howitzer' ? 0.9 : 0.65), 8), d.mil === 'laser' ? lam('#0f172a', { emissive: new THREE.Color('#22d3ee'), emissiveIntensity: 0.6 }) : dark, 13 + L * 0.3, 5, 0);
      barrel.rotation.z = Math.PI / 2; tur.add(barrel);
      g.add(tur); u.parts.turret = tur;
    } else if (fam === 'mech') {
      g.add(mesh(BOX(10, 20, 8), dark, 0, 10, -14), mesh(BOX(10, 20, 8), dark, 0, 10, 14));
      const tur = new THREE.Group(); tur.position.set(0, 20, 0);
      tur.add(mesh(new THREE.SphereGeometry(16, 10, 8), body, 0, 8, 0));
      tur.add(mesh(BOX(26, 6, 6), dark, 12, 8, -18), mesh(BOX(26, 6, 6), dark, 12, 8, 18));
      tur.add(mesh(BOX(4, 4, 6), lam('#ef4444', { emissive: new THREE.Color('#ef4444') }), 14, 14, 0));
      g.add(tur); u.parts.turret = tur;
    } else if (fam === 'heli' || fam === 'drone') {
      if (fam === 'heli') {
        const hb = mesh(new THREE.SphereGeometry(1, 12, 8), body, 4, 0, 0); hb.scale.set(L * 0.36, 9, W * 0.6); g.add(hb);
        g.add(mesh(BOX(L * 0.5, 4, 4), body, -L * 0.35, 2, 0));
        g.add(mesh(BOX(4, 10, 2), body, -L * 0.6, 5, 0));
        g.add(mesh(BOX(10, 2, W + 18), dark, 0, -2, 0));
        g.add(mesh(new THREE.SphereGeometry(5, 8, 6), glass, L * 0.28, 2, 0));
      } else {
        g.add(mesh(BOX(22, 6, 16), body, 0, 0, 0));
        for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { g.add(mesh(BOX(4, 2, 4), dark, a * L / 2.4, 2, b * W / 2.4)); }
      }
      const rot = new THREE.Group(); rot.position.y = fam === 'heli' ? 11 : 4;
      if (fam === 'heli') for (let k = 0; k < 4; k++) { const b = mesh(BOX(80, 0.8, 4), lam('#222'), 0, 0, 0); b.rotation.y = k * Math.PI / 4; rot.add(b); }
      else for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = mesh(BOX(22, 0.6, 2), lam('#222'), a * L / 2.4, 0, b * W / 2.4); rot.add(p); }
      g.add(rot); u.parts.rotor = rot;
    } else if (fam === 'jet') {
      const wing = new THREE.Shape();
      if (d.mil === 'bomber' || d.mil === 'stealth') { wing.moveTo(L / 2, 0); wing.lineTo(-L / 2, -W / 2); wing.lineTo(-L * 0.3, 0); wing.lineTo(-L / 2, W / 2); wing.closePath(); }
      else { wing.moveTo(L * 0.1, 0); wing.lineTo(-L * 0.25, -W / 2); wing.lineTo(-L * 0.36, -W / 2); wing.lineTo(-L * 0.2, 0); wing.lineTo(-L * 0.36, W / 2); wing.lineTo(-L * 0.25, W / 2); wing.closePath(); }
      const wg = new THREE.ExtrudeGeometry(wing, { depth: 2, bevelEnabled: false }); wg.rotateX(Math.PI / 2);
      g.add(mesh(wg, body, 0, 2, 0));
      if (d.mil === 'jet') { const fu = mesh(new THREE.CylinderGeometry(4, 5, L, 10), body, 0, 2, 0); fu.rotation.z = Math.PI / 2; g.add(fu); g.add(mesh(BOX(10, 9, 2), body, -L * 0.4, 7, 0)); }
      g.add(mesh(new THREE.SphereGeometry(3.5, 8, 6), lam('#38bdf8', { emissive: new THREE.Color('#0c4a6e') }), L * 0.22, 5, 0));
      const fl = mesh(BOX(10, 3, 4), lam('#fb923c', { emissive: new THREE.Color('#fb923c'), emissiveIntensity: 1 }), -L / 2 - 5, 2, 0); g.add(fl); u.parts.flame = fl;
    } else if (fam === 'boat') {
      g.add(mesh(BOX(L, 8, W), body, 0, 2, 0), mesh(BOX(L * 0.3, 8, W * 0.6), dark, -L * 0.1, 9, 0));
    }
    u.smalls = g.children.filter((m) => m.userData.small); u.lod = true;
    g.userData = u;
    return g;
  }
  function setVeh(g, x, y, a, type, o, alt) {
    const d = LC.VEH[type] || LC.VEH.car_city, u = g.userData;
    u.body.color.set((o && o.color) || d.color);
    if (o && o.enemy) u.body.color.set(type === 'tank' ? '#5b1a1a' : '#4a1d1d');
    const fam = u.fam;
    const lod = Math.abs(x - tx) + Math.abs(y - ty) < 420;
    if (lod !== u.lod) { u.lod = lod; for (const m of u.smalls) m.visible = lod; }
    let y3 = 0;
    if (fam === 'heli' || fam === 'drone') y3 = 6 + alt * 170;
    else if (fam === 'jet') y3 = 3 + alt * 230;
    g.position.set(x, y3, y); g.rotation.set(0, -a, 0);
    if (fam === 'jet' && alt > 0.3) g.rotation.x = 0;
    if (u.parts.turret && o && o.turret != null) u.parts.turret.rotation.y = -(o.turret - a);
    else if (u.parts.turret) u.parts.turret.rotation.y = 0;
    const t = performance.now() / 1000;
    if (u.parts.rotor) u.parts.rotor.rotation.y = t * 25;
    if (u.parts.flame) u.parts.flame.visible = alt > 0.2 || !!(o && o.boost);
    if (u.parts.bar) { const on = o && o.siren; u.parts.bar.material.emissiveIntensity = on ? 1.5 : 0; if (on) u.parts.bar.material.emissive.set(((t * 4) | 0) % 2 ? '#ef4444' : '#3b82f6'), u.parts.bar.material.color.set(((t * 4) | 0) % 2 ? '#ef4444' : '#3b82f6'); }
    if (u.hl) { u.hl.emissiveIntensity = 0.2 + dark * 3; u.tl.emissiveIntensity = (o && o.brake ? 1.2 : 0.15) + dark * 1.2; }
  }

  // pools: models are reused frame to frame
  const pools = new Map();
  function take(key, make) {
    let p = pools.get(key);
    if (!p) { p = { list: [], used: 0 }; pools.set(key, p); }
    if (p.used >= p.list.length) { const m = make(); scene.add(m); p.list.push(m); }
    const m = p.list[p.used++]; m.visible = true; return m;
  }

  // ---------------- catching the game's drawing ----------------
  const ents = [];
  let saved = null;
  function where(c, x, y) {
    if (c !== ovCtx) return { x, y, k: 1, r: 0 };
    const m = c.getTransform();
    const px = m.a * x + m.c * y + m.e, py = m.b * x + m.d * y + m.f;
    return { x: px / S + ox, y: py / S + oy, k: Math.hypot(m.a, m.b) / S, r: Math.atan2(m.b, m.a) };
  }
  function catchOn() {
    saved = { p: LC.drawPerson, c: LC.drawCar, m: LC.drawMil };
    LC.drawPerson = function (c, x, y, a, skin, walk, job) { if (c !== ovCtx) return saved.p.apply(this, arguments); const w = where(c, x, y); ents.push({ k: 'p', x: w.x, y: w.y, a: a + w.r, skin, walk, job, sc: w.k }); };
    const veh = function (c, x, y, a, type, o) { if (c !== ovCtx) return (LC.VEH[type] && LC.VEH[type].mil ? saved.m : saved.c).apply(this, arguments); const w = where(c, x, y); ents.push({ k: 'v', x: w.x, y: w.y, a: a + w.r, type, o: o ? Object.assign({}, o) : {}, alt: (o && o.alt) || 0 }); };
    LC.drawCar = veh; LC.drawMil = veh;
  }
  function catchOff() { if (!saved) return; LC.drawPerson = saved.p; LC.drawCar = saved.c; LC.drawMil = saved.m; saved = null; }

  // ---------------- each frame ----------------
  // cam: the 2D camera {x, y, z}; zk: zoom compared with normal; dk: night 0..0.62
  // view: { tp: camera behind the player, yaw: where it looks, kind: 'walk' | 'car' | 'air', alt: 0..1 }
  R3.begin = function (cx, cy, zk, dk, flying, view) {
    R3.active = true;
    gl.style.display = 'block';
    tx = cx; ty = cy; dark = dk;
    tp = R3.tp = !!(view && view.tp);
    let fx = 0, fy = -1;
    if (tp) {
      // behind the player's back, a little above the head
      const yaw = view.yaw, kind = view.kind;
      fx = Math.cos(yaw); fy = Math.sin(yaw);
      th = kind === 'air' ? 6 + (view.alt || 0) * 170 : 0;
      const back = kind === 'air' ? 300 : kind === 'car' ? 175 + (view.speed || 0) * 0.12 : 115;
      const up = kind === 'air' ? 120 : kind === 'car' ? 78 : 58;
      camera.fov = kind === 'walk' ? 60 : 64; camera.updateProjectionMatrix();
      camera.position.set(tx - fx * back, th + up, ty - fy * back);
      camera.lookAt(tx + fx * 90, th + 14, ty + fy * 90);
      scene.fog.near = 600; scene.fog.far = 1900; if (camera.far !== 2100) { camera.far = 2100; camera.updateProjectionMatrix(); }
    } else {
      th = 0;
      dist = (flying ? 900 : 560) / Math.max(0.45, zk);
      // camera: behind and above, looking north like the 2D map
      const pitch = 0.98;
      if (camera.fov !== 45) { camera.fov = 45; camera.updateProjectionMatrix(); }
      camera.position.set(tx, Math.sin(pitch) * dist, ty + Math.cos(pitch) * dist);
      camera.lookAt(tx, 0, ty - 40);
      scene.fog.near = 1500; scene.fog.far = 3200; if (camera.far !== 6000) { camera.far = 6000; camera.updateProjectionMatrix(); }
    }
    camera.updateMatrixWorld();
    // floor layer around the target, pushed ahead in the looking direction
    const ahead = tp ? 430 : 0;
    ox = Math.round(tx + fx * ahead - OVW / 2); oy = Math.round(ty + fy * ahead - OVW / 2 + (tp ? 0 : -OVW * 0.12));
    overlay.position.set(ox + OVW / 2, 0.8, oy + OVW / 2);
    ovCtx.setTransform(1, 0, 0, 1, 0, 0); ovCtx.clearRect(0, 0, OV, OV);
    ovCtx.setTransform(S, 0, 0, S, -ox * S, -oy * S);
    ents.length = 0;
    catchOn();
    return ovCtx;
  };
  R3.vis = (x, y, m) => x > ox - m && x < ox + OVW + m && y > oy - m && y < oy + OVW + m;
  R3.project = function (x, y, h) {
    if (tp && Math.hypot(x - tx, y - ty) > 750) return null; // no name tags far away
    tmpV.set(x, h || 0, y).project(camera);
    if (tmpV.z > 1 || tmpV.z < -1) return null;
    return [(tmpV.x + 1) / 2 * window.innerWidth, (1 - tmpV.y) / 2 * window.innerHeight];
  };
  // where to put a name tag on screen: above the person or vehicle it belongs to
  R3.anchor = function (x, y) {
    if (!tp) return R3.project(x, y, 24);
    let best = null, bd = 80;
    for (const e of ents) if (Math.abs(e.x - x) < 1.5) { const d = Math.abs(e.y - y); if (d < bd) { bd = d; best = e; } }
    if (!best) return R3.project(x, y, 10);
    const dy = y - best.y;
    const top = best.k === 'p' ? 22 * (best.sc || 1) : (best.alt > 0.05 ? 6 + best.alt * 200 : 0) + 22;
    if (dy < 0) { const p = R3.project(best.x, best.y, top + 4); if (p) p[1] -= Math.max(0, -dy - 22) * 0.9; return p; }
    const p = R3.project(best.x, best.y, 0); if (p) p[1] += dy * 0.7; return p;
  };
  R3.toWorld = function (sx, sy) {
    const nx = sx / window.innerWidth * 2 - 1, ny = -(sy / window.innerHeight * 2 - 1);
    const o = camera.position.clone(), dir = v3().set(nx, ny, 0.5).unproject(camera).sub(o).normalize();
    if (Math.abs(dir.y) < 1e-4) return null;
    const k = -o.y / dir.y;
    return { x: o.x + dir.x * k, y: o.z + dir.z * k };
  };
  // ---------------- 3D effects: shots, explosions, smoke, fire ----------------
  let puffTex = null, fxLight = null;
  const fires = [], puffs = []; // fires asked for this frame; smoke made here (burning cars, fires)
  R3.fire = function (x, y, size, h) { if (R3.active) fires.push({ x, y, s: size || 1, h: h || 0 }); };
  function softTex() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.65)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c); return t;
  }
  const spriteOf = (add) => () => new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add }));
  const beamGeo = () => new THREE.BoxGeometry(1, 1, 1);
  function beamOf() { const m = new THREE.Mesh(beamGeo(), new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); return m; }
  function ballOf() { return new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); }
  function puff(sp, x, h, y, r, col, op) { sp.position.set(x, h, y); sp.scale.set(r, r, 1); sp.material.color.set(col); sp.material.opacity = op; }
  // a beam between two 3D points
  function beam(m, x0, h0, y0, x1, h1, y1, w, col, op) {
    const dx = x1 - x0, dh = h1 - h0, dy = y1 - y0, L = Math.hypot(dx, dh, dy) || 0.01;
    m.position.set((x0 + x1) / 2, (h0 + h1) / 2, (y0 + y1) / 2);
    m.scale.set(L, w, w);
    m.rotation.set(0, -Math.atan2(dy, dx), Math.atan2(dh, Math.hypot(dx, dy)), 'YZX');
    m.material.color.set(col); m.material.opacity = op;
  }
  const near = (x, y, r) => Math.abs(x - tx) < r && Math.abs(y - ty) < r;
  const rgbOf = (c) => { const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c || ''); return m ? new THREE.Color(+m[1] / 255, +m[2] / 255, +m[3] / 255) : new THREE.Color('#fde047'); };
  const colCache = new Map();
  const colOf = (c) => { let v = colCache.get(c); if (!v) { v = rgbOf(c); colCache.set(c, v); } return v; };
  function drawFx(dt) {
    if (!puffTex) { puffTex = softTex(); fxLight = new THREE.PointLight('#ffa34d', 0, 420, 1.6); scene.add(fxLight); }
    const A = LC.Army, t = performance.now() / 1000, R = tp ? 1300 : 1500;
    let lightB = null, lightK = 0;
    // explosions: a hot white core, an orange fireball and a dark ring of smoke, plus a flash of light
    if (A && A.booms) for (const b of A.booms) if (near(b.x, b.y, R)) {
      const k = b.t / 0.6, r = b.size * (0.35 + k * 0.75);
      // a cluster of flame puffs that swell and darken, with a bright core
      for (let i = 0; i < 7; i++) {
        const ang = i * 2.4 + b.size, d = i ? r * 0.38 : 0, up = r * (0.35 + (i % 3) * 0.22) + k * r * 0.5;
        const col = k < 0.25 ? '#fde68a' : k < 0.55 ? (i % 2 ? '#f97316' : '#fb923c') : '#7c2d12';
        puff(take('fxfire', spriteOf(false)), b.x + Math.cos(ang) * d, up, b.y + Math.sin(ang) * d, r * (0.9 + (i % 2) * 0.35), col, Math.min(1, 1.6 * (1 - k)));
      }
      puff(take('fxglow', spriteOf(true)), b.x, r * 0.45, b.y, r * 1.6 * (1 - k * 0.5), '#ffedb3', 1 - k);
      if (1 - k > lightK) { lightK = 1 - k; lightB = b; }
    }
    if (lightB) { fxLight.position.set(lightB.x, 40, lightB.y); fxLight.intensity = lightK * 9000 * (lightB.size / 60); fxLight.distance = lightB.size * 7; }
    else fxLight.intensity = 0;
    // smoke: rises and grows; jet show trails stay up in the sky
    let n = 0;
    if (A && A.smoke) for (let i = A.smoke.length - 1; i >= 0 && n < (R3.lite ? 40 : 140); i--) {
      const p = A.smoke[i]; if (!near(p.x, p.y, R)) continue;
      const k = p.t / p.life, show = p.c.indexOf('60,60,60') < 0;
      const h = show ? 235 : 10 + p.r * 0.5 + p.t * 34;
      puff(take('fxsmoke', spriteOf(false)), p.x, h, p.y, p.r * 2.4, show ? colOf(p.c) : '#4b4b4b', (show ? 0.7 : 0.6) * (1 - k));
      n++;
    }
    // shots: a glowing streak with a bright head; lasers are long beams
    if (A && A.shots) for (const s of A.shots) {
      if (!near(s.x, s.y, R)) continue;
      const W = LC.WEAPONS[s.w] || {}, tr = s.trail[0] || [s.x, s.y];
      const h0 = s.h0 || 14, h = h0 > 24 && s.life0 ? Math.max(4, h0 * Math.max(0, s.life) / s.life0) : h0;
      const hb = h0 > 24 && s.life0 ? Math.min(h0, h + h0 * 0.12) : h;
      const col = s.enemy ? '#f87171' : W.color ? colOf(W.color) : s.w === 'shell' || s.w === 'heavy' ? '#fdba74' : '#fde047';
      const w = Math.max(1.6, (W.width || (s.w === 'shell' ? 4 : 3)) * 0.8);
      beam(take('fxbeam', beamOf), tr[0], hb, tr[1], s.x, h, s.y, w, col, 0.9);
      const head = take('fxglow', spriteOf(true)); puff(head, s.x, h, s.y, w * 6, col, 1);
      if (s.w === 'rocket' || s.w === 'missile' || s.w === 'missile2' || s.w === 'sam' || s.w === 'hyper') { // rockets leave smoke
        if (Math.random() < 0.5) puffs.push({ x: s.x, y: s.y, h, t: 0, life: 0.9, r: 7, c: '#9ca3af', up: 6 });
      }
    }
    // iron dome interceptors: a thin line rising from the battery
    const T = LC.Tech;
    if (T && T.intercepts) for (const it of T.intercepts) {
      if (it.hit) continue;
      const k = Math.min(1, it.t / it.at), x = it.fx + (it.s.x - it.fx) * k, y = it.fy + (it.s.y - it.fy) * k;
      beam(take('fxbeam', beamOf), it.fx, 2, it.fy, x, 14 + k * 30, y, 1.6, '#67e8f9', 0.95);
      puff(take('fxglow', spriteOf(true)), x, 14 + k * 30, y, 12, '#ecfeff', 1);
    }
    // fires: flickering flames and black smoke going up
    for (const f of fires) {
      if (!near(f.x, f.y, R)) continue;
      for (let i = 0; i < 4; i++) {
        const ph = (t * 1.8 + i / 4) % 1, sz = f.s * (24 - ph * 12) * (1 + Math.sin(t * 13 + i) * 0.15);
        puff(take('fxfire', spriteOf(false)), f.x + Math.sin(i * 2.1 + t * 3) * 6 * f.s, f.h + 6 + ph * 38 * f.s, f.y + Math.cos(i * 1.7) * 5 * f.s, sz, ph < 0.3 ? '#fde047' : ph < 0.65 ? '#f97316' : '#b91c1c', Math.min(1, 1.5 * (1 - ph)));
      }
      if (Math.random() < 0.5) { const i = 0;
        puff(take('fxglow', spriteOf(true)), f.x, f.h + 8 * f.s, f.y, 30 * f.s, '#f59e0b', 0.35 + Math.sin(t * 17) * 0.1);
      }
      if (Math.random() < 0.25) puffs.push({ x: f.x, y: f.y, h: f.h + 30 * f.s, t: 0, life: 2.2, r: 10 * f.s, c: '#262626', up: 28 });
    }
    fires.length = 0;
    // smoke from wrecked or burning cars
    for (const e of ents) if (e.k === 'v' && e.o && (e.o.smoke || (e.o.dmg || 0) > 0.6) && Math.random() < 0.12) puffs.push({ x: e.x, y: e.y, h: 14, t: 0, life: 1.8, r: 7, c: '#3f3f46', up: 26 });
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.t += dt; if (p.t > p.life) { puffs.splice(i, 1); continue; }
      const k = p.t / p.life;
      puff(take('fxsmoke', spriteOf(false)), p.x + k * 10, p.h + p.t * p.up, p.y, p.r * (1.4 + k * 2.2), p.c, 0.55 * (1 - k));
    }
    const pmax = R3.lite ? 60 : 220; if (puffs.length > pmax) puffs.splice(0, puffs.length - pmax);
  }
  let lastEnd = performance.now(), glowImg = null;
  // keep the game smooth: lower the picture sharpness when the phone is slow, raise it when there is room
  function tune(now, ms) {
    ema = ema * 0.92 + Math.min(ms, 100) * 0.08;
    if (now - lastTune < 1500) return;
    lastTune = now;
    let np = pr;
    if (ema > 26) np = Math.max(PR_MIN, pr - 0.15);
    else if (ema < 17 && pr < PR_MAX) np = Math.min(PR_MAX, pr + 0.1);
    if (R3.lite) np = Math.min(np, 0.75);
    if (Math.abs(np - pr) > 0.01) { pr = np; renderer.setPixelRatio(pr); renderer.setSize(window.innerWidth, window.innerHeight, false); }
    slowFor = ema > 34 && pr <= PR_MIN + 0.01 ? slowFor + 1.5 : 0;
    if (slowFor >= 12) R3.slow = true;   // still slow at the lowest sharpness: the game suggests the flat view
  }

  R3.end = function (shadows) {
    catchOff();
    // soft round shadows under people and things in the air, and pools of light at night
    const c = ovCtx;
    for (const e of ents) {
      const air = e.k === 'v' && e.alt > 0.05;
      if (!air) continue;
      c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(e.x + e.alt * 60, e.y + e.alt * 60, 26, 18, 0, 0, 7); c.fill();
    }
    if (dark > 0.05) {
      if (!glowImg) { glowImg = document.createElement('canvas'); glowImg.width = glowImg.height = 64; const g = glowImg.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,225,160,1)'); gr.addColorStop(1, 'rgba(255,225,160,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
      c.globalCompositeOperation = 'lighter';
      const k = Math.min(1, dark / 0.62);
      c.globalAlpha = 0.32 * k;
      for (const l of LC.lamps) if (near(l.x, l.y, 650) && R3.vis(l.x, l.y, 100)) c.drawImage(glowImg, l.x - 90, l.y - 90, 180, 180);
      c.globalAlpha = 0.35 * k;
      for (const e of ents) if (e.k === 'v' && e.alt < 0.05 && near(e.x, e.y, 650)) {
        const d = LC.VEH[e.type]; if (!d || d.mil === 'boat') continue;
        const hx = e.x + Math.cos(e.a) * (d.L / 2 + 50), hy = e.y + Math.sin(e.a) * (d.L / 2 + 50);
        c.drawImage(glowImg, hx - 60, hy - 60, 120, 120);
      }
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
    // send the floor layer to the graphics chip every other frame (it is the slowest step)
    if ((++frameN & 1) === 0 || frameN < 4) ovTex.needsUpdate = true;
    // models
    for (const p of pools.values()) p.used = 0;
    const nowE = performance.now(); tune(nowE, nowE - lastEnd); drawFx(Math.min(0.1, (nowE - lastEnd) / 1000)); lastEnd = nowE;
    for (const e of ents) {
      if (tp && !(e.k === 'v' && e.alt > 0.05) && !near(e.x, e.y, R3.lite ? 550 : 800)) continue; // far ones are too small to see
      if (e.k === 'p') setPerson(take('p', makePerson), e);
      else setVeh(take('v:' + e.type, () => makeModel('veh', e.type)), e.x, e.y, e.a, e.type, e.o, e.alt);
    }
    for (const p of pools.values()) for (let i = p.used; i < p.list.length; i++) p.list[i].visible = false;
    // light: day and night
    const k = Math.min(1, dark / 0.62);
    const sky = new THREE.Color('#9fd3ef').lerp(new THREE.Color('#0b1026'), k);
    scene.background.copy(sky); scene.fog.color.copy(sky);
    hemi.intensity = 1.4 - k * 1.05; sun.intensity = 2.2 - k * 1.9;
    sun.position.set(tx + 500, 900, ty + 260); sun.target.position.set(tx, 0, ty - 200); sun.target.updateMatrixWorld();
    shadows = shadows === true;
    if (shadows !== lastShadow) {
      lastShadow = shadows; renderer.shadowMap.enabled = shadows; sun.castShadow = shadows;
      scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    for (const m of nightMats) m.emissiveIntensity = k * 1.1;
    if (lampHead) lampHead.material.emissiveIntensity = k * 2;
    updateGround();
    fadeBlockers();
    renderer.render(scene, camera);
  };
  R3.info = () => renderer && renderer.info.render;
  R3.hide = function () { if (gl && R3.active) { gl.style.display = 'none'; R3.active = false; catchOff(); } };
})();
