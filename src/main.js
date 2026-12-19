// PEEPALGAON:1994 — main game (first-person survival horror)
import * as THREE from 'https://esm.sh/three@0.160.0';
import { GLTFLoader } from 'https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { buildWorld } from './world.js';
import { HorrorAudio } from './audio.js';

const $ = id => document.getElementById(id);
const loadP = (p, t) => window.__loadProgress && window.__loadProgress(p, t);
loadP(8, 'laying the mansion bricks…');

const SAVE_KEY = 'peepalgaon1994_save_v1';
const SET_KEY = 'peepalgaon1994_settings_v1';

// state
const S = {
  started: false, dead: false, ended: false, paused: false,
  hasLantern: false, lanternHigh: false, oil: 100, oilCans: 0,
  vibhuti: 2, barriers: [],
  sanity: 100, hp: 100,
  coins: 0, coinFlags: {}, hasKey: false, hasPothi: false, secretFound: false,
  readDiary: false, gateClosed: false, radioHeard: false, bartanDone: false,
  kalashBroken: false, kalashProg: 0,
  diyaLit: true, diyaOutAt: 0,
  gameMin: 21 * 60, // 9 PM
  speed: 1.08, // game-min per real sec
  whisper: null, enemy: null, noteOpen: false, mapOpen: false,
  sprintStam: 100, saveInfo: null,
  playT: 0, thunderT: 8, bellT: 40, ghungrooT: 55, scareT: 30,
  fps: 60, sprinting: false,
  sens: 1, quality: 'high', vol: 0.9,
  microT: 25, silT: 0, radioGhost: null,
};
try {
  const st = JSON.parse(localStorage.getItem(SET_KEY) || 'null');
  if (st) {
    if (typeof st.sens === 'number') S.sens = Math.max(0.2, Math.min(3, st.sens));
    if (typeof st.vol === 'number') S.vol = Math.max(0, Math.min(1, st.vol));
    if (['high', 'perf', 'ps1'].includes(st.quality)) S.quality = st.quality;
  }
} catch (ignored) {}
function saveSettings() {
  try { localStorage.setItem(SET_KEY, JSON.stringify({ sens: S.sens, vol: S.vol, quality: S.quality })); } catch (ignored) {}
}

let renderer, scene, camera, W, audio;
let player = { pos: new THREE.Vector3(0.6, 1.65, 5.4), yaw: 0.25, pitch: -0.02, vel: new THREE.Vector3(), targetY: 1.65, onRoof: false };
let lanternLight, lanternGlassRef, lanternGlowSpr = null;
let enemy = null, enemyLight = null;
const _turnDummy = new THREE.Object3D(); // reused for smooth enemy turning
let keys = {};
let interactables = [];
let doorBlockers = [];
let toastQ = [];
let horrorAmt = 0;
let caAmt = 0;
// first-person feel: smoothed look inertia (lantern lag), sprint FOV, crouch, bob
let lookImp = { x: 0, y: 0 };
let fovCur = 71;
let bobAmp = 0;
let crouchAmt = 0, crouchToggle = false;
let mothPts = null, mothSeed = null;
const MOTHS_N = 7;
const _fwdTmp = new THREE.Vector3();
const _toTmp = new THREE.Vector3();

