import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Play, Volume2, VolumeX } from "lucide-react";
import type { GeneratedClip } from "../types/tts";
import { base64ToWavBlob, downloadWavClip, formatDuration } from "../utils/audio";

interface WaveformPlayerProps {
  clip: GeneratedClip;
  autoPlaySignal?: number;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

export function WaveformPlayer({ clip, autoPlaySignal }: WaveformPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(clip.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isMuted, setIsMuted] = useState(false);

  const objectUrl = useMemo(() => {
    const blob = base64ToWavBlob(clip.audioBase64, clip.mimeType || "audio/wav");
    return URL.createObjectURL(blob);
  }, [clip.audioBase64, clip.mimeType]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [objectUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(clip.durationSec || 0);
    audio.playbackRate = playbackRate;
    audio.muted = isMuted;

    if (autoPlaySignal && autoPlaySignal > 0) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  }, [clip.id, autoPlaySignal]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
    }
  }, [isMuted]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = audioRef.current;
    const total = duration || audio?.duration || 0;
    if (!audio || total <= 0) return;
    const targetTime = Math.max(0, Math.min(total, ratio * total));
    audio.currentTime = targetTime;
    setCurrentTime(targetTime);
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <section
      aria-label="Pemutar Audio Hasil"
      className="bg-white border border-slate-200 rounded-xl p-5"
    >
      <audio
        ref={audioRef}
        src={objectUrl}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-slate-900 truncate">
            {clip.title}
          </h3>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {clip.voiceSummary}
            {clip.styleSummary ? ` · ${clip.styleSummary}` : ""}
            {" · "}
            24 kHz WAV
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadWavClip(clip)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Download className="w-4 h-4" />
            <span>Unduh WAV</span>
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-4">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? "Jeda audio" : "Putar audio"}
          className="w-11 h-11 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          {isPlaying ? (
            <Pause className="w-5 h-5 fill-current" />
          ) : (
            <Play className="w-5 h-5 fill-current ml-0.5" />
          )}
        </button>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Posisi pemutaran audio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = (e.clientX - rect.left) / rect.width;
            handleSeek(ratio);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              handleSeek(progressRatio + 0.05);
            } else if (e.key === "ArrowLeft") {
              handleSeek(progressRatio - 0.05);
            }
          }}
          className="flex-1 h-12 flex items-center gap-[3px] cursor-pointer select-none py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          {clip.peaks.map((peak, index) => {
            const barRatio = index / clip.peaks.length;
            const isActive = barRatio <= progressRatio;
            return (
              <span
                key={index}
                style={{ height: `${Math.max(14, Math.round(peak * 100))}%` }}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  isActive ? "bg-blue-600" : "bg-slate-200 hover:bg-slate-300"
                }`}
              />
            );
          })}
        </div>

        <div className="font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap shrink-0">
          {formatDuration(currentTime)} / {formatDuration(duration)}
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {SPEED_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => setPlaybackRate(rate)}
              className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 ${
                playbackRate === rate
                  ? "bg-white text-slate-900 font-medium shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setIsMuted((prev) => !prev)}
          aria-label={isMuted ? "Bunyikan suara" : "Bisukan suara"}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{isMuted ? "Dibisukan" : "Audio Aktif"}</span>
        </button>
      </div>
    </section>
  );
}
