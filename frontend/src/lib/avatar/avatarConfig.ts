export interface TalkingHeadAvatarConfig {
  url: string;
  body?: "M" | "F";
  avatarMood?: string;
  lipsyncLang?: string;
  baseline?: Record<string, number>;
  retarget?: Record<string, unknown>;
  modelDynamicBones?: Record<string, unknown>[];
}

export interface TalkingHeadInstance {
  armature: unknown;
  animQueue: unknown[];
  moodName: string;
  showAvatar(
    avatar: TalkingHeadAvatarConfig,
    onprogress?: ((ev: ProgressEvent) => void) | null
  ): Promise<void>;
  setMood(mood: string): void;
  setView(view: string, opt?: Record<string, unknown>): void;
  playGesture(name: string, dur?: number, mirror?: boolean, ms?: number): void;
  stopGesture(ms?: number): void;
  playPose(url: string, onprogress?: ((ev: ProgressEvent) => void) | null, dur?: number): Promise<void>;
  stopPose(): void;
  playAnimation(url: string, onprogress?: ((ev: ProgressEvent) => void) | null, dur?: number): Promise<void>;
  stopAnimation(): void;
  speakText(text: string, opt?: Record<string, unknown>): Promise<void>;
  speakEmoji(emoji: string): Promise<void>;
  pauseSpeaking(): void;
  lookAtCamera(t: number): void;
  start(): void;
  stop(): void;
}

export interface AvatarVoiceProfile {
  voiceHints: string[];
  lang: "hi-IN" | "en-IN" | "en-US";
  pitch: number;
  rate: number;
  voiceLabel: string;
  greeting: string;
}

export interface AvatarPersona {
  id: string;
  label: string;
  emoji: string;
  roleTag: string;
  voice: AvatarVoiceProfile;
  config: TalkingHeadAvatarConfig;
}

export function getPersonaById(id: string): AvatarPersona {
  return AVATAR_PERSONAS.find((p) => p.id === id) || AVATAR_PERSONAS[0];
}

