/* Home-page hero picture: Tesla's 96-page proxy filing fans open once, page 52 slides out, and a magnifying glass
   settles on the quoted line. The whole picture links to the Tesla report.

   The paper and magnifying glass are modelled in Blender (src/assets/hero/filing.glb). three.js is loaded only in the
   browser (dynamic import), so it adds nothing to server rendering. It draws only while something is moving, respects
   prefers-reduced-motion (straight to the final frame), frees GPU resources on unmount, and falls back to a still
   picture if WebGL is unavailable. */
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import modelUrl from "@/assets/hero/filing.glb?url";
import coverUrl from "@/assets/hero/cover.jpg";
import pageUrl from "@/assets/hero/page-52.jpg";
import studioUrl from "@/assets/hero/studio.jpg";
import stillUrl from "@/assets/hero/filing-still.webp";

const TOTAL = 96;
const PAGE = 52;
const PAGE_H = 1.294; // US Letter, width 1
const LENS_R = 0.322;
const ZOOM = 1.28;
const WORDS = { u: 0.5, v: 0.667 }; // centre of the highlighted words on page-52.jpg

type Stop = () => void;

async function mountScene(el: HTMLElement, cancelled: () => boolean): Promise<Stop> {
  const [THREE, { GLTFLoader }] = await Promise.all([import("three"), import("three/examples/jsm/loaders/GLTFLoader.js")]);
  if (cancelled()) return () => {};

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  const release = () => {
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
    renderer.forceContextLoss(); // free the GL context now, not at garbage collection
    renderer.domElement.remove();
  };

  try {
    const textures = new THREE.TextureLoader();
    const load = async (src: string) => {
      const t = track(await textures.loadAsync(src));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const [gltf, cover, print, studio] = await Promise.all([new GLTFLoader().loadAsync(modelUrl), load(coverUrl), load(pageUrl), load(studioUrl)]);
    if (cancelled()) { release(); return () => {}; }
    cover.flipY = print.flipY = false; // glTF texture coordinates start at the top
    studio.mapping = THREE.EquirectangularReflectionMapping;
    const geo = (name: string) => track((gltf.scene.getObjectByName(name) as InstanceType<typeof THREE.Mesh>).geometry);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const fog = new THREE.Fog(0x0a1a38, 4, 7.8);
    scene.fog = fog;
    scene.environment = studio;
    scene.environmentIntensity = 0.9;
    const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 30);

    scene.add(new THREE.HemisphereLight(0xdcebff, 0x1a3560, 1.5));
    const sun = track(new THREE.DirectionalLight(0xffffff, 2.3));
    sun.position.set(-2.2, 3.4, 4.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.2, bottom: -2.2, near: 1, far: 12 });
    sun.shadow.radius = 6;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const world = new THREE.Group();
    const stack = new THREE.Group();
    scene.add(world);
    world.add(stack);
    stack.position.set(0.02, 0.12, -0.75);
    stack.rotation.y = -0.74;

    // Every page except the cover and the one being read.
    const paper = track(new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.3 }));
    const numbers = Array.from({ length: TOTAL }, (_, i) => i + 1).filter((n) => n !== 1 && n !== PAGE);
    const leaves = track(new THREE.InstancedMesh(geo("Leaf"), paper, numbers.length));
    leaves.castShadow = leaves.receiveShadow = true;
    leaves.frustumCulled = false;
    const inStack = new THREE.Color(0x8fa9cc), alternate = new THREE.Color(0x7f9bc2), white = new THREE.Color(0xffffff);
    numbers.forEach((n, i) => leaves.setColorAt(i, n % 2 ? inStack : alternate));
    stack.add(leaves);

    const pageGeo = geo("Page");
    const sheet = (map: InstanceType<typeof THREE.Texture>) => {
      const material = track(new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.3 }));
      const mesh = new THREE.Mesh(pageGeo, material);
      mesh.castShadow = mesh.receiveShadow = true;
      return { mesh, material };
    };
    const front = sheet(cover);
    front.material.color.set(0xb9cce6);
    stack.add(front.mesh);
    const page = sheet(print);
    world.add(page.mesh);

    // The glass shows the same page image, enlarged about the highlighted words. A solid pane behind it keeps the
    // page's own print from showing through.
    const lens = new THREE.Group();
    world.add(lens);
    const rim = track(new THREE.MeshStandardMaterial({ color: 0x27a9ec, roughness: 0.32, metalness: 0.5 }));
    for (const part of ["Ring", "Handle"]) {
      const mesh = new THREE.Mesh(geo(part), rim);
      mesh.castShadow = true;
      lens.add(mesh);
    }
    const disc = track(new THREE.CircleGeometry(LENS_R, 72));
    const at = disc.getAttribute("position"), uv = disc.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) uv.setXY(i, WORDS.u + at.getX(i) / ZOOM, 1 - (WORDS.v + at.getY(i) / ZOOM / PAGE_H));
    const pane = new THREE.Mesh(disc, track(new THREE.MeshBasicMaterial({ color: 0xf7f9fc, fog: false })));
    pane.position.z = -0.004;
    const glassMat = track(new THREE.MeshBasicMaterial({ map: print, transparent: true, fog: false }));
    lens.add(pane, new THREE.Mesh(disc, glassMat));

    const reading = new THREE.Vector3(-0.62, -0.1, 1);
    const readingTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.03, 0.16, 0));
    lens.quaternion.copy(readingTurn);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const smooth = (x: number) => x * x * (3 - 2 * x);
    const from = new THREE.Vector3(), via = new THREE.Vector3(), m = new THREE.Matrix4();
    let open = 0, out = 0, lift = 1, panX = 0, panY = 0, aimX = 0, aimY = 0;

    /** Moves everything one step; returns true while there is still movement to draw. */
    const step = (dt: number) => {
      const ease = (rate: number) => (reduced.matches ? 1 : 1 - Math.exp(-dt * rate));
      open += (1 - open) * ease(2.6);
      if (open > 0.45) out += (1 - out) * ease(3.4);
      if (out > 0.999) out = 1;
      panX += (aimX - panX) * ease(5);
      panY += (aimY - panY) * ease(5);
      world.rotation.set(panY * 0.05, panX * 0.09, 0);

      const gap = 0.0022 + 0.0225 * open;
      const slot = (n: number) => (TOTAL / 2 - n) * gap;
      numbers.forEach((n, i) => leaves.setMatrixAt(i, m.makeTranslation(0, Math.sin(n * 2.4) * 0.003, slot(n))));
      leaves.instanceMatrix.needsUpdate = true;
      front.mesh.position.z = slot(1);

      // The page leaves sideways, clear of the stack, then turns to face the reader.
      const s = smooth(out);
      from.set(0, 0, slot(PAGE)).applyQuaternion(stack.quaternion).add(stack.position);
      via.set(1.95, 0.05, 0).applyQuaternion(stack.quaternion).add(from);
      page.mesh.position.set(0, 0, 0).addScaledVector(from, (1 - s) ** 2).addScaledVector(via, 2 * s * (1 - s)).addScaledVector(reading, s * s);
      page.mesh.quaternion.slerpQuaternions(stack.quaternion, readingTurn, smooth(Math.max(0, (s - 0.3) / 0.7)));
      page.material.color.copy(inStack).lerp(white, s);

      const clear = Math.max(0, (s - 0.8) / 0.2);
      glassMat.opacity = clear;
      lift += (1 - clear - lift) * ease(6);
      lens.position.set(WORDS.u - 0.5, (WORDS.v - 0.5) * PAGE_H, 0.1 + 0.22 * lift).applyQuaternion(readingTurn).add(reading);
      return 1 - open + (1 - out) + lift + Math.abs(aimX - panX) + Math.abs(aimY - panY) > 0.002;
    };

    let raf = 0, last = 0;
    const frame = (now: number) => {
      raf = 0;
      const moving = step(last ? Math.min((now - last) / 1000, 0.05) : 0.016);
      last = moving ? now : 0;
      renderer.render(scene, camera);
      if (moving) wake();
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const fit = Math.max(1, 1.36 / camera.aspect); // step back on narrow screens so nothing is cropped
      camera.position.set(0, 0.38 * fit, 4.75 * fit);
      camera.lookAt(0.06, 0.045, 0);
      fog.near = 4 * fit;
      fog.far = 7.8 * fit;
      camera.updateProjectionMatrix();
      wake();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch" || reduced.matches) return;
      const b = el.getBoundingClientRect();
      aimX = ((e.clientX - b.left) / b.width) * 2 - 1;
      aimY = ((e.clientY - b.top) / b.height) * 2 - 1;
      wake();
    };
    const onLeave = () => { aimX = aimY = 0; wake(); };

    el.appendChild(renderer.domElement);
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave);
    resize();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      release();
    };
  } catch (e) {
    release();
    throw e;
  }
}

export function FilingScene({ className = "" }: { className?: string }) {
  const host = useRef<HTMLAnchorElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "still">("loading");

  useEffect(() => {
    const el = host.current;
    if (!el) return undefined;
    let gone = false;
    let stop: Stop = () => {};
    mountScene(el, () => gone)
      .then((s) => { if (gone) { s(); return; } stop = s; setState("ready"); })
      .catch((e: unknown) => {
        if (import.meta.env.DEV) console.warn("FilingScene: showing the still picture", e);
        if (!gone) setState("still");
      });
    return () => { gone = true; stop(); };
  }, []);

  return (
    <Link ref={host} to="/report/$ticker" params={{ ticker: "TSLA" }}
      aria-label="Open the Tesla report. Picture: a 96-page filing with page 52 under a magnifying glass"
      className={`block [&>canvas]:h-full [&>canvas]:w-full [&>canvas]:transition-opacity [&>canvas]:duration-500 ${state === "ready" ? "" : "[&>canvas]:opacity-0"} ${className}`}>
      {state === "still" && <img src={stillUrl} alt="" className="h-full w-full object-contain" />}
    </Link>
  );
}
