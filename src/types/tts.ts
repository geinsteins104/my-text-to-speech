export type VoiceName = "Kore" | "Puck" | "Charon" | "Fenrir" | "Zephyr";

export type TtsMode = "single" | "dialogue";

export type AppSection = "studio" | "history" | "guide";

export interface VoiceOption {
  id: VoiceName;
  name: string;
  tone: string;
  bestFor: string;
}

export interface SpeakerConfig {
  name: string;
  voiceName: VoiceName;
  style: string;
}

export interface DialogueTurn {
  id: string;
  speaker: string;
  text: string;
}

export interface GeneratedClip {
  id: string;
  createdAt: number;
  mode: TtsMode;
  title: string;
  previewText: string;
  model: string;
  voiceSummary: string;
  styleSummary: string;
  durationSec: number;
  audioBase64: string;
  mimeType: string;
  peaks: number[];
  // Original inputs to allow reloading into editor
  singleText?: string;
  singleVoice?: VoiceName;
  singleStyle?: string;
  speakers?: [SpeakerConfig, SpeakerConfig];
  turns?: DialogueTurn[];
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: "Kore",
    name: "Kore",
    tone: "Jernih · Seimbang",
    bestFor: "Narasi artikel, berita, asisten informasi",
  },
  {
    id: "Puck",
    name: "Puck",
    tone: "Cerah · Ekspresif",
    bestFor: "Podcast santai, cerita, konten kreatif",
  },
  {
    id: "Charon",
    name: "Charon",
    tone: "Dalam · Tenang",
    bestFor: "Dokumenter, audiobuku, pengumuman formal",
  },
  {
    id: "Fenrir",
    name: "Fenrir",
    tone: "Tegas · Berwibawa",
    bestFor: "Presentasi bisnis, trailer, materi edukasi",
  },
  {
    id: "Zephyr",
    name: "Zephyr",
    tone: "Hangat · Ramah",
    bestFor: "Layanan pelanggan, sapaan interaktif, tutorial",
  },
];

export const STYLE_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: "Berita Profesional",
    prompt: "Penyiar berita yang jernih, tenang, artikulatif, dan profesional",
  },
  {
    label: "Podcast Santai",
    prompt: "Pembawa acara podcast yang hangat, antusias, dan terdengar akrab",
  },
  {
    label: "Narasi Buku",
    prompt: "Pencerita buku audio dengan tempo sedang, penuh penghayatan, dan lembut",
  },
  {
    label: "Panduan Produk",
    prompt: "Instruktur yang ramah, meyakinkan, dan mudah diikuti",
  },
];

export const EXPRESSIVE_TAGS: Array<{
  tag: string;
  label: string;
  description: string;
}> = [
  { tag: "<breath>", label: "Ambil Napas", description: "Jeda napas alami sebelum kalimat penting" },
  { tag: "<laugh>", label: "Tawa Ringan", description: "Sisipkan tawa natural di tengah dialog" },
  { tag: "<gasp>", label: "Terkejut", description: "Ekspresi kaget atau antusias singkat" },
  { tag: "|mhm|", label: "Respons Mhm", description: "Gumaman setuju saat lawan bicara selesai" },
  { tag: "|yeah|", label: "Respons Ya", description: "Penegasan singkat gaya percakapan alami" },
];

export const SINGLE_SAMPLES: Array<{
  label: string;
  voice: VoiceName;
  style: string;
  text: string;
}> = [
  {
    label: "Ringkasan Berita",
    voice: "Kore",
    style: "Penyiar berita yang jernih, tenang, dan profesional",
    text: "Selamat pagi pemirsa. Hari ini teknologi sintesis suara berbasis kecerdasan buatan semakin dekat dengan intonasi manusia, membantu kreator konten, pendidik, dan layanan publik menjangkau audiens lebih luas.",
  },
  {
    label: "Dongeng Malam",
    voice: "Charon",
    style: "Pencerita dengan suara hangat, lembut, dan tempo santai",
    text: "Di sebuah lembah yang selalu diselimuti kabut tipis setiap fajar, berdirilah menara jam tua yang loncengnya hanya berbunyi ketika seseorang datang membawa kisah baru.",
  },
  {
    label: "Sapaan Layanan",
    voice: "Zephyr",
    style: "Staf layanan pelanggan yang ramah, sopan, dan membantu",
    text: "Halo, terima kasih telah menghubungi pusat bantuan Swara. Untuk memeriksa status pesanan Anda, silakan sebutkan atau ketikkan nomor referensi Anda.",
  },
];

export const DIALOGUE_SAMPLE: {
  speakers: [SpeakerConfig, SpeakerConfig];
  turns: Array<{ speakerIndex: 0 | 1; text: string }>;
} = {
  speakers: [
    {
      name: "Raka",
      voiceName: "Puck",
      style: "Pembawa acara podcast yang antusias dan ramah",
    },
    {
      name: "Nadia",
      voiceName: "Kore",
      style: "Rekan bicara yang cerdas, santai, dan penasaran",
    },
  ],
  turns: [
    {
      speakerIndex: 0,
      text: "Selamat datang kembali di obrolan audio kita! <breath> Hari ini kita mau bahas cara mengubah teks biasa jadi percakapan yang hidup.",
    },
    {
      speakerIndex: 1,
      text: "Serius nih, |yeah| kadang kalau dengar suara mesin itu terasa kaku banget, tapi sekarang bisa ada jeda napas dan tawa juga ya?",
    },
    {
      speakerIndex: 0,
      text: "Betul banget! <laugh> Bahkan respons kecil seperti gumaman setuju bisa langsung menyatu di tengah dialog.",
    },
  ],
};