// single-pass horror post (CA + bloom + grain + vignette, no addons)
let postRT = null, postScene = null, postCam = null, postMat = null, postOK = false;
function initPost() {
  try {
    const pr = renderer.getPixelRatio();
    postRT = new THREE.WebGLRenderTarget(Math.floor(innerWidth * pr), Math.floor(innerHeight * pr), { samples: 4 });
    postScene = new THREE.Scene();
    postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    postMat = new THREE.ShaderMaterial({
      uniforms: {
        tD: { value: postRT.texture },
        uTime: { value: 0 }, uHorror: { value: 0 }, uCA: { value: 0 },
        uRes: { value: new THREE.Vector2(postRT.width, postRT.height) },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D tD; uniform float uTime, uHorror, uCA; uniform vec2 uRes;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        vec3 toSRGB(vec3 c){
          return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
        }
        void main(){
          vec2 uv = vUv;
          vec2 d = uv - 0.5;
          float r2 = dot(d, d);
          float ca = (0.00024 + uCA * 0.004) * (0.35 + r2 * 4.0);
          vec3 col;
          col.r = texture2D(tD, uv + d * ca * 2.0).r;
          col.g = texture2D(tD, uv).g;
          col.b = texture2D(tD, uv - d * ca * 2.0).b;
          vec2 px = 2.0 / uRes;
          vec3 bl = texture2D(tD, uv + vec2(px.x, 0.)).rgb + texture2D(tD, uv - vec2(px.x, 0.)).rgb
                  + texture2D(tD, uv + vec2(0., px.y)).rgb + texture2D(tD, uv - vec2(0., px.y)).rgb;
          bl *= 0.25;
          float lum = dot(bl, vec3(0.299, 0.587, 0.114));
          col += bl * smoothstep(0.42, 0.9, lum) * (0.22 + uHorror * 0.12);
          float vig = smoothstep(1.0, 0.22, r2 * 1.7);
          col *= mix(0.5, 1.0, vig);
          col = col * vec3(1.05, 1.0, 0.95) + vec3(0.0, 0.004, 0.012) * (1.0 - vig);
          col = toSRGB(max(col, vec3(0.0)));
          col += (hash(uv * uRes + fract(uTime) * 100.0) - 0.5) * (0.045 + uHorror * 0.05);
          gl_FragColor = vec4(col, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
    postOK = true;
  } catch (e) { postOK = false; }
}
function renderFrame(time) {
  if (!postOK) { renderer.render(scene, camera); return; }
  renderer.setRenderTarget(postRT);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  postMat.uniforms.uTime.value = time / 1000;
  postMat.uniforms.uHorror.value = horrorAmt;
  postMat.uniforms.uCA.value = caAmt;
  renderer.render(postScene, postCam);
}
function sizePost() {
  if (!postOK) return;
  const pr = renderer.getPixelRatio();
  postRT.setSize(Math.floor(innerWidth * pr), Math.floor(innerHeight * pr));
  postMat.uniforms.uRes.value.set(postRT.width, postRT.height);
}

try { S.saveInfo = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (ignored) {}

// helpers
function toast(msg, ms = 2600) {
  const c = $('toastCtn'); if (!c) return;
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg;
  c.appendChild(d);
  setTimeout(() => { d.style.opacity = '0'; d.style.transition = 'opacity .5s'; setTimeout(() => d.remove(), 550); }, ms);
}
function subtitle(txt, ms = 3200) {
  const el = $('subtitleEl'); if (!el) return;
  el.textContent = txt; el.style.opacity = '1';
  clearTimeout(subtitle._t);
  subtitle._t = setTimeout(() => { el.style.opacity = '0'; }, ms);
}
function objective(txt) { const el = $('objectiveEl'); if (el) el.textContent = txt; }
function fmtClock() {
  let m = S.gameMin % (24 * 60);
  let h = Math.floor(m / 60), mm = Math.floor(m % 60);
  const ap = h >= 12 ? 'AM' : 'PM'; // note: 21->9PM ... 0-6 -> AM
  let h12 = h % 12; if (h12 === 0) h12 = 12;
  // fix: 0-5 should be AM, 21-23 PM
  const isAM = (h < 6 || h >= 12 && false) || (m < 360);
  const label = h < 12 ? 'AM' : 'PM';
  return `${h12}:${String(mm).padStart(2, '0')} ${label}`;
}
function actName() {
  if (S.gameMin < 24 * 60) return 'ACT 1 — Entering the Mansion';
  if (S.gameMin < 28 * 60) return S.gameMin < 27 * 60 ? 'ACT 2 — Secrets and the Hunt' : 'ACT 2 — Secrets and the Hunt (deep)';
  return 'ACT 3 — The Peepal Tree';
}

// boot
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
else boot();
async function boot() {
  loadP(20, 'rain and fog…');
  const ctn = $('sceneCtn');
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  ctn.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(71, innerWidth / innerHeight, 0.05, 220);
  camera.rotation.order = 'YXZ';

  W = buildWorld(scene);
  audio = new HorrorAudio();
  initPost();

  // cold blue-grey moonlight with dramatic shadows
  W.moonLight.castShadow = true;
  W.moonLight.intensity = 0.9;
  W.moonLight.shadow.mapSize.set(1024, 1024);
  W.moonLight.shadow.camera.left = -30; W.moonLight.shadow.camera.right = 30;
  W.moonLight.shadow.camera.top = 30; W.moonLight.shadow.camera.bottom = -30;
  W.moonLight.shadow.camera.near = 1; W.moonLight.shadow.camera.far = 90;
  W.moonLight.shadow.bias = -0.004;
  W.moonLight.shadow.camera.updateProjectionMatrix();

  // lantern light attached to camera
  lanternLight = new THREE.PointLight(0xffa63e, 0, 22, 1.7);
  scene.add(lanternLight);
  // warm hand-held glow sprite (volumetric feel, sways with the hand)
  lanternGlowSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: 0xff9d3c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  lanternGlowSpr.scale.set(0.2, 0.2, 1);
  scene.add(lanternGlowSpr);
  // faint eye ambient so pitch black isn't pure black + cool sky fill for shadowed areas
  const eyeAmb = new THREE.AmbientLight(0x1a2030, 0.5);
  scene.add(eyeAmb);
  const hemi = new THREE.HemisphereLight(0x3a4a66, 0x2a1c10, 0.5);
  scene.add(hemi);

  buildEnemy();
  buildInteractables();
  bindInputs();
  loadP(70, 'the Brahmarakshas is waking…');

  // show title
  $('loading').style.display = 'none';
  $('titleScreen').hidden = false;
  if (S.saveInfo && S.saveInfo.coins > 0) $('continueBtn').hidden = false;

  $('startBtn').onclick = () => startGame(false);
  $('continueBtn').onclick = () => startGame(true);
  $('againBtn').onclick = () => location.reload();
  initSettingsUI();
  applyQuality(S.quality, true);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    sizePost();
  });

  loadP(100, 'ready');
  requestAnimationFrame(loop);
  // idle render behind title (haveli establishing shot)
  camera.position.set(0, 3.2, 22);
  camera.rotation.set(-0.1, Math.PI, 0);
}

function startGame(fromSave) {
  audio.init();
  audio.setMasterVolume(S.vol);
  S.started = true; S.paused = false;
  $('pauseMenu').hidden = true;
  $('titleScreen').hidden = true;
  $('hud').hidden = false;
  if (/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)) $('touchUI').hidden = false;
  document.body.classList.add('cine');
  setTimeout(() => document.body.classList.remove('cine'), 2600);
  // VHS-style intro card: fade in, hold, fade out
  try {
    const ic = $('introCard');
    ic.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => ic.classList.add('show')));
    setTimeout(() => ic.classList.remove('show'), 3100);
    setTimeout(() => { ic.hidden = true; }, 4400);
  } catch (ignored) {}
  initMoths();
  subtitle("New-moon night. Driving rain. The power is dead. Grandfather's mansion.", 4200);
  setTimeout(() => subtitle('The bridge is gone. Until 6 AM — there is no leaving.', 4000), 4400);
  setTimeout(() => { if (!S.hasLantern) { toast('Pick up the Kerosene Lantern in the courtyard'); objective('Pick up the Kerosene Lantern in the courtyard'); } }, 8800);
  if (fromSave && S.saveInfo) applySave(S.saveInfo);
  // pointer lock on click
  renderer.domElement.addEventListener('click', () => {
    if (!isTouch() && document.pointerLockElement !== renderer.domElement && !S.noteOpen && !S.paused) {
      try { const p = renderer.domElement.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (ignored) {}
    }
    if (S.noteOpen) closeNote();
  });
  // start ambience timers
  setTimeout(() => { if (S.started) { audio.bell(); subtitle('…a temple bell, far away…? But the shrine in this mansion is sealed shut.', 3600); } }, 26000);
}

function applySave(sv) {
  S.coins = sv.coins || 0; S.coinFlags = sv.coinFlags || {};
  S.hasKey = !!sv.hasKey; S.hasPothi = !!sv.hasPothi; S.secretFound = !!sv.secretFound;
  S.oil = sv.oil ?? 100; S.vibhuti = sv.vibhuti ?? 2; S.gameMin = sv.gameMin ?? 21 * 60 + 40;
  S.hasLantern = true; S.readDiary = true; closeGate(true);
  for (const k in S.coinFlags) if (W.coins[k]) { W.coins[k].taken = true; W.coins[k].group.visible = false; }
  if (S.hasKey) W.props.ironKey.visible = false;
  if (S.hasPothi) W.props.pothi.visible = true;
  if (S.secretFound && W.props.secretDiary) W.props.secretDiary.visible = true;
  toast('The watch continues — ' + fmtClock());
}

// enemy
// enemy
function buildEnemy() {
  const g = new THREE.Group();
  // weathered ash-grey skin (lantern catches cheek/rib highlights) + wet dark shroud
  const skinMat = new THREE.MeshStandardMaterial({ map: W.ashTex, bumpMap: W.ashTex, bumpScale: 0.5, color: 0xcfc2a8, roughness: 0.48, metalness: 0.08 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0x8f8672, roughness: 0.5, metalness: 0.05 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 0.82, metalness: 0.12, alphaMap: W.tatterTex, alphaTest: 0.42, side: THREE.DoubleSide, bumpMap: W.tatterTex, bumpScale: 0.25 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x12100e, roughness: 1, alphaMap: W.tatterTex, alphaTest: 0.42, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x030303 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x5a4a28, roughness: 0.55, metalness: 0.4 });
  // dark rudraksha: thin choker + one long loop, near-lost in the shadows
  const rudraMat = new THREE.MeshStandardMaterial({ color: 0x20150d, roughness: 0.95 });
  // (v4 natural: no horns, no iron, no ember glow — dread comes from shadow)
  // emaciated torso: spine, ribcage, collarbones (slight hunch)
  const torsoG = new THREE.Group(); torsoG.position.set(0, 1.02, 0); torsoG.rotation.x = 0.08; g.add(torsoG);
  const ribs = [];
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.8, 6), skinMat);
  spine.position.set(0, 0.4, -0.06); torsoG.add(spine);
  for (let i = 0; i < 5; i++) {
    const rr = 0.125 + i * 0.013;
    const ribGeo = new THREE.TorusGeometry(rr, 0.011, 6, 18);
    ribGeo.rotateX(Math.PI / 2);
    const rib = new THREE.Mesh(ribGeo, skinMat);
    rib.position.set(0, 0.3 + i * 0.1, 0.0);
    rib.scale.set(1, 1, 0.82);
    rib.castShadow = true; torsoG.add(rib); ribs.push(rib);
  }
  const sternum = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.36, 3, 6), boneMat);
  sternum.position.set(0, 0.46, 0.125); torsoG.add(sternum);
  for (const s of [-1, 1]) { // collarbones jutting under the shrivelled shoulders
    const col = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.24, 3, 6), boneMat);
    col.position.set(s * 0.1, 0.74, 0.08); col.rotation.z = s * 1.25; col.rotation.y = s * 0.25;
    torsoG.add(col);
  }
  // frayed ash-stained sacred thread (janeu) hugging the chest + vibhuti smear
  // plain sacred thread — ash-grey, no glow (the fire went out of it long ago)
  const janeu = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.62, 5),
    new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.95 }));
  janeu.position.set(0.03, 0.45, 0.135); janeu.rotation.z = 0.5; janeu.rotation.x = 0.12;
  torsoG.add(janeu);
  // rudraksha malas: choker + long loop over the ember thread
  const choker = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.008, 6, 20), rudraMat);
  choker.position.set(0, 0.72, 0.05); choker.rotation.x = 1.25; torsoG.add(choker);
  const longMala = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.008, 6, 24), rudraMat);
  longMala.position.set(0, 0.48, 0.07); longMala.rotation.x = 0.12; longMala.scale.set(1, 1.3, 1); torsoG.add(longMala);
  // pelvis + waist wrap under the shroud
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.24, 8), skinMat);
  pelvis.position.set(0, 0.92, 0); g.add(pelvis);
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 8, 1, true), clothMat);
  waist.position.set(0, 1.0, 0); g.add(waist);
  // draped shoulder cape swallowing the joints (janeu + lower ribs stay visible below)
  const capePts = [new THREE.Vector2(0.09, 0.02), new THREE.Vector2(0.15, -0.08), new THREE.Vector2(0.21, -0.18), new THREE.Vector2(0.26, -0.27)];
  const cape = new THREE.Mesh(new THREE.LatheGeometry(capePts, 10), clothMat);
  cape.position.set(0, 1.84, 0); g.add(cape);

  // grounded legs: hips, knees and ankles as real pivots, bare feet flat on y=0
  const hips = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.095, 0.98, 0); g.add(hip);
    hip.add(new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), skinMat));
    const thighPts = [new THREE.Vector2(0.058, 0), new THREE.Vector2(0.05, -0.2), new THREE.Vector2(0.04, -0.38)];
    const thigh = new THREE.Mesh(new THREE.LatheGeometry(thighPts, 8), skinMat);
    thigh.position.y = -0.02; thigh.castShadow = true; hip.add(thigh);
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.3, 8, 1, true), clothMat);
    wrap.position.y = -0.1; hip.add(wrap); // thigh wrap hides the hip joint
    const knee = new THREE.Group(); knee.position.set(0, -0.44, 0); hip.add(knee);
    knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), skinMat));
    const shinPts = [new THREE.Vector2(0.036, 0), new THREE.Vector2(0.03, -0.2), new THREE.Vector2(0.023, -0.38)];
    const shin = new THREE.Mesh(new THREE.LatheGeometry(shinPts, 8), skinMat);
    shin.position.y = -0.02; shin.castShadow = true; knee.add(shin);
    const ankle = new THREE.Group(); ankle.position.set(0, -0.47, 0); knee.add(ankle);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skinMat);
    foot.scale.set(1, 0.42, 2.1); foot.position.set(0, -0.045, 0.06); ankle.add(foot);
    for (let t = -1; t <= 1; t++) { // toes reaching forward, resting flat
      const toe = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.05, 3, 6), skinMat);
      toe.position.set(t * 0.028, -0.055, 0.16); toe.rotation.x = Math.PI / 2 - 0.12; ankle.add(toe);
    }
    hips.push({ hip, knee, ankle });
  }
  // dark ragged dhoti + waist cord draped over the hips (joint shadow, not costume)
  const dhotiMat = new THREE.MeshStandardMaterial({ color: 0x33291f, roughness: 0.95, alphaMap: W.tatterTex, alphaTest: 0.42, side: THREE.DoubleSide });
  const dhotiPts = [new THREE.Vector2(0.17, 0), new THREE.Vector2(0.2, -0.12), new THREE.Vector2(0.26, -0.3), new THREE.Vector2(0.3, -0.45), new THREE.Vector2(0.26, -0.52)];
  const dhoti = new THREE.Mesh(new THREE.LatheGeometry(dhotiPts, 10), dhotiMat);
  dhoti.position.set(0, 1.02, 0); dhoti.castShadow = true; g.add(dhoti);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 14),
    new THREE.MeshStandardMaterial({ color: 0x3a1410, roughness: 0.85 }));
  belt.position.set(0, 0.98, 0); belt.rotation.x = Math.PI / 2; g.add(belt);

  // arms hunched forward out of the shoulder drape, joints balled, fingers bony capsules
  function buildArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.2, 0.66, 0.06); shoulder.rotation.y = side * 0.25;
    shoulder.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), skinMat)); // deltoid ball
    const upperPts = [new THREE.Vector2(0.056, 0), new THREE.Vector2(0.052, -0.12), new THREE.Vector2(0.042, -0.28), new THREE.Vector2(0.032, -0.42)];
    const upper = new THREE.Mesh(new THREE.LatheGeometry(upperPts, 8), skinMat);
    upper.position.y = -0.03; upper.castShadow = true; shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.set(0, -0.46, 0); shoulder.add(elbow);
    elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), skinMat));
    const forePts = [new THREE.Vector2(0.028, 0), new THREE.Vector2(0.027, -0.12), new THREE.Vector2(0.022, -0.3), new THREE.Vector2(0.016, -0.44)];
    const fore = new THREE.Mesh(new THREE.LatheGeometry(forePts, 8), skinMat);
    fore.position.y = -0.02; fore.castShadow = true; elbow.add(fore);
    const hand = new THREE.Group(); hand.position.set(0, -0.48, 0); elbow.add(hand);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.035, 7, 6), skinMat);
    palm.scale.set(0.9, 1.2, 0.55); palm.position.y = -0.04; hand.add(palm);
    for (let f = 0; f < 4; f++) { // long fingers curling inward, thumb aside
      const fing = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.07, 3, 6), skinMat);
      fing.position.set((f - 1.5) * 0.02, -0.12, 0.015);
      fing.rotation.x = Math.PI - 0.45; fing.rotation.z = (f - 1.5) * 0.1;
      hand.add(fing);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.04, 3, 6), skinMat);
    thumb.position.set(-side * 0.035, -0.05, 0.02); thumb.rotation.z = side * 0.9; hand.add(thumb);
    torsoG.add(shoulder);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 6, 16), brassMat);
    band.position.y = -0.12; band.rotation.x = Math.PI / 2; shoulder.add(band);
    const wrist = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 14), rudraMat);
    wrist.position.set(0, -0.44, 0); wrist.rotation.x = Math.PI / 2; elbow.add(wrist);
    return { shoulder, elbow };
  }
  const armL = buildArm(-1), armR = buildArm(1);
  // (v4 natural: no trishul — nothing bright or geometric in its hands)
  // shortened neck craning forward + gaunt elongated skull, bone-pale
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.16, 6), skinMat);
  neck.position.set(0, 1.82, 0.05); neck.rotation.x = 0.3; g.add(neck);
  const neckWrap = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 6, 12), clothMat);
  neckWrap.position.set(0, 1.76, 0.03); neckWrap.rotation.x = Math.PI / 2 - 0.2; g.add(neckWrap);
  const headG = new THREE.Group(); headG.position.set(0, 1.98, 0.07); g.add(headG);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), boneMat);
  skull.position.y = 0.12; skull.scale.set(0.82, 1.18, 0.92); skull.castShadow = true; headG.add(skull);
  const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.14, 3, 6), boneMat);
  brow.position.set(0, 0.17, 0.095); brow.rotation.z = Math.PI / 2; headG.add(brow);
  // (v4: cheek hollows are carved by socket shadow alone — no added balls)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), boneMat);
  nose.position.set(0, 0.06, 0.128); nose.scale.set(1, 1.3, 0.8); headG.add(nose);
  // deeply recessed sockets; only pinprick pupils that catch the lantern at angles
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x30100c, emissive: 0xff2a18, emissiveIntensity: 0.6, roughness: 0.4 });
  const eL = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), eyeMat);
  eL.position.set(-0.05, 0.1, 0.118); headG.add(eL);
  const eR = eL.clone(); eR.position.x = 0.05; headG.add(eR);
  for (const s of [-1, 1]) {
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), darkMat);
    sock.position.set(s * 0.05, 0.1, 0.1); headG.add(sock);
  }
  // faint red breath in the dark (barely there unless it turns on you)
  const eyeGlowMat = new THREE.SpriteMaterial({ map: W.glowTex, color: 0xff3020, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false });
  const egL = new THREE.Sprite(eyeGlowMat.clone()); egL.scale.set(0.04, 0.04, 1); egL.position.set(-0.05, 0.1, 0.13); headG.add(egL);
  const egR = new THREE.Sprite(eyeGlowMat.clone()); egR.scale.set(0.04, 0.04, 1); egR.position.set(0.05, 0.1, 0.13); headG.add(egR);
  // distorted jaw hanging slightly ajar + dark mouth + broken teeth
  const jawG = new THREE.Group(); jawG.position.set(0, 0.0, 0.02); jawG.rotation.x = 0.25; headG.add(jawG);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), boneMat);
  chin.position.set(0, -0.055, 0.045); chin.scale.set(0.9, 0.8, 0.9); jawG.add(chin);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.04), darkMat);
  mouth.position.set(0, -0.005, 0.105); headG.add(mouth);
  for (let t = 0; t < 4; t++) { // small worn teeth, upper + lower
    const upper = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.022, 5), boneMat);
    upper.position.set((t - 1.5) * 0.018, -0.005, 0.115); upper.rotation.x = Math.PI; headG.add(upper);
  }
  for (let t = 0; t < 3; t++) {
    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.018, 5), boneMat);
    lower.position.set((t - 1) * 0.018, -0.045, 0.1); jawG.add(lower);
  }
  // dried-blood tilak, almost lost under the ash
  const tilak = new THREE.Mesh(new THREE.PlaneGeometry(0.028, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x4a1410 }));
  tilak.position.set(0, 0.2, 0.118); tilak.rotation.x = -0.1; headG.add(tilak);
  const ashStreak = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x8a806e, transparent: true, opacity: 0.3 }));
  ashStreak.position.set(0.032, 0.19, 0.127); ashStreak.rotation.x = -0.1; headG.add(ashStreak);
  // deep cowl shell behind the skull — the face sits inside its shadow
  const hoodGeo = new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const hood = new THREE.Mesh(hoodGeo, clothMat);
  hood.position.set(0, 0.14, -0.07); hood.scale.set(1.05, 1.4, 1.25); headG.add(hood);
  // heavy wet hair falling over neck, shoulders and back (wired into mane sway below)
  headG.userData.falls = [];
  for (const [hx, hz, hw, hl] of [[-0.12, 0.1, 0.16, 0.75], [0.12, 0.1, 0.16, 0.7], [0, -0.14, 0.3, 0.95]]) {
    const fallGeo = new THREE.PlaneGeometry(hw, hl);
    fallGeo.translate(0, -hl / 2, 0);
    const fall = new THREE.Mesh(fallGeo, hairMat);
    fall.position.set(hx, 0.2, hz);
    headG.add(fall);
    headG.userData.falls.push({ m: fall, bx: 0.05, bz: (Math.random() - 0.5) * 0.1, ph: Math.random() * 10, sp: 0.8 + Math.random() * 0.6, amp: 0.08 });
  }

  // long matted hair strands draping over the shoulders
  const mane = [];
  const strandTops = [
    [-0.1, 0.24, -0.06, 0.6], [0.1, 0.24, -0.06, 0.65], [0, 0.26, -0.1, 0.7],
    [-0.13, 0.22, -0.02, 0.55], [0.13, 0.22, -0.02, 0.5],
    [-0.14, 0.2, 0.06, 0.85], [0.14, 0.2, 0.06, 0.8], [0, 0.25, -0.13, 0.72],
  ];
  for (const [sx, sy, sz, sh] of strandTops) {
    const geo = new THREE.PlaneGeometry(0.055 + Math.random() * 0.03, sh);
    geo.translate(0, -sh / 2, 0);
    const strand = new THREE.Mesh(geo, hairMat);
    strand.position.set(sx, sy, sz);
    strand.rotation.y = Math.atan2(sx, -sz + 0.01);
    headG.add(strand);
    mane.push({ m: strand, bx: 0.06, bz: (Math.random() - 0.5) * 0.15, ph: Math.random() * 10, sp: 0.9 + Math.random() * 0.7, amp: 0.1 });
  }
  for (const f of headG.userData.falls) mane.push(f);
  // layered tattered shroud strips (waist ring + shoulder falls)
  const shroud = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const w = 0.16 + Math.random() * 0.08, h = 0.75 + Math.random() * 0.35;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(0, -h / 2, 0);
    const strip = new THREE.Mesh(geo, clothMat);
    strip.position.set(Math.cos(a) * 0.17, 1.12, Math.sin(a) * 0.17);
    strip.rotation.y = Math.PI / 2 - a;
    g.add(strip);
    shroud.push({ m: strip, bx: 0.1, bz: (Math.random() - 0.5) * 0.1, ph: Math.random() * 10, sp: 0.8 + Math.random() * 0.8, amp: 0.12 });
  }
  for (const [sx, sz, h] of [[-0.2, 0.1, 0.8], [0.2, 0.1, 0.75], [0, -0.14, 0.9]]) {
    const geo = new THREE.PlaneGeometry(0.2, h);
    geo.translate(0, -h / 2, 0);
    const strip = new THREE.Mesh(geo, clothMat);
    strip.position.set(sx, 1.72, sz);
    g.add(strip);
    shroud.push({ m: strip, bx: 0.06, bz: (Math.random() - 0.5) * 0.1, ph: Math.random() * 10, sp: 0.8 + Math.random() * 0.8, amp: 0.1 });
  }
  enemyLight = new THREE.PointLight(0x7a1508, 0, 12, 1.8);
  enemyLight.position.y = 2.2; g.add(enemyLight);
  // faint red rim shell behind the silhouette
  const rim = new THREE.Sprite(new THREE.SpriteMaterial({ map: W.glowTex, color: 0x3a0a06, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  rim.scale.set(1.6, 2.9, 1); rim.position.set(0, 1.35, -0.25); g.add(rim);
  // dark mist coiling around the hovering lower body
  const SMK = 48;
  const smkGeo = new THREE.BufferGeometry();
  const smkPos = new Float32Array(SMK * 3), smkSeed = new Float32Array(SMK);
  for (let i = 0; i < SMK; i++) {
    smkPos[i * 3] = (Math.random() - .5) * 2.2;
    smkPos[i * 3 + 1] = Math.random() * 1.7;
    smkPos[i * 3 + 2] = (Math.random() - .5) * 1.8;
    smkSeed[i] = Math.random() * 10;
  }
  smkGeo.setAttribute('position', new THREE.BufferAttribute(smkPos, 3));
  const smkMat = new THREE.PointsMaterial({ map: W.smokeTex, color: 0x140c0c, size: 1.0, transparent: true, opacity: 0, depthWrite: false });
  const smoke = new THREE.Points(smkGeo, smkMat);
  smoke.visible = false; smoke.frustumCulled = false; g.add(smoke);
  g.visible = false;
  scene.add(g);
  enemy = {
    mesh: g, eyeL: eL, eyeR: eR, armL: armL.shoulder, armR: armR.shoulder, eyeGlowL: egL, eyeGlowR: egR, rim, smoke, smokeGeo: smkGeo, smokeSeed: smkSeed,
    headG, jaw: jawG, elbowL: armL.elbow, elbowR: armR.elbow, torsoG, ribs, shroud, mane, hips,
    tiltT: 2, tiltTarget: new THREE.Vector3(), tiltSnap: 3, reachAmt: 0,
    state: 'dormant', pos: new THREE.Vector3(0, 0, -26),
    target: new THREE.Vector3(), speed: 3.1,
    visibleT: 0, stareT: 0, chaseT: 0, cooldown: 20, bob: 0,
    enraged: false, modelHolder: null, modelLoaded: false, trishul: null,
    bones: null, skinMesh: null, walkPh: 0, walkAmp: 0, atkT: -1, atkCd: 0, atkHit: false, stareAmt: 0,
  };
  loadDemonModel(g);
}

// Pixal3D demon GLB (src/models/demon.glb — optimized: 155k tris, vertex-color bake
// from the confetti atlas, ground at y=0, height 0.9287). Procedural body above is
// the instant fallback; when the GLB arrives it swaps in and the procedural parts
// hide (their refs stay valid so all updateEnemy animation code keeps running).
function loadDemonModel(g) {
  try {
    new GLTFLoader().load('src/models/demon.glb', gltf => {
      try { attachDemonModel(g, gltf.scene); } catch (ignored) {}
    }, undefined, () => {});
  } catch (ignored) {}
}
function buildTrishul() {
  const iron = new THREE.MeshStandardMaterial({ color: 0x5d4c39, roughness: 0.5, metalness: 0.9 });
  const t = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.023, 1.95, 8), iron);
  shaft.position.y = 0.22; shaft.castShadow = true; t.add(shaft);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.07, 8), iron);
  collar.position.y = 1.08; t.add(collar);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.034, 0.034), iron);
  bar.position.y = 1.2; t.add(bar);
  const center = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.48, 8), iron);
  center.position.y = 1.42; center.castShadow = true; t.add(center);
  for (const s of [-1, 1]) {
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.32, 8), iron);
    prong.position.set(s * 0.125, 1.33, 0); prong.rotation.z = -s * 0.1; prong.castShadow = true; t.add(prong);
    const link = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.13, 0.02), iron);
    link.position.set(s * 0.125, 1.24, 0); t.add(link);
  }
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), iron);
  pommel.position.y = -0.78; t.add(pommel);
  return t;
}
// Procedural humanoid rig for the one-piece GLB mesh (bind pose = GLB local space,
// front -Z, ground y=0, height 0.9287). Flat bone order = skinIndex order:
// 0 hips, 1 spine, 2 neck, 3/4 upperArm+fore (+X, anatomical right: trishul arm),
// 5/6 upperArm+fore (-X), 7/8/9 thigh+shin+ankle (+X), 10/11/12 thigh+shin+ankle (-X).
function buildDemonBones() {
  const mk = (x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); return b; };
  const hips = mk(0, 0.52, 0);
  const spine = mk(0, 0.10, -0.002); hips.add(spine);
  const neck = mk(0, 0.12, -0.003); spine.add(neck);
  const uPX = mk(0.115, 0.095, 0); spine.add(uPX);
  const fPX = mk(0.085, -0.195, -0.008); uPX.add(fPX);
  const uNX = mk(-0.115, 0.095, 0); spine.add(uNX);
  const fNX = mk(-0.085, -0.195, -0.008); uNX.add(fNX);
  const tPX = mk(0.055, -0.01, 0); hips.add(tPX);
  const sPX = mk(0.005, -0.24, -0.005); tPX.add(sPX);
  const aPX = mk(0.005, -0.215, 0.01); sPX.add(aPX);
  const tNX = mk(-0.055, -0.01, 0); hips.add(tNX);
  const sNX = mk(-0.005, -0.24, -0.005); tNX.add(sNX);
  const aNX = mk(-0.005, -0.215, 0.01); sNX.add(aNX);
  const flat = [hips, spine, neck, uPX, fPX, uNX, fNX, tPX, sPX, aPX, tNX, sNX, aNX];
  const V3 = (x, y, z) => ({ x, y, z });
  // [segmentA, segmentB, sigma] per bone — soft distance-based skin weights
  const segments = [
    [V3(0, 0.40, 0), V3(0, 0.56, 0), 0.075],
    [V3(0, 0.56, 0), V3(0, 0.72, -0.004), 0.062],
    [V3(0, 0.72, -0.004), V3(0, 0.87, -0.015), 0.058],
    [V3(0.115, 0.715, -0.002), V3(0.20, 0.52, -0.01), 0.048],
    [V3(0.20, 0.52, -0.01), V3(0.215, 0.355, -0.06), 0.042],
    [V3(-0.115, 0.715, -0.002), V3(-0.20, 0.52, -0.01), 0.048],
    [V3(-0.20, 0.52, -0.01), V3(-0.215, 0.355, -0.06), 0.042],
    [V3(0.055, 0.51, 0), V3(0.06, 0.27, -0.005), 0.052],
    [V3(0.06, 0.27, -0.005), V3(0.065, 0.055, 0.005), 0.044],
    [V3(0.065, 0.055, 0.005), V3(0.065, 0.025, -0.075), 0.032],
    [V3(-0.055, 0.51, 0), V3(-0.06, 0.27, -0.005), 0.052],
    [V3(-0.06, 0.27, -0.005), V3(-0.065, 0.055, 0.005), 0.044],
    [V3(-0.065, 0.055, 0.005), V3(-0.065, 0.025, -0.075), 0.032],
  ];
  return { flat, root: hips, segments, byName: { hips, spine, neck, upperArmPX: uPX, forePX: fPX, upperArmNX: uNX, foreNX: fNX, thighPX: tPX, shinPX: sPX, anklePX: aPX, thighNX: tNX, shinNX: sNX, ankleNX: aNX } };
}
function addSkinWeights(geo, segments) {
  const pos = geo.attributes.position;
  const n = pos.count;
  const idx = new Uint16Array(n * 4), wts = new Float32Array(n * 4);
  const cand = [];
  for (let i = 0; i < n; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    cand.length = 0;
    for (let b = 0; b < segments.length; b++) {
      const a = segments[b][0], c = segments[b][1], sig = segments[b][2];
      const abx = c.x - a.x, aby = c.y - a.y, abz = c.z - a.z;
      const apx = px - a.x, apy = py - a.y, apz = pz - a.z;
      const len2 = abx * abx + aby * aby + abz * abz;
      let t = len2 > 0 ? (apx * abx + apy * aby + apz * abz) / len2 : 0;
      t = t < 0 ? 0 : (t > 1 ? 1 : t);
      const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
      const d2 = dx * dx + dy * dy + dz * dz;
      cand.push([b, Math.pow(Math.exp(-d2 / (sig * sig)), 1.35)]);
    }
    cand.sort((p, q) => q[1] - p[1]);
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += cand[k][1];
    if (sum <= 1e-9) { idx[i * 4] = 0; wts[i * 4] = 1; continue; }
    for (let k = 0; k < 4; k++) { idx[i * 4 + k] = cand[k][0]; wts[i * 4 + k] = cand[k][1] / sum; }
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wts, 4));
}
function attachDemonModel(g, sceneModel) {
  const holder = new THREE.Group();
  holder.name = 'demonModel';
  let srcMesh = null;
  sceneModel.traverse(o => { if (o.isMesh && !srcMesh) srcMesh = o; });
  if (!srcMesh) return;
  const geo = srcMesh.geometry.clone();
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const rig = buildDemonBones();
  addSkinWeights(geo, rig.segments);
  const mat = srcMesh.material && srcMesh.material.clone ? srcMesh.material.clone()
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  mat.vertexColors = true; mat.roughness = 0.88; mat.metalness = 0; mat.needsUpdate = true;
  const skinMesh = new THREE.SkinnedMesh(geo, mat);
  skinMesh.castShadow = true;
  skinMesh.frustumCulled = false;
  skinMesh.add(rig.root);
  skinMesh.updateMatrixWorld(true);
  skinMesh.bind(new THREE.Skeleton(rig.flat));
  const sc = 2.45 / Math.max(0.001, bb.max.y - bb.min.y);
  skinMesh.scale.setScalar(sc);
  skinMesh.position.set(-(bb.min.x + bb.max.x) / 2 * sc, -bb.min.y * sc, -(bb.min.z + bb.max.z) / 2 * sc);
  skinMesh.rotation.y = Math.PI; // GLB faces -Z; game enemies face +Z
  holder.add(skinMesh);
  // ember eye-glow rides the neck bone so it tracks head tilts
  const glowProto = new THREE.SpriteMaterial({ map: W.glowTex, color: 0xff2812, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
  const gs = 0.085 / sc;
  const glowL = new THREE.Sprite(glowProto.clone()); glowL.scale.set(gs, gs, 1); glowL.position.set(-0.021, 0.045, -0.082); rig.byName.neck.add(glowL);
  const glowR = new THREE.Sprite(glowProto.clone()); glowR.scale.set(gs, gs, 1); glowR.position.set(0.021, 0.045, -0.082); rig.byName.neck.add(glowR);
  // trishul gripped in the anatomical-right forearm: rides every swing and strike
  const trishul = buildTrishul();
  trishul.position.set(0.008, -0.145, -0.055);
  trishul.rotation.z = 0.05;
  trishul.scale.setScalar(1 / sc);
  rig.byName.forePX.add(trishul);
  g.add(holder);
  // hide the procedural body; keep light / rim / smoke / new model
  for (const ch of [...g.children]) {
    if (ch === holder || ch === enemyLight || ch === enemy.rim || ch === enemy.smoke) continue;
    ch.visible = false;
  }
  enemy.modelHolder = holder;
  enemy.modelLoaded = true;
  enemy.bones = rig.byName;
  enemy.skinMesh = skinMesh;
  enemy.trishul = trishul;
  enemy.eyeGlowL = glowL; enemy.eyeGlowR = glowR;
}


// interactables
function addInter(id, x, z, r, promptFn, action, opts = {}) {
  interactables.push({ id, x, z, r, promptFn, action, y: opts.y || 0, roof: opts.roof || false, once: opts.once || false, done: false });
}
function doorBlockerFor(id, x0, x1, z0, z1) {
  const c = { x0, x1, z0, z1, doorId: id, enabled: true };
  W.colliders.push(c); doorBlockers.push(c);
  return c;
}
function buildInteractables() {
  // interior door blockers (removed when opened)
  doorBlockers.push(Object.assign({ x0: -1, x1: 1, z0: 6.8, z1: 7.2, doorId: 'baithak', enabled: true }, {}));
  W.colliders.push(doorBlockers[doorBlockers.length - 1]);
  doorBlockers.push(Object.assign({ x0: -4.8, x1: -2.8, z0: -7.2, z1: -6.8, doorId: 'pooja', enabled: true }, {}));
  W.colliders.push(doorBlockers[doorBlockers.length - 1]);
  doorBlockers.push(Object.assign({ x0: 2.8, x1: 4.8, z0: -7.2, z1: -6.8, doorId: 'bhandar', enabled: true }, {}));
  W.colliders.push(doorBlockers[doorBlockers.length - 1]);
  doorBlockers.push(Object.assign({ x0: 6.8, x1: 7.2, z0: 1.2, z1: 3.2, doorId: 'rasoi', enabled: true }, {}));
  W.colliders.push(doorBlockers[doorBlockers.length - 1]);
  doorBlockers.push(Object.assign({ x0: -7.2, x1: -6.8, z0: 1.2, z1: 3.2, doorId: 'tahkhana', enabled: true }, {}));
  W.colliders.push(doorBlockers[doorBlockers.length - 1]);
  // hidden door blocker
  const hb = { x0: -11.3, x1: -9.7, z0: -1.2, z1: -0.6, doorId: 'hidden', enabled: true };
  W.colliders.push(hb); doorBlockers.push(hb);

  const doorPrompt = name => () => `Open Door — ${name}`;
  const doorPosOf = id => {
    const map = {
      baithak: { x: 0, y: 1.4, z: 7 }, pooja: { x: -3.8, y: 1.4, z: -7 },
      bhandar: { x: 3.8, y: 1.4, z: -7 }, rasoi: { x: 7, y: 1.4, z: 2.2 },
      tahkhana: { x: -7, y: 1.4, z: 2.2 }, hidden: { x: -10.5, y: 1.2, z: -0.9 },
      mainGate: { x: 0, y: 1.4, z: 15 }, peepalDoor: { x: 0, y: 1.4, z: -15 },
    };
    return map[id] || null;
  };
  const openDoor = id => () => {
    const d = W.doors[id]; if (!d) return;
    const opening = !(d.target > 0.5);
    d.target = d.target > 0.5 ? 0 : 1;
    audio.doorCreak(opening, doorPosOf(id), opening ? 1.1 : 0.9);
    doorBlockers.forEach(b => { if (b.doorId === id) b.enabled = d.target < 0.5; });
    if (id === 'baithak' && !S.gateClosed && S.readDiary) closeGate(false);
  };
  addInter('door_baithak', 0, 7, 2.6, doorPrompt('Sitting Room'), openDoor('baithak'));
  addInter('door_pooja', -3.8, -7, 2.6, doorPrompt('Prayer Room'), openDoor('pooja'));
  addInter('door_bhandar', 3.8, -7, 2.6, doorPrompt('Storeroom'), openDoor('bhandar'));
  addInter('door_rasoi', 7, 2.2, 2.6, doorPrompt('Kitchen'), openDoor('rasoi'));
  addInter('door_tah', -7, 2.2, 2.6, doorPrompt('Cellar'), openDoor('tahkhana'));

  addInter('lantern', -2.2, 3.2, 3.2, () => S.hasLantern ? null : 'Pick up the Lantern',
    () => {
      S.hasLantern = true; W.props.lanternPickup.visible = false;
      if (W.props.lanternGlow) W.props.lanternGlow.intensity = 0;
      audio.diya(); toast('Kerosene Lantern found — F for high/low flame, R to refill');
      subtitle("Grandfather's lantern… still warm. As if it went out only moments ago.", 3600);
      objective("Read Grandfather's diary on the wall (the 3 Rules)");
    });

  addInter('diary', 0, 6.7, 2.8, () => S.readDiary ? 'Read the Diary again' : 'Read the Diary — the 3 Rules',
    () => {
      openNote("GRANDFATHER'S DIARY — THE 3 RULES",
`My boy Raghav,

If you are reading this, I am gone — and the watch over Peepalgaon is yours now.

In 1960, my father let a greedy occultist perform a rite beneath the Peepal Tree. It was left unfinished. He died — and yet he never left. He rose as a <b>Brahmarakshas</b>.

Every new-moon night I held him in the cellar. Not freed — only <i>caged</i>.

THE 3 RULES — never forget them:

1. If a familiar voice calls your name from behind, <b>do not turn around</b>.
2. <b>Never let the lantern die.</b> In the dark, it stops whispering and starts hunting.
3. <b>Keep the courtyard lamp lit — it is the only boundary it cannot cross.</b> If the lamp dies, know that it is already inside.

Find the 4 Copper Coins (Kitchen, Prayer Room, Cellar, Roof) and the true <b>Book of Mantras</b>. The urn beneath the Peepal Tree must be shattered.

— Grandfather`);
      if (!S.readDiary) {
        S.readDiary = true;
        setTimeout(() => closeGate(false), 1200);
      }
    });

  addInter('radio', -4.4, 8.2, 2.2, () => 'Old radio — play it',
    () => {
      stopRadioGhost();
      if (!S.radioHeard) {
        S.radioHeard = true;
        audio.radioBhajan(true, { x: -4.4, y: 1.4, z: 8.2 }); W.radioLight.intensity = 1.5;
        subtitle('RADIO: …a 1960s hymn… “Om jai…” — so impossibly old…', 4200);
        setTimeout(() => {
          audio.radioBhajan(false);
          subtitle('…why is it playing… backwards…?!', 3600);
          audio.sting(false);
          damageSanity(12);
        }, 8000);
        setTimeout(() => { W.radioLight.intensity = 0; }, 17000);
        objective('Did the radio just speak? Pots are clattering in the Kitchen…');
      } else { audio.radioBhajan(false, { x: -4.4, y: 1.4, z: 8.2 }); audio.sting(false); damageSanity(6); subtitle('The radio switched itself on…', 2500); }
    });

  // coins
  const coinNote = {
    rasoi: 'The Kitchen coin! The stove is still warm… who lit it?',
    pooja: 'The Prayer Room coin! The bell is ringing on its own…',
    tahkhana: 'The Cellar coin! The chains are swaying…',
    chhat: 'The Roof coin! Someone was standing in the courtyard below… and now is gone.'
  };
  for (const id of ['rasoi', 'pooja', 'tahkhana', 'chhat']) {
    const p = { rasoi: [12, 4.2], pooja: [-3.8, -13], tahkhana: [-10.5, 4.5], chhat: [4.5, -13] }[id];
    addInter('coin_' + id, p[0], p[1], 2.2, () => S.coinFlags[id] ? null : 'Pick up the Copper Coin',
      () => {
        S.coinFlags[id] = true; S.coins++;
        const c = W.coins[id]; c.taken = true; c.group.visible = false;
        audio.coin(); toast(`Copper Coin ${S.coins}/4 — ${({rasoi:'KITCHEN',pooja:'PRAYER ROOM',tahkhana:'CELLAR',chhat:'ROOF'})[id]}`);
        subtitle(coinNote[id], 3800);
        enemyCooldownShave(); scareAfterCoin(id);
        if (S.coins >= 4 && !S.hasPothi) objective("All 4 coins found! Now find the Book of Mantras (Cellar — you'll need the Iron Key)");
        else if (S.coins >= 4 && S.hasPothi) objective('Everything is ready! At 4 AM the Peepal door opens — go shatter the Urn');
        else objective(`Coins: ${S.coins}/4 — keep searching`);
      }, { roof: id === 'chhat' });
  }

  // oil cans
  W.oilSpots.forEach(([x, z], i) => {
      addInter('oil' + i, x, z, 1.8, () => 'Pick up the kerosene can',
      () => {
        S.oilCans++; hideNearestMesh(W.oilMeshes, x, z);
        audio.coin(); toast(`Kerosene can found (${S.oilCans}) — press R to refill the lantern`);
      });
  });
  // vibhuti
  W.vibhutiSpots.forEach(([x, z], i) => {
      addInter('vib' + i, x, z, 1.8, () => 'Take the Sacred Ash',
      () => {
        S.vibhuti++; hideNearestMesh(W.vibhutiMeshes, x, z);
        toast(`Sacred Ash found (×${S.vibhuti}) — press G to draw a warding line`);
      });
  });

  addInter('trunk', -3, -13, 2.4, () => S.hasKey ? null : 'Open the Trunk (Roof)',
    () => {
      S.hasKey = true; W.props.ironKey.visible = false;
      audio.door(); toast("Iron Key found! It should open the Cellar's hidden door");
      subtitle("Inside the trunk: Grandfather's old iron lock and key… and a scrap of paper: “never open it”.", 4200);
      objective("Use the Iron Key on the Cellar's hidden door");
    }, { roof: true });

  addInter('hidden', -10.5, -0.9, 2.2, () => {
    if (!S.hasKey) return "Hidden door — needs the Iron Key";
    if (W.doors.hidden.target > 0.5) return null;
    return 'Open the hidden door';
  }, () => {
    if (!S.hasKey) { subtitle("Sealed… something is scratching from inside. You need the Iron Key.", 3200); audio.door(); return; }
    W.doors.hidden.target = 1;
    doorBlockers.forEach(b => { if (b.doorId === 'hidden') b.enabled = false; });
    audio.doorCreak(true, { x: -10.5, y: 1.2, z: -0.9 }, 1.4); audio.sting(false);
    W.props.pothi.visible = true; W.props.secretDiary.visible = true;
    subtitle('The door swings open… something is breathing inside.', 3600);
    objective('Take the Book of Mantras from the hidden room — and that black page too');
  });

  addInter('pothi', -10.5, -1.7, 2.0, () => S.hasPothi ? null : 'Take the Book of Mantras',
    () => {
      S.hasPothi = true; W.props.pothi.visible = false;
      audio.mantra(); toast('The true Book of Mantras found!');
      subtitle('The “Peepal Urn verse”… the air turns heavy as you read.', 3800);
      if (S.coins >= 4) objective('All ready! At 4 AM the Peepal door opens');
      else objective(`Book found! Coins: ${S.coins}/4`);
    });

  addInter('secretdiary', -10.5, -2.0, 2.0, () => S.secretFound ? null : 'Read the black page',
    () => {
      S.secretFound = true;
      openNote("THE BLACK PAGE — THE OCCULTIST'S TRUTH",
`New-moon night, 1960.

The priest warned me — “never halt the rite halfway.”
But I halted it. I sealed his soul inside the urn beneath the tree
and caged it in the cellar — so the village would call me the <i>Watchman</i>, not the <i>murderer</i>.

I was the occultist all along.
The priest was my elder brother.

Every new-moon rite was never a deliverance — it was my <i>punishment</i>.

My boy, if you are reading this — shatter the urn.
And never forgive me.

— Grandfather (the Occultist)`);
      audio.sting(true); damageSanity(15);
      toast("THE TRUTH — Grandfather was the occultist!");
    });

  addInter('diya', 0, 1.25, 2.6, () => S.diyaLit ? 'Clay Lamp — Basil Courtyard (save + calm)' : 'The lamp has GONE OUT — relight it!',
    () => {
      if (!S.diyaLit) {
        if (S.oil < 10 && !S.hasLantern) { subtitle('No oil left… the dark is all you have.', 2500); return; }
        S.diyaLit = true; S.oil = Math.max(0, S.oil - 8);
        audio.diya(); toast('The lamp is lit — mind steadied + game saved');
        subtitle('As the lamp catches, the basil breathes its scent. For a few heartbeats… peace.', 3200);
      } else {
        audio.diya();
        S.sanity = Math.min(100, S.sanity + 25);
        saveGame(); toast('Basil Courtyard — progress saved, mind steadied');
      }
    });

  addInter('chulha', 12, 4.2, 2.0, () => 'Inspect the stove', () => {
    subtitle('The reek of burning… yet the stove is cold. The pots are still trembling.', 3600);
    audio.bartan({ x: 12, y: 1.2, z: 4.2 }); damageSanity(5);
  });

  addInter('kalash', 0, -24.2, 3.2, () => {
    if (S.kalashBroken) return null;
    if (S.coins < 4 || !S.hasPothi) return 'The Urn — (needs 4 coins + the Book)';
    return 'SHATTER THE URN — hold E';
  }, () => { /* hold logic in loop */ });
}

function hideNearestMesh(arr, x, z) {
  let best = null, bd = 1e9;
  for (const m of arr) {
    if (!m.visible) continue;
    const d = (m.position.x - x) ** 2 + (m.position.z - z) ** 2;
    if (d < bd) { bd = d; best = m; }
  }
  if (best) best.visible = false;
}

// diary modal
function openNote(head, html) {
  if (S.mapOpen) toggleMap(false);
  S.noteOpen = true;
  $('noteHead').textContent = head;
  $('noteBody').innerHTML = html; // aislop-ignore-line security/innerhtml -- static dev-authored diary strings only
  $('noteModal').hidden = false;
  document.exitPointerLock?.();
}
function closeNote() { S.noteOpen = false; $('noteModal').hidden = true; }
window.addEventListener('keydown', e => {
  if (S.noteOpen && (e.key === 'e' || e.key === 'E' || e.key === 'Escape' || e.key === 'Enter')) closeNote();
});
$('noteModal')?.addEventListener('click', () => closeNote());
$('mapModal')?.addEventListener('click', e => { if (e.target.id === 'mapModal') toggleMap(false); });

function closeGate(silent) {
  if (S.gateClosed) return;
  S.gateClosed = true;
  W.doors.mainGate.target = 0;
  W.gateCollider.x0 = -1.6; W.gateCollider.x1 = 1.6; W.gateCollider.z0 = 14.6; W.gateCollider.z1 = 15.4;
  if (!W.colliders.includes(W.gateCollider)) W.colliders.push(W.gateCollider);
  if (!silent) {
    audio.door(); W.flash(); audio.flashThunder(0.6);
    document.body.classList.add('cine');
    setTimeout(() => document.body.classList.remove('cine'), 2200);
    subtitle("WHAM!! The mansion's main gate… just slammed SHUT on its own!", 4200);
    toast("The gate is sealed! You're here until 6 AM.");
    objective('Search the 5 rooms of the mansion for 4 Copper Coins');
  }
}

function saveGame() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coins: S.coins, coinFlags: S.coinFlags, hasKey: S.hasKey, hasPothi: S.hasPothi,
      secretFound: S.secretFound, oil: S.oil, vibhuti: S.vibhuti, gameMin: S.gameMin,
    }));
  } catch (ignored) {}
}

