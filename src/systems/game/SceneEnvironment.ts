import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Unified SceneEnvironment managing:
 * - CSM (Cascaded Shadow Maps) on desktop/high GPUs (falls back cleanly to 1 tight DirectionalLight on mobile/software GL)
 * - Procedural atmospheric Sky dome (Three.js Sky addon)
 * - PMREMGenerator baked ONCE strictly for metallic & weapon materials (matte ground & cloth get envMapIntensity = 0)
 */
export interface SceneEnvironmentHandle {
  csm: CSM | null;
  sky: Sky | null;
  envTexture: THREE.Texture | null;
  envTarget: THREE.WebGLRenderTarget | null;
  applyEnvToMetallicOnly: (root: THREE.Object3D) => void;
  update: (camera: THREE.PerspectiveCamera) => void;
  dispose: () => void;
}

const METAL_HINT_REGEX = /metal|steel|gold|iron|chrome|weapon|gun|rifle|pistol|sniper|barrel|scope|blade|sword|armor_trim|visor/i;
const MATTE_EXCLUSION_REGEX = /floor|ground|grass|sand|dirt|rock|terrain|cloth|fabric|shirt|hoodie|pants|trouser|skirt|skin|hair/i;

export function buildSceneEnvironment(options: {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  isSoftwareGl: boolean;
  isMobile: boolean;
  isNight: boolean;
  useSky: boolean;
  useCsm: boolean;
  useReflections: boolean;
}): SceneEnvironmentHandle {
  const { scene, renderer, camera, isSoftwareGl, isMobile, isNight, useSky, useCsm, useReflections } = options;

  let envTarget: THREE.WebGLRenderTarget | null = null;
  let envTexture: THREE.Texture | null = null;
  if (useReflections) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      envTexture = envTarget.texture;
      pmrem.dispose();
    } catch {
      envTarget = null;
      envTexture = null;
    }
  }

  let sky: Sky | null = null;
  if (useSky && !isSoftwareGl) {
    try {
      sky = new Sky();
      sky.scale.setScalar(1400);
      const uniforms = sky.material.uniforms;
      uniforms.turbidity.value = isNight ? 1.5 : 4.2;
      uniforms.rayleigh.value = isNight ? 0.15 : 1.35;
      uniforms.mieCoefficient.value = 0.004;
      uniforms.mieDirectionalG.value = 0.78;
      const sunVec = new THREE.Vector3();
      const phi = THREE.MathUtils.degToRad(90 - (isNight ? 8 : 42));
      const theta = THREE.MathUtils.degToRad(36);
      sunVec.setFromSphericalCoords(1, phi, theta);
      uniforms.sunPosition.value.copy(sunVec);
      scene.add(sky);
    } catch {
      sky = null;
    }
  }

  let csm: CSM | null = null;
  if (useCsm && !isSoftwareGl && !isMobile) {
    try {
      csm = new CSM({
        maxFar: 120,
        cascades: 2,
        mode: 'practical',
        parent: scene,
        shadowMapSize: 1024,
        lightDirection: new THREE.Vector3(-0.45, -0.82, -0.35).normalize(),
        lightIntensity: isNight ? 0.9 : 1.6,
        camera,
      });
      csm.fade = true;
    } catch {
      csm = null;
    }
  }

  /**
   * Applies baked PMREM reflections strictly to metallic parts & weapons.
   * Explicitly strips env reflections from matte ground and cloth garments.
   */
  const applyEnvToMetallicOnly = (root: THREE.Object3D): void => {
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const meshName = obj.name || '';
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial)) continue;
        const matName = m.name || '';
        const isMatte = MATTE_EXCLUSION_REGEX.test(meshName) || MATTE_EXCLUSION_REGEX.test(matName);
        const isMetallic =
          !isMatte &&
          (m.metalness >= 0.45 || METAL_HINT_REGEX.test(meshName) || METAL_HINT_REGEX.test(matName));
        if (isMetallic && envTexture) {
          m.envMap = envTexture;
          m.envMapIntensity = 0.85;
        } else {
          m.envMap = null;
          m.envMapIntensity = 0;
        }
        m.needsUpdate = true;
      }
    });
  };

  return {
    csm,
    sky,
    envTexture,
    envTarget,
    applyEnvToMetallicOnly,
    update: (cam: THREE.PerspectiveCamera) => {
      if (csm) {
        csm.camera = cam;
        csm.update();
      }
    },
    dispose: () => {
      if (csm) {
        try { csm.dispose(); } catch { /* noop */ }
        csm = null;
      }
      if (sky) {
        scene.remove(sky);
        sky.geometry.dispose();
        sky.material.dispose();
        sky = null;
      }
      if (envTarget) {
        envTarget.dispose();
        envTarget = null;
      }
      envTexture = null;
    },
  };
}
