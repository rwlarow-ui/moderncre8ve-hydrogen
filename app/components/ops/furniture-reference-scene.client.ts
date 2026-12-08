import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/* ---------------------------------------------------------------------------
   Orbit viewer for one of the owner's reference GLBs on /ops/design. The
   files are prepared by `scripts/furniture-reference-glb.mjs`: metres, on
   the floor at y = 0, front toward +Z, meshopt-compressed. Browser-only
   (`.client`) and loaded on demand, like the parametric model scene.
--------------------------------------------------------------------------- */

export type ReferenceView = "front" | "side" | "top" | "model";

const DIRECTIONS: Record<ReferenceView, [number, number, number]> = {
  model: [1, 0.62, 1.25],
  front: [0, 0.12, 1],
  side: [1, 0.12, 0],
  top: [0, 1, 0.001],
};

export async function mountReferenceScene(
  stage: HTMLElement,
  url: string,
  options: { floorColor: number; view: ReferenceView },
) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.style.cssText = "display:block;width:100%;height:100%";
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = environment;

  const model = gltf.scene;
  model.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  scene.add(model);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const radius = Math.hypot(size.x, size.y, size.z) / 2;
  const target = new THREE.Vector3(centre.x, size.y / 2, centre.z);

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
  disc.position.y = -0.001;
  scene.add(disc);

  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(-radius * 0.5, radius * 3, radius * 0.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -radius * 1.6,
    right: radius * 1.6,
    top: radius * 1.6,
    bottom: -radius * 1.6,
    near: radius / 100,
    far: radius * 8,
  });
  sun.shadow.bias = -0.0006;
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
  function setView(view: ReferenceView) {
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

  resize();
  setView(options.view);

  return {
    setView,
    dispose() {
      observer.disconnect();
      controls.dispose();
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.geometry.dispose();
        for (const material of ([] as THREE.Material[]).concat(mesh.material)) {
          for (const value of Object.values(material))
            if (value instanceof THREE.Texture) value.dispose();
          material.dispose();
        }
      });
      shadow.geometry.dispose();
      (shadow.material as THREE.Material).dispose();
      disc.geometry.dispose();
      (disc.material as THREE.Material).dispose();
      environment.dispose();
      renderer.dispose();
      // Browsers cap live WebGL contexts (about 16), and a gallery of cards
      // can open many: hand this one back now rather than at GC.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
