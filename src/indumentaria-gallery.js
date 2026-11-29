import {
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  AmbientLight,
  AnimationMixer,
  DirectionalLight,
  HemisphereLight,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { drawPrice, images } from './indumentaria-precios.js';

const LEAD = 0.13;   // parte del recorrido que pasa antes de que asome la primera foto

const C = {
  radius: 5,
  step: 0.535,
  pitch: -1.225493061807594,
  tiltX: 0.05,
  baseY: -4.4,
  cardWidth: 2.56,
  cardHeight: 3.56,
  bank: 0.25,
  guideRadius: 1.02,
  guideLength: 0.5,
  guideHeight: 1.15,
  fov: 65,
  camY: 2.65,
  camZ: 9.35,
  lookAtY: 3.8,
};

const mobileLayout = window.matchMedia('(max-width: 760px)').matches;
const L = mobileLayout ? { ...C, radius: 4.3, step: 0.9, cardWidth: 3.6, cardHeight: 5.2 } : C;
const stripWidth = 2 * L.radius * L.guideRadius * 1.12;

function containTexture(image, price, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1068;
  const ctx = canvas.getContext('2d');
  const paint = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!image.complete || !image.naturalWidth) return;
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    if (price) drawPrice(ctx, price);
  };
  paint();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  texture.userData.repaint = () => { paint(); texture.needsUpdate = true; };
  return texture;
}

