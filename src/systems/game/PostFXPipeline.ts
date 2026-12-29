import * as THREE from 'three';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';

/**
 * Single-pass merged post-processing pipeline using pmndrs/postprocessing:
 * Combines Bloom + ACES ToneMapping inside ONE EffectPass.
 * Automatically bypassed on software WebGL & low graphics tier to preserve smooth FPS.
 */
export class PostFXPipeline {
  private composer: EffectComposer | null = null;
  private enabled = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
    shouldEnable: boolean,
  ) {
    if (!shouldEnable) return;
    try {
      const composer = new EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType,
      });
      const renderPass = new RenderPass(scene, camera);
      const bloom = new BloomEffect({
        intensity: 0.12,
        luminanceThreshold: 0.98,
        luminanceSmoothing: 0.15,
        mipmapBlur: true,
      });
      const toneMapping = new ToneMappingEffect({
        mode: ToneMappingMode.ACES_FILMIC,
      });
      const mergedPass = new EffectPass(camera, bloom, toneMapping);
      composer.addPass(renderPass);
      composer.addPass(mergedPass);
      this.composer = composer;
      this.enabled = true;
    } catch {
      this.composer = null;
      this.enabled = false;
    }
  }

  public get isActive(): boolean {
    return this.enabled && this.composer !== null;
  }

  public setSize(width: number, height: number): void {
    if (this.composer && width > 0 && height > 0) {
      this.composer.setSize(width, height, false);
    }
  }

  public render(dt: number): void {
    if (this.enabled && this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public dispose(): void {
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // noop
      }
      this.composer = null;
    }
    this.enabled = false;
  }
}
