/* Home-page hero: a live 3D scene behind the headline.
   A ProxyLens lens ring hangs over a slowly turning network of directors and boards. Nodes brighten as they pass
   inside the lens, and every few seconds one link inside it lights up red: a conflict found. Sparks run along a
   thread through the ring, and the camera drifts with the pointer.

   Plain three.js, loaded only in the browser (dynamic import), so it adds nothing to server rendering.
   Respects prefers-reduced-motion (one still frame), pauses when off-screen or in a background tab,
   and cleans up all GPU resources on unmount. If WebGL is unavailable the hero keeps its gradient. */
import { useEffect, useRef } from "react";

const CYAN = 0x38bdf8;
const RED = 0xef4444;
const NODES = 90;
const LINK_DIST = 2.6;
const LENS_R = 3.1;

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function HeroScene({ className = "" }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};

    import("three").then((THREE) => {
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch (e) {
        if (import.meta.env.DEV) console.warn("HeroScene: WebGL unavailable", e);
        return; // no WebGL: keep the CSS gradient
      }
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setClearColor(0x000000, 0);
      el.appendChild(renderer.domElement);
      renderer.domElement.setAttribute("aria-hidden", "true");

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x0b1220, 0.045);
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 0, 15);
      const world = new THREE.Group();
      scene.add(world);

      // Soft round sprite for points.
      const dot = document.createElement("canvas");
      dot.width = dot.height = 64;
      const g = dot.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,255,255,1)");
      grad.addColorStop(0.25, "rgba(255,255,255,0.85)");
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      const sprite = new THREE.CanvasTexture(dot);

      const disposables: { dispose: () => void }[] = [sprite];
      const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

      // ---- Network of directors / boards ----
      const r = rng(11);
      const base: InstanceType<typeof THREE.Vector3>[] = [];
      for (let i = 0; i < NODES; i++) {
        // flattened sphere shell so the network reads as a web behind the lens
        const u = r() * Math.PI * 2, v = Math.acos(2 * r() - 1), rad = 4 + r() * 3.5;
        base.push(new THREE.Vector3(Math.sin(v) * Math.cos(u) * rad * 1.25, Math.cos(v) * rad * 0.8, Math.sin(v) * Math.sin(u) * rad));
      }
      const links: [number, number][] = [];
      for (let i = 0; i < NODES; i++)
        for (let j = i + 1; j < NODES; j++)
          if (base[i]!.distanceTo(base[j]!) < LINK_DIST && links.length < 220) links.push([i, j]);

      const net = new THREE.Group();
      world.add(net);
      const linkPos = new Float32Array(links.length * 6);
      links.forEach(([a, b], k) => {
        linkPos.set([base[a]!.x, base[a]!.y, base[a]!.z, base[b]!.x, base[b]!.y, base[b]!.z], k * 6);
      });
      const linkGeo = track(new THREE.BufferGeometry());
      linkGeo.setAttribute("position", new THREE.BufferAttribute(linkPos, 3));
      const linkMat = track(new THREE.LineBasicMaterial({ color: CYAN, transparent: true, opacity: 0.22, depthWrite: false }));
      net.add(new THREE.LineSegments(linkGeo, linkMat));

      const nodePos = new Float32Array(NODES * 3);
      base.forEach((p, i) => nodePos.set([p.x, p.y, p.z], i * 3));
      const nodeCol = new Float32Array(NODES * 3);
      const nodeSize = new Float32Array(NODES);
      const nodeGeo = track(new THREE.BufferGeometry());
      nodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePos, 3));
      nodeGeo.setAttribute("color", new THREE.BufferAttribute(nodeCol, 3));
      nodeGeo.setAttribute("size", new THREE.BufferAttribute(nodeSize, 1));
      const nodeMat = track(new THREE.ShaderMaterial({
        uniforms: { map: { value: sprite }, scale: { value: 1 } },
        vertexShader: `attribute float size; attribute vec3 color; varying vec3 vColor; uniform float scale;
          void main(){ vColor=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale*(70.0/-mv.z); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform sampler2D map; varying vec3 vColor;
          void main(){ vec4 t=texture2D(map,gl_PointCoord); if(t.a<0.02) discard; gl_FragColor=vec4(vColor,t.a); }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      net.add(new THREE.Points(nodeGeo, nodeMat));

      // The "conflict" link: one segment drawn on top in red, moved to a new link inside the lens every few seconds.
      const hotGeo = track(new THREE.BufferGeometry());
      hotGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      const hotMat = track(new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0, depthWrite: false }));
      const hotLine = new THREE.LineSegments(hotGeo, hotMat);
      net.add(hotLine);
      let hot: [number, number] | null = null;
      let hotT = 0;

      // ---- The lens (magnifier, like the logo) ----
      const lens = new THREE.Group();
      lens.position.set(0, 0, 2);
      world.add(lens);
      const ringMat = track(new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.9 }));
      lens.add(new THREE.Mesh(track(new THREE.TorusGeometry(LENS_R, 0.06, 16, 180)), ringMat));
      const haloMat = track(new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
      lens.add(new THREE.Mesh(track(new THREE.TorusGeometry(LENS_R, 0.28, 16, 180)), haloMat));
      const outerMat = track(new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.25 }));
      const outer = new THREE.Mesh(track(new THREE.TorusGeometry(LENS_R + 0.55, 0.012, 8, 200)), outerMat);
      lens.add(outer);
      const ticks = new THREE.Group();
      const tickGeo = track(new THREE.BoxGeometry(1, 0.035, 0.035));
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const t = new THREE.Mesh(tickGeo, outerMat);
        t.scale.x = i % 6 === 0 ? 0.42 : 0.18;
        t.position.set(Math.cos(a) * (LENS_R + 0.55), Math.sin(a) * (LENS_R + 0.55), 0);
        t.rotation.z = a;
        ticks.add(t);
      }
      lens.add(ticks);
      const glassMat = track(new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.035, depthWrite: false }));
      lens.add(new THREE.Mesh(track(new THREE.CircleGeometry(LENS_R, 96)), glassMat));
      const handle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.2, 3, 24)), ringMat);
      handle.position.set(Math.cos(-Math.PI / 4) * (LENS_R + 1.55), Math.sin(-Math.PI / 4) * (LENS_R + 1.55), 0);
      handle.rotation.z = Math.PI / 4;
      lens.add(handle);

      // ---- Thread with sparks running through the ring ----
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-16, -5, -10), new THREE.Vector3(-6, -1.5, -3), new THREE.Vector3(0, 0, 2),
        new THREE.Vector3(5, 1.2, 6), new THREE.Vector3(14, 3, 9),
      ], false, "centripetal");
      const threadMat = track(new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.18, depthWrite: false }));
      world.add(new THREE.Mesh(track(new THREE.TubeGeometry(curve, 200, 0.02, 6, false)), threadMat));
      const SPARKS = 46;
      const sparkPos = new Float32Array(SPARKS * 3);
      const sparkCol = new Float32Array(SPARKS * 3).fill(1);
      const sparkSize = new Float32Array(SPARKS);
      const sparkGeo = track(new THREE.BufferGeometry());
      sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
      sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3));
      sparkGeo.setAttribute("size", new THREE.BufferAttribute(sparkSize, 1));
      for (let i = 0; i < SPARKS; i++) sparkCol.set([0.73, 0.9, 0.99], i * 3);
      world.add(new THREE.Points(sparkGeo, nodeMat));

      // ---- Layout, input, loop ----
      const pointer = { x: 0, y: 0 };
      const onMove = (e: PointerEvent) => {
        const b = el.getBoundingClientRect();
        pointer.x = ((e.clientX - b.left) / b.width) * 2 - 1;
        pointer.y = ((e.clientY - b.top) / b.height) * 2 - 1;
      };
      window.addEventListener("pointermove", onMove, { passive: true });

      const resize = () => {
        const w = el.clientWidth, h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        const wide = w >= 1100 && w / h > 1.2; // room beside the headline
        // Wide screens: scene sits right of the headline. Tablets and phones: centred, further back, faded behind the text.
        world.position.set(wide ? 5.4 : 0, wide ? -0.2 : 1.5, wide ? 0 : -6);
        world.scale.setScalar(wide ? 0.88 : 1);
        el.style.opacity = wide ? "1" : "0.45"; // stay behind the text on phones
        nodeMat.uniforms["scale"]!.value = renderer.getPixelRatio() * (h / 700);
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      const tmp = new THREE.Vector3();
      const cyan = new THREE.Color(CYAN), white = new THREE.Color(0xe0f2fe), red = new THREE.Color(RED), dim = new THREE.Color(0x1e4e74);
      const c = new THREE.Color();
      const clock = new THREE.Clock();
      let visible = true;
      let raf = 0;

      const pickConflict = () => {
        // a link whose midpoint is currently inside the lens
        const inside = links.filter(([a, b]) => {
          tmp.copy(base[a]!).add(base[b]!).multiplyScalar(0.5).applyMatrix4(net.matrixWorld).sub(lens.getWorldPosition(new THREE.Vector3()));
          return Math.hypot(tmp.x, tmp.y) < LENS_R * 0.8;
        });
        const pool = inside.length ? inside : links;
        hot = pool[Math.floor(Math.random() * pool.length)] ?? null;
        hotT = 0;
      };

      const frame = () => {
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        net.rotation.y += dt * 0.06;
        net.rotation.x = Math.sin(t * 0.13) * 0.12;
        lens.rotation.y = Math.sin(t * 0.35) * 0.22;
        lens.rotation.x = Math.sin(t * 0.27) * 0.1;
        ticks.rotation.z -= dt * 0.08;
        outer.rotation.z += dt * 0.03;
        camera.position.x += (pointer.x * 1.2 - camera.position.x) * 0.03;
        camera.position.y += (-pointer.y * 0.8 - camera.position.y) * 0.03;
        camera.lookAt(0, world.position.y * 0.5, 0);
        world.updateMatrixWorld();

        // Brighten nodes inside the lens.
        const lensPos = lens.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < NODES; i++) {
          tmp.copy(base[i]!).applyMatrix4(net.matrixWorld).sub(lensPos);
          const d = Math.hypot(tmp.x, tmp.y);
          const k = THREE.MathUtils.clamp(1 - (d - LENS_R * 0.75) / (LENS_R * 0.5), 0, 1);
          const isHot = hot && (hot[0] === i || hot[1] === i) && hotT < 3.2;
          c.copy(dim).lerp(cyan, 0.35 + 0.65 * k).lerp(white, k * 0.35);
          if (isHot) c.lerp(red, Math.min(1, hotT * 2) * (hotT > 2.6 ? (3.2 - hotT) / 0.6 : 1));
          nodeCol.set([c.r, c.g, c.b], i * 3);
          nodeSize[i] = (0.55 + 0.75 * k + (isHot ? 0.6 : 0)) * (1 + 0.12 * Math.sin(t * 2 + i));
        }
        nodeGeo.attributes["color"]!.needsUpdate = true;
        nodeGeo.attributes["size"]!.needsUpdate = true;

        // Conflict pulse: fade in, hold, fade out, then pick another.
        hotT += dt;
        if (!hot || hotT > 4.2) pickConflict();
        if (hot) {
          const [a, b] = hot;
          (hotGeo.attributes["position"] as InstanceType<typeof THREE.BufferAttribute>).set(
            [base[a]!.x, base[a]!.y, base[a]!.z, base[b]!.x, base[b]!.y, base[b]!.z]);
          hotGeo.attributes["position"]!.needsUpdate = true;
          hotMat.opacity = hotT < 0.5 ? hotT * 1.8 : hotT < 2.6 ? 0.9 : Math.max(0, 0.9 - (hotT - 2.6) * 1.5);
        }

        for (let i = 0; i < SPARKS; i++) {
          const f = (i / SPARKS + t * 0.025) % 1;
          curve.getPoint(f, tmp);
          sparkPos.set([tmp.x, tmp.y, tmp.z], i * 3);
          sparkSize[i] = 0.35 + 0.25 * Math.sin(t * 3 + i * 1.7);
        }
        sparkGeo.attributes["position"]!.needsUpdate = true;
        sparkGeo.attributes["size"]!.needsUpdate = true;

        renderer.render(scene, camera);
      };

      const loop = () => {
        raf = 0;
        if (!visible || document.hidden) return;
        frame();
        raf = requestAnimationFrame(loop);
      };
      const start = () => { if (!raf && !reduced) { clock.getDelta(); raf = requestAnimationFrame(loop); } };

      if (reduced) {
        net.rotation.y = 0.6;
        hot = null;
        frame();
        pickConflict();
        hotT = 1;
        frame(); // one still frame with a conflict shown
      } else start();

      const io = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) start(); });
      io.observe(el);
      const onVis = () => { if (!document.hidden) start(); };
      document.addEventListener("visibilitychange", onVis);

      cleanup = () => {
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        window.removeEventListener("pointermove", onMove);
        document.removeEventListener("visibilitychange", onVis);
        disposables.forEach((d) => d.dispose());
        renderer.dispose();
        renderer.forceContextLoss(); // free the GL context now, not at garbage collection
        renderer.domElement.remove();
      };
    }).catch((e) => { if (import.meta.env.DEV) console.warn("HeroScene: failed to load three.js", e); });

    return () => { disposed = true; cleanup(); };
  }, []);

  return <div ref={host} aria-hidden style={{ opacity: 0 }} className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 [&>canvas]:!h-full [&>canvas]:!w-full ${className}`} />;
}
