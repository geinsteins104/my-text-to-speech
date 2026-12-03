import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_VOICES = new Set(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);

type VoiceName = "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";

interface SingleTtsPayload {
  mode: "single";
  text: string;
  voiceName: VoiceName;
  style?: string;
}

interface SpeakerConfig {
  name: string;
  voiceName: VoiceName;
  style?: string;
}

interface DialogueTurn {
  speaker: string;
  text: string;
}

interface DialogueTtsPayload {
  mode: "dialogue";
  speakers: [SpeakerConfig, SpeakerConfig];
  turns: DialogueTurn[];
}

type TtsRequestBody = SingleTtsPayload | DialogueTtsPayload;

// speechMetadata and speechConfig require v1beta (SDK 3.0+ defaults to v1).
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY ?? "",
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function parseErrorStatus(err: unknown): { status: number; message: string; code: string } {
  const fallback = {
    status: 500,
    message: "Terjadi kesalahan saat membuat audio suara.",
    code: "INTERNAL_ERROR",
  };

  if (!err || typeof err !== "object") {
    return fallback;
  }

  const record = err as Record<string, unknown>;
  const rawMessage = typeof record.message === "string" ? record.message : fallback.message;
  const status = typeof record.status === "number" ? record.status : 500;

  if (
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("PERMISSION_DENIED") ||
    status === 403
  ) {
    return {
      status: 403,
      code: "API_KEY_INVALID",
      message:
        "Kunci API Gemini tidak valid atau belum memiliki izin. Periksa pengaturan API key di panel Settings > Secrets.",
    };
  }

  if (rawMessage.includes("RESOURCE_EXHAUSTED") || status === 429) {
    return {
      status: 429,
      code: "RESOURCE_EXHAUSTED",
      message:
        "Batas kuota permintaan API telah tercapai. Silakan tunggu beberapa saat lalu coba lagi.",
    };
  }

  if (rawMessage.includes("NOT_FOUND") || status === 404) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: "Model TTS yang diminta tidak ditemukan atau belum tersedia.",
    };
  }

  if (status === 400 || rawMessage.includes("INVALID_ARGUMENT")) {
    return {
      status: 400,
      code: "INVALID_ARGUMENT",
      message: `Permintaan tidak valid: ${rawMessage}`,
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    code: "UPSTREAM_ERROR",
    message: rawMessage,
  };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status =
        err && typeof err === "object" && "status" in err
          ? Number((err as Record<string, unknown>).status)
          : 500;
      const shouldRetry = status === 429 || status >= 500;
      if (!shouldRetry || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, hasApiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post("/api/tts/generate", async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          "GEMINI_API_KEY belum tersedia di environment server. Tambahkan melalui panel Settings > Secrets.",
        code: "MISSING_API_KEY",
      });
      return;
    }

    const body = req.body as Partial<TtsRequestBody> | undefined;
    if (!body || (body.mode !== "single" && body.mode !== "dialogue")) {
      res.status(400).json({
        error: "Mode tidak valid. Gunakan 'single' atau 'dialogue'.",
        code: "INVALID_MODE",
      });
      return;
    }

    try {
      if (body.mode === "single") {
        const text = typeof body.text === "string" ? body.text.trim() : "";
        const voiceName = typeof body.voiceName === "string" ? body.voiceName : "Kore";
        const style = typeof body.style === "string" ? body.style.trim() : "";

        if (!text) {
          res.status(400).json({
            error: "Teks naskah tidak boleh kosong.",
            code: "EMPTY_TEXT",
          });
          return;
        }

        if (text.length > 5000) {
          res.status(400).json({
            error: "Panjang teks maksimal 5.000 karakter per pembuatan.",
            code: "TEXT_TOO_LONG",
          });
          return;
        }

        if (!ALLOWED_VOICES.has(voiceName)) {
          res.status(400).json({
            error: "Pilihan karakter suara tidak valid.",
            code: "INVALID_VOICE",
          });
          return;
        }

        const part: { text: string; speechMetadata?: { style: string } } = { text };
        if (style) {
          part.speechMetadata = { style };
        }

        const model = "gemini-3.8-flash-lite-tts";
        const response = await generateWithRetry(() =>
          ttsAi.models.generateContent({
            model,
            contents: [{ role: "user", parts: [part] }],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          })
        );

        const audioPart = response.candidates?.[0]?.content?.parts?.find(
          (p) => p.inlineData?.data
        );
        const base64Audio = audioPart?.inlineData?.data;

        if (!base64Audio) {
          res.status(502).json({
            error: "Model tidak mengembalikan data audio. Coba ubah atau persingkat teks Anda.",
            code: "EMPTY_AUDIO_RESPONSE",
          });
          return;
        }

        res.json({
          audioBase64: base64Audio,
          mimeType: audioPart?.inlineData?.mimeType || "audio/wav",
          model,
        });
        return;
      }

      // Dialogue mode (dual speaker via gemini-3.8-flash-tts)
      const dialogueBody = body as Partial<DialogueTtsPayload>;
      const speakers: Partial<SpeakerConfig>[] = Array.isArray(dialogueBody.speakers)
        ? dialogueBody.speakers
        : [];
      const turns: Partial<DialogueTurn>[] = Array.isArray(dialogueBody.turns)
        ? dialogueBody.turns
        : [];

      if (speakers.length !== 2) {
        res.status(400).json({
          error: "Mode dialog membutuhkan tepat 2 pembicara.",
          code: "INVALID_SPEAKERS",
        });
        return;
      }

      const normalizedSpeakers: Array<{
        name: string;
        voiceName: VoiceName;
        style: string;
      }> = speakers.map((s, idx) => ({
        name: typeof s?.name === "string" && s.name.trim() ? s.name.trim() : `Pembicara ${idx + 1}`,
        voiceName:
          typeof s?.voiceName === "string" && ALLOWED_VOICES.has(s.voiceName)
            ? (s.voiceName as VoiceName)
            : idx === 0
              ? "Puck"
              : "Kore",
        style: typeof s?.style === "string" ? s.style.trim() : "",
      }));

      if (normalizedSpeakers[0].name === normalizedSpeakers[1].name) {
        res.status(400).json({
          error: "Nama Pembicara 1 dan Pembicara 2 harus berbeda.",
          code: "DUPLICATE_SPEAKER_NAMES",
        });
        return;
      }

      const speakerMap = new Map<string, SpeakerConfig>();
      for (const sp of normalizedSpeakers) {
        speakerMap.set(sp.name, sp as SpeakerConfig);
      }

      const validTurns = turns
        .map((t) => ({
          speaker: typeof t?.speaker === "string" ? t.speaker.trim() : "",
          text: typeof t?.text === "string" ? t.text.trim() : "",
        }))
        .filter((t) => t.text.length > 0);

      if (validTurns.length === 0) {
        res.status(400).json({
          error: "Tambahkan minimal satu baris dialog yang berisi teks.",
          code: "EMPTY_DIALOGUE",
        });
        return;
      }

      const totalChars = validTurns.reduce((sum, t) => sum + t.text.length, 0);
      if (totalChars > 5000) {
        res.status(400).json({
          error: "Total panjang naskah dialog maksimal 5.000 karakter.",
          code: "TEXT_TOO_LONG",
        });
        return;
      }

      const parts = validTurns.map((turn) => {
        const sp = speakerMap.get(turn.speaker) ?? normalizedSpeakers[0];
        const speechMetadata: { speaker: string; style?: string } = {
          speaker: sp.name,
        };
        if (sp.style) {
          speechMetadata.style = sp.style;
        }
        return {
          text: `${sp.name}: ${turn.text}`,
          speechMetadata,
        };
      });

      const model = "gemini-3.8-flash-tts";
      const response = await generateWithRetry(() =>
        ttsAi.models.generateContent({
          model,
          contents: [{ role: "user", parts }],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: normalizedSpeakers[0].name,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: normalizedSpeakers[0].voiceName },
                    },
                  },
                  {
                    speaker: normalizedSpeakers[1].name,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: normalizedSpeakers[1].voiceName },
                    },
                  },
                ],
              },
            },
          },
        })
      );

      const audioPart = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      );
      const base64Audio = audioPart?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error: "Model dialog tidak mengembalikan data audio. Coba periksa naskah Anda.",
          code: "EMPTY_AUDIO_RESPONSE",
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: audioPart?.inlineData?.mimeType || "audio/wav",
        model,
      });
    } catch (err) {
      const mapped = parseErrorStatus(err);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build artifacts not found.");
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, "0.0.0.0", () => {
    console.log(`Swara Studio server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