// inputs
function isTouch() { return $('touchUI') && !$('touchUI').hidden; }
function bindInputs() {
  addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') e.preventDefault();
    // pause toggles work even when note/map open (they close first) / paused
    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
      if (S.mapOpen) { toggleMap(false); return; }
      if (S.noteOpen) { closeNote(); return; }
      if (S.started && !S.ended && !S.dead) { togglePause(); return; }
    }
    if (e.key.toLowerCase() === 'm' && !e.repeat) {
      if (S.started && !S.noteOpen && !S.ended && !S.paused) toggleMap();
      return;
    }
    if (!S.started || S.noteOpen || S.mapOpen || S.ended || S.paused) return;
    if (e.key.toLowerCase() === 'f') toggleLantern();
    if (e.key.toLowerCase() === 'r') pourOil();
    if (e.key.toLowerCase() === 'g') placeVibhuti();
    if (e.key.toLowerCase() === 'h') showHelp();
    if (e.key.toLowerCase() === 'e') tryInteractHold(true);
  });
  addEventListener('keyup', e => {
    keys[e.key.toLowerCase()] = false;
    if (e.key.toLowerCase() === 'e') tryInteractHold(false);
  });
  // Esc exits pointer-lock automatically: treat lock-loss as pause (desktop)
  document.addEventListener('pointerlockchange', () => {
    if (S.mapOpen && document.pointerLockElement !== renderer.domElement) { toggleMap(false); return; }
    if (S.started && !S.ended && !S.dead && !S.noteOpen && !S.paused &&
      !isTouch() && document.pointerLockElement !== renderer.domElement) {
      // only auto-pause if the game was actually in play (not title)
      if ($('hud') && !$('hud').hidden) togglePause(true);
    }
  });
  // mouse look (pointer lock)
  addEventListener('mousemove', e => {
    if (document.pointerLockElement === renderer.domElement && S.started && !S.noteOpen && !S.paused) {
      const dx = e.movementX * 0.0023 * S.sens, dy = e.movementY * 0.0023 * S.sens;
      player.yaw -= dx;
      player.pitch -= dy;
      player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
      // inertia impulse for lantern sway (decays in loop)
      lookImp.x = Math.max(-0.5, Math.min(0.5, lookImp.x + dx * 2.2));
      lookImp.y = Math.max(-0.35, Math.min(0.35, lookImp.y + dy * 2.2));
    }
  });
  // drag look fallback
  let drag = false, lx = 0, ly = 0;
  renderer.domElement.addEventListener('mousedown', () => { drag = true; });
  addEventListener('mouseup', () => { drag = false; });
  addEventListener('mousemove', e => {
    if (drag && document.pointerLockElement !== renderer.domElement && S.started && !S.noteOpen && !S.paused) {
      const dx = (e.clientX - lx) * 0.004 * S.sens, dy = (e.clientY - ly) * 0.004 * S.sens;
      player.yaw -= dx;
      player.pitch -= dy;
      player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
      lookImp.x = Math.max(-0.5, Math.min(0.5, lookImp.x + dx * 1.6));
      lookImp.y = Math.max(-0.35, Math.min(0.35, lookImp.y + dy * 1.6));
    }
    lx = e.clientX; ly = e.clientY;
  });
  // touch
  const joy = $('joyBase'), knob = $('joyKnob');
  let joyId = null, lookId = null, lpx = 0, lpy = 0, jx = 0, jy = 0;
  if (joy) {
    joy.addEventListener('touchstart', e => { joyId = e.changedTouches[0].identifier; e.preventDefault(); }, { passive: false });
    addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          const r = joy.getBoundingClientRect();
          let dx = t.clientX - (r.left + r.width / 2), dy = t.clientY - (r.top + r.height / 2);
          const m = Math.hypot(dx, dy) || 1, cl = Math.min(m, 44);
          dx = dx / m * cl; dy = dy / m * cl;
          knob.style.left = (38 + dx) + 'px'; knob.style.top = (38 + dy) + 'px';
          jx = dx / 44; jy = dy / 44;
        } else if (t.identifier === lookId) {
          const tdx = (t.clientX - lpx) * 0.005 * S.sens, tdy = (t.clientY - lpy) * 0.005 * S.sens;
          player.yaw -= tdx;
          player.pitch -= tdy;
          player.pitch = Math.max(-1.35, Math.min(1.35, player.pitch));
          lookImp.x = Math.max(-0.5, Math.min(0.5, lookImp.x + tdx * 1.6));
          lookImp.y = Math.max(-0.35, Math.min(0.35, lookImp.y + tdy * 1.6));
          lpx = t.clientX; lpy = t.clientY;
        }
      }
    }, { passive: true });
    addEventListener('touchend', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) { joyId = null; jx = 0; jy = 0; knob.style.left = '38px'; knob.style.top = '38px'; }
        if (t.identifier === lookId) lookId = null;
      }
    });
    renderer.domElement.addEventListener('touchstart', e => {
      const t = e.changedTouches[0]; lookId = t.identifier; lpx = t.clientX; lpy = t.clientY;
    }, { passive: true });
    window.__joy = () => ({ x: jx, y: jy });
  }
  document.querySelectorAll('#touchBtns button').forEach(b => {
    b.addEventListener('touchstart', e => {
      e.preventDefault();
      const a = b.dataset.act;
      if (a === 'interact') tryInteractHold(true), setTimeout(() => tryInteractHold(false), 300);
      if (a === 'lantern') toggleLantern();
      if (a === 'oil') pourOil();
        if (a === 'vibhuti') placeVibhuti();
      if (a === 'map') toggleMap();
    }, { passive: false });
  });
}
function toggleLantern() {
  if (!S.hasLantern) { subtitle('Pick up the Lantern first (courtyard).', 2200); return; }
  if (S.oil <= 0) { subtitle('Out of oil! Find a can (press R to refill).', 2600); return; }
  S.lanternHigh = !S.lanternHigh;
  toast(S.lanternHigh ? 'Lantern HIGH — burns oil fast' : 'Lantern LOW — save oil, but danger creeps closer');
}
function pourOil() {
  if (!S.hasLantern) return;
  if (S.oilCans <= 0) { subtitle('No kerosene cans — search the Storeroom and the other rooms.', 2800); return; }
  if (S.oil > 92) { subtitle('The lantern is already full.', 2000); return; }
  S.oilCans--; S.oil = Math.min(100, S.oil + 60);
  audio.diya(); toast(`Oil refilled — ${Math.round(S.oil)}%`);
}
function placeVibhuti() {
  if (S.vibhuti <= 0) { subtitle('Out of Sacred Ash! Look for the white pouches.', 2600); return; }
  S.vibhuti--;
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
  const bx = player.pos.x + fx * 1.2, bz = player.pos.z + fz * 1.2;
  // visual line
  const g = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xf2ead8, transparent: true, opacity: 0.9 }));
  g.position.set(bx, player.targetY - 1.55, bz);
  g.rotation.y = player.yaw;
  scene.add(g);
  S.barriers.push({ x: bx, z: bz, mesh: g, until: performance.now() / 1000 + 22 });
  audio.diya(); toast('Ash ward drawn! 22 seconds of protection');
  subtitle('“Iron and ash — that is what it fears…” Grandfather was right.', 2800);
}
function showHelp() {
  subtitle('OBJECTIVE: ' + ($('objectiveEl')?.textContent || ''), 4000);
  toast(`Oil ${Math.round(S.oil)}% • Cans ×${S.oilCans} • Ash ×${S.vibhuti} • Coins ${S.coins}/4 • M map`);
}

