import { detectionTiles, growBox, mergeBoxes, type Box } from './photos';

/**
 * Face finding runs entirely in the browser with MediaPipe's face detector; the photo never leaves
 * the device. Its program (about 15 MB) loads only when a teacher asks for it. The single-file
 * offline copy has no such program, so the teacher covers faces by hand there.
 */
export const faceDetectionAvailable = import.meta.env.MODE !== 'portable';

type Detector = {
  detect(image: HTMLCanvasElement): {
    detections: { boundingBox?: { originX: number; originY: number; width: number; height: number }; categories?: { score: number }[] }[];
  };
};
let loading: Promise<Detector> | null = null;

function loadDetector(): Promise<Detector> {
  if (import.meta.env.MODE === 'portable') return Promise.reject(new Error('오프라인 파일에서는 얼굴 자동 찾기를 쓸 수 없습니다.'));
  loading ??= (async () => {
    const base = new URL(import.meta.env.BASE_URL, document.baseURI);
    const vision = await import('@mediapipe/tasks-vision');
    return vision.FaceDetector.createFromOptions(
      {
        wasmLoaderPath: new URL('vendor/mediapipe/vision_wasm_internal.js', base).href,
        wasmBinaryPath: new URL('vendor/mediapipe/vision_wasm_internal.wasm', base).href,
      },
      {
        baseOptions: { modelAssetPath: new URL('vendor/face-detector/blaze_face_full_range.tflite', base).href, delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.45,
      },
    ) as Promise<Detector>;
  })().catch(error => {
    loading = null;
    throw error;
  });
  return loading;
}

/**
 * Faces in the canvas as boxes grown a quarter on every side, so hair and ears are covered too.
 * The whole photo and overlapping tiles of it are searched, which finds the small faces of a class photo.
 */
export async function findFaces(canvas: HTMLCanvasElement): Promise<Box[]> {
  const detector = await loadDetector();
  const found: Box[] = [];
  for (const tile of detectionTiles(canvas.width, canvas.height)) {
    const part = document.createElement('canvas');
    part.width = tile.w;
    part.height = tile.h;
    part.getContext('2d')!.drawImage(canvas, tile.x, tile.y, tile.w, tile.h, 0, 0, tile.w, tile.h);
    for (const detection of detector.detect(part).detections) {
      const box = detection.boundingBox;
      // Small tiles enlarge background patterns too, so they must be surer before a box counts.
      if (tile.grid >= 3 && (detection.categories?.[0]?.score ?? 1) < 0.65) continue;
      if (box && box.width > 0 && box.height > 0)
        found.push({ x: box.originX + tile.x, y: box.originY + tile.y, w: box.width, h: box.height });
    }
  }
  return mergeBoxes(found).map(box => growBox(box, canvas.width, canvas.height));
}
