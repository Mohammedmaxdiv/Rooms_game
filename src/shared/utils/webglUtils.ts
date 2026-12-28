import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface TextureCompressionSupport {
  astc: boolean;
  etc2: boolean;
  s3tc: boolean;
  bptc: boolean;
}

export interface GpuProfile {
  isSoftwareGl: boolean;
  isLowSpecDevice: boolean;
  isMobile: boolean;
  supportsPmrem: boolean;
  recommendedMaxDpr: number;
  maxAnisotropyCap: number;
  compression: TextureCompressionSupport;
}

let cachedProfile: GpuProfile | null = null;

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const coarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua) || coarse;
}

export function getTextureCompressionSupport(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
): TextureCompressionSupport {
  return {
    astc: Boolean(gl.getExtension('WEBGL_compressed_texture_astc')),
    etc2: Boolean(gl.getExtension('WEBGL_compressed_texture_etc')),
    s3tc: Boolean(
      gl.getExtension('WEBGL_compressed_texture_s3tc') ||
        gl.getExtension('WEBGL_compressed_texture_s3tc_srgb'),
    ),
    bptc: Boolean(gl.getExtension('EXT_texture_compression_bptc')),
  };
}

/**
 * Returns the clamped renderer pixel ratio honoring exact budgets:
 * - Software WebGL: 1.0
 * - Mobile: max 1.5 (low=1.0, medium=1.25, high=1.5)
 * - Desktop: max 2.0 (low=1.0, medium=1.5, high=2.0)
 */
export function getTargetPixelRatio(tier: 'low' | 'medium' | 'high' = 'high'): number {
  const gpu = getGpuProfile();
  if (gpu.isSoftwareGl) return 1.0;
  const deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const platformCap = gpu.isMobile ? 1.5 : 2.0;
  const tierCap =
    tier === 'low'
      ? 1.0
      : tier === 'medium'
        ? gpu.isMobile
          ? 1.25
          : 1.5
        : platformCap;
  return Math.min(deviceDpr, tierCap, gpu.recommendedMaxDpr);
}

/**
 * Probes WebGL hardware capabilities safely once and caches the result so weak Android GPUs/WebViews
 * never suffer broken float PMREM cubemaps (which cause missing/black albedo colors) or frame stalls.
 */
export function getGpuProfile(): GpuProfile {
  if (cachedProfile) return cachedProfile;

  let isSoftwareGl = false;
  let supportsPmrem = false;
  let compression: TextureCompressionSupport = {
    astc: false,
    etc2: false,
    s3tc: false,
    bptc: false,
  };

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
      compression = getTextureCompressionSupport(gl);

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
  const isMobile = isMobileDevice();
  const isLowSpecDevice = cores <= 4 || ramGb <= 4;

  // Hard caps: Software WebGL 1.0, Mobile 1.5, Desktop 2.0
  const recommendedMaxDpr = isSoftwareGl ? 1.0 : isMobile ? 1.5 : 2.0;
  const maxAnisotropyCap = isSoftwareGl ? 2 : isMobile ? 4 : 8;

  cachedProfile = {
    isSoftwareGl,
    isLowSpecDevice,
    isMobile,
    supportsPmrem,
    recommendedMaxDpr,
    maxAnisotropyCap,
    compression,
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
