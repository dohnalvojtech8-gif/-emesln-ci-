import type { ImageClassifier, ImageEmbedder } from '@mediapipe/tasks-vision';
import loaderUrl from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmUrl from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import type { ProductPrint } from '../api/shopping';
import { sameName } from '../lib/shopping';
import { LABELS } from './labels';

/**
 * Rozpoznání produktu běží celé v telefonu. Fotka se nikam neodesílá ani neukládá.
 * Kombinuje dvě věci: co domácnost aplikaci už naučila (podobnost s dřívějšími fotkami)
 * a obecný model, který zná běžné ovoce, zeleninu a věci do domácnosti.
 */
let models: Promise<{ classifier: ImageClassifier; embedder: ImageEmbedder }> | null = null;

export function loadModels() {
  models ??= (async () => {
    const vision = await import('@mediapipe/tasks-vision');
    const files = { wasmLoaderPath: loaderUrl, wasmBinaryPath: wasmUrl };
    const [classifier, embedder] = await Promise.all([
      vision.ImageClassifier.createFromOptions(files, { baseOptions: { modelAssetPath: '/models/efficientnet_lite0.tflite' }, maxResults: 12 }),
      vision.ImageEmbedder.createFromOptions(files, { baseOptions: { modelAssetPath: '/models/mobilenet_v3_small.tflite' }, l2Normalize: true }),
    ]);
    return { classifier, embedder };
  })();
  models.catch(() => (models = null));
  return models;
}

export interface Recognized {
  /** Tipy od nejpravděpodobnějšího. */
  guesses: string[];
  print: number[];
}

const LEARNED_MIN = 0.62;
const LABEL_MIN = 0.08;

const cosine = (a: number[], b: number[]) => {
  let dot = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    x += a[i]! ** 2;
    y += b[i]! ** 2;
  }
  return x && y ? dot / Math.sqrt(x * y) : 0;
};

/** Seřadí tipy: nejdřív naučené produkty s dost podobnou fotkou, potom obecný model. */
export function rankGuesses(print: number[], learned: ProductPrint[], labels: { name: string; score: number }[]): string[] {
  const best = new Map<string, number>();
  for (const l of learned) {
    if (l.print.length !== print.length) continue;
    const known = [...best.keys()].find((n) => sameName(n, l.name)) ?? l.name;
    best.set(known, Math.max(best.get(known) ?? 0, cosine(print, l.print)));
  }
  const mine = [...best].filter(([, s]) => s >= LEARNED_MIN).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const general = labels.filter((l) => l.score >= LABEL_MIN && LABELS[l.name]).sort((a, b) => b.score - a.score).map((l) => LABELS[l.name]!);
  const out: string[] = [];
  for (const name of [...mine, ...general]) if (!out.some((o) => sameName(o, name))) out.push(name);
  return out.slice(0, 3);
}

export async function recognize(photo: ImageBitmap, learned: ProductPrint[]): Promise<Recognized> {
  const { classifier, embedder } = await loadModels();
  const labels = (classifier.classify(photo).classifications[0]?.categories ?? []).map((c) => ({ name: c.categoryName, score: c.score }));
  // Čtyři desetinná místa stačí a otisk je pak malý.
  const print = Array.from(embedder.embed(photo).embeddings[0]?.floatEmbedding ?? [], (v) => Math.round(v * 1e4) / 1e4);
  return { guesses: rankGuesses(print, learned, labels), print };
}

/** Zmenšený čtverec ze středu fotky, kde produkt obvykle je. */
export async function cropPhoto(file: File): Promise<ImageBitmap> {
  const full = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(full.width, full.height);
  const crop = await createImageBitmap(full, (full.width - side) / 2, (full.height - side) / 2, side, side, { resizeWidth: 448, resizeHeight: 448, resizeQuality: 'medium' });
  full.close();
  return crop;
}