export function mountApparelGallery() {
  const root = document.getElementById('indumentaria');
  const stage = document.getElementById('apparel-stage');
  const canvas = document.getElementById('apparel-canvas');
  const topTitle = document.querySelector('.apparel-title-top');
  const bottomTitle = document.querySelector('.apparel-title-bottom');
  const middleTitle = document.querySelector('.apparel-title-middle');
  if (!root || !stage || !canvas) return () => {};

  const scene = new Scene();
  const camera = new PerspectiveCamera(L.fov, 1, 0.1, 60);
  camera.position.set(0, L.camY, L.camZ);
  camera.lookAt(0, L.lookAtY, 0);
  const rig = new Group();
  const tilt = new Group();
  const spin = new Group();
  const guides = new Group();
  tilt.rotation.x = L.tiltX;
  tilt.position.y = L.baseY;
  tilt.add(spin, guides);
  rig.add(tilt);
  scene.add(rig);

  let renderer;
  let meshes = [];
  let textures = [];
  let visible = false;
  let destroyed = false;
  let progress = 0;
  let goal = 0;
  let easeRaf = 0;
  let travelFrom = 0;
  let spinBase = 0;
  let travelTo = 0;
  let raf = 0;
  let batRaf = 0;
  let batHolder = null;
  let batAngle = 0;
  const pointer = new Vector2();
  const raycaster = new Raycaster();

  function cardCenter(angle, midY) {
    return new Vector3(L.radius * Math.sin(angle), angle * L.pitch - midY, L.radius * Math.cos(angle));
  }

  function makeGeometry(angle, midY) {
    const geometry = new PlaneGeometry(L.cardWidth, L.cardHeight, 32, 8);
    const positions = geometry.attributes.position;
    const bank = Math.atan2(L.pitch, L.radius) * L.bank;
    const center = cardCenter(angle, midY);
    for (let i = 0; i < positions.count; i++) {
      const theta = angle + positions.getX(i) / L.radius;
      const y = positions.getY(i);
      const radius = L.radius - y * Math.sin(bank);
      positions.setXYZ(i,
        radius * Math.sin(theta) - center.x,
        theta * L.pitch - midY + y * Math.cos(bank) - center.y,
        radius * Math.cos(theta) - center.z);
    }
    return geometry;
  }

  function draw() {
    if (!renderer || !visible || destroyed) return;
    const travel = MathUtils.lerp(travelFrom, travelTo, progress);
    spin.rotation.y = spinBase + travel;
    spin.position.y = L.pitch * travel;
    const guideTravel = MathUtils.lerp(travelFrom, travelTo, 1 - progress);
    guides.rotation.y = spinBase + guideTravel;
    guides.position.y = L.pitch * guideTravel;

    let hovered = -1;
    if (stage.matches(':hover') && window.matchMedia('(hover: hover)').matches) {
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(meshes, false)[0];
      hovered = hit ? meshes.indexOf(hit.object) : -1;
    }
    meshes.forEach((mesh, index) => {
      const scale = mesh.userData.scale + ((index === hovered ? 1.05 : 1) - mesh.userData.scale) * 0.2;
      mesh.userData.scale = scale;
      mesh.scale.setScalar(scale);
    });
    if (batHolder) {
      // Siempre de perfil a la cámara (contrarresta el giro de la espiral). En la parte trasera del carrusel las fotos
      // van en sentido contrario: ahí el murciélago se da la vuelta (180°) para seguir mirando hacia donde avanza.
      const c = Math.cos(batAngle + spin.rotation.y);
      const t = Math.min(1, Math.max(0, (c + 0.35) / 0.7));
      const flip = Math.PI * (t * t * (3 - 2 * t));   // de frente mira a la izquierda; atrás se da la vuelta
      batHolder.rotation.y = -spin.rotation.y + flip;
    }
    renderer.render(scene, camera);
  }

  function requestDraw() {
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); });
  }

  // Las fotos siguen al scroll con suavidad (sin saltos al deslizar rápido en el teléfono).
  function setProgress() {
    const distance = Math.max(1, root.offsetHeight - stage.clientHeight);
    goal = MathUtils.clamp(-root.getBoundingClientRect().top / distance, 0, 1);
    if (!visible) progress = goal;
    if (easeRaf) return;
    let prev = performance.now();
    const step = (now) => {
      const dt = Math.min(0.25, Math.max(0, now - prev) / 1000); prev = now;
      progress += (goal - progress) * (1 - Math.exp(-dt * 5));
      if (Math.abs(goal - progress) < 0.0004) progress = goal;
      apply();
      easeRaf = progress === goal ? 0 : requestAnimationFrame(step);
    };
    easeRaf = requestAnimationFrame(step);
  }

  function apply() {
    if (topTitle && bottomTitle) {
      const fade = 0.28 + 0.72 * Math.sin(Math.PI * progress);
      const travel = (0.62 - progress * 1.24) * stage.clientWidth;
      topTitle.style.opacity = String(fade);
      topTitle.style.transform = `translate3d(calc(-50% + ${travel}px), 0, 0)`;
      bottomTitle.style.opacity = String(fade);
      bottomTitle.style.transform = `translate3d(calc(-50% - ${travel}px), 0, 0)`;
    }
    if (middleTitle) middleTitle.style.opacity = String(0.45 + 0.55 * Math.sin(Math.PI * progress));
    requestDraw();
  }

  function resize() {
    if (!renderer || !stage.clientWidth || !stage.clientHeight) return;
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    const visibleWidth = 2 * Math.tan((L.fov * Math.PI) / 360) * camera.aspect * L.camZ;
    const scale = mobileLayout
      ? Math.min(1, Math.max(visibleWidth / stripWidth, 0.82))
      : Math.min(1, visibleWidth / stripWidth);
    rig.scale.setScalar(scale);
    rig.position.y = L.lookAtY * (1 - scale);
    // Primero se ven solo los títulos; después entran las fotos desde abajo y la última sale al terminar la sección.
    const half = Math.tan((L.fov * Math.PI) / 360) * (L.camZ - L.radius * scale);
    const edge = half + L.cardHeight * scale * 0.4;
    const span = images.length * L.step;               // ángulo entre la primera foto y la última (el murciélago)
    const travelAt = (worldY) => ((worldY - rig.position.y) / scale - L.baseY) / L.pitch + span / 2;
    const enter = travelAt(L.lookAtY - half - L.cardHeight * scale * 0.55);   // primera foto justo bajo la pantalla
    travelTo = travelAt(L.lookAtY + edge) - span;
    travelFrom = enter + (enter - travelTo) * LEAD;
    spinBase = 0.45 - travelAt(L.lookAtY - half * 0.6);                        // la primera foto llega casi de frente
    requestDraw();
  }

  function onPointerMove(event) {
    const rect = stage.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
    requestDraw();
  }

  function setVisible() {
    visible = true;
    requestDraw();
  }

  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestDraw();
  }, { threshold: 0.01 });
  intersection.observe(root);
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);
  window.addEventListener('scroll', setProgress, { passive: true });
  window.addEventListener('resize', setProgress, { passive: true });
  stage.addEventListener('pointermove', onPointerMove);
  stage.addEventListener('pointerleave', requestDraw);
  window.addEventListener('pageshow', setVisible);

  async function initialize() {
    try {
      await Promise.race([document.fonts.load('138px "Bebas Neue"'), new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
      // La galería aparece enseguida y cada foto se pinta en cuanto llega (importante con internet lento).
      const loaded = images.map(({ src, alt, price }) => {
        const image = new Image();
        image.decoding = 'async';
        image.src = src;
        return { image, alt, price };
      });
      if (destroyed) return;
      renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = SRGBColorSpace;
      const count = loaded.length + 1;             // + el murciélago, que va como una última "foto" de la espiral
      const span = (count - 1) * L.step;
      const midY = span / 2 * L.pitch;
      const maxAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      textures = loaded.map(({ image, price }) => {
        const texture = containTexture(image, price, renderer);
        texture.anisotropy = maxAnisotropy;
        const ready = () => { if (!destroyed) { texture.userData.repaint(); requestDraw(); } };
        if (image.complete && image.naturalWidth) ready(); else image.addEventListener('load', ready, { once: true });
        return texture;
      });
      meshes = loaded.map(({ alt, price }, index) => {
        const angle = index * L.step;
        const geometry = makeGeometry(angle, midY);
        const material = new MeshBasicMaterial({ map: textures[index], transparent: true, alphaTest: 0.015, side: DoubleSide, forceSinglePass: true });
        // vista por detrás, la foto (y su precio) no se ve en espejo
        material.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
            'diffuseColor *= texture2D( map, gl_FrontFacing ? vMapUv : vec2( 1.0 - vMapUv.x, vMapUv.y ) );');
        };
        const mesh = new Mesh(geometry, material);
        mesh.position.copy(cardCenter(angle, midY));
        mesh.userData = { alt: price ? `${alt}, ${price} Bs` : alt, scale: 1 };
        spin.add(mesh);
        return mesh;
      });

      // murciélago 3D: se acomoda en la espiral detrás de la última foto, de cara hacia afuera como las demás
      scene.add(new AmbientLight(0xffffff, 0.45), new HemisphereLight(0xffffff, 0x222222, 0.7));
      const key = new DirectionalLight(0xffffff, 1.5); key.position.set(-3, 5, 8); scene.add(key);
      const rimL = new DirectionalLight(0xffffff, 1.1); rimL.position.set(4, 2, -6); scene.add(rimL);
      new GLTFLoader().loadAsync('/bat/murcielago.glb').then((gltf) => {
        if (destroyed) return;
        const angle = (count - 1) * L.step;
        const holder = new Group();
        holder.position.copy(cardCenter(angle, midY));
        const bat = gltf.scene;
        bat.scale.setScalar((L.cardWidth * (mobileLayout ? 0.68 : 1.05)) / 1.83);
        // De perfil (lado derecho), cuerpo horizontal y cabeza hacia la derecha: las alas quedan de canto y solo se ven al batir
        bat.rotation.set(Math.PI / 2, 0, -Math.PI / 2, 'XYZ');
        batHolder = holder; batAngle = angle;
        bat.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
        holder.add(bat); spin.add(holder);
        const mixer = new AnimationMixer(bat);
        const clip = gltf.animations.find((c) => c.name === 'Volar') || gltf.animations[0];
        if (clip) mixer.clipAction(clip).play();
        let prev = performance.now();
        const batTick = (now) => {
          if (destroyed) return;
          batRaf = requestAnimationFrame(batTick);
          const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
          if (!visible) return;
          mixer.update(dt); draw();
        };
        batRaf = requestAnimationFrame(batTick);
      }).catch(() => {});

      const start = -((L.guideLength - 1) * span) / 2;
      const end = span - start;
      const edgeY = (L.cardHeight / 2) * L.guideHeight;
      const guideMaterial = new LineBasicMaterial({ color: '#c90020', transparent: true, opacity: 0.28 });
      for (const y of [edgeY, -edgeY]) {
        const points = [];
        for (let t = start; t <= end; t += 0.03) {
          points.push(new Vector3(L.radius * L.guideRadius * Math.sin(t), t * L.pitch - midY + y, L.radius * L.guideRadius * Math.cos(t)));
        }
        guides.add(new Line(new BufferGeometry().setFromPoints(points), guideMaterial));
      }
      resize();
      progress = goal;
      root.classList.add('is-ready');
      setProgress();
    } catch (error) {
      console.error('No se pudo iniciar la galería de indumentaria:', error);
      root.classList.add('is-unavailable');
    }
  }

  initialize();
  setProgress();
  return () => {
    destroyed = true;
    if (raf) cancelAnimationFrame(raf);
    if (batRaf) cancelAnimationFrame(batRaf);
    if (easeRaf) cancelAnimationFrame(easeRaf);
    intersection.disconnect();
    resizeObserver.disconnect();
    window.removeEventListener('scroll', setProgress);
    window.removeEventListener('resize', setProgress);
    stage.removeEventListener('pointermove', onPointerMove);
    stage.removeEventListener('pointerleave', requestDraw);
    window.removeEventListener('pageshow', setVisible);
    if (renderer) {
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof Line) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
          else object.material.dispose();
        }
      });
      textures.forEach((texture) => texture.dispose());
      renderer.dispose();
    }
  };
}