export const AVATAR_PERSONAS: AvatarPersona[] = [
  {
    id: "Riya",
    label: "Riya",
    emoji: "👩🏽‍💼",
    roleTag: "Muneem CFO (4.5MB)",
    voice: {
      voiceHints: ["Swara", "Google हिन्दी", "Lekha", "Veena", "Tara"],
      lang: "hi-IN",
      pitch: 1.04,
      rate: 1.0,
      voiceLabel: "Studio · hi-IN",
      greeting: "Namaste! Main Riya hoon, aapki Muneem CFO. Boliye, aaj kya hisaab likhna hai?",
    },
    config: {
      url: "/avatars/brunette.glb",
      body: "F",
      avatarMood: "happy",
      lipsyncLang: "en",
    },
  },
  {
    id: "Chetana",
    label: "Chetana",
    emoji: "👩🏽‍💻",
    roleTag: "Fast Lite (2.2MB)",
    voice: {
      voiceHints: ["Neerja", "Tara", "Vani", "Lekha", "Google हिन्दी"],
      lang: "en-IN",
      pitch: 1.12,
      rate: 1.04,
      voiceLabel: "Bella · Studio",
      greeting: "Hey there! I am Chetana. Tell me any quick sale or stock item, and I will log it right away.",
    },
    config: {
      url: "/avatars/vroid.glb",
      body: "F",
      avatarMood: "neutral",
      lipsyncLang: "en",
      baseline: { headRotateX: -0.1, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 },
      modelDynamicBones: [
        { bone: "J_Sec_Hair2_01", type: "mix2", stiffness: 100, damping: 4, limits: [null, null, [null, 0.01], null] },
        { bone: "J_Sec_Hair3_01", type: "mix2", stiffness: 150, damping: 4, limits: [null, null, [null, 0.01], null] },
        { bone: "J_Sec_Hair2_02", type: "mix2", stiffness: 100, damping: 4, limits: [null, null, [null, 0.01], null] },
        { bone: "J_Sec_Hair3_02", type: "mix2", stiffness: 150, damping: 4, limits: [null, null, [null, 0.01], null] },
        { bone: "J_Sec_Hair2_12", type: "mix2", stiffness: 100, damping: 4, pivot: true },
        { bone: "J_Sec_Hair3_12", type: "mix2", stiffness: 150, damping: 4 },
        { bone: "J_Sec_Hair2_13", type: "mix2", stiffness: 100, damping: 4, pivot: true },
        { bone: "J_Sec_Hair3_13", type: "mix2", stiffness: 150, damping: 4 },
      ],
    },
  },
  {
    id: "Kabir",
    label: "Kabir",
    emoji: "👨🏽‍💼",
    roleTag: "Udhaar Lead",
    voice: {
      voiceHints: ["Madhur", "Prabhat", "Rishi", "Aman", "Daniel"],
      lang: "hi-IN",
      pitch: 0.92,
      rate: 0.98,
      voiceLabel: "Studio Male · hi-IN",
      greeting: "Namaste! Main Kabir hoon. Udhaar vasooli aur PayScore badhaane ke liye, bas naam boliye.",
    },
    config: {
      url: "/avatars/avatarsdk.glb",
      body: "M",
      avatarMood: "neutral",
      lipsyncLang: "en",
      retarget: {
        Neck: { z: -0.01, rx: -0.15 },
        Neck1: { z: -0.01, rx: -0.15 },
        Neck2: { z: -0.01, rx: -0.15 },
        LeftShoulder: { rz: -0.3 },
        RightShoulder: { rz: 0.3 },
        scaleToEyesLevel: 1.0,
        origin: { y: -0.1 },
      },
      baseline: { headRotateX: -0.04, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 },
    },
  },
  {
    id: "Meera",
    label: "Meera",
    emoji: "👩🏽‍💻",
    roleTag: "GST Analyst",
    voice: {
      voiceHints: ["Neerja", "Vani", "Lekha", "Tara", "Karen"],
      lang: "en-IN",
      pitch: 1.06,
      rate: 0.98,
      voiceLabel: "Emma · Studio",
      greeting: "Hi! I am Meera, handling your GST invoices, HSN matching, and GSTR-3B returns seamlessly.",
    },
    config: {
      url: "/avatars/avaturn.glb",
      body: "F",
      avatarMood: "happy",
      lipsyncLang: "en",
      retarget: {
        Hips: { y: 0.03 },
        Spine: { y: 0.02 },
        Spine1: { y: 0.02, z: 0.01 },
        Spine2: { y: 0.02, z: 0.01 },
        Neck: { z: 0.02, y: 0.01 },
        Head: { z: 0.02 },
        LeftShoulder: { rx: -0.5 },
        RightShoulder: { rx: -0.5 },
        scaleToHipsLevel: 1.0,
      },
      baseline: { headRotateX: -0.05, eyeBlinkLeft: 0.15, eyeBlinkRight: 0.15 },
    },
  },
  {
    id: "Kalpana",
    label: "Kalpana",
    emoji: "👱🏽‍♀️",
    roleTag: "Studio High-Res",
    voice: {
      voiceHints: ["Jenny", "Aria", "Samantha", "Veena", "Victoria"],
      lang: "en-US",
      pitch: 1.0,
      rate: 0.96,
      voiceLabel: "Heart · Studio",
      greeting: "Good day! I am Kalpana, your studio financial advisor. Ask me for any forecast or team briefing.",
    },
    config: {
      url: "/avatars/mpfb.glb",
      body: "F",
      avatarMood: "happy",
      lipsyncLang: "en",
      baseline: { headRotateX: -0.01, eyeBlinkLeft: 0.05, eyeBlinkRight: 0.05 },
      modelDynamicBones: [
        { bone: "Ponytail1", type: "mix2", stiffness: 100, damping: 4, limits: [null, null, [null, 0.02], null], pivot: true },
        { bone: "Ponytail2", type: "mix2", stiffness: 150, damping: 4, limits: [null, null, [null, 0.01], null] },
        { bone: "Ponytail3", type: "mix2", stiffness: 200, damping: 4, limits: [null, null, [null, 0.01], null] },
      ],
    },
  },
];