// tiny moths fluttering around the lantern flame (visible only when lit)
function initMoths() {
  if (mothPts || !scene || !W?.glowTex) return;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MOTHS_N * 3);
  mothSeed = new Float32Array(MOTHS_N * 3);
  for (let i = 0; i < MOTHS_N; i++) {
    mothSeed[i * 3] = Math.random() * 10;
    mothSeed[i * 3 + 1] = 0.5 + Math.random() * 1.4;
    mothSeed[i * 3 + 2] = Math.random() * 10;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: W.glowTex, color: 0xffd9a0, size: 0.055, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
  });
  mothPts = new THREE.Points(geo, mat);
  mothPts.frustumCulled = false;
  mothPts.visible = false;
  scene.add(mothPts);
}
function updateMoths(t, anchor) {
  if (!mothPts) return;
  const lit = S.hasLantern && S.oil > 0 && S.started && !S.ended;
  mothPts.visible = lit && anchor;
  if (!lit || !anchor) return;
  const p = mothPts.geometry.attributes.position.array;
  const flick = S.lanternHigh ? 1 : 0.6;
  for (let i = 0; i < MOTHS_N; i++) {
    const s1 = mothSeed[i * 3], s2 = mothSeed[i * 3 + 1], s3 = mothSeed[i * 3 + 2];
    const r = 0.18 + (i % 3) * 0.12;
    const a = t * s2 * flick + s1 * 6.28;
    p[i * 3] = anchor.x + Math.cos(a) * r + Math.sin(t * 9 + s3) * 0.05;
    p[i * 3 + 1] = anchor.y + 0.05 + Math.sin(t * 3.1 * flick + s1) * 0.12 + Math.sin(t * 13 + s3 * 7) * 0.02;
    p[i * 3 + 2] = anchor.z + Math.sin(a) * r + Math.cos(t * 7 + s1) * 0.05;
  }
  mothPts.geometry.attributes.position.needsUpdate = true;
  mothPts.material.opacity = 0.5 + Math.sin(t * 7) * 0.2;
}

// interact press/hold (kalash needs hold)
let eHeld = false;
function tryInteractHold(down) {
  eHeld = down;
  if (down && !S.noteOpen && !S.mapOpen && !S.paused) {
    const it = nearestInteract();
    if (it && it.id !== 'kalash') { pingRing(); it.action(); }
    else if (it && it.id === 'kalash') { /* hold handled in loop */ }
  }
}
function nearestInteract() {
  let best = null, bd = 1e9;
  for (const it of interactables) {
    if (it.once && it.done) continue;
    // roof gating: chhat items only when on roof and vice versa
    if (it.roof && !player.onRoof) continue;
    if (!it.roof && player.onRoof && !['kalash'].includes(it.id)) {
      // ground items unreachable from roof (except none)
      if (Math.abs((it.y || 0)) < 1) continue;
    }
    const p = it.promptFn ? it.promptFn() : null;
    if (!p) continue;
    const d = Math.hypot(player.pos.x - it.x, player.pos.z - it.z);
    if (d < it.r && d < bd) { bd = d; best = it; }
  }
  return best;
}

// damage / sanity
function damageSanity(n) { S.sanity = Math.max(0, S.sanity - n); }
function damageHP(n, why) {
  if (S.dead || S.ended) return;
  S.hp = Math.max(0, S.hp - n);
  const df = $('damageFlash');
  if (df) { df.style.opacity = '0.9'; setTimeout(() => df.style.opacity = '0', 350); }
  audio.sting(true);
  audio.shellShock(2.5);
  if (S.hp <= 0) die(why || 'It reached you.');
}
function die(why) {
  if (S.dead) return; S.dead = true;
  // sting + shell-shock already fired in damageHP right before die()
  audio.chaseStop(); audio.heartbeatStop();
  jumpscareFace(2200);
  setTimeout(() => endGame('death', 'THE NEW WATCHMAN', why + '\n\nBy morning the bridge stood repaired. But Raghav never crossed the mansion threshold. The villagers say — every new-moon night, someone calls out \u201cRaghav\u2026 Raghav\u2026\u201d He keeps the watch now.'), 2300);
}
function jumpscareFace(ms = 1200) {
  // fullscreen terror face: black + red eyes + shake
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#000;display:flex;align-items:center;justify-content:center;flex-direction:column;';
  // aislop-ignore-next-line security/innerhtml -- static jumpscare markup, no user input
  d.innerHTML = `<div style="display:flex;gap:70px"><div style="width:24px;height:24px;border-radius:50%;background:#ff1a1a;box-shadow:0 0 34px 14px rgba(255,0,0,.85)"></div><div style="width:24px;height:24px;border-radius:50%;background:#ff1a1a;box-shadow:0 0 34px 14px rgba(255,0,0,.85)"></div></div>
    <div style="color:#ff2e2e;font-size:34px;letter-spacing:3px;font-weight:bold">YOU LOOKED BACK…</div>`;
  document.body.appendChild(d);
  document.body.style.animation = 'none';
  d.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-14px,8px)' }, { transform: 'translate(12px,-10px)' }, { transform: 'translate(0,0)' }], { duration: 400, iterations: 4 });
  setTimeout(() => d.remove(), ms);
}

