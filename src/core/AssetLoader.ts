import * as THREE from 'three';

export class AssetLoader {
  private textureCache = new Map<string, THREE.Texture>();
  private loadingPromises = new Map<string, Promise<THREE.Texture | null>>();

  public async loadTexture(url: string, maxAnisotropy = 4): Promise<THREE.Texture | null> {
    const cached = this.textureCache.get(url);
    if (cached) return cached;

    const inflight = this.loadingPromises.get(url);
    if (inflight) return inflight;

    const promise = new Promise<THREE.Texture | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.anisotropy = maxAnisotropy;
        tex.needsUpdate = true;
        this.textureCache.set(url, tex);
        this.loadingPromises.delete(url);
        resolve(tex);
      };
      img.onerror = () => {
        console.warn(`[AssetLoader] Failed to load texture: ${url}`);
        this.loadingPromises.delete(url);
        resolve(null);
      };
      img.src = url;
    });

    this.loadingPromises.set(url, promise);
    return promise;
  }

  public preloadUrls(urls: string[]): Promise<(THREE.Texture | null)[]> {
    return Promise.all(urls.map((u) => this.loadTexture(u)));
  }

  public disposeAll(): void {
    this.textureCache.forEach((tex) => tex.dispose());
    this.textureCache.clear();
    this.loadingPromises.clear();
  }
}