export const AVATAR_GESTURES = [
  { id: "namaste", label: "Namaste", emoji: "🙏" },
  { id: "thumbup", label: "Thumb Up", emoji: "👍" },
  { id: "thumbdown", label: "Thumb Down", emoji: "👎" },
  { id: "handup", label: "Hand Up", emoji: "✋" },
  { id: "ok", label: "OK", emoji: "👌" },
  { id: "index", label: "Index", emoji: "☝️" },
  { id: "side", label: "Side", emoji: "🫱" },
  { id: "shrug", label: "Shrug", emoji: "🤷" },
] as const;

export const AVATAR_MOODS = [
  { id: "neutral", label: "Neutral", emoji: "😐" },
  { id: "happy", label: "Happy", emoji: "😊" },
  { id: "love", label: "Love", emoji: "🥰" },
  { id: "angry", label: "Angry", emoji: "😠" },
  { id: "sad", label: "Sad", emoji: "😔" },
  { id: "fear", label: "Alert", emoji: "😱" },
  { id: "disgust", label: "Disgust", emoji: "😒" },
  { id: "sleep", label: "Rest", emoji: "😴" },
] as const;

export const AVATAR_EMOJIS = [
  "🙏", "👋", "👍", "👎", "👌", "🤷",
  "😊", "😀", "😄", "😆", "😝", "😉",
  "🥰", "😍", "🤩", "😏", "🤔", "👀",
  "😳", "😬", "🙄", "😔", "😭", "😡", "😴",
] as const;

export const AVATAR_POSES = [
  { id: "straight", label: "Straight", kind: "pose" as const, target: "straight" },
  { id: "side", label: "Side", kind: "pose" as const, target: "side" },
  { id: "hip", label: "Hip", kind: "pose" as const, target: "hip" },
  { id: "turn", label: "Turn", kind: "pose" as const, target: "turn" },
  { id: "back", label: "Back", kind: "pose" as const, target: "back" },
  { id: "wide", label: "Wide", kind: "pose" as const, target: "wide" },
  { id: "sitting", label: "Sitting", kind: "pose" as const, target: "sitting" },
  { id: "oneknee", label: "One Knee", kind: "pose" as const, target: "oneknee" },
  { id: "kneel", label: "Kneel", kind: "pose" as const, target: "kneel" },
  { id: "bend", label: "Bend", kind: "pose" as const, target: "bend" },
  { id: "dance", label: "Dance", kind: "pose" as const, target: "/poses/dance.fbx" },
  { id: "walking", label: "Walk", kind: "anim" as const, target: "/animations/walking.fbx" },
] as const;

export const CAMERA_VIEWS = [
  { id: "upper", label: "Upper" },
  { id: "head", label: "Face" },
  { id: "mid", label: "Mid" },
  { id: "full", label: "Full" },
] as const;

const DEVANAGARI_MAP: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "ee", उ: "u", ऊ: "oo", ए: "e", ऐ: "ai", ओ: "o", औ: "au",
  क: "ka", ख: "kha", ग: "ga", घ: "gha", च: "cha", छ: "chha", ज: "ja", झ: "jha",
  ट: "ta", ठ: "tha", ड: "da", ढ: "dha", त: "ta", थ: "tha", द: "da", ध: "dha", न: "na",
  प: "pa", फ: "pha", ब: "ba", भ: "bha", म: "ma", य: "ya", र: "ra", ल: "la", व: "va",
  श: "sha", ष: "sha", स: "sa", ह: "ha", ड़: "da", ढ़: "dha",
  "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
  "ं": "n", "ँ": "n", "्": "", "₹": "rupay ", "।": ".",
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

/** Transliterate Devanagari + Hinglish text into ASCII phonetic cues so LipsyncEn drives smooth visemes. */
export function romanizeForLipSync(text: string): string {
  let out = "";
  for (const ch of text) {
    out += DEVANAGARI_MAP[ch] ?? ch;
  }
  return out.replace(/\s+/g, " ").trim();
}
