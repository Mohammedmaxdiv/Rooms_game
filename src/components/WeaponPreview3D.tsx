import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GlooSkinDef } from '../weapons/weaponCatalog';

interface WeaponPreview3DProps {
  /** URL to verified weapon .glb model */
  modelUrl?: string | null;
  /** Weapon ID for custom 3D attachments (e.g. M249 drum box) */
  weaponId?: string;
  /** Optional curved Gloo Wall skin preview */
  glooSkin?: GlooSkinDef | null;
  /** Optional outfit color swatch preview (when no modelUrl/glooSkin) */
  accentHex?: string;
}

const loader = new GLTFLoader();

/**
 * Interactive 3D spotlight stage for the Store/Vault right showcase panel.
 * Supports drag-to-orbit 360°, gentle turntable rotation, and clean WebGL disposal.
 */
export function WeaponPreview3D({
  modelUrl,
  weaponId,
  glooSkin,
  accentHex = '#f2cf66',
}: WeaponPreview3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(Boolean(modelUrl));
  const [loadError, setLoadError] = useState(false);

  const yawRef = useRef(0.35);
  const pitchRef = useRef(0.08);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });
  const autoSpinRef = useRef(true);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    const width = Math.max(container.clientWidth, 160);
    const height = Math.max(container.clientHeight, 120);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.28;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(rafId);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 50);
    camera.position.set(0, 0.28, 2.85);
    camera.lookAt(0, 0.02, 0);

    // Three-point studio lighting + crisp front fill & Gold rim
    scene.add(new THREE.HemisphereLight(0xffffff, 0x42424d, 2.1));
    const keyLight = new THREE.DirectionalLight(0xfff1cc, 2.7);
    keyLight.position.set(3.2, 4.2, 4.2);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xdce6f5, 1.8);
    fillLight.position.set(-3.2, 1.8, 3.5);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xf2cf66, 1.9);
    rimLight.position.set(-1.5, 2.4, -3.5);
    scene.add(rimLight);

    // Octagonal Black & Gold Showcase Pedestal matching reference stage
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.y = -0.44;
    const baseGeo = new THREE.CylinderGeometry(0.8, 0.92, 0.08, 8);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x16161b,
      metalness: 0.72,
      roughness: 0.32,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    pedestalGroup.add(baseMesh);

    const ringGeo = new THREE.RingGeometry(0.7, 0.76, 8);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.042;
    pedestalGroup.add(ringMesh);
    scene.add(pedestalGroup);

    const holder = new THREE.Group();
    holder.position.y = 0.06;
    scene.add(holder);

    // Start on crisp broadside 3/4 hero angle
    yawRef.current = 0.22;
    pitchRef.current = 0.05;
    autoSpinRef.current = true;
    const extraGeos: THREE.BufferGeometry[] = [];
    const extraMats: THREE.Material[] = [];

    if (glooSkin) {
      setLoading(false);
      setLoadError(false);
      // Curved smooth tactical shield geometry
      const shieldGeo = new THREE.CylinderGeometry(
        0.82,
        0.82,
        0.88,
        24,
        1,
        true,
        -Math.PI * 0.34,
        Math.PI * 0.68,
      );
      const shieldMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(glooSkin.primaryHex),
        roughness: 0.38,
        metalness: 0.35,
        emissive: new THREE.Color(glooSkin.emissiveHex),
        emissiveIntensity: 0.18,
        side: THREE.DoubleSide,
      });
      extraGeos.push(shieldGeo);
      extraMats.push(shieldMat);
      const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
      shieldMesh.position.z = 0.5;
      holder.add(shieldMesh);

      const trimGeo = new THREE.TorusGeometry(0.825, 0.024, 10, 28, Math.PI * 0.68);
      const trimMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(glooSkin.trimHex),
        metalness: 0.85,
        roughness: 0.2,
      });
      extraGeos.push(trimGeo);
      extraMats.push(trimMat);
      const topTrim = new THREE.Mesh(trimGeo, trimMat);
      topTrim.rotation.x = Math.PI / 2;
      topTrim.rotation.z = Math.PI * 0.16;
      topTrim.position.set(0, 0.44, 0.5);
      holder.add(topTrim);
      const botTrim = topTrim.clone();
      botTrim.position.y = -0.44;
      holder.add(botTrim);
    } else if (modelUrl) {
      setLoading(true);
      setLoadError(false);
      loader
        .loadAsync(modelUrl)
        .then((gltf) => {
          if (disposed) return;
          const root = gltf.scene.clone(true);
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
              const cloned = obj.material.clone();
              if (!cloned.map && cloned.color.r < 0.09 && cloned.color.g < 0.09 && cloned.color.b < 0.09) {
                cloned.color.setHex(0x5e6370);
              }
              if (weaponId === 'm249') {
                cloned.color.lerp(new THREE.Color('#22c55e'), 0.24);
              }
              cloned.metalness = Math.min(cloned.metalness, 0.65);
              obj.material = cloned;
              extraMats.push(cloned);
            }
          });
          const rawBox = new THREE.Box3().setFromObject(root);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.01);
          const scale = (rawSize.x > rawSize.y * 2 || rawSize.z > rawSize.y * 2 ? 1.48 : 1.05) / maxDim;
          root.scale.setScalar(scale);
          root.updateMatrixWorld(true);

          const scaledBox = new THREE.Box3().setFromObject(root);
          const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
          root.position.sub(scaledCenter);

          const norm = new THREE.Group();
          norm.add(root);
          // Turn Z-barrel guns cleanly into broadside view for dramatic profile
          if (rawSize.z > rawSize.x * 1.3) {
            norm.rotation.y = -Math.PI * 0.5;
          }
          if (weaponId === 'm249') {
            const drumGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.15, 16);
            const drumMat = new THREE.MeshStandardMaterial({ color: '#166534', metalness: 0.45, roughness: 0.35 });
            extraGeos.push(drumGeo);
            extraMats.push(drumMat);
            const drum = new THREE.Mesh(drumGeo, drumMat);
            drum.rotation.z = Math.PI * 0.5;
            drum.position.set(0.02, -0.14, 0.04);
            norm.add(drum);
          }
          holder.add(norm);
          setLoading(false);
        })
        .catch(() => {
          if (!disposed) {
            setLoading(false);
            setLoadError(true);
          }
        });
    } else {
      setLoading(false);
      setLoadError(false);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const rw = Math.max(container.clientWidth, 120);
      const rh = Math.max(container.clientHeight, 100);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    });
    resizeObserver.observe(container);

    let lastTime = performance.now();
    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (autoSpinRef.current && !dragRef.current.active) {
        yawRef.current += dt * 0.55;
      }
      holder.rotation.y = yawRef.current;
      holder.rotation.x = pitchRef.current;
      holder.position.y = 0.06 + Math.sin(now * 0.0022) * 0.025;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      extraGeos.forEach((g) => g.dispose());
      extraMats.forEach((m) => m.dispose());
    };
  }, [modelUrl, weaponId, glooSkin, accentHex]);

  return (
    <div
      className="relative w-full h-full touch-none cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        dragRef.current = { active: true, x: e.clientX, y: e.clientY };
        autoSpinRef.current = false;
        (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        dragRef.current.x = e.clientX;
        dragRef.current.y = e.clientY;
        yawRef.current += dx * 0.012;
        pitchRef.current = Math.max(-0.55, Math.min(0.55, pitchRef.current + dy * 0.008));
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          (e.currentTarget as HTMLDivElement).releasePointerCapture(e.pointerId);
        } catch {
          // noop
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
    >
      <div ref={hostRef} className="w-full h-full" />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-7 h-7 border-2 border-[#f2cf66] border-t-transparent rounded-full animate-spin" />
        </div>
      )}
      {loadError && (
        <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-[#9e9ea6] pointer-events-none">
          3D Preview Unavailable
        </div>
      )}
    </div>
  );
}
