import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectProfileDirection } from './landmarkSchema';

type MeshPoint = { x: number; y: number; z?: number };
type WorkerMode = 'empty' | 'reject' | { mesh: MeshPoint[] };

function installBrowserFakes(...workerModes: WorkerMode[]) {
  let workerCall = 0;
  class FakeImage {
    naturalWidth = 100;
    naturalHeight = 120;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) { queueMicrotask(() => this.onload?.()); }
  }

  class FakeWorker {
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onerror: ((event: { message: string }) => void) | null = null;
    postMessage(message: { requestId: number }) {
      const workerMode = workerModes[Math.min(workerCall++, workerModes.length - 1)];
      queueMicrotask(() => {
        if (workerMode === 'reject') this.onerror?.({ message: 'worker unavailable' });
        else this.onmessage?.({ data: {
          requestId: message.requestId,
          ok: true,
          mesh: workerMode === 'empty' ? [] : workerMode.mesh,
          blendshapes: {},
          matrix: [],
          topology: [],
        } });
      });
    }
    terminate() {}
  }

  const canvas = () => ({
    width: 0,
    height: 0,
    getContext: () => ({
      drawImage: () => undefined,
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
      translate: () => undefined,
      scale: () => undefined,
    }),
    toDataURL: () => 'data:image/jpeg;base64,fake',
  });

  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('document', { createElement: (tag: string) => tag === 'canvas' ? canvas() : {} });
}

afterEach(() => vi.unstubAllGlobals());

describe('side profile direction fallback', () => {
  it('leaves direction unresolved when both detector passes return no landmarks', async () => {
    installBrowserFakes('empty');
    vi.resetModules();
    const { mapFaceLocally } = await import('./faceLandmarker');

    const result = await mapFaceLocally('side', 'data:image/jpeg;base64,input');

    expect(result.landmarks.rawMesh).toEqual([]);
    expect(result.landmarks.profileDirection).toBeUndefined();
    expect(result.landmarks.points.every((point) => point.source === 'template')).toBe(true);
  });

  it('leaves direction unresolved when the landmark worker rejects', async () => {
    installBrowserFakes('reject');
    vi.resetModules();
    const { mapFaceLocally } = await import('./faceLandmarker');

    const result = await mapFaceLocally('side', 'data:image/jpeg;base64,input');

    expect(result.warning).toBe('worker unavailable');
    expect(result.landmarks.profileDirection).toBeUndefined();
    expect(result.landmarks.points.every((point) => point.source === 'template')).toBe(true);
  });

  it('uses a successful mirrored pass when the original has no direction evidence', async () => {
    const mirroredMesh = Array.from({ length: 478 }, (): MeshPoint => ({ x: .5, y: .5, z: 0 }));
    mirroredMesh[1] = { x: .8, y: .49, z: -.05 };
    mirroredMesh[168] = { x: .5, y: .33, z: 0 };
    mirroredMesh[199] = { x: .52, y: .81, z: 0 };
    mirroredMesh[152] = { x: .5, y: .89, z: 0 };
    installBrowserFakes('empty', { mesh: mirroredMesh });
    vi.resetModules();
    const { mapFaceLocally } = await import('./faceLandmarker');

    const result = await mapFaceLocally('side', 'data:image/jpeg;base64,input');
    const nose = result.landmarks.points.find((point) => point.id === 'pronasale')!;
    const columella = result.landmarks.points.find((point) => point.id === 'columella')!;

    expect(result.landmarks.profileDirection).toBe('left');
    expect(result.landmarks.rawMesh?.[1].x).toBeCloseTo(.2, 12);
    expect(nose).toMatchObject({ source: 'automatic', y: .49 });
    expect(nose.x).toBeCloseTo(.2, 12);
    expect(nose.confidence).toBeLessThanOrEqual(.4);
    expect(columella.source).toBe('template');
    expect(columella.confidence).toBeLessThanOrEqual(.35);
  });

  it('does not infer direction from a nose without stable profile references', () => {
    const mesh: MeshPoint[] = [];
    mesh[1] = { x: .8, y: .49 };

    expect(detectProfileDirection(mesh)).toBeUndefined();
  });

  it('does not infer direction from stable profile references without a nose', () => {
    const mesh: MeshPoint[] = [];
    mesh[168] = { x: .5, y: .33 };
    mesh[199] = { x: .52, y: .81 };
    mesh[152] = { x: .5, y: .89 };

    expect(detectProfileDirection(mesh)).toBeUndefined();
  });
});
