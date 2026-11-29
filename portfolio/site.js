const sections = [...document.querySelectorAll("main section")];
const links = [...document.querySelectorAll("nav a")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 760px)");
let progress = 0;

function updateSection() {
  const top = 0;
  const bounds = sections.map(section => section.getBoundingClientRect().top - top);
  let i = 0;
  while (i < bounds.length - 1 && bounds[i + 1] <= 1) i++;
  const span = (bounds[i + 1] ?? bounds[i]) - bounds[i];
  progress = i + (span ? Math.min(1, Math.max(0, -bounds[i] / span)) : 0);
  const active = '#' + sections[Math.round(progress)].id;
  for (const link of links) {
    if (link.hash === active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
addEventListener("scroll", updateSection, { passive: true });
addEventListener("resize", updateSection);
new ResizeObserver(updateSection).observe(document.querySelector("main"));
updateSection();

async function mountFlower() {
  const T = await import("./vendor/three.module.min.js");
  const canvas = document.querySelector("#scene");
  let renderer;
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (gl) {
    renderer = new T.WebGLRenderer({canvas, context: gl, alpha:true, antialias:true});
    renderer.toneMapping = T.ACESFilmicToneMapping;
  }
  const ctx = renderer ? null : canvas.getContext("2d");
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 40);
  camera.position.z = 12;
  const anchor = new T.Group();
  const flower = new T.Group();
  scene.add(anchor);
  anchor.add(flower);
  scene.add(new T.HemisphereLight(0xffe5dc, 0x45132d, 1.5));
  for (const [x, y, z, color, strength] of [[-4,5,6,0xffe4d4,3],[3,3,-3,0xff384e,5],[3,-2,5,0xfc7bb3,1.4]]) {
    const light = new T.DirectionalLight(color,strength);
    light.position.set(x,y,z);
    scene.add(light);
  }
  const lacquer = new T.MeshPhysicalMaterial({
    color:0xc00d32, roughness:.31, metalness:.14, clearcoat:1,
    clearcoatRoughness:.19, side:T.DoubleSide
  });
  const filament = new T.MeshStandardMaterial({color:0xdf314b, roughness:.36});
  const tip = new T.SphereGeometry(.028, 9, 7);
  const stem = new T.CatmullRomCurve3([
    new T.Vector3(0,-3.5,.015),new T.Vector3(0,-1.25,0),
    new T.Vector3(0,-.51,.05),new T.Vector3(0,0,0)
  ]);
  flower.add(new T.Mesh(new T.TubeGeometry(stem,24,.035,10,false), lacquer));

  function makePetal(angle, layer, seed) {
    const positions = [], indices = [];
    const length = .74 + .23 * layer + .12 * Math.sin(seed * 2);
    const rows = renderer ? 48 : 32, columns = renderer ? 6 : 2;
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      // High crown, outward arch and pendant skirt share a narrow attachment.
      const arch = Math.sin(Math.PI * t);
      const radius = .035 + length * ((.5 + .08 * layer) * t + .53 * arch);
      const angleAtRow = angle + (.38 + .18 * Math.cos(seed)) * t + .4 * t * t;
      const height = [.64,.41,.23][layer] * arch + [.57,.10,-.84][layer] * t
        + .08 * Math.sin(seed * 3) * t;
      const width = (.095 + .024 * layer) * (.17 + .83 * Math.sin(Math.PI * t * .94) ** .55);
      const twist = -.35 + 2.15 * t + .34 * Math.sin(seed);
      for (let col = 0; col <= columns; col++) {
        const across = 2 * col / columns - 1;
        const radial = radius + across * width * Math.sin(twist);
        const side = across * width * Math.cos(twist);
        positions.push(radial * Math.cos(angleAtRow) - side * Math.sin(angleAtRow),
          height + .034 * across ** 2 * Math.sin(Math.PI * t) + .06 * across * Math.sin(6*t),
          radial * Math.sin(angleAtRow) + side * Math.cos(angleAtRow));
        if (row < rows && col < columns) {
          const i = row * (columns + 1) + col;
          const next = i + columns + 1;
          indices.push(i, next, i+1, i+1, next, next+1);
        }
      }
    }
    const surface = new T.BufferGeometry();
    surface.setAttribute("position", new T.Float32BufferAttribute(positions,3));
    surface.setIndex(indices);
    surface.computeVertexNormals();
    return new T.Mesh(surface,lacquer);
  }
  for (let i=0; i<33; i++) {
    const angle = i * Math.PI * (3-Math.sqrt(5));
    flower.add(makePetal(angle, Math.floor(i/11), i));
    if (i >= 22) continue;
    const point = (r,y,bend) => new T.Vector3(r*Math.cos(angle+bend), y, r*Math.sin(angle+bend));
    const end = point(1.75 + .22*Math.sin(i*2.6), -.22 + .17*Math.cos(i*1.6), .35);
    const curve = new T.CatmullRomCurve3([point(.05,0,0),point(.58,.28,.06),point(1.16,.26,.21),end]);
    flower.add(new T.Mesh(new T.TubeGeometry(curve,renderer ? 26 : 13,.008,renderer ? 6 : 3,false),filament));
    const anther = new T.Mesh(tip, lacquer);
    anther.position.copy(end);
    anther.scale.set(.68,2.4,.68);
    anther.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),curve.getTangent(1));
    flower.add(anther);
  }

  // Scroll moves the outer group. Mouse motion rotates the inner group at its origin.
  const widePoses = [[0,.12,.82,.08],[0,0,.38,1.55],[0,.29,.24,1.48],[0,.84,.23,1.45],[.61,.12,.71,.16],[0,1.04,.7,1.64]];
  const compactPoses = [[0,.12,.38,.10],[.48,.53,.31,.85],[.46,.54,.32,.94],[.40,.54,.35,.5],[.40,.54,.36,.32],[0,.98,.36,1.64]];
  let aspect = 1, x = 0, y = 0;
  function resize() {
    aspect = innerWidth / innerHeight;
    camera.left = -2*aspect;
    camera.right = 2*aspect;
    camera.updateProjectionMatrix();
    if (renderer) {
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
      renderer.setSize(innerWidth,innerHeight,false);
    } else {
      canvas.width = innerWidth;
      canvas.height = innerHeight;
    }
  }
  resize();
  addEventListener("resize",resize);

  // Project the same rotating mesh on devices that cannot create a WebGL context.
  const faces = [];
  const vertices = new Map();
  if (ctx) {
    flower.traverse(mesh => {
      if (!mesh.isMesh) return;
      const points = mesh.geometry.attributes.position;
      const projected = Array.from({length:points.count},()=>new T.Vector3());
      vertices.set(mesh, projected);
      const index = mesh.geometry.index.array;
      for (let i = 0; i < index.length; i += 3) {
        const [a,b,c] = [projected[index[i]], projected[index[i+1]], projected[index[i+2]]];
        faces.push({a,b,c, warm:mesh.material === filament,z:0});
      }
    });
  }
  const u = new T.Vector3(), v = new T.Vector3(), normal = new T.Vector3();
  const lightDir = new T.Vector3(-.48,.56,.68).normalize();
  function renderSoftware() {
    if (!ctx) return;
    scene.updateMatrixWorld(true);
    for (const [mesh, points] of vertices) {
      const position = mesh.geometry.attributes.position;
      points.forEach((point, i)=>point.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld));
    }
    for (const face of faces) face.z = face.a.z + face.b.z + face.c.z;
    faces.sort((a,b)=>a.z-b.z);
    const unit = canvas.height/4, cx = canvas.width/2, cy = canvas.height/2;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    for (const {a,b,c,warm} of faces) {
      normal.crossVectors(u.subVectors(b,a),v.subVectors(c,a)).normalize();
      if (normal.z < 0) normal.negate();
      const shine = Math.max(0,normal.dot(lightDir));
      const specular = shine ** 14;
      const red = Math.min(255,99+130*shine+45*specular);
      const tone = warm ? 42 : 9;
      ctx.fillStyle = 'rgb('+red+' '+(tone+49*shine+105*specular)+' '+(tone+38*shine+100*specular)+')';
      ctx.beginPath();
      ctx.moveTo(cx+a.x*unit,cy-a.y*unit);
      ctx.lineTo(cx+b.x*unit,cy-b.y*unit);
      ctx.lineTo(cx+c.x*unit,cy-c.y*unit);
      ctx.fill();
    }
  }
  let spin = 0;
  let drag = null;
  addEventListener("pointerdown", event => {
    if (event.button !== 0 || event.target.closest("a, summary, button")) return;
    drag = {id:event.pointerId, x:event.clientX, start:spin};
  });
  addEventListener("pointermove", event => {
    if (drag?.id === event.pointerId) spin = drag.start + (event.clientX - drag.x) * .019;
  });
  addEventListener("pointerup", event => {
    if (drag?.id !== event.pointerId) return;
    if (Math.abs(event.clientX - drag.x) < 4) spin += event.clientX < innerWidth / 2 ? -.55 : .55;
    drag = null;
  });
  addEventListener("pointercancel", () => { drag = null; });
  addEventListener("blur", () => { drag = null; });
  let lastFrame = -Infinity;
  function frame(now) {
    if (!renderer) {
      requestAnimationFrame(frame);
      if (now-lastFrame < 32) return;
      lastFrame = now;
    }
    const poses = compact.matches ? compactPoses : widePoses;
    const p = motion.matches ? Math.round(progress) : progress;
    const index = Math.floor(p);
    const next = Math.min(index+1,poses.length-1);
    const mix = T.MathUtils.smoothstep(p-index,0,1);
    const at = k => T.MathUtils.lerp(poses[index][k],poses[next][k],mix);
    anchor.position.set(at(0)*2*aspect,at(1)*2,0);
    anchor.scale.setScalar(at(2));
    anchor.rotation.x = at(3);

    flower.rotation.y += ((motion.matches ? 0 : now * .000085) + spin - flower.rotation.y) * .22;
    flower.rotation.x = motion.matches ? 0 : 0;
    if (renderer) renderer.render(scene,camera);
    else renderSoftware();
    if (!canvas.dataset.rendered) canvas.dataset.rendered = renderer ? "webgl" : "canvas";
  }
  if (renderer) renderer.setAnimationLoop(frame);
  else requestAnimationFrame(frame);
}
mountFlower().catch(error => console.warn("Flower scene unavailable",error));

const opening = document.querySelector(".opening");
const counter = opening.querySelector("output");
const started = performance.now();
function reveal(now) {
  const fraction = Math.min(1,(now-started)/1100);
  counter.value = String(Math.round(100*fraction));
  if (fraction < 1 && !motion.matches) requestAnimationFrame(reveal);
  else opening.classList.add("reveal");
}
requestAnimationFrame(reveal);
