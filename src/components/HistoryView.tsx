import { useMemo, useState } from "react";
import { Download, Play, RotateCcw, Search, Trash2, Volume2 } from "lucide-react";
import type { GeneratedClip, TtsMode } from "../types/tts";
import { downloadWavClip, formatDuration, formatRelativeDate } from "../utils/audio";

interface HistoryViewProps {
  clips: GeneratedClip[];
  activeClipId: string | null;
  onSelectClip: (clip: GeneratedClip) => void;
  onLoadIntoStudio: (clip: GeneratedClip) => void;
  onDeleteClip: (id: string) => void;
  onGoToStudio: () => void;
}

export function HistoryView({
  clips,
  activeClipId,
  onSelectClip,
  onLoadIntoStudio,
  onDeleteClip,
  onGoToStudio,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | TtsMode>("all");

  const filteredClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clips.filter((clip) => {
      if (modeFilter !== "all" && clip.mode !== modeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        clip.title.toLowerCase().includes(q) ||
        clip.previewText.toLowerCase().includes(q) ||
        clip.voiceSummary.toLowerCase().includes(q)
      );
    });
  }, [clips, searchQuery, modeFilter]);

  if (clips.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <Volume2 className="w-6 h-6" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-slate-900">
          Belum ada klip suara tersimpan
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
          Setiap audio yang Anda buat di studio akan otomatis tersimpan di riwayat peramban agar mudah diputar ulang atau diunduh kembali.
        </p>
        <button
          type="button"
          onClick={onGoToStudio}
          className="mt-6 inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          Buat Suara Pertama
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Riwayat Klip Suara
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {clips.length} rekaman tersimpan secara lokal di peramban Anda
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari naskah atau suara..."
              aria-label="Cari klip suara"
              className="pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent w-56"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: "all", label: "Semua" },
                { id: "single", label: "Tunggal" },
                { id: "dialogue", label: "Dialog" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setModeFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  modeFilter === tab.id
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filteredClips.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Tidak ada klip yang cocok dengan filter pencarian Anda.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredClips.map((clip) => {
              const isSelected = clip.id === activeClipId;
              return (
                <div
                  key={clip.id}
                  className={`p-4 sm:px-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                    isSelected ? "bg-blue-50/40" : "hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{clip.mode === "dialogue" ? "Dialog" : "Tunggal"}</span>
                      <span aria-hidden="true">·</span>
                      <span>{clip.voiceSummary}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDuration(clip.durationSec)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(clip.createdAt)}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-slate-900 truncate">
                      {clip.title}
                    </h3>
                    <p className="mt-0.5 text-sm text-slate-600 line-clamp-1">
                      {clip.previewText}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSelectClip(clip)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Putar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoadIntoStudio(clip)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Muat Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadWavClip(clip)}
                      aria-label={`Unduh ${clip.title}`}
                      className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteClip(clip.id)}
                      aria-label={`Hapus ${clip.title}`}
                      className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
