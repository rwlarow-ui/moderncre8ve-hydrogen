import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/* ---------------------------------------------------------------------------
   Orbit viewer for the /ops/design model gallery: one model's net parts as
   flat-shaded solids on a floor disc. Drag to turn, scroll to zoom, hover for
   a part. Browser-only (`.client`), and loaded on demand so three.js stays out
   of the Oxygen worker and out of the first page load.
--------------------------------------------------------------------------- */

export type ScenePart = {
  id: string;
  label: string;
  dim: string;
  /** Hex colours: the solid and its edge lines. */
  color: number;
  /** Model space, mm: x across, y front to back, z up. */
  vertices: [number, number, number][];
  faces: number[][];
};

export type SceneView = "side" | "top" | "model";

const DIRECTIONS: Record<SceneView, [number, number, number]> = {
  model: [1, 0.62, 1.25],
  side: [1, 0.04, 0],
  top: [0, 1, 0.001],
};

export function mountModelScene(
  stage: HTMLElement,
  parts: ScenePart[],
  options: {
    edgeColor: number;
    floorColor: number;
    view: SceneView;
    onHover: (part: ScenePart | null) => void;
  },
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%";
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const group = new THREE.Group();
  scene.add(group);
  const edges = new THREE.LineBasicMaterial({
    color: options.edgeColor,
    transparent: true,
    opacity: 0.55,
  });
  const solids = new Map<number, THREE.MeshStandardMaterial>();
  const meshes: THREE.Mesh[] = [];
  for (const part of parts) {
    // Model x, y (front to back), z (up) → x, up, front toward the camera.
    const at = (i: number) => {
      const [x, y, z] = part.vertices[i];
      return [x, z, -y];
    };
    const positions: number[] = [];
    for (const face of part.faces)
      for (let i = 1; i < face.length - 1; i++)
        positions.push(...at(face[0]), ...at(face[i]), ...at(face[i + 1]));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.computeVertexNormals();
    let solid = solids.get(part.color);
    if (!solid) {
      solid = new THREE.MeshStandardMaterial({
        color: part.color,
        roughness: 0.82,
        metalness: 0,
        flatShading: true,
      });
      solids.set(part.color, solid);
    }
    const mesh = new THREE.Mesh(geometry, solid);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = part;
    mesh.add(
      new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 12), edges),
    );
    group.add(mesh);
    meshes.push(mesh);
  }

  const box = new THREE.Box3().setFromObject(group);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  group.position.set(-centre.x, -box.min.y, -centre.z);
  const radius = Math.hypot(size.x, size.y, size.z) / 2;
  const target = new THREE.Vector3(0, size.y / 2, 0);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 2.2, 64),
    new THREE.ShadowMaterial({ opacity: 0.22 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.receiveShadow = true;
  scene.add(shadow);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 1.35, 64),
    new THREE.MeshBasicMaterial({ color: options.floorColor }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -1;
  scene.add(disc);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9b3a8, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3);
  sun.position.set(-radius * 0.5, radius * 3, radius * 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -radius * 1.6,
    right: radius * 1.6,
    top: radius * 1.6,
    bottom: -radius * 1.6,
    near: 1,
    far: radius * 8,
  });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 2;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(
    28,
    4 / 3,
    radius / 20,
    radius * 40,
  );
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(target);
  controls.enablePan = false;
  controls.minDistance = radius * 1.2;
  controls.maxDistance = radius * 8;
  controls.maxPolarAngle = Math.PI / 2 - 0.02;

  const draw = () => renderer.render(scene, camera);
  function setView(view: SceneView) {
    const direction = new THREE.Vector3(...DIRECTIONS[view]).normalize();
    const fit =
      (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) *
      (camera.aspect < 1 ? 1 / camera.aspect : 1);
    camera.position.copy(target).addScaledVector(direction, fit * 1.02);
    controls.update();
    draw();
  }
  function resize() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  }
  controls.addEventListener("change", draw);
  const observer = new ResizeObserver(resize);
  observer.observe(stage);

  const ray = new THREE.Raycaster();
  const point = new THREE.Vector2();
  const move = (e: PointerEvent) => {
    if (e.buttons) return options.onHover(null);
    const r = canvas.getBoundingClientRect();
    point.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -(((e.clientY - r.top) / r.height) * 2 - 1),
    );
    ray.setFromCamera(point, camera);
    const hit = ray.intersectObjects(meshes, false)[0];
    options.onHover(hit ? (hit.object.userData as ScenePart) : null);
  };
  const leave = () => options.onHover(null);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerleave", leave);

  resize();
  setView(options.view);

  return {
    setView,
    dispose() {
      observer.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      controls.dispose();
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        for (const child of mesh.children)
          (child as THREE.LineSegments).geometry.dispose();
      }
      shadow.geometry.dispose();
      disc.geometry.dispose();
      for (const solid of solids.values()) solid.dispose();
      edges.dispose();
      renderer.dispose();
      // Browsers cap live WebGL contexts (about 16): release this one now
      // rather than whenever the canvas is garbage-collected.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