// scripted scares
function enemyCooldownShave() { if (enemy) enemy.cooldown = Math.max(4, enemy.cooldown - 7); }
function scareAfterCoin(id) {
  W.flash();
  audio.flashThunder(1);
  if (id === 'rasoi' && !S.bartanDone) {
    S.bartanDone = true;
    audio.bartan({ x: 12, y: 1.2, z: 4.2 });
    W.bartanMeshes.forEach((b, i) => { setTimeout(() => { b.fall = 1; }, i * 180); });
    subtitle('CRASH!! Every pot just hurled itself to the floor!!', 3200);
    damageSanity(10);
  }
  if (id === 'pooja') {
    setTimeout(() => {
      audio.bell(0, { x: 0, y: 1.2, z: 1.25 }); audio.ghungroo(2.5, { x: 0, y: 1.2, z: 1.25 });
      subtitle('Anklet bells… from the courtyard… is someone dancing? Check the lamp!', 3800);
      damageSanity(8);
    }, 1500);
  }
  if (id === 'tahkhana') {
    setTimeout(() => {
      audio.nameCall({ x: -10.5, y: 1.2, z: 2 });
      subtitle("\u201cRaghav\u2026 my boy\u2026\u201d — Grandfather's voice, from the cellar?!", 3600);
      damageSanity(10);
    }, 1200);
  }
  if (id === 'chhat') {
    setTimeout(() => {
      // apparition on courtyard
      spawnEnemyAt(0, 3);
      enemy.state = 'stare'; enemy.visibleT = 4;
      audio.ghostStinger({ x: 0, y: 1.8, z: 3 });
      subtitle('Look down… in the courtyard… IT is standing there!!', 3600);
      damageSanity(12);
    }, 800);
  }
  // diya goes out at 2nd coin
  if (S.coins === 2 && S.diyaLit) {
    setTimeout(() => {
      S.diyaLit = false;
      subtitle('The courtyard lamp has GONE OUT!! Relight it — it is coming inside!', 4200);
      toast('LAMP OUT — run to the courtyard, press E!');
      W.flash(); audio.flashThunder(0.5);
      audio.deadSilence(1.0); audio.sting(false);
    }, 4000);
  }
}

