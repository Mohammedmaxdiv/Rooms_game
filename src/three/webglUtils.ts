import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface GpuProfile {
  isSoftwareGl: boolean;
  isLowSpecDevice: boolean;
  supportsPmrem: boolean;
  recommendedMaxDpr: number;
}

let cachedProfile: GpuProfile | null = null;

/**
 * Probes WebGL hardware capabilities safely once and caches the result so weak Android GPUs/WebViews
 * never suffer broken float PMREM cubemaps (which cause missing/black albedo colors) or frame stalls.
 */
export function getGpuProfile(): GpuProfile {
  if (cachedProfile) return cachedProfile;

  let isSoftwareGl = false;
  let supportsPmrem = false;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      isSoftwareGl = true;
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = String(
        gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '',
      );
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);

      const isWebGL2 =
        typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
      if (isWebGL2) {
        const hasColorFloat = Boolean(
          gl.getExtension('EXT_color_buffer_float') ||
            gl.getExtension('EXT_color_buffer_half_float'),
        );
        // SwiftShader WebGL2 still supports float render targets cleanly; guard buggy old Mali-400/Adreno 3xx/PowerVR GPUs
        const isLegacyMobileGpu = /Adreno \(TM\) [234]\d\d|Mali-4|Mali-T[678]|PowerVR SGX|PowerVR GE8|Vivante/i.test(
          rendererStr,
        );
        supportsPmrem = (hasColorFloat || isSoftwareGl) && !isLegacyMobileGpu;
      } else {
        const hasHalfFloat = Boolean(gl.getExtension('OES_texture_half_float'));
        const hasColorHalf = Boolean(gl.getExtension('EXT_color_buffer_half_float'));
        supportsPmrem = hasHalfFloat && hasColorHalf;
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    isSoftwareGl = true;
    supportsPmrem = false;
  }

  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number })
      : undefined;
  const cores = nav?.hardwareConcurrency ?? 4;
  const ramGb = nav?.deviceMemory ?? 4;
  const isLowSpecDevice = cores <= 4 || ramGb <= 4;

  const recommendedMaxDpr = isSoftwareGl ? 1.0 : isLowSpecDevice ? 1.2 : 1.75;

  cachedProfile = {
    isSoftwareGl,
    isLowSpecDevice,
    supportsPmrem,
    recommendedMaxDpr,
  };
  return cachedProfile;
}

/**
 * Safely generates a studio PMREM environment map only if the GPU supports render-target IBL cleanly.
 * Returns null gracefully on unsupported/legacy mobile GPUs so diffuse lights carry full colors.
 */
export function tryBuildSafeRoomEnv(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
  const gpu = getGpuProfile();
  if (!gpu.supportsPmrem) return null;

  let pmrem: THREE.PMREMGenerator | null = null;
  let roomEnv: RoomEnvironment | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    roomEnv = new RoomEnvironment();
    const target = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();
    if (!target || !target.texture) {
      target?.dispose();
      return null;
    }
    return target;
  } catch {
    try {
      roomEnv?.dispose();
      pmrem?.dispose();
    } catch {
      // ignore cleanup failures
    }
    return null;
  }
}

/**
 * Ensures any albedo/emissive maps on cloned GLTF meshes stay strictly in sRGB color space
 * so character outfits, weapons, and maps render vivid accurate colors across every WebGL driver.
 */
export function ensureMaterialColorMapsSrgb(mat: THREE.Material): void {
  if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial || mat instanceof THREE.MeshPhongMaterial || mat instanceof THREE.MeshLambertMaterial || mat instanceof THREE.MeshBasicMaterial) {
    if (mat.map && mat.map.colorSpace !== THREE.SRGBColorSpace) {
      mat.map.colorSpace = THREE.SRGBColorSpace;
      mat.map.needsUpdate = true;
    }
    if ('emissiveMap' in mat && mat.emissiveMap && mat.emissiveMap.colorSpace !== THREE.SRGBColorSpace) {
      mat.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      mat.emissiveMap.needsUpdate = true;
    }
  }
}
