import { stripMarkdownForSpeech } from '@/core/markdown';

export interface VoiceoverOptions {
  rate?: number;
  audioBlobUrl?: string | null;
  onComplete?: () => void;
}

class VoiceoverController {
  private currentAudio: HTMLAudioElement | null = null;

  stop() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
  }

  speak(narrationMarkdown: string, options: VoiceoverOptions = {}) {
    this.stop();
    const { rate = 1, audioBlobUrl, onComplete } = options;

    if (audioBlobUrl) {
      const audio = new Audio(audioBlobUrl);
      audio.playbackRate = rate;
      this.currentAudio = audio;
      audio.onended = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          onComplete?.();
        }
      };
      audio.onerror = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          onComplete?.();
        }
      };
      void audio.play().catch(() => {
        onComplete?.();
      });
      return;
    }

    const plain = stripMarkdownForSpeech(narrationMarkdown);
    if (!plain || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    const utterance = new SpeechSynthesisUtterance(plain);
    utterance.rate = Math.min(2, Math.max(0.5, rate));
    utterance.onend = () => {
      onComplete?.();
    };
    utterance.onerror = () => {
      onComplete?.();
    };
    window.speechSynthesis.speak(utterance);
  }
}

export const voiceover = new VoiceoverController();