// psychological micro-scares (non-lethal, location/sanity driven)
let silMesh = null;
function roomAt(x, z) {
  if (!W.roomRects) return 'bahar';
  for (const r of W.roomRects) {
    if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.id;
  }
  return 'bahar';
}
function groundSurface() {
  const r = roomAt(player.pos.x, player.pos.z);
  if (player.onRoof) return 'stone';
  if (r === 'aangan') return 'stone'; // wet courtyard stone
  if (r === 'peepal' || r === 'bahar') return 'mud'; // muddy ground outside
  return 'wood'; // creaky wood indoors
}
function doorWorldPos(id) {
  const m = {
    baithak: [0, 7], pooja: [-3.8, -7], bhandar: [3.8, -7],
    rasoi: [7, 2.2], tahkhana: [-7, 2.2],
  }[id];
  return m ? { x: m[0], y: 1.4, z: m[1] } : null;
}
function microDoorSlam() {
  // pick a far closed door and slam it: audio + tiny anim + subtitle, no damage
  const ids = ['baithak', 'pooja', 'bhandar', 'rasoi', 'tahkhana'];
  const far = ids.filter(id => {
    const p = doorWorldPos(id); if (!p) return false;
    const d = W.doors[id]; if (!d || d.target > 0.5) return false;
    return Math.hypot(player.pos.x - p.x, player.pos.z - p.z) > 6;
  });
  if (!far.length) return;
  const id = far[Math.floor(Math.random() * far.length)];
  const p = doorWorldPos(id);
  audio.doorSlam(p);
  const d = W.doors[id];
  d.target = 1; // flinch open…
  setTimeout(() => { d.target = 0; audio.doorSlam(p); }, 450); // …then slam shut
  subtitle('WHAM!! Somewhere far away, a door… just shut itself.', 3000);
  damageSanity(3);
  toast('…where did that sound come from?');
}
function spawnSilhouette() {
  // brief figure peeking from a nearby doorway; vanishes in lantern light
  if (silMesh) return;
  const ids = ['baithak', 'pooja', 'bhandar', 'rasoi', 'tahkhana'];
  const near = ids.map(id => ({ id, p: doorWorldPos(id) }))
    .filter(o => o.p && Math.hypot(player.pos.x - o.p.x, player.pos.z - o.p.z) < 14);
  if (!near.length) return;
  const spot = near[Math.floor(Math.random() * near.length)];
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 1.6, 8), mat);
  body.position.y = 1.1; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mat);
  head.position.y = 2.1; head.scale.y = 1.25; g.add(head);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
  const e1 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), eyeM);
  e1.position.set(-0.07, 2.12, 0.18); g.add(e1);
  const e2 = e1.clone(); e2.position.x = 0.07; g.add(e2);
  g.position.set(spot.p.x + (Math.random() - .5), 0, spot.p.z + (Math.random() - .5));
  g.lookAt(player.pos.x, 0, player.pos.z);
  scene.add(g);
  silMesh = { g, t: 2.2 };
  audio.whisperSpeak('dekh...', 1.6, { x: g.position.x, y: 1.5, z: g.position.z });
  audio.ghostStinger({ x: g.position.x, y: 1.5, z: g.position.z }, 2.2, 0.7);
  damageSanity(4);
}
function updateSilhouette(dt) {
  if (!silMesh) return;
  silMesh.t -= dt;
  const g = silMesh.g;
  // vanishes when the lantern shines on it (player looks + lantern lit + close)
  const dx = g.position.x - player.pos.x, dz = g.position.z - player.pos.z;
  const dist = Math.hypot(dx, dz);
  const toE = Math.atan2(-dx, -dz);
  let dy = Math.abs(((toE - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const lit = S.hasLantern && S.oil > 0;
  if ((lit && S.lanternHigh && dy < 0.35 && dist < 12) || silMesh.t <= 0) {
    scene.remove(g);
    silMesh = null;
    subtitle('…someone was there… the moment the lantern touched it, gone!', 2800);
    return;
  }
  // subtle sway while it watches
  g.position.y = Math.sin(performance.now() * 0.004) * 0.05;
}
function startRadioGhost() {
  if (S.radioGhost || S.radioHeard) return;
  const d = Math.hypot(player.pos.x - (-4.4), player.pos.z - 8.2);
  if (d > 9) return;
  S.radioGhost = { t: 0 };
  const pos = { x: -4.4, y: 1.4, z: 8.2 };
  audio.radioStatic(pos, 1.6);
  setTimeout(() => { audio.radioBhajan(false, pos); W.radioLight.intensity = 1.2; }, 1400);
  subtitle('RADIO: …the radio switched itself on… playing backwards…', 3600);
  damageSanity(5);
  toast('RADIO: The radio is playing on its own — go switch it off (E)');
}
function stopRadioGhost() {
  if (S.radioGhost) { S.radioGhost = null; W.radioLight.intensity = 0; }
}
function updateMicroScares(dt) {
  if (!S.started || S.ended || S.dead || S.paused || S.noteOpen) return;
  updateSilhouette(dt);
  // radio ghost flicker + expire if player walks far
  if (S.radioGhost) {
    const d = Math.hypot(player.pos.x - (-4.4), player.pos.z - 8.2);
    if (Math.random() < dt * 3) W.radioLight.intensity = 0.4 + Math.random() * 1.2;
    if (d > 12) stopRadioGhost();
  }
  S.microT -= dt;
  if (S.microT > 0) return;
  S.microT = 45 + Math.random() * 50; // every ~1 min
  if (S.gameMin < 22 * 60) return; // let the intro breathe
  const roll = Math.random();
  const lowSan = S.sanity < 70;
  if (roll < 0.38) microDoorSlam();
  else if (roll < 0.68 && (lowSan || S.gameMin > 24 * 60)) spawnSilhouette();
  else if (!S.radioHeard) startRadioGhost();
  else microDoorSlam();
}

// pause + settings
function initSettingsUI() {
  const vol = $('volRange'), sens = $('sensRange');
  if (vol) {
    vol.value = Math.round(S.vol * 100);
    $('volVal').textContent = vol.value + '%';
    vol.oninput = () => {
      S.vol = vol.value / 100;
      $('volVal').textContent = vol.value + '%';
      audio.setMasterVolume(S.vol);
      saveSettings();
    };
  }
  if (sens) {
    sens.value = S.sens.toFixed(1);
    $('sensVal').textContent = Number(S.sens).toFixed(1) + '×';
    sens.oninput = () => {
      S.sens = parseFloat(sens.value);
      $('sensVal').textContent = Number(S.sens).toFixed(1) + '×';
      saveSettings();
    };
  }
  document.querySelectorAll('#qRow button').forEach(b => {
    b.onclick = () => { applyQuality(b.dataset.q); saveSettings(); };
  });
  const paint = () => {
    document.querySelectorAll('#qRow button').forEach(b => {
      b.classList.toggle('on', b.dataset.q === S.quality);
    });
  };
  window.__paintQ = paint; paint();
  $('resumeBtn').onclick = () => togglePause(false);
  $('restartBtn').onclick = () => location.reload();
  $('pauseBtn').onclick = () => togglePause(true);
  $('pauseTouchBtn').onclick = () => togglePause(true);
  $('mapBtn').onclick = () => toggleMap();
}
function applyQuality(q, silent) {
  S.quality = q;
  if (!renderer) { window.__paintQ?.(); return; }
  const cv = renderer.domElement;
  if (q === 'high') {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    if (W.moonLight) W.moonLight.castShadow = true;
    if (W.rain) { W.rain.visible = true; W.rainOff = false; }
    if (W.dust) W.dust.visible = true;
    postOK = true;
    if (cv) cv.style.imageRendering = 'auto';
  } else if (q === 'perf') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    if (W.moonLight) { W.moonLight.castShadow = true; W.moonLight.shadow.mapSize.set(512, 512); W.moonLight.shadow.map?.dispose?.(); W.moonLight.shadow.map = null; }
    if (W.rain) { W.rain.visible = true; W.rainOff = false; }
    if (W.dust) W.dust.visible = false;
    postOK = true;
    if (cv) cv.style.imageRendering = 'auto';
  } else { // 'ps1' — 1994 retro: chunky pixels, no shadows, no post
    renderer.setPixelRatio(0.55);
    renderer.shadowMap.enabled = false;
    if (W.moonLight) W.moonLight.castShadow = false;
    if (W.rain) { W.rain.visible = false; W.rainOff = true; }
    if (W.dust) W.dust.visible = false;
    postOK = false;
    if (cv) cv.style.imageRendering = 'pixelated';
  }
  renderer.setSize(innerWidth, innerHeight);
  sizePost();
  scene?.traverse?.(o => { if (o.material) o.material.needsUpdate = true; });
  window.__paintQ?.();
  if (!silent) toast(q === 'ps1' ? '1994 mode — retro PS1 look!' : q === 'perf' ? 'Performance mode' : 'High quality');
}
function togglePause(show) {
  if (!S.started || S.ended || S.dead) return;
  const menu = $('pauseMenu'); if (!menu) return;
  const to = show ?? menu.hidden;
  if (!to) { // resume
    S.paused = false;
    menu.hidden = true;
    try { audio.ctx?.resume?.(); } catch (ignored) {}
    if (!isTouch()) { try { const p = renderer.domElement.requestPointerLock?.(); if (p && p.catch) p.catch(() => {}); } catch (ignored) {} }
  } else { // pause
    if (S.mapOpen) toggleMap(false);
    if (S.noteOpen) closeNote();
    S.paused = true;
    menu.hidden = false;
    document.exitPointerLock?.();
    try { audio.ctx?.suspend?.(); } catch (ignored) {}
  }
}

// enemy brain
function spawnEnemyAt(x, z) {
  enemy.pos.set(x, 0, z);
  enemy.mesh.position.set(x, player.onRoof ? 3.35 : 0, z);
  enemy.mesh.visible = true;
}
function updateEnemy(dt) {
  if (!S.started || S.ended || S.dead) return;
  enemy.bob += dt;
  const dx = player.pos.x - enemy.pos.x, dz = player.pos.z - enemy.pos.z;
  const dist = Math.hypot(dx, dz);
  const eyeY = (player.onRoof ? 3.35 : 0);
  enemy.mesh.position.y += ((eyeY) - enemy.mesh.position.y) * Math.min(1, dt * 2);
  // face player
  // smooth human-like turning (slow creepy pivot in stare, quick whip-turn in chase)
  _turnDummy.position.copy(enemy.mesh.position);
  _turnDummy.lookAt(player.pos.x, enemy.mesh.position.y + 1.4, player.pos.z);
  const turnRate = enemy.state === 'stare' ? 1.5 : (enemy.state === 'chase' ? 4.5 : 2.6);
  enemy.mesh.quaternion.slerp(_turnDummy.quaternion, 1 - Math.exp(-dt * turnRate));
  enemy.mesh.position.y += Math.sin(enemy.bob * 3) * dt * 0.15;
  // uncanny procedural animation (visual only — AI state untouched)
  const chasing = enemy.state === 'chase';
  // slow heavy breathing: ribcage swells, shoulders rise
  const br = Math.sin(enemy.bob * 1.5);
  if (enemy.torsoG) {
    enemy.torsoG.scale.set(1 + br * 0.02, 1, 1 + br * 0.035);
  }
  if (enemy.ribs) for (let ri = 0; ri < enemy.ribs.length; ri++) {
    enemy.ribs[ri].scale.set(1 + br * 0.03, 1, 0.82 + br * 0.03);
  }
  // sporadic unnatural head-tilts: snap to a crooked angle, hold, snap again
  if (enemy.headG) {
    enemy.tiltT -= dt;
    if (enemy.tiltT <= 0) {
      enemy.tiltT = (enemy.state === 'stare' ? 1.2 : 2.5) + Math.random() * 4;
      enemy.tiltTarget.set((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.8);
      enemy.tiltSnap = 6 + Math.random() * 6;
    }
    const hk = Math.min(1, dt * (enemy.tiltSnap || 2));
    enemy.headG.rotation.x += (enemy.tiltTarget.x - enemy.headG.rotation.x) * hk;
    enemy.headG.rotation.z += (enemy.tiltTarget.z - enemy.headG.rotation.z) * hk;
    enemy.headG.rotation.z += Math.sin(enemy.bob * 13) * dt * 0.15; // faint tremor
  }
  // clawed arms hang swaying, slowly reaching forward when chasing
  enemy.reachAmt += ((chasing ? 1 : 0) - enemy.reachAmt) * Math.min(1, dt * 1.5);
  const ra = enemy.reachAmt, sway = Math.sin(enemy.bob * 1.7) * 0.08;
  // limping gait: asymmetric swing, short right step, ankle compensation keeps feet flat
  const walking = chasing && dist > 1.6;
  const wp = enemy.bob * (walking ? 6.5 : 1.5);
  const limp = walking ? 1 : 0;
  if (enemy.hips) {
    enemy.hips[0].hip.rotation.x = 0.3 * limp * Math.sin(wp);
    enemy.hips[1].hip.rotation.x = 0.19 * limp * Math.sin(wp + Math.PI * 0.85);
    enemy.hips[0].knee.rotation.x = Math.max(0, -Math.sin(wp - 0.7)) * 0.55 * limp;
    enemy.hips[1].knee.rotation.x = Math.max(0, -Math.sin(wp + Math.PI * 0.85 - 0.7)) * 0.4 * limp;
    enemy.hips[0].ankle.rotation.x = -(enemy.hips[0].hip.rotation.x + enemy.hips[0].knee.rotation.x) * 0.7;
    enemy.hips[1].ankle.rotation.x = -(enemy.hips[1].hip.rotation.x + enemy.hips[1].knee.rotation.x) * 0.7;
  }
  if (enemy.torsoG) enemy.torsoG.rotation.z = 0.05 * limp * Math.sin(wp) + 0.02 * Math.sin(enemy.bob * 0.8);
  if (enemy.headG && limp) enemy.headG.rotation.x += Math.sin(wp) * 0.02;
  enemy.armL.rotation.set(-0.9 * ra + sway - 0.22 * limp * Math.sin(wp + Math.PI), 0, 0.12 + ra * 0.15);
  enemy.armR.rotation.set(-0.9 * ra - sway - 0.22 * limp * Math.sin(wp), 0, -0.12 - ra * 0.15);
  if (enemy.elbowL) { enemy.elbowL.rotation.x = -0.25 - ra * 0.5 - limp * 0.15; enemy.elbowR.rotation.x = -0.25 - ra * 0.5 - limp * 0.15; }
  if (enemy.jaw) enemy.jaw.rotation.x = 0.3 + ra * 0.45 + Math.max(0, br) * 0.05; // jaw drops as it closes in
  // GLB model body language (one-piece mesh: lean, limp-sway, breathe whole-body)
  if (enemy.modelHolder) {
    const mh = enemy.modelHolder;
    mh.scale.set(1 + br * 0.012, 1 + br * 0.008, 1 + br * 0.012);
    mh.rotation.x = 0.04 + ra * 0.1 + (limp ? Math.sin(wp) * 0.02 : Math.sin(enemy.bob * 0.9) * 0.015) + enemy.headG.rotation.x * 0.18;
    mh.rotation.z = (limp ? Math.sin(wp) * 0.035 : Math.sin(enemy.bob * 0.8) * 0.02) + enemy.headG.rotation.z * 0.22;
    mh.position.y = limp ? Math.abs(Math.sin(wp)) * 0.045 : Math.sin(enemy.bob * 1.3) * 0.02;
    if (enemy.trishul) {
      enemy.trishul.rotation.x = Math.sin(enemy.bob * 1.7) * 0.04; // grip lag on the forearm bone
      enemy.trishul.rotation.z = 0.05 + sway * 0.5;
    }
  }
  // skeletal walk / reach / trishul-attack animation on the GLB rig
  // (local front is -Z: limb forward swing = +rotation.x, spine forward lean = -rotation.x)
  if (enemy.bones) {
    const B = enemy.bones;
    enemy.walkAmp += ((walking ? 1 : 0) - enemy.walkAmp) * Math.min(1, dt * 3.5);
    const wa = enemy.walkAmp;
    enemy.walkPh += dt * 6.8 * wa;
    const ph = enemy.walkPh;
    // attack: wind the trishul overhead, chop down, recover (re-triggers on cooldown in chase)
    enemy.atkCd -= dt;
    if (chasing && dist < 3.1 && enemy.atkT < 0 && enemy.atkCd <= 0) { enemy.atkT = 0; enemy.atkCd = 2.4; enemy.atkHit = false; }
    let atkArm = 0, atkElbow = 0, atkSpine = 0, atkLunge = 0, atkBlend = 0;
    if (enemy.atkT >= 0) {
      enemy.atkT += dt;
      const at = enemy.atkT;
      const sstep = v => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };
      if (at < 0.38) { const k = sstep(at / 0.38); atkBlend = k; atkArm = 3.35; atkElbow = 0.8; atkSpine = 0.13; }
      else if (at < 0.54) { const k = (at - 0.38) / 0.16, e = k * k; atkBlend = 1; atkArm = 3.35 - 2.55 * e; atkElbow = 0.8 - 0.7 * e; atkSpine = 0.13 - 0.45 * e; atkLunge = e; if (!enemy.atkHit) { enemy.atkHit = true; audio.sting(false); } }
      else if (at < 0.95) { const k = sstep((at - 0.54) / 0.41); atkBlend = 1 - k; atkArm = 0.8; atkElbow = 0.1; atkSpine = -0.32; atkLunge = 1 - k; }
      else enemy.atkT = -1;
    }
    // stare menace: slow half-raise of the trishul arm
    enemy.stareAmt += ((enemy.state === 'stare' ? 1 : 0) - enemy.stareAmt) * Math.min(1, dt * 2);
    // legs + ankle compensation (limping gait: anatomical-right stride shorter)
    B.thighPX.rotation.x = (0.30 * Math.sin(ph) - 0.02) * wa;
    B.thighNX.rotation.x = (0.42 * Math.sin(ph + Math.PI * 0.92) - 0.02) * wa;
    B.shinPX.rotation.x = (-0.55 * Math.max(0, -Math.sin(ph - 0.6)) - 0.03) * wa;
    B.shinNX.rotation.x = (-0.55 * Math.max(0, -Math.sin(ph + Math.PI * 0.92 - 0.6)) - 0.03) * wa;
    B.anklePX.rotation.x = -(B.thighPX.rotation.x + B.shinPX.rotation.x) * 0.72;
    B.ankleNX.rotation.x = -(B.thighNX.rotation.x + B.shinNX.rotation.x) * 0.72;
    B.hips.position.y = 0.52 + Math.abs(Math.sin(ph)) * 0.013 * wa + Math.sin(enemy.bob * 1.5) * 0.0035;
    B.hips.rotation.z = Math.sin(ph) * 0.045 * wa;
    B.hips.rotation.x = Math.sin(ph * 2) * 0.02 * wa;
    // free arm swings against the legs; trishul arm carries the staff
    B.upperArmNX.rotation.x = 0.36 * Math.sin(ph + Math.PI * 0.92 + Math.PI) * wa + ra * 0.95 + sway;
    B.upperArmNX.rotation.z = 0.1 + ra * 0.1;
    B.foreNX.rotation.x = 0.18 + ra * 0.35 + 0.14 * Math.max(0, Math.sin(ph + Math.PI * 0.92 + Math.PI)) * wa;
    let armPX = 0.30 * Math.sin(ph + Math.PI) * wa + ra * 0.4 - sway;
    let elbowPX = 0.15 + ra * 0.25;
    armPX = armPX * (1 - enemy.stareAmt) + (0.95 + Math.sin(enemy.bob * 0.7) * 0.1) * enemy.stareAmt;
    elbowPX = elbowPX * (1 - enemy.stareAmt) + 0.4 * enemy.stareAmt;
    if (atkBlend > 0) { armPX = armPX * (1 - atkBlend) + atkArm * atkBlend; elbowPX = elbowPX * (1 - atkBlend) + atkElbow * atkBlend; }
    B.upperArmPX.rotation.x = armPX;
    B.upperArmPX.rotation.z = -0.08;
    B.forePX.rotation.x = elbowPX;
    // spine / neck: hunch + breathing swell + crooked tilts (reuses procedural head tilt)
    B.spine.rotation.x = -0.06 - ra * 0.15 + Math.sin(ph * 2) * 0.025 * wa + atkSpine * atkBlend - atkLunge * 0.1;
    B.spine.rotation.z = Math.sin(ph) * 0.045 * wa + Math.sin(enemy.bob * 0.8) * 0.015;
    B.spine.scale.set(1 + br * 0.022, 1, 1 + br * 0.032);
    B.neck.rotation.z = enemy.headG.rotation.z * 0.85;
    B.neck.rotation.x = -enemy.headG.rotation.x * 0.7 + Math.sin(enemy.bob * 1.1) * 0.02;
    B.neck.rotation.y = Math.sin(enemy.bob * 0.43) * 0.06;
  }
  // shroud strips + matted hair swaying in the rain/wind
  const wt = performance.now() / 1000;
  if (enemy.shroud) for (const s of enemy.shroud) {
    s.m.rotation.x = s.bx + Math.sin(wt * s.sp + s.ph) * s.amp + ra * 0.35;
    s.m.rotation.z = s.bz + Math.cos(wt * s.sp * 0.8 + s.ph) * s.amp * 0.8;
  }
  if (enemy.mane) for (const hm of enemy.mane) {
    hm.m.rotation.x = hm.bx + Math.sin(wt * hm.sp + hm.ph) * hm.amp;
    hm.m.rotation.z = hm.bz + Math.cos(wt * hm.sp * 0.7 + hm.ph * 1.7) * hm.amp;
  }
  const eyeI = enemy.state === 'chase' ? 3 : (1.2 + Math.sin(enemy.bob * 5) * 0.4);
  const pupilS = eyeI > 2 ? 1.5 : 1;
  enemy.eyeL.scale.setScalar(pupilS); enemy.eyeR.scale.setScalar(pupilS);
  if (enemy.mesh.userData.mistSkirt) enemy.mesh.userData.mistSkirt.rotation.y += dt * 0.35;

  enemyLight.intensity = enemy.mesh.visible ? (enemy.state === 'chase' ? 2.5 : 1.1) : 0;

  // barriers block
  const blocked = S.barriers.some(b => Math.hypot(enemy.pos.x - b.x, enemy.pos.z - b.z) < 3.2);
  const dark = !S.hasLantern || S.oil <= 0 || !S.lanternHigh && S.lanternHigh === false && lanternLight.intensity < 0.6;
  const lanternWeak = !S.hasLantern || S.oil <= 0 || !S.lanternHigh;

  enemy.cooldown -= dt;
  const night = S.gameMin;
  const aggression = night < 24 * 60 ? 0.35 : night < 28 * 60 ? 0.8 : 1.4;
  if (enemy.state === 'dormant' || enemy.state === 'stalk') {
    enemy.mesh.visible = false;
    enemyLight.intensity = 0;
    if (enemy.cooldown <= 0) {
      // choose: whisper event, stare, or chase
      const roll = Math.random();
      if (S.whisper) { /* wait */ }
      else if (roll < 0.35 && night >= 24 * 60) startWhisper();
      else if (roll < 0.6) {
        // stare apparition nearby
        const a = Math.random() * Math.PI * 2;
        spawnEnemyAt(player.pos.x + Math.cos(a) * 9, player.pos.z + Math.sin(a) * 9);
        // clamp inside compound-ish
        enemy.pos.x = Math.max(-15, Math.min(15, enemy.pos.x));
        enemy.pos.z = Math.max(-31, Math.min(14, enemy.pos.z));
        enemy.mesh.position.set(enemy.pos.x, eyeY, enemy.pos.z);
        enemy.state = 'stare'; enemy.visibleT = 2.5 + Math.random() * 2;
        audio.ghostStinger({ x: enemy.pos.x, y: 1.5, z: enemy.pos.z });
        audio.ghungroo(1.6, { x: enemy.pos.x, y: 1.5, z: enemy.pos.z }); damageSanity(4);
      } else {
        // chase if conditions
        if (lanternWeak || S.sanity < 45 || aggression > 1 || dist < 7) {
          spawnEnemyAt(player.pos.x + (Math.random() - .5) * 14, player.pos.z + (Math.random() - .5) * 14);
          enemy.state = 'chase'; enemy.chaseT = 9 + aggression * 4;
          audio.deadSilence(1.0); audio.chaseStart(); audio.heartbeatStart(); audio.heartbeatSet(380, 0.8);
          subtitle('IT IS COMING — RUN! (Ash = G, Light = F)', 3000);
        } else enemy.cooldown = 12;
      }
    }
  } else if (enemy.state === 'stare') {
    enemy.visibleT -= dt;
    if (enemy.visibleT <= 0) { enemy.mesh.visible = false; enemy.state = 'stalk'; enemy.cooldown = 10 + Math.random() * 14 - aggression * 4; }
    // if player looks directly too long, it vanishes with sting
    const toE = Math.atan2(-(enemy.pos.x - player.pos.x), -(enemy.pos.z - player.pos.z));
    let dy = Math.abs(((toE - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (dy < 0.25 && dist < 12) { damageSanity(dt * 6); }
  } else if (enemy.state === 'chase') {
    enemy.mesh.visible = true;
    enemy.chaseT -= dt;
    const sp = (enemy.enraged ? 4.6 : 3.35) * (S.lanternHigh && S.oil > 0 ? 0.92 : 1.06);
    if (!blocked) {
      const nx = enemy.pos.x + (dx / (dist || 1)) * sp * dt;
      const nz = enemy.pos.z + (dz / (dist || 1)) * sp * dt;
      if (!hitsWall(nx, enemy.pos.z)) enemy.pos.x = nx;
      if (!hitsWall(enemy.pos.x, nz)) enemy.pos.z = nz;
      enemy.mesh.position.set(enemy.pos.x, eyeY, enemy.pos.z);
    } else {
      // hissing at barrier
      if (Math.random() < dt * 2) { audio.sting(false); subtitle('It is shrieking against the ash line!!', 2000); }
      enemy.chaseT -= dt * 2;
    }
    if (dist < 1.35) {
      // caught!
      damageHP(enemy.enraged ? 34 : 22, 'It caught you.');
      damageSanity(18);
      jumpscareFace(900);
      // knockback + vanish
      enemy.state = 'stalk'; enemy.cooldown = 14; enemy.mesh.visible = false;
      audio.chaseStop();
      setTimeout(() => { if (!S.dead) audio.heartbeatStop(); }, 1500);
      // fling player slightly
      player.pos.x -= (dx / (dist || 1)) * 1.2;
      player.pos.z -= (dz / (dist || 1)) * 1.2;
    }
    if (enemy.chaseT <= 0) {
      enemy.state = 'stalk'; enemy.cooldown = 12 + Math.random() * 12;
      enemy.mesh.visible = false; audio.chaseStop(); audio.heartbeatStop();
      subtitle('…silence. It is gone. (For now.)', 2800);
    }
  }
  // smoke + rim + eye-glow follow visibility
  if (enemy.smoke) {
    const vis = enemy.mesh.visible;
    const sm = enemy.smoke.material;
    sm.opacity += ((vis ? (enemy.state === 'chase' ? 0.5 : 0.32) : 0) - sm.opacity) * Math.min(1, dt * 2);
    enemy.smoke.visible = sm.opacity > 0.02;
    if (enemy.smoke.visible) {
      const sp = enemy.smokeGeo.attributes.position.array;
      for (let i = 0; i < enemy.smokeSeed.length; i++) {
        sp[i * 3 + 1] += dt * (0.35 + (i % 5) * 0.06);
        sp[i * 3] += Math.sin(enemy.bob * 2 + enemy.smokeSeed[i]) * dt * 0.25;
        if (sp[i * 3 + 1] > 2.9) sp[i * 3 + 1] = 0.1;
      }
      enemy.smokeGeo.attributes.position.needsUpdate = true;
    }
  }
  if (enemy.rim) enemy.rim.material.opacity = enemy.mesh.visible ? (enemy.state === 'chase' ? 0.75 : 0.45) : 0;
  if (enemy.eyeGlowL) {
    const eo = enemy.mesh.visible ? (0.75 + Math.sin(enemy.bob * 6) * 0.2) * 0.45 : 0;
    enemy.eyeGlowL.material.opacity = eo; enemy.eyeGlowR.material.opacity = eo;
  }
  // bartan fall anim
  for (const b of W.bartanMeshes) {
    if (b.fall > 0 && b.fall < 1.2) {
      b.fall += dt * 2;
      b.mesh.position.y = Math.max(0.35, b.home.y - b.fall * 1.8);
      b.mesh.rotation.x += dt * 7;
    }
  }
}
function hitsWall(x, z) {
  for (const c of W.colliders) {
    if (c.roofOnly && !player.onRoof) continue;
    if (c.doorId && !doorBlockers.find(b => b === c)?.enabled && c.doorId !== undefined) {
      const blk = doorBlockers.find(b => b.x0 === c.x0 && b.z0 === c.z0);
      if (blk && !blk.enabled) continue;
    }
    if (c === W.gateCollider && !S.gateClosed) continue;
    if (c === W.peepalCollider && W.doors.peepalDoor.target > 0.5) continue;
    const r = 0.42;
    if (x + r > c.x0 && x - r < c.x1 && z + r > c.z0 && z - r < c.z1) {
      // y check for roof-only
      if (c.y0 !== undefined) {
        const py = player.targetY;
        if (py < c.y0 - 0.5 || py > c.y1 + 0.5) continue;
      }
      return true;
    }
  }
  return false;
}

// whisper (piche mat dekhna)
function startWhisper() {
  if (S.whisper) return;
  S.whisper = { t: 4.6, yaw0: player.yaw, failed: false };
  $('whisperWarn').hidden = false;
  $('whisperVeil').style.opacity = '1';
  // voice comes from behind the player
  const bx = player.pos.x - Math.sin(player.yaw) * -3;
  const bz = player.pos.z - Math.cos(player.yaw) * -3;
  audio.deadSilence(1.0);
  audio.nameCall({ x: bx, y: 1.5, z: bz });
  audio.heartbeatStart(); audio.heartbeatSet(320, 0.9);
  subtitle("\u201cRaghav\u2026 my boy\u2026 look behind you\u2026\u201d — GRANDMOTHER?? NO — DO NOT LOOK BACK!", 4200);
}
function updateWhisper(dt) {
  if (!S.whisper) return;
  S.whisper.t -= dt;
  let dy = Math.abs(((player.yaw - S.whisper.yaw0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const dpitch = Math.abs(player.pitch);
  if ((dy > 0.65 || dpitch > 0.9) && !S.whisper.failed) {
    S.whisper.failed = true;
    damageHP(30, 'You looked back.');
    damageSanity(25);
    jumpscareFace(1100);
    subtitle('YOU LOOKED… into its eyes… and now it is inside you.', 3600);
  }
  if (S.whisper.t <= 0) {
    $('whisperWarn').hidden = true;
    $('whisperVeil').style.opacity = '0';
    audio.heartbeatStop();
    if (audio.chaseNodes) { /* keep chase heartbeat */ } else audio.heartbeatStop();
    if (!S.whisper.failed) {
      S.sanity = Math.min(100, S.sanity + 12);
      toast("You didn't look back. It moved on…");
      subtitle('Silence… you held your gaze. The lamp burns brighter.', 3000);
    }
    S.whisper = null;
    if (enemy) { enemy.state = 'stalk'; enemy.cooldown = 18 + Math.random() * 10; }
  }
}

// ending
function endGame(kind, title, desc) {
  if (S.ended) return; S.ended = true;
  document.exitPointerLock?.();
  audio.chaseStop();
  try { audio.heartbeatStop(); } catch (ignored) {}
  S.paused = false;
  if ($('pauseMenu')) $('pauseMenu').hidden = true;
  const sc = $('endingScreen');
  $('hud').style.display = 'none';
  sc.hidden = false;
  $('endingKicker').textContent = kind === 'death' ? 'YOU DIED' : '6 AM — ' + fmtClock();
  $('endingTitle').textContent = title;
  $('endingTitle').style.color = kind === 'good' ? '#ffe9a8' : kind === 'secret' ? '#c9b8ff' : '#ff7a6a';
  $('endingDesc').innerText = desc;
  const mins = Math.floor(S.playT / 60), secs = Math.floor(S.playT % 60);
  $('endingStats').textContent = `${mins}m ${secs}s survived • Coins ${S.coins}/4 • Book ${S.hasPothi ? 'recovered' : 'missing'} • Truth ${S.secretFound ? 'known' : 'buried'} • Health ${Math.round(S.hp)} • Mind ${Math.round(S.sanity)}`;
  try { localStorage.removeItem(SAVE_KEY); } catch (ignored) {}
  // dawn light
  scene.fog.color.set(kind === 'good' || kind === 'secret' ? 0x2a2018 : 0x0a0505);
}
// main loop
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!S.started) {
    // menu idle camera drift
    const t = now / 1000;
    camera.position.set(Math.sin(t * 0.1) * 2, 3.4, 22);
    camera.lookAt(0, 1.5, 0);
    W.update(dt, t, { x: 0, z: 10 });
    horrorAmt += ((0) - horrorAmt) * Math.min(1, dt * 2);
    renderFrame(now);
    return;
  }
  if (S.ended || S.dead) { renderFrame(now); return; }
  if (S.paused) { renderFrame(now); return; }
  S.playT += dt;

  // time
  if (!S.noteOpen) S.gameMin += dt * S.speed;
  if (S.gameMin >= 30 * 60) {
    // 6 AM
    if (!S.kalashBroken) {
      endGame('bad', 'THE NEW WATCHMAN',
        'First light. The rain has stopped. The bridge stands repaired.\n\nBut Raghav never crosses the mansion threshold. His feet are lead, his eyes burn — something keeps pulling him back inside.\n\nHe never finished the rite. Until the next new moon — he himself IS THE WATCHMAN.\n\n(BAD ENDING — bring 4 coins + the Book to the Peepal Urn for DELIVERANCE. Open the hidden room for THE TRUTH.)');
      return;
    }
  }
  // 4 AM: peepal door opens
  if (S.gameMin >= 28 * 60 && W.doors.peepalDoor.target < 0.5) {
    W.doors.peepalDoor.target = 1;
    const i = W.colliders.indexOf(W.peepalCollider);
    // keep collider but hitsWall skips when open
    W.flash(); audio.bell(0, { x: 0, y: 1.6, z: -15 }); audio.flashThunder(1);
    audio.deadSilence(1.0);
    document.body.classList.add('cine');
    setTimeout(() => document.body.classList.remove('cine'), 2400);
    subtitle('A BELL!! The door toward the Peepal… has OPENED. The tree is calling.', 4500);
    objective(S.coins >= 4 && S.hasPothi ? 'SHATTER THE URN beneath the Peepal Tree!' : 'The Peepal door stands open! (But the Urn needs 4 coins + the Book)');
    toast('The Peepal door has opened!');
    enemy.enraged = true;
  }
  // midnight diya flicker warning
  if (S.gameMin >= 24 * 60 && S.gameMin < 24 * 60 + 2 && S.diyaLit && !S._midAnn) {
    S._midAnn = true;
    subtitle('Midnight… the wind dies. The lamp is trembling…', 4000);
    audio.ghungroo(2, { x: 0, y: 1.2, z: 1.25 });
  }

  if (!S.noteOpen) {
    updatePlayer(dt);
    updateEnemy(dt);
    updateWhisper(dt);
  }
  updateMicroScares(dt);
  updateAmbience(dt);
  updateInteractPrompt();
  updateKalashHold(dt);
  updateHUD(dt);
  updateMinimap();
  W.update(dt, now / 1000, player.pos);

  W.lanternOn = S.hasLantern && S.oil > 0;
  W.diyaOn = S.diyaLit;

  // lantern follows hand: flicker + mouse-inertia sway + idle breathing + moths
  // look impulses decay (~6/s) so the lantern lags behind fast turns
  lookImp.x *= Math.pow(0.02, dt); lookImp.y *= Math.pow(0.02, dt);
  if (Math.abs(lookImp.x) < 0.001) lookImp.x = 0;
  if (Math.abs(lookImp.y) < 0.001) lookImp.y = 0;
  const oilF = S.oil / 100;
  const lowK = S.oil < 25 ? (25 - S.oil) / 25 : 0; // 0 full-ish -> 1 empty
  if (S.hasLantern && S.oil > 0) {
    const drain = S.lanternHigh ? 1.9 : 0.75; // %/sec
    S.oil = Math.max(0, S.oil - drain * dt);
    const base = S.lanternHigh ? 4.2 : 2.0;
    let fl = 0.88 + Math.sin(now * 0.013) * 0.06 + Math.sin(now * 0.047) * 0.04 + Math.random() * 0.05;
    if (S.oil < 20) fl *= (0.65 + Math.random() * 0.35); // sputtering wick
    if (lowK > 0) fl += (Math.random() - 0.5) * 0.38 * lowK; // low-oil shudder
    lanternLight.intensity = Math.max(0, base * fl * (1 - 0.35 * lowK));
    // low kerosene: flame + halo visibly shrink, light radius closes in
    lanternLight.distance = 22 * (1 - 0.5 * lowK);
    const glowBase = (S.lanternHigh ? 0.3 : 0.22) * (0.85 + Math.sin(now * 0.013) * 0.1);
    if (S.oil <= 0) {
      subtitle('The lantern has DIED!! Refill it (R) — or it will come!', 4000); audio.sting(false);
      lanternGlowSpr.material.opacity = 0;
    } else {
      lanternGlowSpr.material.opacity = glowBase * (1 - 0.55 * lowK);
    }
    if (S.oil <= 0) lanternLight.intensity = 0;
  } else { lanternLight.intensity = 0; lanternGlowSpr.material.opacity = 0; }
  {
    const t = now / 1000;
    // idle breathing (~4s) + inertia lag vs look + walk bob
    const breathX = Math.sin(t * 1.57) * 0.008, breathY = Math.cos(t * 1.13) * 0.006;
    const lagX = Math.max(-0.12, Math.min(0.12, -lookImp.x * 0.35));
    const lagY = Math.max(-0.08, Math.min(0.08, lookImp.y * 0.28));
    const swayX = Math.sin(t * 1.9) * 0.02 + (moving ? Math.sin(now * 0.009) * 0.03 : 0) + lagX + breathX;
    const swayY = Math.cos(t * 2.3) * 0.015 + (moving ? Math.abs(Math.sin(now * 0.009)) * 0.045 : 0) + lagY + breathY;
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
    const lp = player.pos.clone().addScaledVector(fwd, 0.7).addScaledVector(right, 0.3 + swayX);
    lp.y += -0.22 + swayY;
    lanternLight.position.copy(lp);
    lanternGlowSpr.position.copy(lp);
    const shrink = 1 - 0.45 * lowK; // flame shrinks as oil dies
    lanternGlowSpr.scale.setScalar((S.lanternHigh ? 0.2 : 0.15) * shrink);
  }
  updateMoths(now / 1000, (S.hasLantern && S.oil > 0) ? lanternLight.position : null);
  lanternLight.color.setHex(S.diyaLit ? 0xffa63e : 0xff8a4a);

  // sanity model
  const inSafe = Math.hypot(player.pos.x - 0, player.pos.z - 1.25) < 4;
  const lit = S.hasLantern && S.oil > 0;
  if (!S.noteOpen) {
    if (!lit) S.sanity -= dt * (inSafe && S.diyaLit ? -6 : 3.2);
    else if (!S.lanternHigh) S.sanity -= dt * (inSafe ? -8 : 0.7);
    else S.sanity += dt * (inSafe ? 10 : 1.2);
    if (!S.diyaLit) S.sanity -= dt * 2.5;
    if (enemy.state === 'chase') S.sanity -= dt * 4;
    if (enemy.state === 'stare') S.sanity -= dt * 1.5;
    S.sanity = Math.max(0, Math.min(100, S.sanity));
    if (S.sanity <= 0) { S.sanity = 12; damageHP(6, 'Terror stopped your heart.'); subtitle('Fear is closing your throat… get to the lamp!', 3000); }
    // low sanity fx
    $('sanityFx').style.opacity = S.sanity < 45 ? String(1 - S.sanity / 45) : '0';
    // barriers expire
    const tnow = performance.now() / 1000;
    S.barriers = S.barriers.filter(b => {
      if (tnow > b.until) { scene.remove(b.mesh); return false; }
      b.mesh.material.opacity = 0.5 + Math.sin(now * 0.008) * 0.3;
      return true;
    });
  }

  // horror amount drives post + shake (sanity + entity proximity)
  {
    const dxE = player.pos.x - enemy.pos.x, dzE = player.pos.z - enemy.pos.z;
    const eDist = Math.hypot(dxE, dzE);
    let hTarget = (1 - S.sanity / 100) * 0.65;
    if (enemy.mesh.visible) hTarget += eDist < 10 ? 0.45 : 0.25;
    if (enemy.state === 'chase') hTarget += 0.45;
    if (S.whisper) hTarget += 0.4;
    hTarget = Math.max(0, Math.min(1, hTarget));
    horrorAmt += (hTarget - horrorAmt) * Math.min(1, dt * 1.5);
    let caTarget = 0;
    if (enemy.mesh.visible && eDist < 3) caTarget = 1;
    if (enemy.state === 'chase') caTarget = Math.max(caTarget, 0.8);
    if (S.whisper) caTarget = Math.max(caTarget, 0.6);
    caAmt += (caTarget - caAmt) * Math.min(1, dt * 3);

    const he = $('horrorEdge');
    if (he) {
      const eo = horrorAmt * 0.85;
      if (Math.abs((+he.dataset.o || 0) - eo) > 0.05) { he.style.opacity = String(eo); he.dataset.o = eo; }
    }
  }

  // camera (+ sprint FOV kick, smooth crouch/bob transitions)
  camera.position.copy(player.pos);
  camera.rotation.set(player.pitch, player.yaw, 0);
  // smooth headbob: amplitude eases between still/walk/sprint/crouch (no pops)
  const wantSprintBob = (keys['shift'] || (window.__joy && Math.hypot(window.__joy().x, window.__joy().y) > 0.92)) && moving;
  const bobTarget = !moving ? 0 : crouchAmt > 0.5 ? 0.018 : wantSprintBob ? 0.05 : 0.028;
  bobAmp += (bobTarget - bobAmp) * Math.min(1, dt * 6);
  const bobF = wantSprintBob ? 0.014 : 0.009;
  camera.position.y += Math.sin(now * bobF) * bobAmp * (moving ? 1 : 0);
  // FOV kick on sprint (71 -> 78), eased
  const fovT = (S.sprinting && moving) ? 78 : 71;
  fovCur += (fovT - fovCur) * Math.min(1, dt * 4);
  if (Math.abs(camera.fov - fovCur) > 0.02) {
    camera.fov = fovCur; camera.updateProjectionMatrix();
  }
  if (S.sanity < 30) camera.rotation.z = Math.sin(now * 0.002) * (0.02 + horrorAmt * 0.05);
  else camera.rotation.z = Math.sin(now * 0.0009) * horrorAmt * 0.02;
  if (enemy.state === 'chase') {
    const sh = 0.03 * (1 + horrorAmt * 2);
    camera.position.x += (Math.random() - .5) * sh;
    camera.position.y += (Math.random() - .5) * sh;
  }
  if (S.whisper) camera.position.x += Math.sin(now * 0.02) * 0.012;

  // 3D audio: listener follows camera; proximity drone + heartbeat follows enemy
  try {
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    audio.updateListener(camera.position.x, camera.position.y, camera.position.z, fwd.x, fwd.y, fwd.z);
    const dxE2 = player.pos.x - enemy.pos.x, dzE2 = player.pos.z - enemy.pos.z;
    audio.updateProximity(Math.hypot(dxE2, dzE2), { chase: enemy.state === 'chase', whisper: !!S.whisper });
  } catch (ignored) {}
  // weather muffling: Haveli rooms muffle rain/thunder, courtyard/outside opens up
  try {
    const _room = roomAt(player.pos.x, player.pos.z);
    const _indoor = !['aangan', 'bahar', 'peepal'].includes(_room) && !player.onRoof;
    const _danger = enemy.state === 'chase' ? 1 : S.whisper ? 0.8 : (enemy.mesh.visible ? 0.5 : 0);
    audio.tick(dt, { indoor: _indoor, danger: _danger });
  } catch (ignored) {}

  renderFrame(now);
}

let moving = false;
function updatePlayer(dt) {
  const sp = { walk: 3.3, sprint: 5.3 };
  let fw = 0, st = 0;
  if (keys['w'] || keys['arrowup']) fw += 1;
  if (keys['s'] || keys['arrowdown']) fw -= 1;
  if (keys['a'] || keys['arrowleft']) st -= 1;
  if (keys['d'] || keys['arrowright']) st += 1;
  const joy = window.__joy ? window.__joy() : { x: 0, y: 0 };
  fw += -joy.y; st += joy.x;
  const wantSprint = (keys['shift'] || Math.hypot(joy.x, joy.y) > 0.92) && fw > 0.1;
  let speed = wantSprint && S.sprintStam > 5 ? sp.sprint : sp.walk;
  S.sprinting = wantSprint && S.sprintStam > 5;
  // crouch (C hold): slow + low eye, eased so transitions never pop
  const crouchWant = !!keys['c'] ? 1 : 0;
  crouchAmt += (crouchWant - crouchAmt) * Math.min(1, dt * 7);
  if (crouchAmt < 0.01) crouchAmt = crouchWant ? crouchAmt : 0;
  speed *= (1 - 0.45 * crouchAmt);
  if (wantSprint) { S.sprintStam = Math.max(0, S.sprintStam - dt * 22); if (Math.random() < dt * 6) audio.footstep(true, groundSurface()); }
  else S.sprintStam = Math.min(100, S.sprintStam + dt * 14);
  moving = Math.abs(fw) + Math.abs(st) > 0.05;
  const cl = Math.hypot(fw, st) || 1;
  fw /= Math.max(1, cl); st /= Math.max(1, cl);
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const vx = (-sin * fw + -cos * -st) * -1; // forward = -z rotated
  // standard FPS: forward vector = (-sin(yaw), -cos(yaw))
  const fx = -sin, fz = -cos;
  const rx = cos, rz = -sin;
  let nx = player.pos.x + (fx * fw + rx * st) * speed * dt;
  let nz = player.pos.z + (fz * fw + rz * st) * speed * dt;
  if (!hitsWall(nx, player.pos.z)) player.pos.x = nx;
  if (!hitsWall(player.pos.x, nz)) player.pos.z = nz;
  // world bounds
  player.pos.x = Math.max(-34, Math.min(34, player.pos.x));
  player.pos.z = Math.max(-33, Math.min(30, player.pos.z));
  // stairs / roof
  const s = W.stairs;
  const onStairs = player.pos.x > s.x0 && player.pos.x < s.x1 && player.pos.z > s.z0 - 0.6 && player.pos.z < s.z1 + 0.6;
  if (onStairs) {
    const t = 1 - (player.pos.z - s.z0) / (s.z1 - s.z0 + 1.2);
    player.targetY = 1.65 + Math.max(0, Math.min(1, t)) * 3.35;
  } else if (player.pos.z < -6.6 && player.pos.z > -14.4 && player.pos.x > -7.4 && player.pos.x < 7.4 && player.targetY > 3) {
    player.targetY = 1.65 + 3.35; // stay on roof
  } else if (player.pos.z > -6.4 || player.pos.x < -7.4 || player.pos.x > 7.4) {
    if (!(player.pos.z < -14.4)) player.targetY = 1.65;
  }
  // roof edge clamp
  player.onRoof = player.targetY > 3;
  if (player.onRoof) {
    player.pos.x = Math.max(-6.9, Math.min(6.9, player.pos.x));
    player.pos.z = Math.max(-13.9, Math.min(-7.1, player.pos.z));
    // allow walking back onto stairs
    if (player.pos.z > -7.6 && player.pos.x > 4 && player.pos.x < 6.4) { /* stair exit ok */ }
  }
  player.pos.y += ((player.targetY - crouchAmt * 0.55) - player.pos.y) * Math.min(1, dt * 6);
  // footsteps
  if (moving && Math.random() < dt * (wantSprint ? 5 : 2.6)) audio.footstep(wantSprint, groundSurface());
}

function updateAmbience(dt) {
  S.thunderT -= dt;
  if (S.thunderT <= 0) {
    S.thunderT = 9 + Math.random() * 16;
    W.flash();
    audio.flashThunder(1);
  }
  S.bellT -= dt;
  if (S.bellT <= 0) {
    S.bellT = 70 + Math.random() * 60;
    if (S.gameMin > 24 * 60) { audio.bell(0, { x: -3.8, y: 1.6, z: -12.5 }); }
  }
  // radio dial glow flicker
  if (W.props.radioDial) W.props.radioDial.material.color.setHex(Math.random() < 0.06 ? 0xff5a3c : 0xffd98a);
}

function updateInteractPrompt() {
  const el = $('promptEl');
  const dot = $('centerDot');
  if (S.noteOpen || S.mapOpen || !S.started || S.paused) { el.hidden = true; dot?.classList.remove('on'); return; }
  const it = nearestInteract();
  if (!it) { el.hidden = true; dot?.classList.remove('on'); return; }
  const txt = it.promptFn();
  if (!txt) { el.hidden = true; dot?.classList.remove('on'); return; }
  // only show when the player is actually looking at the object (not just near it)
  camera.getWorldDirection(_fwdTmp);
  const ty = it.roof ? 4.6 : 1.3; // eye-level target (roof items sit higher)
  _toTmp.set(it.x - camera.position.x, (ty - camera.position.y) * 0.6, it.z - camera.position.z);
  const dist = _toTmp.length();
  _toTmp.normalize();
  const facing = _fwdTmp.dot(_toTmp);
  // wider gate up close, tighter at range
  const gate = dist < 2.2 ? 0.86 : dist < 4 ? 0.93 : 0.965;
  if (facing < gate) { el.hidden = true; dot?.classList.remove('on'); return; }
  el.hidden = false;
  dot?.classList.add('on');
  $('promptTxt').textContent = txt;
}
function pingRing() {
  const r = $('ringPulse');
  if (!r) return;
  r.classList.remove('go');
  void r.offsetWidth; // restart CSS animation
  r.classList.add('go');
}

function updateKalashHold(dt) {
  if (!eHeld || S.kalashBroken || S.ended) { S.kalashProg = 0; return; }
  const it = nearestInteract();
  if (!it || it.id !== 'kalash') { S.kalashProg = 0; return; }
  if (S.coins < 4 || !S.hasPothi) {
    if (Math.random() < dt * 2) subtitle('Bring 4 Copper Coins + the Book of Mantras first!', 2200);
    S.kalashProg = 0; return;
  }
  S.kalashProg += dt;
  const p = Math.min(1, S.kalashProg / 5);
  $('promptTxt').textContent = `CHANTING THE MANTRA… ${Math.round(p * 100)}% — DON'T LET GO!`;
  $('promptEl').hidden = false;
  $('centerDot')?.classList.add('on');
  if (Math.random() < dt * 3) audio.mantra();
  // enemy rushes during ritual
  if (enemy.state !== 'chase' && Math.random() < dt * 0.5) {
    spawnEnemyAt(player.pos.x + (Math.random() - .5) * 10, player.pos.z + 4 + Math.random() * 4);
    enemy.state = 'chase'; enemy.chaseT = 6;
    audio.deadSilence(1.0); audio.chaseStart();
  }
  camera.position.x += (Math.random() - .5) * 0.02;
  if (S.kalashProg >= 5) {
    S.kalashBroken = true;
    W.flash(); W.flashI = 4; audio.flashThunder(1); audio.kalashBreak();
    W.kalash.visible = false;
    // dawn breaks
    scene.fog.color.set(0x3a2c1e);
    setTimeout(() => {
      if (S.secretFound) endGame('secret', "THE OCCULTIST'S TRUTH — DELIVERANCE",
        'The urn shatters. The tree screams — and with it, Grandfather\u2019s shadow is finally set free.\n\nYou read the Black Page. You know — Grandfather was the occultist. You speak the mantra without forgiving him.\n\nWith the morning light, the curse DIES. The mansion falls silent. The basil turns green.\n\n(SECRET ENDING — the truth learned, deliverance earned. The most complete ending.)');
      else endGame('good', 'DELIVERANCE',
        'The URN SHATTERS! The mantra rings out — the Peepal Tree shudders, then falls still.\n\nThe black shadow thins into pale smoke and dissolves into the morning light. \u201cFree\u2026\u201d — Grandfather\u2019s voice, peaceful at last.\n\nYou cross the bridge back to the city. Peepalgaon stays behind you — forever.\n\n(GOOD ENDING — the curse is broken. Find the Black Page for THE TRUTH.)');
    }, 2200);
    subtitle('THE URN SHATTERS!!! \u201cFRE\u2014\u201d', 4000);
  }
}

function updateHUD(dt) {
  $('clockEl').textContent = fmtClock();
  $('actEl').textContent = actName();
  $('oilFill').style.width = S.oil + '%';
  $('oilTxt').textContent = Math.round(S.oil) + '%';
  $('sanFill').style.width = S.sanity + '%';
  $('sanTxt').textContent = Math.round(S.sanity);
  $('hpFill').style.width = S.hp + '%';
  $('hpTxt').textContent = Math.round(S.hp);
  $('coinEl').textContent = `COINS ${S.coins}/4`;
  $('vibEl').textContent = `ASH ×${S.vibhuti} • OIL ×${S.oilCans}`;
  $('keyEl').hidden = !S.hasKey;
  $('pothiEl').hidden = !S.hasPothi;
  $('lanternTag').textContent = !S.hasLantern ? 'NO LANTERN' : S.oil <= 0 ? 'BURNED OUT!' : S.oil < 25 ? 'OIL EMPTY — press R!' : S.lanternHigh ? 'HIGH' : 'LOW';
  $('lanternTag').style.color = (!S.hasLantern || S.oil <= 0) ? '#ff5a5a' : S.oil < 25 ? '#ff8a6a' : S.lanternHigh ? '#ffe28a' : '#ffcf7a';
  $('lanternTag').classList.toggle('lowOil', S.hasLantern && S.oil > 0 && S.oil < 25);
}

// parchment floorplan (M key) — the only map; no corner widget
// The mansion stays unknown until Raghav unrolls the map. The world keeps
// moving while it is open — the hunt does not wait for cartographers.
function toggleMap(force) {
  const to = force !== undefined ? force : !S.mapOpen;
  if (to && (!S.started || S.ended || S.dead || S.paused || S.noteOpen)) return;
  S.mapOpen = to;
  const m = $('mapModal');
  if (m) m.hidden = !to;
  if (to) {
    // fresh ink wobble each unroll (stable while open — no boiling lines)
    S._mapJit = Array.from({ length: 96 }, () => Math.random() * 2 - 1);
    drawParchmentMap();
  }
}
function updateMinimap() {
  if (!S.mapOpen) return;
  drawParchmentMap();
}
function drawParchmentMap() {
  const cv = $('mapCanvas'); if (!cv) return;
  const ctx = cv.getContext('2d');
  const W2 = cv.width, H2 = cv.height;
  ctx.clearRect(0, 0, W2, H2);
  const J = S._mapJit || [];
  let ji = 0;
  const j = a => (J.length ? J[(ji++) % J.length] : 0) * a;
  // world window: compound + peepal grounds, centered to fill the sheet
  const X0 = -17, Z0 = -33, X1 = 17, Z1 = 16;
  const sc = Math.min((W2 - 40) / (X1 - X0), (H2 - 120) / (Z1 - Z0));
  const ox = (W2 - (X1 - X0) * sc) / 2, oy = 64;
  const px = x => ox + (x - X0) * sc, pz = z => oy + (z - Z0) * sc;
  const INK = '#3a2410', FAINT = 'rgba(58,36,16,0.55)';
  // age stains
  ctx.fillStyle = 'rgba(120,70,20,0.08)';
  for (let i = 0; i < 5; i++) {
    const sx = ((J[i * 3] || 0) * 0.5 + 0.5) * W2, sy = ((J[i * 3 + 1] || 0) * 0.5 + 0.5) * H2;
    ctx.beginPath(); ctx.ellipse(sx, sy, 30 + Math.abs(J[i * 3 + 2] || 0) * 60, 22 + Math.abs(J[i * 3 + 1] || 0) * 40, 0, 0, 7); ctx.fill();
  }
  // hand-inked double-stroke line (the surveyor's hand shook that night)
  function inkLine(x1, y1, x2, y2, w) {
    ctx.strokeStyle = INK; ctx.lineWidth = w || 2;
    for (let p = 0; p < 2; p++) {
      ctx.beginPath();
      ctx.moveTo(x1 + j(1.6), y1 + j(1.6));
      ctx.lineTo((x1 + x2) / 2 + j(2), (y1 + y2) / 2 + j(2));
      ctx.lineTo(x2 + j(1.6), y2 + j(1.6));
      ctx.stroke();
    }
  }
  function inkRect(x0, z0, x1, z1, w) {
    inkLine(px(x0), pz(z0), px(x1), pz(z0), w);
    inkLine(px(x1), pz(z0), px(x1), pz(z1), w);
    inkLine(px(x1), pz(z1), px(x0), pz(z1), w);
    inkLine(px(x0), pz(z1), px(x0), pz(z0), w);
  }
  // compound outer walls (thick), with gate gap (south) + peepal door gap (north)
  ctx.lineWidth = 3;
  inkLine(px(-16), pz(15), px(-1.5), pz(15), 3); inkLine(px(1.5), pz(15), px(16), pz(15), 3);
  inkLine(px(-16), pz(-15), px(-1.1), pz(-15), 3); inkLine(px(1.1), pz(-15), px(16), pz(-15), 3);
  inkLine(px(-16), pz(-15), px(-16), pz(15), 3); inkLine(px(16), pz(-15), px(16), pz(15), 3);
  // gate ticks
  ctx.fillStyle = INK; ctx.font = 'bold 11px Georgia,serif'; ctx.textAlign = 'center';
  ctx.fillText('GATE', px(0), pz(15) + 14);
  ctx.fillText('PEEPAL DOOR', px(0), pz(-15) - 8);
  // rooms
  ctx.font = '10px Georgia,serif';
  const secretKnown = (W.doors.hidden && W.doors.hidden.target > 0.5) || S.hasPothi;
  for (const r of W.roomRects) {
    if (r.id === 'peepal') continue;
    if (r.id === 'secret' && !secretKnown) continue;
    if (r.id === 'secret') { ctx.save(); ctx.setLineDash([4, 3]); inkRect(r.x0, r.z0, r.x1, r.z1, 1.5); ctx.restore(); }
    else inkRect(r.x0, r.z0, r.x1, r.z1, 1.5);
    ctx.fillStyle = r.id === 'secret' ? '#7a1e14' : FAINT;
    ctx.fillText(r.id === 'secret' ? '???' : r.label, px((r.x0 + r.x1) / 2), pz((r.z0 + r.z1) / 2));
  }
  // roof extent (dashed) over the north block — explained in the bottom margin
  ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = FAINT; ctx.lineWidth = 1;
  ctx.strokeRect(px(-7) - 4, pz(-14) - 16, (7 - -7) * sc + 8, 7 * sc + 8); ctx.restore();
  // peepal grounds: gnarled tree scribble
  const tx = px(0), ty = pz(-26);
  for (let k = 0; k < 3; k++) {
    ctx.strokeStyle = k ? FAINT : INK; ctx.lineWidth = k ? 1 : 2;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.35) {
      const rr = (10 - k * 2.5) + j(2.5);
      const vx = tx + Math.cos(a) * rr, vy = ty + Math.sin(a) * rr * 0.8;
      a ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy);
    }
    ctx.stroke();
  }
  ctx.fillStyle = INK; ctx.fillText('PEEPAL (4 AM)', tx, ty + 22);
  // courtyard hearth marks: tulsi + lamp
  const dx = px(W.diyaMain.x), dz = pz(W.diyaMain.z);
  ctx.fillStyle = '#2e5a2e';
  ctx.fillText('Tulsi', px(0) - 34, pz(0.4) + 4);
  ctx.fillStyle = S.diyaLit ? '#a05a10' : '#551111';
  ctx.beginPath(); ctx.arc(dx, dz, S.diyaLit ? 5 : 3.5, 0, 7); ctx.fill();
  if (S.diyaLit) { ctx.strokeStyle = 'rgba(160,90,16,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(dx, dz, 8, 0, 7); ctx.stroke(); }
  ctx.fillStyle = FAINT; ctx.fillText(S.diyaLit ? 'lamp LIT' : 'lamp OUT', dx + 34, dz + 4);
  // uncollected coins (inked as temple seals)
  ctx.fillStyle = '#8a5a10';
  for (const k in W.coins) {
    const c = W.coins[k]; if (c.taken) continue;
    ctx.beginPath(); ctx.arc(px(c.group.position.x), pz(c.group.position.z), 3.5, 0, 7); ctx.fill();
  }
  // the thing that hunts (only when it shows itself)
  if (enemy && enemy.mesh.visible) {
    ctx.strokeStyle = '#7a1010'; ctx.lineWidth = 2.5;
    const ex = px(enemy.pos.x), ez = pz(enemy.pos.z);
    ctx.beginPath();
    ctx.moveTo(ex - 6, ez - 6); ctx.lineTo(ex + 6, ez + 6);
    ctx.moveTo(ex + 6, ez - 6); ctx.lineTo(ex - 6, ez + 6);
    ctx.stroke();
  }
  // Raghav: inked arrow, facing the way he faces
  ctx.save();
  ctx.translate(px(player.pos.x), pz(player.pos.z));
  ctx.rotate(-player.yaw);
  ctx.fillStyle = '#101010';
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#101010'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.stroke();
  ctx.restore();
  // compass + scale mutterings
  ctx.fillStyle = INK; ctx.font = 'bold 13px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillText('N ↑', 14, 30);
  ctx.font = 'italic 10px Georgia,serif'; ctx.textAlign = 'left';
  ctx.fillStyle = FAINT;
  ctx.fillText('- - outline = Chhat roof (stairs @ Aangan)', 12, H2 - 10);
  ctx.textAlign = 'right';
  ctx.fillText('…the walls breathe at night…', W2 - 12, H2 - 26);
  ctx.textAlign = 'center';
}

// test / debug hooks for automated playtests
window.__game = {
  S, player,
  get audio() { return audio; },
  get paused() { return S.paused; },
  togglePause, applyQuality, toggleMap,
  groundSurface, roomAt,
  microDoorSlam, spawnSilhouette, startRadioGhost,
  get enemy() { return enemy; },
  get W() { return W; },
  get scene() { return scene; },
  get camera() { return camera; },
  get renderer() { return renderer; },
  get lantern() { return lanternLight; },
  get fov() { return camera ? camera.fov : 71; },
  get lookImp() { return { x: lookImp.x, y: lookImp.y }; },
  get crouch() { return crouchAmt; },
  readRT(w = 64, h = 64) {
    if (!postOK || !postRT) return { postOK };
    const px = new Uint8Array(w * h * 4);
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(postRT);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(postRT, Math.floor((postRT.width - w) / 2), Math.floor((postRT.height - h) / 2), w, h, px);
    renderer.setRenderTarget(rt);
    let sum = 0, mx = 0, orange = 0;
    for (let i = 0; i < w * h; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      sum += r + g + b; if (r + g + b > mx) mx = r + g + b;
      if (r > 120 && g > 40 && g < 170 && b < 90) orange++;
    }
    return { postOK, avg: +(sum / (w * h * 3)).toFixed(1), max: mx, orange };
  },
  probeAt(x, y, z) {
    // project world point to NDC + sample a 96x96 grid of zone averages from RT
    const v = new THREE.Vector3(x, y, z).project(camera);
    const W2 = 96, H2 = 54;
    const px = new Uint8Array(W2 * H2 * 4);
    const rt = renderer.getRenderTarget();
    renderer.setRenderTarget(postRT);
    renderer.render(scene, camera);
    renderer.setRenderTarget(rt);
    // full-frame read in zones (GL limits) — use canvas readback via 2-step: reuse readRT grid approach
    const cols = 12, rows = 7, grid = [];
    const cw = Math.floor(postRT.width / cols), ch = Math.floor(postRT.height / rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const buf = new Uint8Array(cw * ch * 4);
        renderer.setRenderTarget(postRT);
        renderer.readRenderTargetPixels(postRT, c * cw, Math.floor(postRT.height - (r + 1) * ch), cw, ch, buf);
        renderer.setRenderTarget(rt);
        let s = 0; for (let i = 0; i < cw * ch; i++) s += buf[i * 4] + buf[i * 4 + 1] + buf[i * 4 + 2];
        grid.push(Math.round(s / (cw * ch * 3)));
      }
    }
    return { ndc: [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)], grid, cols, rows, rtSize: [postRT.width, postRT.height] };
  },
  press(k) { window.dispatchEvent(new KeyboardEvent('keydown', { key: k })); },
  teleport(x, z, yaw) {
    player.pos.x = x; player.pos.z = z;
    if (yaw !== undefined) player.yaw = yaw;
  },
  interact() {
    const it = nearestInteract();
    if (it) { it.action(); return it.id; }
    return null;
  },
};
