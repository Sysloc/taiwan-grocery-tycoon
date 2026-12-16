// Sequential non-interrupting Web Audio & zh-TW TTS speech queue bridge
import { soundEngine } from './soundEngine.js';

export { soundEngine };
export const playDoorChime = () => soundEngine.playDoorChime();
export const initMobileAudioUnlock = () => soundEngine.initMobileAudioUnlock();
export const enqueueSpeech = (text, opts) => soundEngine.enqueueSpeech(text, opts);
