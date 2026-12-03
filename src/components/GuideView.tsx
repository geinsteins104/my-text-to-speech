import { ArrowRight } from "lucide-react";
import { EXPRESSIVE_TAGS, VOICE_OPTIONS } from "../types/tts";

interface GuideViewProps {
  onUseTagInDialogue: (tag: string) => void;
  onGoToStudio: () => void;
}

export function GuideView({ onUseTagInDialogue, onGoToStudio }: GuideViewProps) {
  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance">
            Panduan Penulisan Naskah & Ekspresi Suara
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-2xl">
            Gunakan arahan gaya vokal dan tag ekspresif agar pelafalan, jeda, serta intonasi terdengar alami dalam Bahasa Indonesia maupun bahasa lainnya.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToStudio}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <span>Kembali ke Studio</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            01. Katalog Karakter Suara
          </h2>
        </div>
        <div className="divide-y divide-slate-200">
          {VOICE_OPTIONS.map((voice) => (
            <div
              key={voice.id}
              className="px-6 py-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{voice.name}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-xs text-slate-500">{voice.tone}</span>
                </div>
                <p className="mt-0.5 text-sm text-slate-600">{voice.bestFor}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            02. Tag Ekspresif Khusus Mode Dialog
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Sisipkan tag berikut langsung ke dalam kalimat di editor Dialog Dua Pembicara.
          </p>
        </div>
        <div className="divide-y divide-slate-200">
          {EXPRESSIVE_TAGS.map((item) => (
            <div
              key={item.tag}
              className="px-6 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <code className="font-mono text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                    {item.tag}
                  </code>
                  <span className="text-sm font-medium text-slate-900">{item.label}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{item.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onUseTagInDialogue(item.tag)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
              >
                <span>Coba di Dialog</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-slate-900">
          03. Tips Tanda Baca & Arahan Gaya
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-6 text-sm text-slate-600">
          <div>
            <h3 className="font-semibold text-slate-900">Gunakan Tanda Baca Jelas</h3>
            <p className="mt-1.5 leading-relaxed">
              Koma memberi jeda singkat, titik mengakhiri intonasi, dan elipsis (...) memberi jeda reflektif yang lebih panjang.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Tulis Angka & Singkatan</h3>
            <p className="mt-1.5 leading-relaxed">
              Untuk istilah teknis atau singkatan lokal, menuliskannya sesuai cara baca membantu pelafalan tetap konsisten.
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Deskripsikan Nuansa Vokal</h3>
            <p className="mt-1.5 leading-relaxed">
              Di kolom Arahan Gaya, tuliskan karakter dan tempo seperti "santai, penuh senyum, dan tidak terburu-buru".
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
