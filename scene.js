// The theater, seen from the stage. Knows how to draw a crowd; knows nothing about voices or AI.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const ROWS = [8, 10, 12, 14, 16];
export const CROWD_SIZE = ROWS.reduce((a, b) => a + b, 0);

const SKIN = [0xf0c39a, 0x8a5637, 0xd2966a, 0x5c3826, 0xe3b084, 0xa86f49];
const HAIR = [0x20150f, 0x5b3520, 0x14100f, 0xb98142, 0x7d3524, 0x3a2a22];
const SHIRT = [0xd9674e, 0x4d8fb5, 0xe0a93a, 0x7a68b8, 0x5b9f6b, 0xd47f9c, 0xe9e0cf, 0x3f5f73];
const EYE = new THREE.Vector3(0, 2.75, 4.6);
const CENTER_Z = 6; // the rows curve around this point
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const mix = (a, b, k) => a + (b - a) * k;
const pick = (list, i) => list[i % list.length];
const noise = (i) => { const x = Math.sin(i * 127.1) * 43758.5; return x - Math.floor(x); };

function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Faces are painted once per expression and wrapped onto the front of each head.
function faceMaterial(look) {
  const map = canvasTexture(256, 256, (g) => {
    g.strokeStyle = g.fillStyle = '#1c100c';
    g.lineCap = 'round';
    g.lineWidth = 9;
    const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); p.length === 4 ? g.lineTo(p[2], p[3]) : g.quadraticCurveTo(p[2], p[3], p[4], p[5]); g.stroke(); };
    const eye = (x, r) => { g.beginPath(); g.ellipse(x, 112, r, r * 1.2, 0, 0, 7); g.fill(); g.save(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + r * 0.3, 112 - r * 0.45, r * 0.32, 0, 7); g.fill(); g.restore(); };
    if (look === 'keen') {
      eye(80, 19); eye(176, 19);
      line(58, 70, 80, 54, 102, 68); line(154, 68, 176, 54, 198, 70);
      g.beginPath(); g.moveTo(84, 164); g.quadraticCurveTo(128, 236, 172, 164); g.closePath(); g.fillStyle = '#6b1f1c'; g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(98, 166, 60, 12);
    } else if (look === 'ok') {
      eye(80, 14); eye(176, 14);
      line(98, 178, 128, 194, 158, 178);
    } else if (look === 'bored') {
      line(58, 112, 102, 112); line(154, 112, 198, 112);
      g.beginPath(); g.arc(80, 116, 11, 0, Math.PI); g.arc(176, 116, 11, 0, Math.PI); g.fill();
      line(100, 186, 156, 182);
    } else {
      line(58, 112, 80, 132, 102, 112); line(154, 112, 176, 132, 198, 112);
      g.beginPath(); g.ellipse(128, 188, 17, 22, 0, 0, 7); g.fillStyle = '#5a1b19'; g.fill();
    }
  });
  return new THREE.MeshBasicMaterial({ map, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0709);
  scene.fog = new THREE.Fog(0x0e0709, 11, 30);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.copy(EYE);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  const mesh = (geo, mat, x = 0, y = 0, z = 0, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const matte = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });

  // --- light ---
  const house = new THREE.HemisphereLight(0xffdcc0, 0x2a1318, 0.75);
  const spill = new THREE.SpotLight(0xffd9a8, 260, 32, 0.95, 0.9, 1.6); // stage light falling on the front rows
  spill.position.set(0, 6.5, 5);
  spill.target.position.set(0, 1.6, -7);
  const rim = new THREE.DirectionalLight(0x9db8ff, 0.9);
  rim.position.set(0, 9, -18);
  const follow = new THREE.SpotLight(0xfff0d2, 0, 30, 0.085, 0.45, 1.2); // finds whoever has a question
  follow.position.set(0, 9, 3);
  scene.add(house, spill, spill.target, rim, follow, follow.target);

  // --- the room ---
  const wall = matte(0x3a1c1b);
  mesh(new THREE.PlaneGeometry(44, 16), wall, 0, 7, -17);
  for (const side of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(30, 16), wall, side * 14, 7, -4);
    w.rotation.y = -side * Math.PI / 2;
    const exit = canvasTexture(256, 96, (g, W, H) => { g.fillStyle = '#0b4d2c'; g.fillRect(0, 0, W, H); g.fillStyle = '#c9ffdc'; g.font = '700 70px sans-serif'; g.textAlign = 'center'; g.fillText('EXIT', W / 2, 73); });
    mesh(new THREE.PlaneGeometry(1.3, 0.5), new THREE.MeshBasicMaterial({ map: exit, fog: false }), side * 9.2, 5.35, -16.9);
  }
  mesh(new THREE.BoxGeometry(30, 1, 1.4), matte(0x54281f), 0, 6.75, -15.6); // balcony front
  const halo = canvasTexture(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(0.12, 'rgba(255,232,196,.8)'); r.addColorStop(0.4, 'rgba(255,200,140,.16)'); r.addColorStop(1, 'rgba(255,190,120,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const lamps = [-6, -2.4, 2.4, 6].map((x) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set(x, 6.75, -14.6);
    s.scale.setScalar(2.6);
    scene.add(s);
    return s;
  });

  // --- the stage under your feet ---
  const planks = canvasTexture(1024, 512, (g, W, H) => {
    g.fillStyle = '#3a1c10';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) {
      g.fillStyle = `hsl(${22 + noise(i) * 6} 48% ${27 + noise(i + 40) * 9}%)`;
      g.fillRect((i * W) / 16, 0, W / 16 - 2, H);
      g.strokeStyle = 'rgba(30,10,5,.22)';
      for (let k = 0; k < 5; k++) { const x = ((i + noise(i * 9 + k)) * W) / 16; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 2, H); g.stroke(); }
    }
  });
  const floor = mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshStandardMaterial({ map: planks, roughness: 0.9 }), 0, 1, 2.2);
  floor.rotation.x = -Math.PI / 2;
  mesh(new THREE.BoxGeometry(16, 0.14, 0.16), matte(0x2a1210), 0, 1, -0.86);
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffdca6 });
  for (let i = 0; i < 13; i++) mesh(new THREE.SphereGeometry(0.055, 12, 8), bulb, (i - 6) * 0.78, 1.09, -0.72);
  const metal = new THREE.MeshStandardMaterial({ color: 0x23201f, roughness: 0.35, metalness: 0.7 });
  const mic = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 10), metal, 0, 0.57, 0, mic);
  mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 28), metal, 0, 0.015, 0, mic);
  const head = mesh(new THREE.CapsuleGeometry(0.036, 0.13, 6, 16), metal, 0, 1.18, 0.05, mic);
  head.rotation.x = 1.1;
  mesh(new THREE.SphereGeometry(0.058, 20, 14), new THREE.MeshStandardMaterial({ color: 0x8d8781, roughness: 0.45, metalness: 0.8 }), 0, 1.225, 0.14, mic);
  mic.position.set(0.335, 0.96, 2.1);
  scene.add(mic);

  // --- the crowd ---
  const G = {
    torso: new THREE.CapsuleGeometry(0.25, 0.34, 6, 18), head: new THREE.SphereGeometry(0.27, 28, 20),
    face: new THREE.SphereGeometry(0.274, 20, 16, Math.PI / 2 - 0.78, 1.56, 0.86, 1.5),
    cap: new THREE.SphereGeometry(0.29, 26, 14, 0, Math.PI * 2, 0, 1.35), ball: new THREE.SphereGeometry(0.29, 22, 16),
    scarf: new THREE.SphereGeometry(0.305, 28, 18, Math.PI / 2 + 0.82, Math.PI * 2 - 1.64),
    brow: new THREE.SphereGeometry(0.306, 28, 10, 0, Math.PI * 2, 0, 0.82),
    arm: new THREE.CapsuleGeometry(0.075, 0.36, 4, 12).translate(0, -0.2, 0), hand: new THREE.SphereGeometry(0.085, 12, 10),
    phone: new THREE.BoxGeometry(0.15, 0.27, 0.02),
    lens: new THREE.TorusGeometry(0.066, 0.01, 8, 24), bridge: new THREE.BoxGeometry(0.03, 0.012, 0.012),
    band: new THREE.TorusGeometry(0.315, 0.026, 8, 28, Math.PI), pad: new THREE.CylinderGeometry(0.095, 0.095, 0.07, 18).rotateZ(Math.PI / 2),
  };
  const faces = Object.fromEntries(['keen', 'ok', 'bored', 'asleep'].map((l) => [l, faceMaterial(l)]));
  const skins = SKIN.map(matte), hairs = HAIR.map(matte), shirts = SHIRT.map(matte);
  // What each crowd wears. Anything left out stays as it was painted at the start.
  const OUTFIT = {
    classmates: {},
    kids: { size: 0.78, head: 1.22, extra: 'pigtails' },
    teachers: { shirts: [0x4a5158, 0x6b5a48, 0x3d4a5e, 0x5d4650, 0x77705f].map(matte), hairs: [0xb9b4ad, 0x8b857e, 0xd8d3ca, 0x4a3a30].map(matte), extra: 'glasses' },
    teens: { shirts: [0x2f3238, 0x4b3f63, 0x37505a, 0x5e3138, 0x3f4f3c].map(matte), extra: 'headphones' },
  };
  const phoneBack = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.3 });
  const POSE = {
    keen: { lean: 0.17, nod: -0.08, tilt: 0, reach: -0.45 }, ok: { lean: 0, nod: 0.02, tilt: 0.04, reach: -0.4 },
    bored: { lean: -0.05, nod: 0.42, tilt: 0.08, reach: -1.25 }, asleep: { lean: -0.06, nod: 0.36, tilt: 0.6, reach: -0.25 },
  };

  const people = [], seatSpots = [];
  ROWS.forEach((count, row) => {
    const radius = 9.3 + row * 1.5;
    const y = 0.5 + row * 0.6;
    const riser = mesh(new THREE.CylinderGeometry(radius + 0.95, radius + 0.95, 0.6, 64, 1, true, Math.PI * 0.72, Math.PI * 0.56), new THREE.MeshStandardMaterial({ color: 0x2b1416, side: THREE.DoubleSide }), 0, y - 0.1, CENTER_Z);
    riser.renderOrder = -1;
    for (let i = 0; i < count; i++) {
      const id = people.length;
      const angle = ((i - (count - 1) / 2) * 1.06) / radius;
      const root = new THREE.Group();
      root.position.set(Math.sin(angle) * radius, y, CENTER_Z - Math.cos(angle) * radius);
      root.rotation.y = -angle;
      scene.add(root);
      seatSpots.push([root.position.clone(), -angle]);
      const skin = pick(skins, Math.floor(noise(id + 1) * 60)).clone(); // cloned so a phone can light up one face
      const hair = pick(hairs, Math.floor(noise(id + 70) * 60));
      const shirt = pick(shirts, Math.floor(noise(id + 150) * 80));
      const body = new THREE.Group();
      root.add(body);
      const size = 0.93 + noise(id + 220) * 0.14;
      body.scale.setScalar(size);
      mesh(G.torso, shirt, 0, 0.36, 0, body).scale.set(1.22, 1, 0.85);
      const neck = new THREE.Group();
      neck.position.set(0, 0.74, 0.02);
      body.add(neck);
      mesh(G.head, skin, 0, 0.2, 0, neck).scale.set(0.95, 1.06, 0.95);
      const face = mesh(G.face, faces.ok, 0, 0.2, 0, neck);
      face.scale.set(0.95, 1.06, 0.95);
      const style = Math.floor(noise(id + 300) * 6);
      if (style === 5) {
        const cloth = shirt === shirts[6] ? shirts[3] : shirts[6];
        mesh(G.scarf, cloth, 0, 0.2, 0, neck).scale.set(1, 1.1, 1);
        mesh(G.brow, cloth, 0, 0.2, 0, neck).scale.set(1, 1.1, 1);
        mesh(G.ball, cloth, 0, -0.06, 0, neck).scale.set(0.95, 0.5, 0.85);
      } else {
        const cap = mesh(G.cap, hair, 0, 0.215, -0.012, neck);
        cap.rotation.x = -0.42;
        if (style === 1) mesh(G.ball, hair, 0, 0.1, -0.12, neck).scale.set(1.12, 1.25, 0.6); // long
        if (style === 2) mesh(G.ball, hair, 0, 0.56, -0.05, neck).scale.setScalar(0.42); // bun
        if (style === 3) mesh(G.ball, hair, 0, 0.36, -0.11, neck).scale.set(1.32, 1.14, 1.05); // afro
        if (style === 4) mesh(G.ball, hair, 0.06, 0.42, 0.1, neck).scale.set(0.8, 0.36, 0.55); // quiff
      }
      const arms = [-1, 1].map((side) => {
        const arm = new THREE.Group();
        arm.position.set(side * 0.31, 0.58, 0.02);
        mesh(G.arm, shirt, 0, 0, 0, arm);
        mesh(G.hand, skin, 0, -0.47, 0, arm);
        body.add(arm);
        return arm;
      });
      const extras = { glasses: new THREE.Group(), headphones: new THREE.Group(), pigtails: new THREE.Group() };
      for (const [name, group] of Object.entries(extras)) { group.visible = false; group.name = name; neck.add(group); }
      if (noise(id + 500) < 0.65) {
        for (const side of [-1, 1]) mesh(G.lens, phoneBack, side * 0.078, 0.215, 0.266, extras.glasses);
        mesh(G.bridge, phoneBack, 0, 0.22, 0.275, extras.glasses);
      }
      if (style < 3 && noise(id + 600) < 0.55) {
        const color = pick(shirts, Math.floor(noise(id + 700) * 80));
        mesh(G.band, color, 0, 0.22, 0, extras.headphones);
        for (const side of [-1, 1]) mesh(G.pad, color, side * 0.3, 0.2, 0, extras.headphones);
      }
      if (style === 1 || style === 2) for (const side of [-1, 1]) mesh(G.ball, hair, side * 0.31, 0.3, -0.04, extras.pigtails).scale.setScalar(0.4);
      const phone = mesh(G.phone, phoneBack, 0, 0.5, 0.52, body);
      phone.rotation.x = -0.5;
      phone.visible = false;
      const wearing = (mat) => { const found = []; body.traverse((o) => { if (o.material === mat) found.push(o); }); return found; };
      // Headphones can share a shirt color, so only the torso and sleeves count as the shirt.
      const clothes = wearing(shirt).filter((o) => o.parent !== extras.headphones);
      people.push({ size, extras, clothes, shirt, locks: wearing(hair), hair, root, body, neck, face, skin, arms, phone, look: 'ok', lean: 0, nod: 0, tilt: 0, reach: -0.4, raise: 0, glow: 0, seed: noise(id + 400), row, x: root.position.x });
    }
  });
  const seats = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.4, 0.34, 4, 16).scale(1.04, 1, 0.22), new THREE.MeshStandardMaterial({ color: 0x9c2430, roughness: 0.9 }), seatSpots.length);
  seatSpots.forEach(([p, r], i) => {
    const m = new THREE.Matrix4().makeRotationY(r).setPosition(p.x - Math.sin(r) * 0.3, p.y + 0.42, p.z - Math.cos(r) * 0.3);
    seats.setMatrixAt(i, m);
  });
  scene.add(seats);

  // --- the curtain hangs right in front of you, so it is attached to the camera ---
  const FOLDS = 150, DROP = 5, HANG = 2;
  const curtain = [-1, 1].map((side) => {
    const geo = new THREE.PlaneGeometry(1, 1, FOLDS, DROP);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
    const m = mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false }), 0, 0, 0, camera);
    m.frustumCulled = false;
    m.renderOrder = 5;
    return { side, geo, m };
  });
  // left/right are where the two curtain edges sit across the screen, from 0 to 1.
  const VIEWS = {
    peek: { left: 0.47, right: 0.975, yaw: 0.44, fov: 35 },
    closed: { left: 0.52, right: 0.5, yaw: 0, fov: 38 },
    open: { left: 0.035, right: 0.965, yaw: 0, fov: 38 },
  };
  const now = { ...VIEWS.peek, yaw: 0, pitch: -0.08, mood: 0.7, spot: 0, sway: 0 };
  let view = 'peek', asker = null, mood = 0.7, pointer = 0, tall = false;

  function hangCurtain(halfW, halfH, time) {
    for (const { side, geo } of curtain) {
      const edge = (side < 0 ? now.left : now.right) * 2 - 1;
      const outer = side * 1.06;
      const width = Math.abs(edge - outer);
      const bunch = 1 - Math.min(1, width / 1.1); // cloth pushed aside folds deeper
      const { position: p, color: c } = geo.attributes;
      for (let j = 0, k = 0; j <= DROP; j++) for (let i = 0; i <= FOLDS; i++, k++) {
        const u = i / FOLDS;
        const v = j / DROP;
        const drift = calm.matches ? 0 : Math.sin(time * 0.7 + u * 5) * 0.12 * v;
        const phase = u * 58 + Math.sin(u * 23) * 1.4 + drift;
        const x = mix(outer, edge, u) + Math.sin(phase) * width * 0.006;
        p.setXYZ(k, x * halfW, mix(1.08, -1.08, v) * halfH, -HANG + Math.sin(phase) * 0.02);
        const fold = 0.5 + 0.5 * Math.cos(phase + side * 0.7);
        const light = (0.2 + 0.8 * fold ** 1.6) * mix(0.62, 0.3, v) * (1 - bunch * 0.35) * (u > 0.985 ? 0.55 : 1);
        c.setXYZ(k, light * 0.52, light * 0.045, light * 0.06);
      }
      p.needsUpdate = c.needsUpdate = true;
    }
  }

  const spot = new THREE.Vector3();
  const clock = new THREE.Clock();
  let time = 0;
  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    time += dt;
    const still = calm.matches;
    const ease = (rate) => (still ? 1 : 1 - Math.exp(-rate * dt));
    const goal = { ...VIEWS[view] };
    if (tall && view === 'peek') Object.assign(goal, VIEWS.open);
    if (view === 'open' && !still) goal.yaw += pointer * 0.05;
    const halfTan = () => Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    let yaw = view === 'peek' && !tall ? Math.atan(goal.yaw * halfTan()) : goal.yaw;
    // On tall screens the words sit in the lower part, so tilt down to lift the crowd above them.
    let pitch = tall && view === 'peek' ? -0.24 : -0.08;
    let fov = tall ? 52 : goal.fov;
    if (asker !== null) {
      people[asker].neck.getWorldPosition(spot);
      yaw += Math.atan2(EYE.x - spot.x, EYE.z - spot.z);
      fov = tall ? 34 : 23;
      pitch = Math.atan2(spot.y - EYE.y, EYE.z - spot.z) - (tall ? 0.15 : 0.0);
    }
    for (const k of ['left', 'right']) now[k] = mix(now[k], goal[k], ease(2.6));
    now.yaw = mix(now.yaw, yaw, ease(2.4));
    now.pitch = mix(now.pitch, pitch, ease(2.4));
    now.fov = mix(now.fov, fov, ease(2.4));
    now.mood = mix(now.mood, mood, ease(2));
    now.spot = mix(now.spot, asker === null ? 0 : 1, ease(3));
    camera.fov = now.fov;
    camera.rotation.set(now.pitch + (still ? 0 : Math.sin(time * 0.9) * 0.0025), now.yaw + (still ? 0 : Math.sin(time * 0.5) * 0.004), 0);
    camera.updateProjectionMatrix();

    // The room itself turns cold and dim as you lose them.
    const dim = 1 - now.spot * 0.8;
    spill.intensity = mix(75, 270, now.mood) * dim;
    spill.color.setRGB(mix(0.62, 1, now.mood), mix(0.72, 0.84, now.mood), mix(1, 0.62, now.mood));
    house.intensity = mix(0.4, 0.85, now.mood) * dim;
    follow.intensity = now.spot * 150;
    if (asker !== null) follow.target.position.copy(spot);
    for (const l of lamps) l.material.opacity = mix(0.45, 1, now.mood) * dim;

    people.forEach((p, i) => {
      const to = POSE[p.look];
      const k = ease(3 + p.seed * 3);
      const side = p.seed > 0.5 ? 1 : -1;
      p.lean = mix(p.lean, to.lean, k);
      p.nod = mix(p.nod, to.nod, k);
      p.tilt = mix(p.tilt, to.tilt * side, k);
      p.reach = mix(p.reach, to.reach, k);
      p.raise = mix(p.raise, i === asker ? 1 : 0, ease(5));
      p.glow = mix(p.glow, p.look === 'bored' ? 1 : 0, k);
      const breath = still ? 0 : Math.sin(time * (p.look === 'asleep' ? 1.1 : 1.8) + p.seed * 20);
      p.body.rotation.x = p.lean + breath * 0.012;
      p.neck.rotation.set(p.nod + breath * (p.look === 'asleep' ? 0.05 : 0.015), still ? 0 : Math.sin(time * 0.4 + p.seed * 30) * 0.08, p.tilt);
      p.arms.forEach((arm, s) => {
        const inward = (s ? -1 : 1) * mix(0.32, 0.52, p.glow);
        const up = s === 1 ? p.raise : 0;
        arm.scale.y = 1 + up * 0.45;
        arm.rotation.set(mix(p.reach, -2.95 + (still ? 0 : Math.sin(time * 5) * 0.05), up), 0, mix(inward, 0.12, up));
      });
      p.phone.visible = p.glow > 0.4;
      p.skin.emissive.setRGB(0.02 * p.glow, 0.06 * p.glow, 0.14 * p.glow);
    });

    const halfH = Math.tan((camera.fov * Math.PI) / 360) * HANG;
    hangCurtain(halfH * camera.aspect, halfH, time);
    renderer.render(scene, camera);
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    tall = w / h < 0.95;
  };
  new ResizeObserver(resize).observe(canvas);
  addEventListener('pointermove', (e) => { pointer = 0.5 - e.clientX / innerWidth; });
  resize();
  renderer.setAnimationLoop(frame);

  return {
    setView(name) { view = name; },
    setLook(i, look) { const p = people[i]; if (p.look !== look) { p.look = look; p.face.material = faces[look]; } },
    setCrowd(kind) {
      const fit = OUTFIT[kind];
      people.forEach((p, i) => {
        p.body.scale.setScalar(p.size * (fit.size ?? 1));
        p.neck.scale.setScalar(fit.head ?? 1);
        const shirt = fit.shirts ? pick(fit.shirts, Math.floor(noise(i + 150) * 80)) : p.shirt;
        const hair = fit.hairs ? pick(fit.hairs, Math.floor(noise(i + 70) * 60)) : p.hair;
        for (const m of p.clothes) m.material = shirt;
        for (const m of p.locks) m.material = hair;
        for (const [name, group] of Object.entries(p.extras)) group.visible = name === fit.extra;
      });
    },
    setMood(value) { mood = value / 100; },
    ask(i) { asker = i; },
    // Someone near the front and middle, so you can see who is talking to you.
    pickAsker() { const near = people.map((p, i) => i).filter((i) => people[i].row < 2 && Math.abs(people[i].x) < 3); return near[Math.floor(Math.random() * near.length)]; },
    // Where to put a speech bubble, in page pixels. Null when that person is out of view.
    above(i) {
      const v = people[i].neck.getWorldPosition(new THREE.Vector3());
      v.y += people[i].raise > 0.5 ? 0.7 : 0.62;
      v.project(camera);
      const x = (v.x + 1) / 2;
      if (x < now.left + 0.04 || x > now.right - 0.04) return null;
      return { x: x * canvas.clientWidth, y: ((1 - v.y) / 2) * canvas.clientHeight };
    },
  };
}
