import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export function createSTLInspector(containerEl, opts = {}) {
  if (!containerEl) throw new Error('Missing container element');

  const loader = new STLLoader();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b11');

  const width = Math.max(300, containerEl.clientWidth || 480);
  const height = Math.max(220, containerEl.clientHeight || 280);

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 5000);
  camera.position.set(110, 90, 120);

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);
  } catch (err) {
    containerEl.innerHTML = `<div class="p-4 text-xs font-mono text-lab-rose">WebGL initialization failed: ${err.message}</div>`;
    return {
      loadArrayBuffer: () => null,
      setWireframe: () => {},
      resetView: () => {},
      dispose: () => {}
    };
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;

  // Print-bed grid (220mm x 220mm Ender/Prusa style bed)
  const grid = new THREE.GridHelper(220, 22, 0x38bdf8, 0x1e293b);
  scene.add(grid);

  const axes = new THREE.AxesHelper(35);
  scene.add(axes);

  const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 1.1);
  scene.add(hemi);
  const dir1 = new THREE.DirectionalLight(0xffffff, 1.15);
  dir1.position.set(120, 200, 140);
  scene.add(dir1);
  const dir2 = new THREE.DirectionalLight(0x38bdf8, 0.55);
  dir2.position.set(-140, 80, -100);
  scene.add(dir2);

  let currentMesh = null;
  let wireframeMode = false;
  let lastRadius = 60;
  let disposed = false;
  let rafId = null;

  const resizeObserver = new ResizeObserver(() => {
    if (disposed || !renderer) return;
    const w = Math.max(240, containerEl.clientWidth);
    const h = Math.max(180, containerEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(containerEl);

  function resetView() {
    const dist = Math.max(45, lastRadius * 2.35);
    camera.position.set(dist * 0.85, dist * 0.72, dist * 0.95);
    controls.target.set(0, Math.max(4, lastRadius * 0.25), 0);
    controls.update();
  }

  function loadArrayBuffer(arrayBuffer, filename = 'model.stl') {
    const geometry = loader.parse(arrayBuffer);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();

    const box = geometry.boundingBox;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Center X/Z at origin and sit bottom face on print bed Y=0
    geometry.translate(-center.x, -box.min.y, -center.z);

    if (currentMesh) {
      scene.remove(currentMesh);
      currentMesh.geometry.dispose();
      currentMesh.material.dispose();
    }

    const material = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      roughness: 0.38,
      metalness: 0.18,
      wireframe: wireframeMode
    });

    currentMesh = new THREE.Mesh(geometry, material);
    scene.add(currentMesh);

    const sphere = new THREE.Sphere();
    geometry.computeBoundingBox();
    geometry.boundingBox.getBoundingSphere(sphere);
    lastRadius = Math.max(15, sphere.radius);
    resetView();

    const triCount = geometry.index
      ? Math.round(geometry.index.count / 3)
      : Math.round((geometry.attributes.position ? geometry.attributes.position.count : 0) / 3);

    const dims = {
      filename,
      x: Number(size.x.toFixed(2)),
      y: Number(size.y.toFixed(2)),
      z: Number(size.z.toFixed(2)),
      triangles: triCount
    };

    if (typeof opts.onLoaded === 'function') {
      opts.onLoaded(dims);
    }
    return dims;
  }

  function setWireframe(flag) {
    wireframeMode = Boolean(flag);
    if (currentMesh && currentMesh.material) {
      currentMesh.material.wireframe = wireframeMode;
    }
  }

  function animate() {
    if (disposed) return;
    controls.update();
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }
  rafId = requestAnimationFrame(animate);

  return {
    loadArrayBuffer,
    setWireframe,
    resetView,
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      if (currentMesh) {
        currentMesh.geometry.dispose();
        currentMesh.material.dispose();
      }
      renderer.dispose();
    }
  };
}
