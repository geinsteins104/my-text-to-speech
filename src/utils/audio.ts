import type { GeneratedClip } from "../types/tts";

export function base64ToWavBlob(base64: string, mimeType = "audio/wav"): Blob {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function analyzeWavAudio(
  base64: string,
  barCount = 68
): Promise<{ durationSec: number; peaks: number[] }> {
  const fallbackPeaks = Array.from({ length: barCount }, (_, idx) =>
    Number((0.25 + 0.5 * Math.abs(Math.sin(idx * 0.45))).toFixed(3))
  );

  try {
    const blob = base64ToWavBlob(base64);
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return { durationSec: 0, peaks: fallbackPeaks };
    }
    const ctx = new AudioCtx();
    try {
      const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
      const channelData = audioBuffer.getChannelData(0);
      const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
      const rawPeaks: number[] = [];

      for (let i = 0; i < barCount; i++) {
        const start = i * blockSize;
        const end = Math.min(channelData.length, start + blockSize);
        let maxAmp = 0;
        for (let j = start; j < end; j++) {
          const v = Math.abs(channelData[j]);
          if (v > maxAmp) {
            maxAmp = v;
          }
        }
        rawPeaks.push(maxAmp);
      }

      const globalMax = Math.max(...rawPeaks, 0.01);
      const normalized = rawPeaks.map((p) =>
        Number(Math.max(0.1, Math.min(1, p / globalMax)).toFixed(3))
      );

      return {
        durationSec: audioBuffer.duration,
        peaks: normalized,
      };
    } finally {
      await ctx.close().catch(() => undefined);
    }
  } catch {
    return { durationSec: 0, peaks: fallbackPeaks };
  }
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "00:00";
  }
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatRelativeDate(timestamp: number): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function downloadWavClip(clip: Pick<GeneratedClip, "audioBase64" | "mimeType" | "title">): void {
  const blob = base64ToWavBlob(clip.audioBase64, clip.mimeType || "audio/wav");
  const url = URL.createObjectURL(blob);
  const safeSlug = clip.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 42);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeSlug || "swara-audio"}.wav`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const DB_NAME = "swara-studio-db";
const STORE_NAME = "clips";
const DB_VERSION = 1;

function openClipsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadSavedClips(): Promise<GeneratedClip[]> {
  try {
    const db = await openClipsDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as GeneratedClip[]) || [];
        items.sort((a, b) => b.createdAt - a.createdAt);
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveClipToDb(clip: GeneratedClip): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(clip);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Gracefully fall back to in-memory session history
  }
}

export async function deleteClipFromDb(id: string): Promise<void> {
  try {
    const db = await openClipsDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage errors
  }
}
