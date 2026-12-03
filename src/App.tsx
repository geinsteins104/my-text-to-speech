import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  Check,
  Loader2,
  Mic,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { GuideView } from "./components/GuideView";
import { HistoryView } from "./components/HistoryView";
import { WaveformPlayer } from "./components/WaveformPlayer";
import {
  DIALOGUE_SAMPLE,
  EXPRESSIVE_TAGS,
  SINGLE_SAMPLES,
  STYLE_PRESETS,
  VOICE_OPTIONS,
  type AppSection,
  type DialogueTurn,
  type GeneratedClip,
  type SpeakerConfig,
  type TtsMode,
  type VoiceName,
} from "./types/tts";
import {
  analyzeWavAudio,
  deleteClipFromDb,
  downloadWavClip,
  formatDuration,
  loadSavedClips,
  saveClipToDb,
} from "./utils/audio";

function createTurnId(): string {
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const [section, setSection] = useState<AppSection>("studio");
  const [mode, setMode] = useState<TtsMode>("single");

  // Single speaker state
  const [singleText, setSingleText] = useState<string>(SINGLE_SAMPLES[0].text);
  const [singleVoice, setSingleVoice] = useState<VoiceName>(SINGLE_SAMPLES[0].voice);
  const [singleStyle, setSingleStyle] = useState<string>(SINGLE_SAMPLES[0].style);

  // Dialogue state
  const [speakers, setSpeakers] = useState<[SpeakerConfig, SpeakerConfig]>([
    { ...DIALOGUE_SAMPLE.speakers[0] },
    { ...DIALOGUE_SAMPLE.speakers[1] },
  ]);
  const [turns, setTurns] = useState<DialogueTurn[]>(() =>
    DIALOGUE_SAMPLE.turns.map((t) => ({
      id: createTurnId(),
      speaker: DIALOGUE_SAMPLE.speakers[t.speakerIndex].name,
      text: t.text,
    }))
  );
  const [focusedTurnId, setFocusedTurnId] = useState<string | null>(null);
  const turnInputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  // Generation & player state
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clips, setClips] = useState<GeneratedClip[]>([]);
  const [activeClip, setActiveClip] = useState<GeneratedClip | null>(null);
  const [autoPlaySignal, setAutoPlaySignal] = useState(0);

  useEffect(() => {
    let mounted = true;
    loadSavedClips().then((saved) => {
      if (!mounted) return;
      setClips(saved);
      if (saved.length > 0) {
        setActiveClip(saved[0]);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const singleWordCount = useMemo(() => {
    const trimmed = singleText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [singleText]);

  const dialogueCharCount = useMemo(
    () => turns.reduce((sum, t) => sum + t.text.length, 0),
    [turns]
  );

  const canGenerate =
    mode === "single"
      ? singleText.trim().length > 0 && singleText.length <= 5000
      : turns.some((t) => t.text.trim().length > 0) &&
        dialogueCharCount <= 5000 &&
        speakers[0].name.trim().length > 0 &&
        speakers[1].name.trim().length > 0 &&
        speakers[0].name.trim() !== speakers[1].name.trim();

  const handleLoadSample = () => {
    setErrorMessage(null);
    setSection("studio");
    if (mode === "single") {
      const currentIdx = SINGLE_SAMPLES.findIndex((s) => s.text === singleText);
      const next = SINGLE_SAMPLES[(currentIdx + 1) % SINGLE_SAMPLES.length];
      setSingleText(next.text);
      setSingleVoice(next.voice);
      setSingleStyle(next.style);
    } else {
      setSpeakers([
        { ...DIALOGUE_SAMPLE.speakers[0] },
        { ...DIALOGUE_SAMPLE.speakers[1] },
      ]);
      setTurns(
        DIALOGUE_SAMPLE.turns.map((t) => ({
          id: createTurnId(),
          speaker: DIALOGUE_SAMPLE.speakers[t.speakerIndex].name,
          text: t.text,
        }))
      );
    }
  };

  const handleUpdateSpeakerName = (index: 0 | 1, newName: string) => {
    const oldName = speakers[index].name;
    setSpeakers((prev) => {
      const next: [SpeakerConfig, SpeakerConfig] = [{ ...prev[0] }, { ...prev[1] }];
      next[index].name = newName;
      return next;
    });
    setTurns((prev) =>
      prev.map((turn) => (turn.speaker === oldName ? { ...turn, speaker: newName } : turn))
    );
  };

  const handleInsertTag = (tag: string) => {
    const targetId = focusedTurnId ?? turns[turns.length - 1]?.id;
    if (!targetId) return;
    const el = turnInputRefs.current[targetId];
    setTurns((prev) =>
      prev.map((turn) => {
        if (turn.id !== targetId) return turn;
        if (el && typeof el.selectionStart === "number") {
          const start = el.selectionStart;
          const end = el.selectionEnd ?? start;
          const before = turn.text.slice(0, start);
          const after = turn.text.slice(end);
          const spacerBefore = before.length > 0 && !before.endsWith(" ") ? " " : "";
          const spacerAfter = after.length > 0 && !after.startsWith(" ") ? " " : "";
          return {
            ...turn,
            text: `${before}${spacerBefore}${tag}${spacerAfter}${after}`,
          };
        }
        const spacer = turn.text.length > 0 && !turn.text.endsWith(" ") ? " " : "";
        return { ...turn, text: `${turn.text}${spacer}${tag}` };
      })
    );
  };

  const handleAddTurn = () => {
    const lastTurn = turns[turns.length - 1];
    const nextSpeaker =
      lastTurn?.speaker === speakers[0].name ? speakers[1].name : speakers[0].name;
    const newId = createTurnId();
    setTurns((prev) => [...prev, { id: newId, speaker: nextSpeaker, text: "" }]);
    setFocusedTurnId(newId);
  };

  const handleRemoveTurn = (id: string) => {
    if (turns.length <= 1) return;
    setTurns((prev) => prev.filter((t) => t.id !== id));
  };

  const handleGenerateSpeech = async () => {
    if (!canGenerate || isGenerating) return;
    setIsGenerating(true);
    setErrorMessage(null);

    try {
      const payload =
        mode === "single"
          ? {
              mode: "single" as const,
              text: singleText.trim(),
              voiceName: singleVoice,
              style: singleStyle.trim(),
            }
          : {
              mode: "dialogue" as const,
              speakers: [
                {
                  name: speakers[0].name.trim(),
                  voiceName: speakers[0].voiceName,
                  style: speakers[0].style.trim(),
                },
                {
                  name: speakers[1].name.trim(),
                  voiceName: speakers[1].voiceName,
                  style: speakers[1].style.trim(),
                },
              ],
              turns: turns
                .filter((t) => t.text.trim().length > 0)
                .map((t) => ({
                  speaker: t.speaker.trim(),
                  text: t.text.trim(),
                })),
            };

      const res = await fetch("/api/tts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat suara dari server.");
      }

      const { durationSec, peaks } = await analyzeWavAudio(data.audioBase64);

      const previewSource =
        mode === "single"
          ? singleText.trim()
          : turns
              .filter((t) => t.text.trim())
              .map((t) => `${t.speaker}: ${t.text.trim()}`)
              .join(" ");

      const rawTitle = previewSource.slice(0, 52).trim();
      const title =
        previewSource.length > 52 ? `${rawTitle}...` : rawTitle || "Klip Audio Baru";

      const newClip: GeneratedClip = {
        id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        mode,
        title,
        previewText: previewSource,
        model: data.model || "gemini-3.8-flash-lite-tts",
        voiceSummary:
          mode === "single"
            ? singleVoice
            : `${speakers[0].name} (${speakers[0].voiceName}) & ${speakers[1].name} (${speakers[1].voiceName})`,
        styleSummary:
          mode === "single" ? singleStyle.trim() : "Dialog Dua Pembicara",
        durationSec,
        audioBase64: data.audioBase64,
        mimeType: data.mimeType || "audio/wav",
        peaks,
        ...(mode === "single"
          ? {
              singleText: singleText.trim(),
              singleVoice,
              singleStyle: singleStyle.trim(),
            }
          : {
              speakers: [
                { ...speakers[0] },
                { ...speakers[1] },
              ] as [SpeakerConfig, SpeakerConfig],
              turns: turns.map((t) => ({ ...t })),
            }),
      };

      await saveClipToDb(newClip);
      setClips((prev) => [newClip, ...prev]);
      setActiveClip(newClip);
      setAutoPlaySignal((n) => n + 1);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Terjadi kesalahan yang tidak diketahui.";
      setErrorMessage(msg);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadIntoStudio = (clip: GeneratedClip) => {
    setErrorMessage(null);
    if (clip.mode === "single") {
      setMode("single");
      setSingleText(clip.singleText ?? clip.previewText);
      setSingleVoice(clip.singleVoice ?? "Kore");
      setSingleStyle(clip.singleStyle ?? "");
    } else {
      setMode("dialogue");
      if (clip.speakers) {
        setSpeakers([{ ...clip.speakers[0] }, { ...clip.speakers[1] }]);
      }
      if (clip.turns && clip.turns.length > 0) {
        setTurns(clip.turns.map((t) => ({ ...t })));
      }
    }
    setActiveClip(clip);
    setSection("studio");
  };

  const handleDeleteClip = async (id: string) => {
    await deleteClipFromDb(id);
    setClips((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (activeClip?.id === id) {
        setActiveClip(remaining[0] ?? null);
      }
      return remaining;
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setSection("studio")}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Swara Studio
          </button>

          <nav aria-label="Navigasi utama" className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setSection("studio")}
              className={`text-sm font-medium py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                section === "studio"
                  ? "text-slate-900 border-blue-600"
                  : "text-slate-600 border-transparent hover:text-slate-900"
              }`}
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setSection("history")}
              className={`text-sm font-medium py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                section === "history"
                  ? "text-slate-900 border-blue-600"
                  : "text-slate-600 border-transparent hover:text-slate-900"
              }`}
            >
              {clips.length > 0 ? `Riwayat (${clips.length})` : "Riwayat"}
            </button>
            <button
              type="button"
              onClick={() => setSection("guide")}
              className={`text-sm font-medium py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                section === "guide"
                  ? "text-slate-900 border-blue-600"
                  : "text-slate-600 border-transparent hover:text-slate-900"
              }`}
            >
              Panduan
            </button>
          </nav>

          <div className="shrink-0 hidden sm:block">
            <button
              type="button"
              onClick={handleLoadSample}
              className="px-4 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Muat Contoh Naskah
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {section === "studio" && (
          <div className="space-y-6">
            {/* Studio Heading + Mode Switcher */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                  Ubah Teks Menjadi Suara Alami
                </h1>
                <p className="mt-1.5 text-sm text-slate-600">
                  Pilih mode pembicara tunggal untuk narasi cepat atau dialog dua pembicara untuk percakapan ekspresif.
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Mode sintesis suara"
                className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto shrink-0"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "single"}
                  onClick={() => {
                    setMode("single");
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === "single"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Pembicara Tunggal</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "dialogue"}
                  onClick={() => {
                    setMode("dialogue");
                    setErrorMessage(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === "dialogue"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Dialog Dua Pembicara</span>
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="bg-red-50 border border-red-200 rounded-xl px-4 py-3.5 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-sm text-red-800">
                  <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  aria-label="Tutup pesan kesalahan"
                  className="text-red-500 hover:text-red-700 p-1 rounded shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Main 2-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Script Editor */}
              <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
                {mode === "single" ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                      <label
                        htmlFor="single-script-input"
                        className="text-sm font-semibold text-slate-900"
                      >
                        Naskah Suara
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {SINGLE_SAMPLES.map((sample) => (
                          <button
                            key={sample.label}
                            type="button"
                            onClick={() => {
                              setSingleText(sample.text);
                              setSingleVoice(sample.voice);
                              setSingleStyle(sample.style);
                            }}
                            className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            {sample.label}
                          </button>
                        ))}
                        {singleText.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSingleText("")}
                            className="px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-red-600 rounded-md transition-colors whitespace-nowrap shrink-0"
                          >
                            Bersihkan
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      id="single-script-input"
                      value={singleText}
                      onChange={(e) => setSingleText(e.target.value)}
                      maxLength={5000}
                      rows={8}
                      placeholder="Ketik atau tempel teks yang ingin diubah menjadi suara di sini..."
                      className="mt-4 w-full resize-y min-h-[200px] text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
                    />

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 font-mono tabular-nums">
                      <span>{singleWordCount} kata</span>
                      <span>{singleText.length} / 5.000 karakter</span>
                    </div>

                    <div className="mt-5 pt-5 border-t border-slate-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="single-style-input"
                          className="text-sm font-semibold text-slate-900"
                        >
                          Arahan Gaya Bicara (Opsional)
                        </label>
                        {singleStyle && (
                          <button
                            type="button"
                            onClick={() => setSingleStyle("")}
                            className="text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0"
                          >
                            Hapus arahan
                          </button>
                        )}
                      </div>
                      <input
                        id="single-style-input"
                        type="text"
                        value={singleStyle}
                        onChange={(e) => setSingleStyle(e.target.value)}
                        placeholder="Contoh: Hangat, jelas, dengan tempo sedang seperti penyiar radio"
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        {STYLE_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setSingleStyle(preset.prompt)}
                            className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                              singleStyle === preset.prompt
                                ? "bg-slate-900 text-white border-slate-900"
                                : "bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:border-slate-300"
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <span className="text-sm font-semibold text-slate-900">
                        Naskah Percakapan
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {EXPRESSIVE_TAGS.map((item) => (
                          <button
                            key={item.tag}
                            type="button"
                            title={item.description}
                            onClick={() => handleInsertTag(item.tag)}
                            className="px-2 py-1 text-xs font-mono text-blue-700 bg-blue-50 hover:bg-blue-100 rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            + {item.tag}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {turns.map((turn, idx) => {
                        const isSpeakerOne = turn.speaker === speakers[0].name;
                        return (
                          <div key={turn.id} className="py-4 flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const nextSpeaker = isSpeakerOne
                                  ? speakers[1].name
                                  : speakers[0].name;
                                setTurns((prev) =>
                                  prev.map((t) =>
                                    t.id === turn.id ? { ...t, speaker: nextSpeaker } : t
                                  )
                                );
                              }}
                              title="Klik untuk ganti pembicara"
                              className={`mt-0.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 min-w-[96px] text-center ${
                                isSpeakerOne
                                  ? "bg-slate-900 text-white border-slate-900"
                                  : "bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100"
                              }`}
                            >
                              {turn.speaker || `Pembicara ${isSpeakerOne ? 1 : 2}`}
                            </button>

                            <textarea
                              ref={(el) => {
                                turnInputRefs.current[turn.id] = el;
                              }}
                              value={turn.text}
                              onFocus={() => setFocusedTurnId(turn.id)}
                              onChange={(e) => {
                                const val = e.target.value;
                                setTurns((prev) =>
                                  prev.map((t) =>
                                    t.id === turn.id ? { ...t, text: val } : t
                                  )
                                );
                              }}
                              rows={2}
                              aria-label={`Baris dialog ${idx + 1}`}
                              placeholder={`Tulis dialog ${turn.speaker}...`}
                              className="flex-1 resize-y text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                            />

                            {turns.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveTurn(turn.id)}
                                aria-label={`Hapus baris ${idx + 1}`}
                                className="p-2 text-slate-400 hover:text-red-600 rounded-lg transition-colors shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                      <button
                        type="button"
                        onClick={handleAddTurn}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Tambah Baris Dialog</span>
                      </button>

                      <span className="text-xs text-slate-500 font-mono tabular-nums">
                        {turns.length} baris · {dialogueCharCount} / 5.000 karakter
                      </span>
                    </div>
                  </>
                )}
              </section>

              {/* Right Column: Voice Configuration & Generate CTA */}
              <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
                {mode === "single" ? (
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Pilih Karakter Suara
                    </h2>
                    <div className="mt-3 space-y-2">
                      {VOICE_OPTIONS.map((voice) => {
                        const selected = singleVoice === voice.id;
                        return (
                          <button
                            key={voice.id}
                            type="button"
                            onClick={() => setSingleVoice(voice.id)}
                            className={`w-full text-left px-4 py-3 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                              selected
                                ? "border-blue-600 bg-blue-50/40"
                                : "border-slate-200 hover:border-slate-300 bg-white"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-slate-900">
                                  {voice.name}
                                </span>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-xs text-slate-500">
                                  {voice.tone}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600 truncate">
                                {voice.bestFor}
                              </p>
                            </div>
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                                selected
                                  ? "bg-blue-600 border-blue-600 text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {selected && <Check className="w-3 h-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Pengaturan Dua Pembicara
                    </h2>

                    {([0, 1] as const).map((idx) => {
                      const sp = speakers[idx];
                      return (
                        <div
                          key={idx}
                          className={idx === 1 ? "pt-5 border-t border-slate-200 space-y-3" : "space-y-3"}
                        >
                          <div className="text-xs font-semibold text-slate-500">
                            Pembicara {idx + 1}
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label
                                htmlFor={`speaker-name-${idx}`}
                                className="block text-xs text-slate-600 mb-1"
                              >
                                Nama
                              </label>
                              <input
                                id={`speaker-name-${idx}`}
                                type="text"
                                value={sp.name}
                                onChange={(e) =>
                                  handleUpdateSpeakerName(idx, e.target.value)
                                }
                                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                              />
                            </div>
                            <div>
                              <label
                                htmlFor={`speaker-voice-${idx}`}
                                className="block text-xs text-slate-600 mb-1"
                              >
                                Suara
                              </label>
                              <select
                                id={`speaker-voice-${idx}`}
                                value={sp.voiceName}
                                onChange={(e) => {
                                  const nextVoice = e.target.value as VoiceName;
                                  setSpeakers((prev) => {
                                    const copy: [SpeakerConfig, SpeakerConfig] = [
                                      { ...prev[0] },
                                      { ...prev[1] },
                                    ];
                                    copy[idx].voiceName = nextVoice;
                                    return copy;
                                  });
                                }}
                                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                              >
                                {VOICE_OPTIONS.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.name} ({v.tone})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div>
                            <label
                              htmlFor={`speaker-style-${idx}`}
                              className="block text-xs text-slate-600 mb-1"
                            >
                              Gaya Bicara
                            </label>
                            <input
                              id={`speaker-style-${idx}`}
                              type="text"
                              value={sp.style}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSpeakers((prev) => {
                                  const copy: [SpeakerConfig, SpeakerConfig] = [
                                    { ...prev[0] },
                                    { ...prev[1] },
                                  ];
                                  copy[idx].style = val;
                                  return copy;
                                });
                              }}
                              placeholder="Contoh: Ramah, santai, dan ekspresif"
                              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={!canGenerate || isGenerating}
                    onClick={handleGenerateSpeech}
                    className="w-full py-3 px-5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menghasilkan Audio...</span>
                      </>
                    ) : (
                      <>
                        <AudioLines className="w-4 h-4" />
                        <span>Buat Suara</span>
                      </>
                    )}
                  </button>
                  <p className="mt-2.5 text-xs text-center text-slate-500">
                    Output format WAV 24 kHz · 16-bit · Siap putar & unduh
                  </p>
                </div>
              </aside>
            </div>

            {/* Audio Player / Generating State */}
            {isGenerating ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex items-center gap-4">
                <div className="w-11 h-11 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Loader2 className="w-5 h-5 animate-spin" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-900">
                    Sedang menyintesis audio suara...
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Memproses intonasi, jeda kalimat, dan karakter vokal menjadi berkas WAV.
                  </div>
                </div>
              </div>
            ) : activeClip ? (
              <WaveformPlayer clip={activeClip} autoPlaySignal={autoPlaySignal} />
            ) : null}

            {/* Recent Clips Strip */}
            {clips.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Hasil Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSection("history")}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
                  >
                    Lihat Semua ({clips.length})
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {clips.slice(0, 3).map((clip) => (
                    <div
                      key={clip.id}
                      className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveClip(clip);
                          setAutoPlaySignal((n) => n + 1);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-sm font-medium text-slate-900 truncate">
                          {clip.title}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          {clip.mode === "dialogue" ? "Dialog" : "Tunggal"} · {clip.voiceSummary} ·{" "}
                          <span className="font-mono tabular-nums">
                            {formatDuration(clip.durationSec)}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadWavClip(clip)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        Unduh
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {section === "history" && (
          <div className="space-y-6">
            {activeClip && (
              <WaveformPlayer clip={activeClip} autoPlaySignal={autoPlaySignal} />
            )}
            <HistoryView
              clips={clips}
              activeClipId={activeClip?.id ?? null}
              onSelectClip={(clip) => {
                setActiveClip(clip);
                setAutoPlaySignal((n) => n + 1);
              }}
              onLoadIntoStudio={handleLoadIntoStudio}
              onDeleteClip={handleDeleteClip}
              onGoToStudio={() => setSection("studio")}
            />
          </div>
        )}

        {section === "guide" && (
          <GuideView
            onUseTagInDialogue={(tag) => {
              setMode("dialogue");
              setSection("studio");
              const lastId = turns[turns.length - 1]?.id;
              if (lastId) {
                setFocusedTurnId(lastId);
                setTurns((prev) =>
                  prev.map((t, idx) =>
                    idx === prev.length - 1
                      ? { ...t, text: `${t.text}${t.text ? " " : ""}${tag}` }
                      : t
                  )
                );
              }
            }}
            onGoToStudio={() => setSection("studio")}
          />
        )}
      </main>
    </div>
  );
}
