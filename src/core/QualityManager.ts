import { QualityPreset } from './types';

export interface QualityProfile {
  isSoftwareGl: boolean;
  isMobileDevice: boolean;
  pixelRatio: number;
  antialias: boolean;
  spriteCellSize: number;
  maxParticles: number;
  stageParticles: number;
  enableBloomGlow: boolean;
}

function probeSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class QualityManager {
  public readonly isSoftwareGl: boolean;
  public readonly isMobileDevice: boolean;
  private preset: QualityPreset = 'auto';

  constructor(initialPreset: QualityPreset = 'auto') {
    this.isSoftwareGl = probeSoftwareWebGL();
    this.isMobileDevice =
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && window.innerWidth < 1024);
    this.preset = initialPreset;
  }

  public setPreset(preset: QualityPreset): void {
    this.preset = preset;
  }

  public getPreset(): QualityPreset {
    return this.preset;
  }

  public getProfile(): QualityProfile {
    let effective: 'low' | 'medium' | 'high' = 'high';
    if (this.preset !== 'auto') {
      effective = this.preset;
    } else if (this.isSoftwareGl) {
      effective = 'low';
    } else if (this.isMobileDevice) {
      effective = 'medium';
    }

    if (effective === 'low') {
      return {
        isSoftwareGl: this.isSoftwareGl,
        isMobileDevice: this.isMobileDevice,
        pixelRatio: 1,
        antialias: false,
        spriteCellSize: 128,
        maxParticles: 60,
        stageParticles: 24,
        enableBloomGlow: false,
      };
    }

    if (effective === 'medium') {
      return {
        isSoftwareGl: this.isSoftwareGl,
        isMobileDevice: this.isMobileDevice,
        pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
        antialias: !this.isSoftwareGl,
        spriteCellSize: 160,
        maxParticles: 110,
        stageParticles: 40,
        enableBloomGlow: true,
      };
    }

    return {
      isSoftwareGl: this.isSoftwareGl,
      isMobileDevice: this.isMobileDevice,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      antialias: !this.isSoftwareGl,
      spriteCellSize: 168,
      maxParticles: 180,
      stageParticles: 65,
      enableBloomGlow: true,
    };
  }
}
