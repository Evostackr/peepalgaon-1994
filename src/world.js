// PEEPALGAON 1994 — world builder (procedural haveli, no external assets)
import * as THREE from 'https://esm.sh/three@0.160.0';

export function buildWorld(scene) {
  const W = {
    colliders: [], doors: {}, flames: [], coins: {}, props: {},
    rain: null, lightning: null, moonLight: null, treeGroup: null,
    kalash: null, radioLight: null, bartanMeshes: [], hiddenDoor: null,
    roomRects: [], diyaLights: {},
  };

  scene.background = new THREE.Color(0x030507);
  scene.fog = new THREE.FogExp2(0x05080d, 0.036);

  // procedural PBR canvas textures (diffuse + bump + roughness, zero assets)
  function texCanvas(s, paint) {
    const c = document.createElement('canvas'); c.width = c.height = s;
    paint(c.getContext('2d'), s);
    return c;
  }
  function pbrTex(canvas, { srgb = true, rx = 1, ry = 1 } = {}) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }
  // painters draw color canvas; rough canvas derived (stains/puddles = smoother)
  function paintPlaster(base, peelCol, mossAmt) {
    const cC = texCanvas(256, (x, s) => {
      x.fillStyle = base; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 220; i++) {
        const g = 90 + Math.random() * 90 | 0;
        x.fillStyle = `rgba(${g},${g - 12},${g - 30},0.05)`;
        x.beginPath(); x.arc(Math.random() * s, Math.random() * s, 2 + Math.random() * 14, 0, 7); x.fill();
      }
      for (let i = 0; i < 10; i++) { // damp seep streaks from top
        const sx = Math.random() * s, w = 6 + Math.random() * 22, len = s * (0.3 + Math.random() * 0.7);
        const gr = x.createLinearGradient(0, 0, 0, len);
        gr.addColorStop(0, 'rgba(26,20,12,0.45)'); gr.addColorStop(1, 'rgba(26,20,12,0)');
        x.fillStyle = gr; x.fillRect(sx, 0, w, len);
      }
      for (let i = 0; i < 4; i++) { // peeling chuna patches
        const px = Math.random() * s, py = Math.random() * s, pr = 6 + Math.random() * 13;
        x.fillStyle = peelCol; x.beginPath();
        for (let k = 0; k <= 7; k++) {
          const a = k / 7 * Math.PI * 2, rr = pr * (0.7 + Math.random() * 0.5);
          const vx = px + Math.cos(a) * rr, vy = py + Math.sin(a) * rr;
          k ? x.lineTo(vx, vy) : x.moveTo(vx, vy);
        }
        x.closePath(); x.fill();
        x.strokeStyle = 'rgba(232,216,182,0.55)'; x.lineWidth = 1.5; x.stroke();
      }
      x.strokeStyle = 'rgba(18,12,6,0.75)'; x.lineWidth = 1; // cracks
      for (let i = 0; i < 6; i++) {
        let cx = Math.random() * s, cy = Math.random() * s * 0.4;
        x.beginPath(); x.moveTo(cx, cy);
        for (let k = 0; k < 8; k++) { cx += (Math.random() - 0.5) * 22; cy += Math.random() * 18; x.lineTo(cx, cy); }
        x.stroke();
      }
      for (let i = 0; i < mossAmt; i++) { // moss creeping from bottom
        x.fillStyle = `rgba(44,72,30,${0.12 + Math.random() * 0.24})`;
        x.beginPath(); x.arc(Math.random() * s, s - Math.random() * s * 0.28, 3 + Math.random() * 10, 0, 7); x.fill();
      }
    });
    const cR = texCanvas(256, (x, s) => {
      x.fillStyle = '#b9b9b9'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 12; i++) { // damp = rain-slick
        const sx = Math.random() * s, w = 8 + Math.random() * 24, len = s * (0.3 + Math.random() * 0.7);
        const gr = x.createLinearGradient(0, 0, 0, len);
        gr.addColorStop(0, 'rgba(45,45,45,0.85)'); gr.addColorStop(1, 'rgba(45,45,45,0)');
        x.fillStyle = gr; x.fillRect(sx, 0, w, len);
      }
    });
    return [cC, cR];
  }
  function paintCourt() {
    const cC = texCanvas(256, (x, s) => {
      x.fillStyle = '#221a10'; x.fillRect(0, 0, s, s);
      const n = 4, t = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = 56 + Math.random() * 26 | 0;
        x.fillStyle = `rgb(${v + 14},${v},${v - 16})`;
        x.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
        for (let k = 0; k < 12; k++) {
          x.fillStyle = `rgba(0,0,0,${Math.random() * 0.14})`;
          x.fillRect(i * t + Math.random() * t, j * t + Math.random() * t, 2 + Math.random() * 5, 2 + Math.random() * 5);
        }
        if (Math.random() < 0.65) { // mossy grout
          x.fillStyle = `rgba(50,82,34,${0.25 + Math.random() * 0.3})`;
          x.beginPath(); x.arc(i * t + Math.random() * t, j * t + Math.random() * t, 4 + Math.random() * 8, 0, 7); x.fill();
        }
      }
    });
    const cR = texCanvas(256, (x, s) => {
      x.fillStyle = '#909090'; x.fillRect(0, 0, s, s);
      const n = 4, t = s / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        if (Math.random() < 0.4) { // rain puddles = mirror-smooth
          x.fillStyle = 'rgba(18,18,18,0.95)';
          x.beginPath(); x.ellipse(i * t + t / 2, j * t + t / 2, t * 0.32, t * 0.22, Math.random() * 3, 0, 7); x.fill();
        }
      }
    });
    return [cC, cR];
  }
  function paintTeak(dark) {
    const cC = texCanvas(256, (x, s) => {
      x.fillStyle = dark ? '#33200f' : '#3d2716'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 48; i++) {
        const gx = Math.random() * s;
        x.strokeStyle = `rgba(16,8,3,${0.15 + Math.random() * 0.3})`;
        x.lineWidth = 0.8 + Math.random() * 1.6;
        x.beginPath(); x.moveTo(gx, 0);
        for (let y = 0; y <= s; y += 16) x.lineTo(gx + Math.sin(y * 0.05 + i) * 3, y);
        x.stroke();
      }
      for (let i = 0; i < 4; i++) { // knots
        const kx = Math.random() * s, ky = Math.random() * s;
        for (let rr = 6; rr > 0; rr -= 1.5) {
          x.strokeStyle = 'rgba(14,7,2,0.55)';
          x.beginPath(); x.ellipse(kx, ky, rr * 1.4, rr, 0.3, 0, 7); x.stroke();
        }
      }
      x.fillStyle = 'rgba(0,0,0,0.4)'; // plank seams
      for (let y = 0; y < s; y += 64) x.fillRect(0, y, s, 2);
    });
    const cR = texCanvas(64, (x, s) => { x.fillStyle = '#8f8f8f'; x.fillRect(0, 0, s, s); });
    return [cC, cR];
  }
  function paintRust() {
    const cC = texCanvas(256, (x, s) => {
      x.fillStyle = '#2b1a10'; x.fillRect(0, 0, s, s);
      const cols = ['rgba(122,58,22,0.5)', 'rgba(150,74,26,0.45)', 'rgba(70,32,12,0.5)', 'rgba(40,20,8,0.5)'];
      for (let i = 0; i < 380; i++) {
        x.fillStyle = cols[Math.random() * cols.length | 0];
        x.beginPath(); x.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 7, 0, 7); x.fill();
      }
      for (let i = 0; i < 60; i++) {
        x.fillStyle = `rgba(205,125,55,${Math.random() * 0.25})`;
        x.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5);
      }
    });
    const cR = texCanvas(64, (x, s) => { x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, s, s); });
    return [cC, cR];
  }
  function paintMud() {
    const cC = texCanvas(256, (x, s) => {
      x.fillStyle = '#241a10'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 520; i++) {
        const v = 18 + Math.random() * 38 | 0;
        x.fillStyle = `rgb(${v + 8},${v},${v - 8})`;
        x.beginPath(); x.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 4, 0, 7); x.fill();
      }
      for (let i = 0; i < 8; i++) { // rain puddles
        const px = Math.random() * s, py = Math.random() * s, pr = 10 + Math.random() * 26;
        x.fillStyle = 'rgba(8,9,12,0.78)';
        x.beginPath(); x.ellipse(px, py, pr, pr * 0.6, Math.random() * 3, 0, 7); x.fill();
        x.strokeStyle = 'rgba(125,135,155,0.28)'; x.lineWidth = 1.5; x.stroke();
      }
      for (let i = 0; i < 40; i++) {
        x.fillStyle = `rgba(92,82,62,${0.3 + Math.random() * 0.4})`;
        x.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 4, 1.5);
      }
    });
    const cR = texCanvas(256, (x, s) => {
      x.fillStyle = '#7d7d7d'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 10; i++) {
        x.fillStyle = 'rgba(15,15,15,0.95)';
        x.beginPath(); x.ellipse(Math.random() * s, Math.random() * s, 10 + Math.random() * 26, 8 + Math.random() * 14, Math.random() * 3, 0, 7); x.fill();
      }
    });
    return [cC, cR];
  }
  function paintBark() {
    const cC = texCanvas(256, (x, s) => {
      x.fillStyle = '#221810'; x.fillRect(0, 0, s, s);
      for (let i = 0; i < 42; i++) {
        const bx = Math.random() * s, w = 3 + Math.random() * 9;
        x.fillStyle = `rgba(${10 + Math.random() * 26 | 0},${8 + Math.random() * 16 | 0},6,0.85)`;
        x.beginPath();
        for (let y = 0; y <= s; y += 12) {
          const xx = bx + Math.sin(y * 0.06 + i * 2) * 6;
          y ? x.lineTo(xx - w / 2, y) : x.moveTo(xx - w / 2, y);
        }
        for (let y = s; y >= 0; y -= 12) {
          const xx = bx + Math.sin(y * 0.06 + i * 2) * 6;
          x.lineTo(xx + w / 2, y);
        }
        x.closePath(); x.fill();
        x.fillStyle = `rgba(96,74,48,${0.2 + Math.random() * 0.25})`;
        x.fillRect(bx - 1, 0, 2, s);
      }
      for (let i = 0; i < 30; i++) { // moss in crevices
        x.fillStyle = `rgba(58,88,38,${0.1 + Math.random() * 0.2})`;
        x.beginPath(); x.arc(Math.random() * s, Math.random() * s, 2 + Math.random() * 6, 0, 7); x.fill();
      }
    });
    const cR = texCanvas(64, (x, s) => { x.fillStyle = '#a8a8a8'; x.fillRect(0, 0, s, s); });
    return [cC, cR];
  }
  function pbrMat(pair, opts = {}, rx = 1, ry = 1, bump = 0.4) {
    const map = pbrTex(pair[0], { rx, ry });
    const m = new THREE.MeshStandardMaterial(Object.assign({ map, bumpMap: map, bumpScale: bump }, opts));
    const rgh = pbrTex(pair[1], { srgb: false, rx, ry });
    m.roughnessMap = rgh; m.roughness = 1.0;
    m.userData.pbr = true;
    return m;
  }
  // clone a pbr mat with different tiling (shares canvas images — cheap)
  function dress(mat, rx, ry) {
    if (!mat.userData.pbr) return mat;
    const m = mat.clone();
    m.map = mat.map.clone(); m.map.repeat.set(rx, ry); m.map.needsUpdate = true;
    m.bumpMap = m.map;
    if (mat.roughnessMap) { m.roughnessMap = mat.roughnessMap.clone(); m.roughnessMap.repeat.set(rx, ry); m.roughnessMap.needsUpdate = true; }
    return m;
  }
  // shared glow / smoke / cobweb sprites
  function radialSprite(stops, s = 128) {
    const c = document.createElement('canvas'); c.width = c.height = s;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [o, col] of stops) g.addColorStop(o, col);
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  W.glowTex = radialSprite([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]);
  W.smokeTex = radialSprite([[0, 'rgba(255,255,255,0.7)'], [0.6, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]);
  // star glint (collectible shimmer): bright core + 4-point streaks
  W.glintTex = (() => {
    const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, s, s);
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.fillRect(s / 2 - 1, s * 0.06, 2, s * 0.88); // vertical streak
    x.fillRect(s * 0.06, s / 2 - 1, s * 0.88, 2); // horizontal streak
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  W.webTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.strokeStyle = 'rgba(220,220,220,0.75)'; x.lineWidth = 1;
    for (let i = 0; i <= 8; i++) { // radials from corner
      x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(i / 8 * Math.PI / 2) * 128, Math.sin(i / 8 * Math.PI / 2) * 128); x.stroke();
    }
    for (let rr = 14; rr < 128; rr += 13) { // arcs
      x.beginPath(); x.arc(0, 0, rr, 0, Math.PI / 2);
      x.strokeStyle = `rgba(220,220,220,${0.5 - rr / 300})`; x.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  // Brahmarakshas textures: tattered shroud alpha + weathered ash skin
  W.tatterTex = (() => {
    const w = 128, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    x.clearRect(0, 0, w, h);
    x.fillStyle = '#ffffff';
    x.beginPath();
    x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h * 0.62);
    let px = w; // ragged torn hem
    while (px > 0) {
      const nx = Math.max(0, px - 8 - Math.random() * 22);
      x.lineTo(nx, h * 0.66); x.lineTo((px + nx) / 2, h * (0.62 + Math.random() * 0.36)); x.lineTo(nx, h * 0.62);
      px = nx;
    }
    x.lineTo(0, h * 0.62); x.closePath(); x.fill();
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 26; i++) { // vertical fray tears
      x.fillRect(Math.random() * w, h * (0.35 + Math.random() * 0.6), 1 + Math.random() * 2, 20 + Math.random() * 70);
    }
    for (let i = 0; i < 40; i++) { // moth holes + worn patches
      x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 0.8 + Math.random() * 2.6, 0, 7); x.fill();
    }
    x.globalCompositeOperation = 'source-over';
    return new THREE.CanvasTexture(c);
  })();
  W.ashTex = (() => {
    const s = 128, c = document.createElement('canvas'); c.width = c.height = s;
    const x = c.getContext('2d');
    x.fillStyle = '#5a5348'; x.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) { // ashen mottle
      const gg = 60 + Math.random() * 60;
      x.fillStyle = `rgba(${gg},${gg - 6},${gg - 14},${0.12 + Math.random() * 0.25})`;
      x.beginPath(); x.arc(Math.random() * s, Math.random() * s, 0.6 + Math.random() * 3.2, 0, 7); x.fill();
    }
    x.strokeStyle = 'rgba(20,16,12,0.35)'; // cracks / wrinkles
    for (let i = 0; i < 22; i++) {
      x.lineWidth = 0.8; x.beginPath();
      let cx = Math.random() * s, cy = Math.random() * s; x.moveTo(cx, cy);
      for (let k = 0; k < 4; k++) { cx += (Math.random() - .5) * 26; cy += (Math.random() - .5) * 26; x.lineTo(cx, cy); }
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();


  // lights
  const amb = new THREE.AmbientLight(0x33405a, 0.85);
  scene.add(amb);
  W.moonLight = new THREE.DirectionalLight(0x8fa3cc, 0.6);
  W.moonLight.position.set(-20, 30, -10);
  scene.add(W.moonLight);
  W.lightning = new THREE.DirectionalLight(0xcfe4ff, 0);
  W.lightning.position.set(10, 40, 20);
  scene.add(W.lightning);
  W.flashI = 0;
  W.flash = () => { W.flashI = 2.2 + Math.random() * 2; };

  // ground
  const mudPair = paintMud(), courtPair = paintCourt(), barkPair = paintBark();
  const plasterPair = paintPlaster('#6b5a41', '#3a3122', 26);
  const plasterDarkPair = paintPlaster('#4c3f2d', '#241c10', 34);
  const stonePair = paintPlaster('#5c5850', '#38342c', 10);
  const teakPair = paintTeak(false), teakDarkPair = paintTeak(true);
  const rustPair = paintRust();
  const gMat = pbrMat(mudPair, { color: 0xffffff }, 30, 30, 0.5);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), gMat);
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  scene.add(ground);
  // mud path + courtyard floor
  const courtMat = pbrMat(courtPair, { color: 0xffffff, roughness: 1.0 }, 6, 6, 0.3);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), courtMat);
  court.rotation.x = -Math.PI / 2; court.position.set(0, 0.02, 0); court.receiveShadow = true;
  scene.add(court);
  // faded chalk/vibhuti ash ring (safe zone) — worn powder on wet stone, lit by the diya
  const ashRingTex = (() => {
    const s = 256, c = document.createElement('canvas'); c.width = c.height = s;
    const x = c.getContext('2d');
    x.clearRect(0, 0, s, s);
    for (const [R, wdt, aMax] of [[66, 9, 0.5], [88, 7, 0.38], [106, 5, 0.3]]) {
      let a = Math.random() * Math.PI * 2;
      while (a < Math.PI * 2 + 1) {
        const sweep = 0.3 + Math.random() * 0.9;
        x.strokeStyle = `rgba(214,203,176,${0.15 + Math.random() * aMax})`;
        x.lineWidth = wdt * (0.6 + Math.random() * 0.7);
        x.beginPath(); x.arc(s / 2, s / 2, R + (Math.random() - 0.5) * 6, a, a + sweep); x.stroke();
        a += sweep + 0.15 + Math.random() * 0.7; // gaps where feet wore it away
      }
    }
    for (let i = 0; i < 600; i++) { // scattered ash powder
      const aa = Math.random() * Math.PI * 2, rr = 55 + Math.random() * 65;
      x.fillStyle = `rgba(214,203,176,${0.1 + Math.random() * 0.3})`;
      x.beginPath(); x.arc(s / 2 + Math.cos(aa) * rr, s / 2 + Math.sin(aa) * rr, 0.5 + Math.random() * 1.6, 0, 7); x.fill();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const ashRing = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshStandardMaterial({ map: ashRingTex, transparent: true, opacity: 0.85, roughness: 1, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
  ashRing.rotation.x = -Math.PI / 2; ashRing.position.set(0, 0.035, 2.6);
  scene.add(ashRing);


  const wallMat = pbrMat(plasterPair, { color: 0xffffff }, 1, 1, 0.5);
  const wallMatDark = pbrMat(plasterDarkPair, { color: 0xffffff }, 1, 1, 0.5);
  const stoneMat = pbrMat(stonePair, { color: 0xffffff }, 1, 1, 0.35);
  const woodMat = pbrMat(teakPair, { color: 0xffffff }, 1, 1, 0.3);
  const woodDark = pbrMat(teakDarkPair, { color: 0xffffff }, 1, 1, 0.3);
  const rustMat = pbrMat(rustPair, { color: 0xffffff, metalness: 0.55 }, 1, 1, 0.5);
  const barkMat = pbrMat(barkPair, { color: 0xffffff }, 1, 2, 0.6);

  function box(w, h, d, mat, x, y, z, collide = true, ry = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.y = ry;
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    if (collide && Math.abs(ry) < 0.01) {
      W.colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
    }
    return m;
  }

  function wallRun(x0, z0, x1, z1, h = 3, th = 0.5, mat = wallMat) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const useMat = dress(mat, Math.max(1, Math.round(len / 3)), Math.max(1, Math.round(h / 3)));
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, th), useMat);
    m.position.set(cx, h / 2, cz);
    m.rotation.y = -Math.atan2(dz, dx);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    // collider as AABB approx (only for axis-aligned)
    if (Math.abs(dx) < 0.01 || Math.abs(dz) < 0.01) {
      const px = Math.abs(dz) < 0.01 ? len / 2 : th / 2;
      const pz = Math.abs(dz) < 0.01 ? th / 2 : len / 2;
      W.colliders.push({ x0: cx - px, x1: cx + px, z0: cz - pz, z1: cz + pz });
    } else {
      // diagonal: sample into small AABBs
      const n = Math.ceil(len / 1);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = x0 + dx * t, pz = z0 + dz * t;
        W.colliders.push({ x0: px - 0.6, x1: px + 0.6, z0: pz - 0.6, z1: pz + 0.6 });
      }
    }
    return m;
  }

  // compound outer wall (15x15), gate south, peepal door north
  const H = 3.2;
  // south wall with 3m gate gap at x in [-1.5,1.5]
  wallRun(-16, 15, -1.5, 15, H); wallRun(1.5, 15, 16, 15, H);
  // north wall with 2.2m door gap at x in [-1.1,1.1] (locked till 4AM)
  wallRun(-16, -15, -1.1, -15, H); wallRun(1.1, -15, 16, -15, H);
  wallRun(-16, -15, -16, 15, H); wallRun(16, -15, 16, 15, H);
  // antique iron + shared Haveli door builders
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c1c20, metalness: 0.85, roughness: 0.45 });
  // heavy dark teak leaf: recessed planks, iron straps + rivets, kundi ring.
  // Leaf spans local x 0..w so a hingeGroup at its jamb edge swings it cleanly.
  function buildDoorLeaf(w, h) {
    const leaf = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), woodDark);
    slab.position.set(w / 2, h / 2, 0); slab.castShadow = true; slab.receiveShadow = true;
    leaf.add(slab);
    const n = 5, pw = w / n;
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.03, h - 0.08, 0.05), woodMat);
      p.position.set(pw * (i + 0.5), h / 2, 0.045); p.castShadow = true;
      leaf.add(p);
    }
    for (const sy of [0.55, h - 0.55]) { // horizontal iron patti straps
      const s = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.13, 0.03), rustMat);
      s.position.set(w / 2, sy, 0.075); leaf.add(s);
      for (let i = 0; i < 6; i++) { // rusted rivets/studs
        const r = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), rustMat);
        r.position.set(0.15 + (i * (w - 0.3)) / 5, sy, 0.095);
        leaf.add(r);
      }
    }
    // classic kundi ring handle on the opening side + mount plate + slide bolt
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.03), ironMat);
    plate.position.set(w - 0.28, 1.35, 0.07); leaf.add(plate);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 22), ironMat);
    ring.position.set(w - 0.28, 1.18, 0.10); ring.castShadow = true; leaf.add(ring);
    const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.05), ironMat);
    bolt.position.set(w - 0.35, 1.62, 0.07); leaf.add(bolt);
    return leaf;
  }
  // main gate leaf: wood base + iron-barred top + spearhead finials.
  // handleX lets the right leaf mirror its kundi to the meeting stile.
  function buildGateLeaf(w, h, handleX = null) {
    const hx = handleX === null ? w - 0.25 : handleX;
    const leaf = new THREE.Group();
    for (const sx of [0.06, w - 0.06]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.1), woodDark);
      m.position.set(sx, h / 2, 0); m.castShadow = true; leaf.add(m);
    }
    for (const ry2 of [0.25, h - 0.25]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.1), woodDark);
      rail.position.set(w / 2, ry2, 0); rail.castShadow = true; leaf.add(rail);
    }
    const n = 4, pw = w / n;
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.03, h * 0.45, 0.05), woodMat);
      p.position.set(pw * (i + 0.5), h * 0.28, 0.03); p.castShadow = true; leaf.add(p);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.13, 0.03), rustMat);
    strap.position.set(w / 2, h * 0.52, 0.06); leaf.add(strap);
    for (let i = 0; i < 5; i++) {
      const r = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), rustMat);
      r.position.set(0.18 + (i * (w - 0.36)) / 4, h * 0.52, 0.08); leaf.add(r);
    }
    for (let i = 0; i < 5; i++) { // barred top with spearheads
      const bx = 0.18 + (i * (w - 0.36)) / 4;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h * 0.38, 8), ironMat);
      bar.position.set(bx, h * 0.75, 0); bar.castShadow = true; leaf.add(bar);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 8), ironMat);
      tip.position.set(bx, h * 0.75 + h * 0.19 + 0.07, 0); leaf.add(tip);
    }
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.03), ironMat);
    plate.position.set(hx, 1.35, 0.06); leaf.add(plate);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.022, 8, 22), ironMat);
    ring.position.set(hx, 1.18, 0.09); leaf.add(ring);
    return leaf;
  }
  // main courtyard gate: heavy double leaf on two side hingeGroups (swings outward)
  {
    const gw = 1.5, gh = 2.8;
    for (const sx of [-1, 1]) { // gate jamb posts + top beam, flush with wall
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.3, 0.8), woodDark);
      post.position.set(sx * 1.7, 1.65, 15); post.castShadow = true; post.receiveShadow = true;
      scene.add(post);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 0.8), woodDark);
    beam.position.set(0, 3.35, 15); beam.castShadow = true; scene.add(beam);
    const hingeL = new THREE.Group(); hingeL.position.set(-1.5, 0, 15); scene.add(hingeL);
    hingeL.add(buildGateLeaf(gw, gh));
    const hingeR = new THREE.Group(); hingeR.position.set(1.5, 0, 15); scene.add(hingeR);
    const leafR = buildGateLeaf(gw, gh, 0.25); leafR.position.x = -gw; hingeR.add(leafR);
    W.doors.mainGate = { hingeL, hingeR, open: 0, target: 0, kind: 'doubleSwing', swingL: -1.5, swingR: 1.5 };
  }
  const northDoor = box(2.2, 2.9, 0.25, woodDark, 0, 1.45, -15, false);
  W.doors.peepalDoor = { mesh: northDoor, open: false, target: 0, kind: 'fade' };
  W.colliders.push({ x0: -1.6, x1: 1.6, z0: 14.6, z1: 15.4 }); // gate blocked initially
  W.gateCollider = W.colliders[W.colliders.length - 1];
  W.peepalCollider = { x0: -1.2, x1: 1.2, z0: -15.4, z1: -14.6 };
  W.colliders.push(W.peepalCollider);

  // haveli inner blocks
  // South block: Baithak (entrance hall) x -6..6, z 7..14 ; door to courtyard at (0,7) width 2
  wallRun(-6, 7, -1, 7, 3); wallRun(1, 7, 6, 7, 3);
  wallRun(-6, 7, -6, 14, 3); wallRun(6, 7, 6, 14, 3);
  wallRun(-6, 14, 6, 14, 3); // back of baithak meets compound? leave gate passage: gap
  // Baithak south wall = compound wall, make inner door frame to gate veranda
  // North block: Pooja Ghar (x -7..-0.5, z -14..-7), Bhandar (x 0.5..7, z -14..-7)
  wallRun(-7, -7, -4.8, -7, 3); wallRun(-2.8, -7, -0.5, -7, 3);
  wallRun(0.5, -7, 2.8, -7, 3); wallRun(4.8, -7, 7, -7, 3);
  wallRun(-7, -14, 7, -14, 3);
  wallRun(-7, -14, -7, -7, 3); wallRun(7, -14, 7, -7, 3);
  wallRun(-0.5, -14, -0.5, -7, 3); wallRun(0.5, -14, 0.5, -7, 3);
  // East block: Rasoi (x 7..14, z -1..6)
  wallRun(7, -1, 14, -1, 3); wallRun(7, 6, 14, 6, 3);
  wallRun(14, -1, 14, 6, 3); wallRun(7, -1, 7, 1.2, 3); wallRun(7, 3.2, 7, 6, 3);
  // West block: Tahkhana (x -14..-7, z -1..6) — dark basement feel (sunken floor visual)
  wallRun(-14, -1, -7, -1, 3); wallRun(-14, 6, -7, 6, 3);
  wallRun(-14, -1, -14, 6, 3); wallRun(-7, -1, -7, 1.2, 3); wallRun(-7, 3.2, -7, 6, 3);

  // Haveli interior doors: chaukhat frame flush in the opening + teak leaf on a
  // side hingeGroup. The closed leaf sits flush inside the doorway; rotating
  // hinge.rotation.y swings it from the jamb edge — never the doorway center.
  function addDoor(id, hx, hz, w, ry, swing) {
    const h = 2.6;
    const frame = new THREE.Group(); frame.position.set(hx, 0, hz); frame.rotation.y = ry;
    scene.add(frame);
    const jambG = new THREE.BoxGeometry(0.24, 2.75, 0.62);
    for (const jx of [-0.12, w + 0.12]) { // jambs flush with the wall opening
      const j = new THREE.Mesh(jambG, woodDark);
      j.position.set(jx, 1.375, 0); j.castShadow = true; j.receiveShadow = true;
      frame.add(j);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(w + 0.48, 0.3, 0.62), woodDark);
    lintel.position.set(w / 2, 2.9, 0); lintel.castShadow = true; frame.add(lintel);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.62), stoneMat);
    sill.position.set(w / 2, 0.035, 0); sill.receiveShadow = true; frame.add(sill);
    const hinge = new THREE.Group(); frame.add(hinge); // hinge pivot at jamb edge
    hinge.add(buildDoorLeaf(w, h)); // leaf spans local x 0..w across the opening
    W.doors[id] = { hinge, open: 0, target: 0, kind: 'swing', swing };
    return hinge;
  }
  addDoor('baithak', -1, 7, 2, 0, -1.5);
  addDoor('pooja', -4.8, -7, 2, 0, 1.5);
  addDoor('bhandar', 2.8, -7, 2, 0, 1.5);
  addDoor('rasoi', 7, 1.2, 2, -Math.PI / 2, 1.5);
  addDoor('tahkhana', -7, 3.2, 2, Math.PI / 2, 1.5);

  // hidden door in tahkhana north wall (secret room)
  const hd = box(1.6, 2.4, 0.2, rustMat, -10.5, 1.2, -0.9, false);
  W.hiddenDoor = hd;
  W.doors.hidden = { mesh: hd, open: false, target: 0, kind: 'slideDown' };
  // secret alcove behind it
  box(3.4, 2.6, 0.3, wallMatDark, -10.5, 1.3, -2.2, true);
  wallRun(-12.2, -2.2, -8.8, -2.2, 2.8, 0.3, wallMatDark);
  wallRun(-12.2, -2.2, -12.2, -0.9, 2.8, 0.3, wallMatDark);
  wallRun(-8.8, -2.2, -8.8, -0.9, 2.8, 0.3, wallMatDark);

  // room rects for minimap + sanity zones
  W.roomRects = [
    { id: 'aangan', x0: -6, x1: 6, z0: -6, z1: 6, label: 'Aangan' },
    { id: 'baithak', x0: -6, x1: 6, z0: 7, z1: 14, label: 'Baithak' },
    { id: 'pooja', x0: -7, x1: -0.5, z0: -14, z1: -7, label: 'Pooja' },
    { id: 'bhandar', x0: 0.5, x1: 7, z0: -14, z1: -7, label: 'Bhandar' },
    { id: 'rasoi', x0: 7, x1: 14, z0: -1, z1: 6, label: 'Rasoi' },
    { id: 'tahkhana', x0: -14, x1: -7, z0: -1, z1: 6, label: 'Tahkhana' },
    { id: 'secret', x0: -12.2, x1: -8.8, z0: -2.2, z1: -0.9, label: '???' },
    { id: 'peepal', x0: -8, x1: 8, z0: -32, z1: -15, label: 'Peepal' },
  ];

  // roofs (so rooms feel enclosed; courtyard open)
  const roofMat = dress(woodDark, 4, 4);
  function flatRoof(x0, x1, z0, z1, y = 3.05) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.25, z1 - z0), roofMat);
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    scene.add(m);
    return m;
  }
  flatRoof(-6, 6, 7, 14); flatRoof(-7, 7, -14, -7);
  flatRoof(7, 14, -1, 6); flatRoof(-14, -7, -1, 6);
  // chhat: walkable roof over north block, y=3.2 (weathered darker twin of the courtyard tiles)
  const chhatMat = dress(courtMat, 7, 4);
  chhatMat.color.set(0x8f897c);
  const chhatFloor = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.3, 7.5), chhatMat);
  chhatFloor.position.set(0, 3.2, -10.5); chhatFloor.receiveShadow = true;
  scene.add(chhatFloor);
  // parapet
  wallRun(-7.2, -6.8, 7.2, -6.8, 1.1, 0.35); wallRun(-7.2, -14.2, 7.2, -14.2, 1.1, 0.35);
  wallRun(-7.2, -14.2, -7.2, -6.8, 1.1, 0.35); wallRun(7.2, -14.2, 7.2, -6.8, 1.1, 0.35);
  // shift parapet colliders up? they collide at ground too — remove accidental ground blocks
  // (parapet boxes at y~0.5 collide; fix by lifting: rebuild colliders for them at roof only via flag)
  // simplest: pop last 4 colliders (they were ground-level) — roof edge handled by fall-off instead
  for (let i = 0; i < 4; i++) W.colliders.pop();
  // stairs: ramp from courtyard (5.2,-5.5) up to chhat (5.2,-7.5-> -10) — visual + trigger
  const stairMat = dress(stoneMat, 1, 3);
  const stairs = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.3, 7), stairMat);
  stairs.position.set(5.2, 1.6, -4.2); stairs.rotation.x = -0.42;
  stairs.castShadow = true; stairs.receiveShadow = true;
  scene.add(stairs);
  W.stairs = { x0: 4.2, x1: 6.2, z0: -7.6, z1: -0.6, y0: 0, y1: 3.35 };
  // railing
  wallRun(6.2, -7.6, 6.2, -0.6, 1, 0.15, woodDark);

  // props
  // Tulsi Chabutra (sacred basil pedestal) + clay diya — every base sits flush, zero float.
  // Courtyard tile surface is at y=0.02; all stonework starts exactly there.
  const COURT_TOP = 0.02;
  const tulsiG = new THREE.Group(); tulsiG.position.set(0, 0, 0.4);
  // weathered stone pedestal (~0.45m tall), base firmly on the courtyard floor
  const chabBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 1.15), stoneMat);
  chabBase.position.set(0, COURT_TOP + 0.045, 0); chabBase.castShadow = true; chabBase.receiveShadow = true; tulsiG.add(chabBase);
  const chabShaft = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.3, 0.85), stoneMat);
  chabShaft.position.set(0, COURT_TOP + 0.09 + 0.15, 0); chabShaft.castShadow = true; chabShaft.receiveShadow = true; tulsiG.add(chabShaft);
  const chabCap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 1.0), stoneMat);
  chabCap.position.set(0, COURT_TOP + 0.09 + 0.3 + 0.03, 0); chabCap.castShadow = true; chabCap.receiveShadow = true; tulsiG.add(chabCap);
  const CHAB_TOP = COURT_TOP + 0.45; // 0.47 — pedestal top surface
  // front ledge detail (offering shelf with marigolds) jutting toward the courtyard
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.2), stoneMat);
  ledge.position.set(0, 0.33, 0.5); ledge.castShadow = true; ledge.receiveShadow = true; tulsiG.add(ledge);
  const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.12), stoneMat);
  corbel.position.set(0, 0.26, 0.46); tulsiG.add(corbel);
  const mariMatA = new THREE.MeshStandardMaterial({ color: 0xe09a2e, roughness: 0.9 });
  const mariMatB = new THREE.MeshStandardMaterial({ color: 0xb03020, roughness: 0.9 });
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), i % 2 ? mariMatA : mariMatB);
    f.position.set(-0.18 + i * 0.072, 0.385, 0.5 + (i % 2) * 0.04);
    tulsiG.add(f);
  }
  // clay pot sitting squarely on the pedestal cap — base exactly on CHAB_TOP
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: 0x7a3a22, roughness: 0.9 }));
  pot.position.y = CHAB_TOP + 0.21; pot.castShadow = true; pot.receiveShadow = true; tulsiG.add(pot);
  const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 8, 16),
    new THREE.MeshStandardMaterial({ color: 0x6a3018, roughness: 0.9 }));
  potRim.rotation.x = Math.PI / 2; potRim.position.y = CHAB_TOP + 0.42; tulsiG.add(potRim);
  const chunni = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.02, 6, 16),
    new THREE.MeshStandardMaterial({ color: 0xa02020, roughness: 1 }));
  chunni.rotation.x = Math.PI / 2; chunni.position.y = CHAB_TOP + 0.33; tulsiG.add(chunni);
  const soil = new THREE.Mesh(new THREE.CircleGeometry(0.27, 12),
    new THREE.MeshStandardMaterial({ color: 0x2a1c10, roughness: 1 }));
  soil.rotation.x = -Math.PI / 2; soil.position.y = CHAB_TOP + 0.395; tulsiG.add(soil);
  // Tulsi plant: woody branching stems + small layered leaf clusters (no bare sticks)
  const SOIL_Y = CHAB_TOP + 0.395;
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4a3a24, roughness: 1 });
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x3f6128, roughness: 1 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x557a30, roughness: 1 });
  function leafCluster(cx, cy, cz, r, n) {
    const grp = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const s = 0.05 + Math.random() * 0.045;
      const lf = new THREE.Mesh(new THREE.SphereGeometry(s, 5, 4), Math.random() < 0.5 ? leafMatA : leafMatB);
      const a = Math.random() * Math.PI * 2, rr = Math.random() * r;
      lf.position.set(cx + Math.cos(a) * rr, cy + (Math.random() - 0.5) * r * 0.7, cz + Math.sin(a) * rr);
      lf.scale.set(1, 0.45, 0.65);
      lf.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      lf.castShadow = true;
      grp.add(lf);
    }
    return grp;
  }
  function branch(x0, y0, z0, x1, y1, z1) {
    const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0);
    const len = Math.max(0.01, d.length());
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, len, 5), stemMat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    return m;
  }
  tulsiG.add(branch(0, SOIL_Y, 0, 0, SOIL_Y + 0.55, 0)); // main stem
  tulsiG.add(branch(0, SOIL_Y + 0.3, 0, 0.14, SOIL_Y + 0.48, 0.06));
  tulsiG.add(branch(0, SOIL_Y + 0.32, 0, -0.13, SOIL_Y + 0.5, -0.05));
  tulsiG.add(branch(0, SOIL_Y + 0.42, 0, 0.06, SOIL_Y + 0.6, -0.1));
  tulsiG.add(leafCluster(0, SOIL_Y + 0.28, 0, 0.13, 8));
  tulsiG.add(leafCluster(0.1, SOIL_Y + 0.45, 0.04, 0.12, 8));
  tulsiG.add(leafCluster(-0.1, SOIL_Y + 0.47, -0.03, 0.12, 8));
  tulsiG.add(leafCluster(0, SOIL_Y + 0.58, 0, 0.13, 9));
  tulsiG.add(leafCluster(0, SOIL_Y + 0.7, 0.01, 0.1, 7)); // crown tuft (manjari)
  scene.add(tulsiG);
  W.props.tulsi = tulsiG;
  // solid pedestal underfoot (world coords: pedestal footprint + base step)
  W.colliders.push({ x0: -0.58, x1: 0.58, z0: -0.18, z1: 0.98 });

  function makeDiya(x, z, y = 0, big = false, isMain = false) {
    // group origin = floor surface; bowl base sits EXACTLY at y=0 (flush, no gap)
    const g = new THREE.Group(); g.position.set(x, y, z);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.2 : 0.13, big ? 0.1 : 0.07, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0x8a4a22, roughness: 0.7 }));
    bowl.position.y = 0.045; bowl.castShadow = true; g.add(bowl);
    const oilTop = new THREE.Mesh(new THREE.CircleGeometry(big ? 0.15 : 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0x3a1e08, roughness: 0.4 }));
    oilTop.rotation.x = -Math.PI / 2; oilTop.position.y = 0.082; g.add(oilTop);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.06 : 0.045, big ? 0.26 : 0.18, 8),
      new THREE.MeshBasicMaterial({ color: 0xffc861 }));
    fl.position.y = 0.09 + (big ? 0.13 : 0.09) - 0.02; g.add(fl);
    // warm light that pools on the wet tiles around the bowl
    const li = new THREE.PointLight(0xff9d3c, big ? 2.4 : 1.2, big ? 13 : 8, 1.6);
    li.position.y = 0.35; g.add(li);
    // small tight halo hugging the flame (never a wide detached disc)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: 0xff9d3c, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(big ? 0.55 : 0.4, big ? 0.55 : 0.4, 1); halo.position.y = 0.2; g.add(halo);
    // subtle warm pool flat ON the floor (y=+0.006, hugs the surface it lights)
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(big ? 1.3 : 1.0, big ? 1.3 : 1.0),
      new THREE.MeshBasicMaterial({ map: W.glowTex, color: 0xff8a2a, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.006; g.add(glow);
    scene.add(g);
    W.flames.push({ mesh: fl, light: li, base: li.intensity, seed: Math.random() * 10, pos: g.position, halo, glow, diya: isMain });
    return g;
  }
  makeDiya(0, 1.25, COURT_TOP, true, true); // main aangan diya — base flush on the courtyard tiles
  W.diyaMain = { x: 0, z: 1.25 };
  W.colliders.push({ x0: -0.2, x1: 0.2, z0: 1.05, z1: 1.45 }); // don't kick the lamp over
  makeDiya(-3.8, -12.5, 1.0); // pooja altar diya (flickers, goes out in events)
  makeDiya(2.4, -23.8, 0); // peepal shrine diya beside the path (was buried in the trunk)

  // lantern table + lantern pickup
  const table = box(1.2, 0.1, 0.7, woodMat, -2.2, 0.75, 3.2, true);
  box(0.1, 0.75, 0.1, woodDark, -2.7, 0.37, 3.0, false);
  box(0.1, 0.75, 0.1, woodDark, -1.7, 0.37, 3.0, false);
  box(0.1, 0.75, 0.1, woodDark, -2.7, 0.37, 3.4, false);
  box(0.1, 0.75, 0.1, woodDark, -1.7, 0.37, 3.4, false);
  const lantG = new THREE.Group(); lantG.position.set(-2.2, 0.8, 3.2);
  const lantBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.1, 8),
    new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6, metalness: 0.5 }));
  lantG.add(lantBase);
  const lantGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.28, 8),
    new THREE.MeshStandardMaterial({ color: 0xffdf9e, transparent: true, opacity: 0.55, emissive: 0xff9d2e, emissiveIntensity: 0.7 }));
  lantGlass.position.y = 0.2; lantG.add(lantGlass);
  const lantTop = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.12, 8),
    new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.7 }));
  lantTop.position.y = 0.4; lantG.add(lantTop);
  scene.add(lantG);
  W.props.lanternPickup = lantG;
  const lantGlow = new THREE.PointLight(0xffb45e, 1.2, 7, 1.8);
  lantGlow.position.set(-2.2, 1.4, 3.2); scene.add(lantGlow);
  W.props.lanternGlow = lantGlow;

  // diary wall (3 rules) — paper planes on baithak wall
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xd8c49a, roughness: 1, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), paperMat);
    p.position.set(-2 + i * 0.85, 1.7, 6.72); p.rotation.y = Math.PI;
    p.rotation.z = (Math.random() - .5) * 0.15;
    scene.add(p);
  }

  // Baithak: charpai, trunk, radio table
  const charpai = box(2, 0.45, 1, woodMat, 3.4, 0.22, 11.5, true);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb09a6a, roughness: 1 });
  const rope = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.9), ropeMat);
  rope.rotation.x = -Math.PI / 2; rope.position.set(3.4, 0.46, 11.5); scene.add(rope);
  box(1.1, 0.6, 0.6, woodDark, -3.8, 0.3, 12.5, true); // trunk
  // radio
  const radioG = new THREE.Group(); radioG.position.set(-4.4, 1.05, 8.2);
  const radioBox = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x4a2e18, roughness: 0.7 }));
  radioBox.castShadow = true; radioG.add(radioBox);
  const dial = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffd98a }));
  dial.position.set(0, 0.05, 0.16); radioG.add(dial);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 5),
    new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.8, roughness: 0.3 }));
  ant.position.set(0.25, 0.55, 0); ant.rotation.z = -0.3; radioG.add(ant);
  scene.add(radioG);
  const rTable = box(0.9, 0.8, 0.5, woodMat, -4.4, 0.4, 8.2, true);
  W.props.radio = radioG; W.props.radioDial = dial;
  W.radioLight = new THREE.PointLight(0xffc861, 0, 6, 2);
  W.radioLight.position.set(-4.4, 1.4, 8.2); scene.add(W.radioLight);

  // Rasoi: chulha, bartan, smoke
  const chulha = box(1.4, 0.7, 0.9, new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 }), 12, 0.35, 4.2, true);
  const potM = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.6 }));
  potM.position.set(12, 0.9, 4.2); potM.castShadow = true; scene.add(potM);
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.4, 8),
    new THREE.MeshBasicMaterial({ color: 0xff6a2a, transparent: true, opacity: 0.9 }));
  fire.position.set(12, 0.35, 3.6); scene.add(fire);
  const fireHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: 0xff6a2a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
  fireHalo.scale.set(1.5, 1.5, 1); fireHalo.position.set(12, 0.4, 3.6); scene.add(fireHalo);
  W.flames.push({ mesh: fire, light: null, base: 0, seed: 3, pos: fire.position, evil: true, halo: fireHalo });
  W.props.chulhaFire = fire;
  // hanging bartan
  const steel = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: 0.35, metalness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.22, 9), steel);
    b.position.set(8 + i * 0.55, 2.1 + (i % 2) * 0.15, 5.6);
    b.castShadow = true; scene.add(b);
    W.bartanMeshes.push({ mesh: b, home: b.position.clone(), fall: 0 });
  }
  // thali stack
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 12), steel);
    t.position.set(9.2, 0.85 + i * 0.035, 1.2); scene.add(t);
  }

  // Pooja Ghar: altar, murtis, ghanti, pothi stand
  const altar = box(2.4, 1.0, 0.8, new THREE.MeshStandardMaterial({ color: 0x5a2e1e, roughness: 0.8 }), -3.8, 0.5, -13, true);
  const murtiMat = new THREE.MeshStandardMaterial({ color: 0x9a4a28, roughness: 0.65 });
  [-4.4, -3.8, -3.2].forEach((x, i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.55, 8), murtiMat);
    m.position.set(x, 1.3, -13); m.castShadow = true; scene.add(m);
    const hd2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), murtiMat);
    hd2.position.set(x, 1.68, -13); hd2.castShadow = true; scene.add(hd2);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    halo.position.set(x, 1.55, -13.05); scene.add(halo);
  });
  // ghanti (temple bell) hanging
  const bellM = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 10),
    new THREE.MeshStandardMaterial({ color: 0xa8822a, metalness: 0.85, roughness: 0.3 }));
  bellM.position.set(-3.8, 2.3, -11.5); bellM.castShadow = true; scene.add(bellM);
  W.props.ghanti = bellM;
  // marigold toran
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0xe09a2e : 0xb03020, roughness: 0.8 }));
    f.position.set(-5.2 + i * 0.35, 2.5, -6.85); scene.add(f);
  }

  // architectural depth: mehrab arches, pilasters, cornices, cobwebs
  function addArch(x, z, ry) { // jharokha-style arch framing a doorway (decor only, no collision)
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    [-1.35, 1.35].forEach(px => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.34, 3, 0.34), stoneMat);
      p.position.set(px, 1.5, 0); p.castShadow = true; p.receiveShadow = true; g.add(p);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.3, 0.52), stoneMat);
      b.position.set(px, 0.15, 0); b.receiveShadow = true; g.add(b);
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.52), stoneMat);
      c.position.set(px, 2.92, 0); g.add(c);
    });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.17, 8, 20, Math.PI), stoneMat);
    arc.position.set(0, 2.95, 0); arc.castShadow = true; g.add(arc);
    const key = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.32), stoneMat);
    key.position.set(0, 4.2, 0); g.add(key);
    scene.add(g);
  }
  addArch(0, 7.35, 0);          // baithak (courtyard side)
  addArch(-3.8, -6.6, 0);       // pooja ghar
  addArch(3.8, -6.6, 0);        // bhandar
  addArch(6.6, 2.2, Math.PI / 2);   // rasoi
  addArch(-6.6, 2.2, Math.PI / 2);  // tahkhana
  // courtyard pilasters + cornice ledges + skirting (flush with walls)
  function pilaster(x, z, ry) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry;
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.6, 0.14), stoneMat);
    p.position.y = 1.45; p.receiveShadow = true; g.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.22), stoneMat);
    cap.position.y = 2.75; g.add(cap);
    const bas = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.22), stoneMat);
    bas.position.y = 0.15; g.add(bas);
    scene.add(g);
  }
  for (const px of [-4.4, -2.6, 2.6, 4.4]) {
    pilaster(px, 6.68, 0); pilaster(px, -6.68, Math.PI);
  }
  for (const pz of [0, 4.4]) {
    pilaster(6.68, pz, Math.PI / 2); pilaster(-6.68, pz, -Math.PI / 2);
  }
  function cornice(x0, z0, x1, z1) { // horizontal wall trim at y=2.62
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.2), stoneMat);
    m.position.set((x0 + x1) / 2, 2.62, (z0 + z1) / 2);
    m.rotation.y = -Math.atan2(dz, dx); m.receiveShadow = true;
    scene.add(m);
  }
  cornice(-6, 6.68, 6, 6.68); cornice(-6, -6.68, 6, -6.68);
  cornice(6.68, -1, 6.68, 6); cornice(-6.68, -1, -6.68, 6);
  // gate flanking pillars (off the walkway)
  [[-2.4, 13.4], [2.4, 13.4]].forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.6, 0.5), stoneMat);
    p.position.set(x, 1.8, z); p.castShadow = true; p.receiveShadow = true; scene.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.25, 0.75), stoneMat);
    cap.position.set(x, 3.7, z); scene.add(cap);
    const lampBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x5a2e1e, roughness: 0.8 }));
    lampBowl.position.set(x, 3.9, z); scene.add(lampBowl);
  });
  // cobwebs in room corners
  function cobweb(x, y, z, ry) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({ map: W.webTex, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    w.position.set(x, y, z); w.rotation.y = ry; w.rotation.z = Math.PI / 4;
    scene.add(w);
  }
  cobweb(-5.5, 2.4, 13.5, Math.PI / 4); cobweb(13.5, 2.4, 5.5, -Math.PI / 3);
  cobweb(-13.5, 2.4, 5.5, Math.PI / 3); cobweb(6.5, 2.4, -13.5, -Math.PI / 4);
  cobweb(-6.5, 2.4, -13.5, Math.PI / 5); cobweb(-11.8, 2.2, -1.8, 0);
  // dried toran + hanging cloth strips in doorways (sway with wind)
  const dryCols = [0x6a4a2e, 0x54401f, 0x5e4326];
  for (let i = 0; i < 11; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.05, 5, 4),
      new THREE.MeshStandardMaterial({ color: dryCols[i % 3], roughness: 1 }));
    f.position.set(-5.0 + i * 0.32, 2.32, -6.85); scene.add(f);
  }
  [[0, 7.3, 0], [-3.8, -6.6, 0], [3.8, -6.6, 0]].forEach(([x, z], i) => {
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.95),
      new THREE.MeshStandardMaterial({ color: [0x5e2720, 0xbfb298, 0x33454f][i], side: THREE.DoubleSide, roughness: 1 }));
    cl.position.set(x + 0.9, 2.3, z + (z > 0 ? -0.15 : 0.15)); scene.add(cl);
    W.flames.push({ mesh: cl, light: null, base: 0, seed: i * 3 + 1, pos: cl.position, cloth: true });
  });

  // Tahkhana: pit feel — darker floor, matkas, chains, hidden room marker
  const darkFloor = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 6.6), dress(gMat, 3, 3));
  darkFloor.rotation.x = -Math.PI / 2; darkFloor.position.set(-10.5, 0.03, 2.5);
  scene.add(darkFloor);
  const matkaMat = new THREE.MeshStandardMaterial({ color: 0x5a2e1c, roughness: 0.85 });
  const matkaDarkMat = new THREE.MeshStandardMaterial({ color: 0x0a0605, roughness: 1 });
  [[-13, 0.5], [-12.4, 1.4], [-8.2, 5], [-13.2, 4.4]].forEach(([x, z]) => {
    const mk = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), matkaMat);
    mk.position.set(x, 0.42, z); mk.scale.y = 1.15; mk.castShadow = true; mk.receiveShadow = true; scene.add(mk);
    for (const [ry, rr] of [[0.35, 0.41], [0.58, 0.39]]) { // potter's throwing rings
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.014, 6, 18), matkaMat);
      ring.rotation.x = Math.PI / 2; ring.position.set(x, ry, z); scene.add(ring);
    }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.035, 8, 14), matkaMat);
    rim.rotation.x = Math.PI / 2; rim.position.set(x, 0.88, z); rim.castShadow = true; scene.add(rim);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), matkaDarkMat);
    mouth.rotation.x = -Math.PI / 2; mouth.position.set(x, 0.9, z); scene.add(mouth);
    W.colliders.push({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
  });
  // chains from ceiling
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.7, roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 6), chainMat);
    ch.position.set(-11 + i * 1.1, 2.2, 3.5 + (i % 2)); scene.add(ch);
  }

  // Bhandar: sacks, oil dibbis
  const sackMat = new THREE.MeshStandardMaterial({ color: 0x77603c, roughness: 1 });
  const sackMat2 = new THREE.MeshStandardMaterial({ color: 0x6a5636, roughness: 1 });
  const sackRopeMat = new THREE.MeshStandardMaterial({ color: 0x4a3a24, roughness: 1 });
  [[2, -12], [3, -11.4], [2.5, -12.8]].forEach(([x, z], si) => {
    const sm = si % 2 ? sackMat2 : sackMat;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.44, 9, 7), sm);
    s.position.set(x, 0.35, z); s.scale.y = 0.8; s.castShadow = true; s.receiveShadow = true; scene.add(s);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.16, 8), sm);
    neck.position.set(x, 0.68, z); neck.castShadow = true; scene.add(neck);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 12), sackRopeMat);
    tie.rotation.x = Math.PI / 2; tie.position.set(x, 0.62, z); scene.add(tie);
    W.colliders.push({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
  });

  // windows with tattered curtains (decor only — no colliders touched)
  // shared night-glass material so lightning flashes can pulse every pane at once
  W.windowPaneMat = new THREE.MeshBasicMaterial({ color: 0x8fa8cc, transparent: true, opacity: 0.16, side: THREE.DoubleSide });
  W.curtains = [];
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2e2013, roughness: 0.9 });
  const curtMatA = new THREE.MeshStandardMaterial({ color: 0x5e2720, side: THREE.DoubleSide, roughness: 1 });
  const curtMatB = new THREE.MeshStandardMaterial({ color: 0xbfb298, side: THREE.DoubleSide, roughness: 1 });
  function addWindow(x, y, z, ry, w = 1.3, h = 1.0, curtMat = null) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
    const fr = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.1), frameMat);
    g.add(fr);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), W.windowPaneMat);
    pane.position.z = 0.06; g.add(pane);
    // cross bars
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.05), frameMat);
    barV.position.z = 0.07; g.add(barV);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.05), frameMat);
    barH.position.z = 0.07; g.add(barH);
    // tattered curtains on both sides (sway in W.update)
    [-1, 1].forEach((s, i) => {
      const cw = w * 0.42, ch = h * 1.5;
      const geo = new THREE.PlaneGeometry(cw, ch, 1, 3);
      // ragged bottom edge: pull last row verts
      const pa = geo.attributes.position;
      for (let vi = 0; vi < pa.count; vi++) {
        if (pa.getY(vi) < -ch / 2 + 0.01) pa.setX(vi, pa.getX(vi) + (Math.random() - .5) * 0.16);
        pa.setZ(vi, Math.sin((pa.getX(vi) / cw) * Math.PI * 2.5) * 0.06); // woven folds
      }
      const c = new THREE.Mesh(geo, curtMat || (i ? curtMatA : curtMatB));
      c.position.set(s * (w / 2 - 0.02), -h * 0.18, 0.12);
      g.add(c);
      W.curtains.push({ mesh: c, seed: Math.random() * 10, side: s });
    });
    scene.add(g);
  }
  addWindow(-3.5, 2.0, 6.72, Math.PI, 1.3, 1.0, null); // baithak, faces courtyard
  addWindow(3.5, 2.0, 6.72, Math.PI, 1.3, 1.0, null);  // baithak, faces courtyard
  addWindow(13.72, 2.0, 2.5, -Math.PI / 2, 1.2, 0.95, curtMatA); // rasoi east wall
  // one cool window-flash light synced with lightning (courtyard wash)
  W.winFlash = new THREE.PointLight(0xbfd8ff, 0, 34, 1.6);
  W.winFlash.position.set(0, 2.6, 10);
  scene.add(W.winFlash);

  // Chhat props: trunk (iron key), clothesline, parapet diya
  const trunk = box(1.2, 0.6, 0.6, woodDark, -3, 3.65, -13, false);
  trunk.position.y = 3.65; scene.add(trunk); // already added; ensure no ground collider confusion
  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.1, 0.66), woodMat);
  trunkLid.position.set(-3, 4.0, -13); trunkLid.castShadow = true; trunkLid.receiveShadow = true; scene.add(trunkLid);
  const trunkLock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05), rustMat);
  trunkLock.position.set(-3, 3.78, -12.68); scene.add(trunkLock);
  W.props.chhatTrunk = trunk;
  W.colliders.push({ x0: -3.7, x1: -2.3, z0: -13.4, z1: -12.6, y0: 3.2, y1: 4.5, roofOnly: true });
  // clothesline
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 6, 5), chainMat);
  line.rotation.z = Math.PI / 2; line.position.set(2, 4.4, -9); scene.add(line);
  const clothCols = [0x9a8f7c, 0x6a2a22, 0x2e4a6a];
  clothCols.forEach((cc, i) => {
    const cg = new THREE.PlaneGeometry(0.8, 1.0, 4, 1);
    const cpa = cg.attributes.position;
    for (let vi = 0; vi < cpa.count; vi++) {
      if (cpa.getY(vi) < -0.49) cpa.setX(vi, cpa.getX(vi) + (Math.random() - .5) * 0.12);
      cpa.setZ(vi, Math.sin((cpa.getX(vi) + 0.4) / 0.8 * Math.PI * 2) * 0.05);
    }
    const cl = new THREE.Mesh(cg,
      new THREE.MeshStandardMaterial({ color: cc, side: THREE.DoubleSide, roughness: 1 }));
    cl.position.set(0.2 + i * 1.2, 3.85, -9); cl.rotation.z = (i - 1) * 0.06; scene.add(cl);
    W.flames.push({ mesh: cl, light: null, base: 0, seed: i * 2, pos: cl.position, cloth: true });
  });

  // oil dibbis (kerosene cans) scattered
  const oilMat = new THREE.MeshStandardMaterial({ color: 0x1e4a6a, roughness: 0.6, metalness: 0.3 });
  W.oilSpots = [
    [4.5, 8.5], [-5, -9], [12.5, 0.2], [-12.8, 2.8], [3, -12.5],
  ];
  W.oilMeshes = [];
  W.oilSpots.forEach(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.22), oilMat);
    body.position.y = 0.21; body.castShadow = true; g.add(body);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.18, 6), chainMat);
    spout.position.set(0.08, 0.5, 0); g.add(spout);
    // faint glint so kerosene bottles shimmer in lantern light
    const og = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glintTex, color: 0xcfe4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    og.scale.set(0.45, 0.45, 1); og.position.y = 0.55; g.add(og);
    g.userData.glint = og; g.userData.seed = Math.random() * 10;
    scene.add(g);
    W.oilMeshes.push(g);
  });

  // vibhuti pouches
  W.vibhutiSpots = [[-5.5, 3.5], [6.5, -12], [11, 5.2]];
  const vibMat = new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 1 });
  W.vibhutiMeshes = [];
  W.vibhutiSpots.forEach(([x, z]) => {
    const grp = new THREE.Group(); grp.position.set(x, 0, z);
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), vibMat);
    m.position.y = 0.11; m.scale.y = 0.8; m.castShadow = true; grp.add(m);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), vibMat);
    knot.position.y = 0.22; knot.castShadow = true; grp.add(knot);
    scene.add(grp);
    W.vibhutiMeshes.push(grp);
  });

  // copper coins (4) — positions per spec rooms
  function makeCoin(id, x, y, z, roof = false) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: 0xd89548, metalness: 0.4, roughness: 0.35, emissive: 0x7a2a00, emissiveIntensity: 0.5 }));
    c.rotation.x = Math.PI / 2; g.add(c);
    const glow = new THREE.PointLight(0xff8a3c, 0.9, 4, 2);
    glow.position.y = 0.3; g.add(glow);
    // float ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.02, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0xffb43c, transparent: true, opacity: 0.35 }));
    g.add(ring);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: 0xffa63e, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(1.1, 1.1, 1); g.add(halo);
    // periodic metallic glint so coins catch the eye in the dark
    const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glintTex, color: 0xfff2c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glint.scale.set(0.7, 0.7, 1); glint.position.y = 0.1; g.add(glint);
    scene.add(g);
    W.coins[id] = { group: g, coin: c, ring, taken: false, roof, halo, glint, seed: Math.random() * 10 };
    return g;
  }
  makeCoin('rasoi', 12, 1.15, 4.2);
  makeCoin('pooja', -3.8, 1.95, -12.55);
  makeCoin('tahkhana', -10.5, 0.8, 4.5);
  makeCoin('chhat', 4.5, 3.9, -13, true);
  // pothi on hidden altar + iron key in chhat trunk zone
  const pothiG = new THREE.Group(); pothiG.position.set(-10.5, 0.75, -1.7);
  const book = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.36),
    new THREE.MeshStandardMaterial({ color: 0x7a1e1e, roughness: 0.8 }));
  pothiG.add(book);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.3),
    new THREE.MeshStandardMaterial({ color: 0xe0cfa0, roughness: 1 }));
  pages.position.y = 0.02; pothiG.add(pages);
  const pGlow = new THREE.PointLight(0xff5a3c, 0.8, 5, 2); pGlow.position.y = 0.5; pothiG.add(pGlow);
  pothiG.visible = false; scene.add(pothiG);
  W.props.pothi = pothiG;

  const keyG = new THREE.Group(); keyG.position.set(-3, 4.15, -13);
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.9, roughness: 0.35 }));
  keyG.add(keyRing);
  const keyStem = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x3a3a3a, metalness: 0.9, roughness: 0.35 }));
  keyStem.position.y = -0.18; keyG.add(keyStem);
  scene.add(keyG);
  W.props.ironKey = keyG;

  // secret diary (tantrik truth) in hidden room
  const sd = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), paperMat);
  sd.position.set(-10.5, 1.2, -2.05); sd.rotation.y = 0; scene.add(sd);
  sd.visible = false;
  W.props.secretDiary = sd;

  // Peepal tree (outside north)
  const treeG = new THREE.Group(); treeG.position.set(0, 0, -26);
  const trunkM = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.6, 7, 9), barkMat);
  trunkM.position.y = 3.5; trunkM.castShadow = true; trunkM.receiveShadow = true; treeG.add(trunkM);
  // bent limb helper (gnarled branches + roots)
  function limb(x0, y0, z0, x1, y1, z1, r0, r1) {
    const d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0);
    const len = Math.max(0.01, d.length());
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 6), barkMat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    m.castShadow = true;
    return m;
  }
  // forked upper trunk
  treeG.add(limb(0, 6.2, 0, 1.6, 9.2, -0.6, 0.55, 0.3));
  treeG.add(limb(0, 6.2, 0, -1.8, 8.8, 0.8, 0.5, 0.28));
  treeG.add(limb(0, 6.4, 0, 0.2, 9.6, 0.4, 0.5, 0.26));
  // thick gnarled surface roots gripping the earth
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const ca = Math.cos(a), sa = Math.sin(a);
    treeG.add(limb(ca * 0.9, 1.6, sa * 0.9, ca * 2.1, 0.55, sa * 2.1, 0.3, 0.16));
    treeG.add(limb(ca * 2.1, 0.55, sa * 2.1, ca * 3.4, 0.08, sa * 3.4, 0.15, 0.05));
  }
  // aerial roots hanging from branches (some reach the ground)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
    const rr = 1.2 + Math.random() * 2.2;
    const top = 4.5 + Math.random() * 2.5;
    treeG.add(limb(Math.cos(a) * rr, top, Math.sin(a) * rr, Math.cos(a) * (rr + 0.3), 0, Math.sin(a) * (rr + 0.3), 0.05, 0.1));
  }
  // heavy branches reaching outward
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    treeG.add(limb(Math.cos(a) * 0.6, 7.6, Math.sin(a) * 0.6, Math.cos(a) * 4.4, 6.4 + Math.random(), Math.sin(a) * 4.4, 0.3, 0.1));
  }
  // layered canopy — dark outer + mossy inner clusters
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x182b18, roughness: 1, side: THREE.DoubleSide });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x2a4a24, roughness: 1, side: THREE.DoubleSide });
  for (let i = 0; i < 34; i++) {
    const s = 1.4 + Math.random() * 2.0;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(s, 7, 5), i % 3 ? leafMat : leafMat2);
    leaf.position.set((Math.random() - .5) * 10, 6.5 + Math.random() * 4.5, (Math.random() - .5) * 10);
    leaf.scale.y = 0.55; leaf.castShadow = true;
    treeG.add(leaf);
  }
  // hanging moss strands under the canopy
  const mossMat = new THREE.MeshStandardMaterial({ color: 0x3a5a2e, roughness: 1, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  W.treeMoss = [];
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2, rr = 2.5 + Math.random() * 3.5;
    const ms = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 1.2 + Math.random() * 0.8), mossMat);
    ms.position.set(Math.cos(a) * rr, 5.2 + Math.random(), Math.sin(a) * rr);
    ms.rotation.y = Math.random() * Math.PI;
    treeG.add(ms); W.treeMoss.push(ms);
  }
  // red threads + skulls + shrine
  const threadMat = new THREE.MeshBasicMaterial({ color: 0x6a1512 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const th = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.1 + Math.random() * 0.4, 0.03), threadMat);
    th.position.set(Math.cos(a) * 1.16, 4.4, Math.sin(a) * 1.16);
    th.rotation.set((Math.random() - .5) * 0.15, 0, (Math.random() - .5) * 0.15);
    treeG.add(th);
  }
  scene.add(treeG);
  W.treeGroup = treeG;
  W.colliders.push({ x0: -1.6, x1: 1.6, z0: -27.6, z1: -24.4 });
  // kalash beneath
  const kalG = new THREE.Group(); kalG.position.set(0, 0, -24.2);
  const kalPot = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x7a3a1e, roughness: 0.7 }));
  kalPot.position.y = 0.35; kalPot.scale.y = 1.1; kalPot.castShadow = true; kalG.add(kalPot);
  const coco = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x3a2415, roughness: 1 }));
  coco.position.y = 0.85; kalG.add(coco);
  const kalHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: 0xff2a2a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
  kalHalo.scale.set(1.4, 1.4, 1); kalHalo.position.y = 1.0; kalG.add(kalHalo);
  const kalGlow = new THREE.PointLight(0xff2e2e, 1.4, 9, 1.8);
  kalGlow.position.y = 1.2; kalG.add(kalGlow);
  scene.add(kalG);
  W.kalash = kalG;
  W.flames.push({ mesh: coco, light: kalGlow, base: 1.4, seed: 9, pos: kalG.position, evil: true, halo: kalHalo });

  // shrine stones around tree
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7 + Math.random() * 0.5, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 1 }));
    st.position.set(Math.cos(a) * 4.2, 0.35, -26 + Math.sin(a) * 4.2);
    st.rotation.y = -a; st.castShadow = true; scene.add(st);
  }
  // path lamps (unlit) from haveli to tree
  W.pathLamps = [];
  [-18, -21, -23.5].forEach(z => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.8, 6), woodDark);
    pole.position.set(1.8, 0.9, z); pole.castShadow = true; scene.add(pole);
    const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.24), woodDark);
    lampHead.position.set(1.8, 1.9, z); lampHead.castShadow = true; scene.add(lampHead);
    const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.15, 4), rustMat);
    lampCap.position.set(1.8, 2.07, z); lampCap.rotation.y = Math.PI / 4; scene.add(lampCap);
  });

  // village silhouettes far (ruined houses)
  const ruinMat = new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 1 });
  const ruinSpots = [[-30, -8], [-28, 12], [30, -4], [28, 18], [-24, -30], [26, -32], [0, 34]];
  ruinSpots.forEach(([x, z], i) => {
    const w = 5 + (i % 3), d = 4 + ((i + 1) % 3);
    const h = 2 + (i % 2);
    const r = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ruinMat);
    r.position.set(x, h / 2, z); scene.add(r);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.75, 1.4, 4), ruinMat);
    rf.position.set(x, h + 0.7, z); rf.rotation.y = Math.PI / 4; scene.add(rf);
  });

  // rain: angled streaks (LineSegments — cheap + reads as downpour)
  const RAIN_N = 850;
  const rPos = new Float32Array(RAIN_N * 6);
  const drops = [];
  for (let i = 0; i < RAIN_N; i++) {
    drops.push({ x: (Math.random() - .5) * 70, y: Math.random() * 22, z: (Math.random() - .5) * 70, sp: 15 + Math.random() * 9 });
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  const rainLines = new THREE.LineSegments(rGeo,
    new THREE.LineBasicMaterial({ color: 0x9ab8d8, transparent: true, opacity: 0.32 }));
  rainLines.frustumCulled = false;
  scene.add(rainLines);
  W.rain = rainLines;
  // roofs block the rain: fade the streaks out when the player is indoors
  const IN_RECTS = [[-6, 6, 7, 14], [-7, 7, -14, -7], [7, 14, -1, 6], [-14, -7, -1, 6], [-12.2, -8.8, -2.2, -0.9]];
  function updateRain(dt, playerPos) {
    if (W.rainOff) { rainLines.visible = false; return; }
    const indoors = playerPos.y !== undefined && playerPos.y > 3 ? false :
      IN_RECTS.some(r => playerPos.x >= r[0] && playerPos.x <= r[1] && playerPos.z >= r[2] && playerPos.z <= r[3]);
    const target = indoors ? 0.02 : 0.32;
    const rm = rainLines.material;
    rm.opacity += (target - rm.opacity) * Math.min(1, dt * 3);
    rainLines.visible = rm.opacity > 0.015;
    const p = rGeo.attributes.position.array;
    for (let i = 0; i < RAIN_N; i++) {
      const d = drops[i];
      d.y -= d.sp * dt;
      d.x += dt * 2.6; // wind slant
      if (d.y < 0) {
        d.x = playerPos.x + (Math.random() - .5) * 60;
        d.y = 16 + Math.random() * 6;
        d.z = playerPos.z + (Math.random() - .5) * 60;
      }
      const o = i * 6;
      p[o] = d.x; p[o + 1] = d.y; p[o + 2] = d.z;
      p[o + 3] = d.x - 0.14; p[o + 4] = d.y - 0.8; p[o + 5] = d.z; // slanted tail
    }
    rGeo.attributes.position.needsUpdate = true;
  }

  // floating dust motes indoors (catch the lantern light)
  const DUST_N = 200;
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(DUST_N * 3);
  const dustSeed = new Float32Array(DUST_N * 2);
  const dustRooms = [
    [-6, 6, 7, 14], [-7, 7, -14, -7], [7, 14, -1, 6], [-14, -7, -1, 6], [-6, 6, -6, 6],
  ];
  for (let i = 0; i < DUST_N; i++) {
    const r = dustRooms[i % dustRooms.length];
    dustPos[i * 3] = r[0] + Math.random() * (r[1] - r[0]);
    dustPos[i * 3 + 1] = 0.3 + Math.random() * 2.4;
    dustPos[i * 3 + 2] = r[2] + Math.random() * (r[3] - r[2]);
    dustSeed[i * 2] = Math.random() * 10; dustSeed[i * 2 + 1] = 0.3 + Math.random() * 0.8;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ map: W.glowTex, color: 0xffd9a0, size: 0.07, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);
  W.dust = dust; W.dustMat = dustMat;
  W.lanternOn = false;
  W.diyaOn = true;
  function updateDust(dt, t) {
    const p = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST_N; i++) {
      const s1 = dustSeed[i * 2];
      p[i * 3] += Math.sin(t * 0.4 + s1) * dt * 0.12;
      p[i * 3 + 1] += Math.cos(t * 0.3 + s1 * 2) * dt * 0.07;
      if (p[i * 3 + 1] < 0.2) p[i * 3 + 1] = 2.6;
      if (p[i * 3 + 1] > 2.9) p[i * 3 + 1] = 0.3;
    }
    dustGeo.attributes.position.needsUpdate = true;
    const target = W.lanternOn ? 0.4 : 0.1;
    dustMat.opacity += (target - dustMat.opacity) * Math.min(1, dt * 2);
    dust.visible = dustMat.opacity > 0.02;
  }

  // pump for lightning flicker on moon
  W.update = (dt, t, playerPos) => {
    updateRain(dt, playerPos);
    updateDust(dt, t);
    // flames (+ halo pulse + main-diya out state)
    for (const f of W.flames) {
      if (f.cloth) { f.mesh.rotation.x = Math.sin(t * 2.2 + f.seed) * 0.18; continue; }
      if (f.diya && !W.diyaOn) {
        f.mesh.visible = false;
        if (f.light) f.light.intensity = 0;
        if (f.halo) f.halo.visible = false;
        if (f.glow) f.glow.visible = false;
        continue;
      }
      f.mesh.visible = true;
      if (f.halo) f.halo.visible = true;
      if (f.glow) f.glow.visible = true;
      const s = 1 + Math.sin(t * 13 + f.seed * 7) * 0.16 + Math.sin(t * 31 + f.seed) * 0.07;
      f.mesh.scale.set(s, 1 + (s - 1) * 1.6, s);
      if (f.light) f.light.intensity = f.base * (0.85 + Math.sin(t * 11 + f.seed * 9) * 0.18 + Math.random() * 0.06);
      if (f.halo) {
        f.halo.material.opacity = (f.evil ? 0.4 : 0.34) + Math.sin(t * 11 + f.seed * 9) * 0.08 + (f.evil ? Math.random() * 0.1 : 0);
        const hs = (f.evil ? 1.5 : 0.55) * (0.92 + Math.sin(t * 9 + f.seed * 5) * 0.1);
        f.halo.scale.set(hs, hs, 1);
      }
      if (f.glow) f.glow.material.opacity = (f.evil ? 0.2 : 0.24) + Math.sin(t * 11 + f.seed * 9) * 0.05;
    }
    // coins spin/bob + periodic metallic glint (guiding shimmer in the dark)
    for (const k in W.coins) {
      const c = W.coins[k];
      if (c.taken) continue;
      c.group.rotation.y += dt * 1.6;
      c.group.position.y += Math.sin(t * 2 + c.group.position.x) * dt * 0.12;
      if (c.halo) c.halo.material.opacity = 0.35 + Math.sin(t * 4 + c.group.position.x) * 0.12;
      if (c.glint) {
        // sharp blink every ~3s: pow() narrows the sine into a flash
        const ph = Math.sin(t * 2.1 + (c.seed || 0) * 6.28);
        c.glint.material.opacity = Math.pow(Math.max(0, ph), 14) * 0.95;
        const gs = 0.55 + Math.pow(Math.max(0, ph), 14) * 0.5;
        c.glint.scale.set(gs, gs, 1);
      }
      if (c.coin) c.coin.material.emissiveIntensity = 0.35 + Math.pow(Math.max(0, Math.sin(t * 2.1 + (c.seed || 0) * 6.28)), 14) * 1.4;
    }
    // kerosene bottles shimmer on a different rhythm
    for (const g of W.oilMeshes) {
      if (!g.visible || !g.userData.glint) continue;
      const ph = Math.sin(t * 1.4 + (g.userData.seed || 0) * 6.28);
      g.userData.glint.material.opacity = Math.pow(Math.max(0, ph), 18) * 0.5;
    }
    if (W.props.ironKey && !W.props.ironKeyTaken) {
      W.props.ironKey.rotation.y += dt * 1.4;
    }
    // ghanti sway
    if (W.props.ghanti) W.props.ghanti.rotation.x = Math.sin(t * 0.9) * 0.12;
    // tree sway (wind gusts through the canopy)
    if (W.treeGroup) {
      W.treeGroup.rotation.z = Math.sin(t * 0.7) * 0.016 + Math.sin(t * 1.7) * 0.005;
      W.treeGroup.rotation.x = Math.cos(t * 0.55) * 0.008;
    }
    if (W.treeMoss) {
      for (let i = 0; i < W.treeMoss.length; i++) {
        W.treeMoss[i].rotation.x = Math.sin(t * 1.3 + i * 1.7) * 0.22;
      }
    }
    // tattered curtains sway gently (each with its own phase + side)
    if (W.curtains) {
      for (const cu of W.curtains) {
        cu.mesh.rotation.x = Math.sin(t * 1.6 + cu.seed * 3.1) * 0.14 + Math.sin(t * 3.7 + cu.seed) * 0.05;
        cu.mesh.rotation.z = cu.side * 0.06 + Math.sin(t * 1.1 + cu.seed * 2.2) * 0.05;
      }
    }
    // lightning decay + window flash sync (interior panes catch the strike)
    if (W.flashI > 0) {
      W.flashI = Math.max(0, W.flashI - dt * 6);
      W.lightning.intensity = W.flashI;
    } else W.lightning.intensity = 0;
    if (W.winFlash) W.winFlash.intensity = W.flashI * 1.6;
    if (W.windowPaneMat) W.windowPaneMat.opacity = 0.16 + Math.min(W.flashI * 0.28, 0.75);
    // doors animate
    for (const id in W.doors) {
      const d = W.doors[id];
      if (d.kind === 'swing') {
        d.open += (d.target - d.open) * Math.min(1, dt * 3);
        if (d.hinge) d.hinge.rotation.y = d.open * (d.swing ?? 1.5);
      } else if (d.kind === 'doubleSwing') {
        d.open += (d.target - d.open) * Math.min(1, dt * 2);
        if (d.hingeL) d.hingeL.rotation.y = d.open * (d.swingL ?? -1.5);
        if (d.hingeR) d.hingeR.rotation.y = d.open * (d.swingR ?? 1.5);
      }
    }
    if (W.doors.hidden) {
      const h = W.doors.hidden;
      h.open += ((h.target || 0) - h.open) * Math.min(1, dt * 2);
      h.mesh.position.y = 1.2 - h.open * 2.2;
      h.mesh.visible = h.open < 0.95;
    }
    if (W.doors.peepalDoor) {
      const pd = W.doors.peepalDoor;
      pd.open += ((pd.target || 0) - pd.open) * Math.min(1, dt * 1.5);
      pd.mesh.position.y = 1.45 - pd.open * 2.8;
      pd.mesh.visible = pd.open < 0.95;
    }
  };

  return W;
}
