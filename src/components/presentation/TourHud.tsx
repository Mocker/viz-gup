import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getActiveTourSteps, useVizStore } from '@/core/store';
import { loadStepAudioBlob } from '@/core/storage';
import { voiceover } from './VoiceoverEngine';

interface TourHudProps {
  allowExit?: boolean;
}

export function TourHud({ allowExit = true }: TourHudProps) {
  const doc = useVizStore((s) => s.doc);
  const tourActive = useVizStore((s) => s.tourActive);
  const tourPlaying = useVizStore((s) => s.tourPlaying);
  const activeStepIndex = useVizStore((s) => s.activeStepIndex);
  const activeTourFlowId = useVizStore((s) => s.activeTourFlowId);
  const voiceoverEnabled = useVizStore((s) => s.voiceoverEnabled);
  const nextStep = useVizStore((s) => s.nextStep);
  const prevStep = useVizStore((s) => s.prevStep);
  const goToStep = useVizStore((s) => s.goToStep);
  const toggleTourPlaying = useVizStore((s) => s.toggleTourPlaying);
  const toggleVoiceover = useVizStore((s) => s.toggleVoiceover);
  const stopTour = useVizStore((s) => s.stopTour);

  const objectUrlRef = useRef<string | null>(null);
  const steps = getActiveTourSteps(doc, activeTourFlowId);
  const step = tourActive ? steps[activeStepIndex] : undefined;

  // Keyboard navigation while tour is active
  useEffect(() => {
    if (!tourActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        nextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevStep();
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleTourPlaying();
      } else if (e.key === 'Escape' && allowExit) {
        e.preventDefault();
        stopTour();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tourActive, nextStep, prevStep, toggleTourPlaying, stopTour, allowExit]);

  // Voiceover + autoplay synchronization
  useEffect(() => {
    voiceover.stop();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    if (!tourActive || !step) return;

    let cancelled = false;
    let advanceTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleAdvance = (delayMs: number) => {
      if (!tourPlaying || cancelled) return;
      advanceTimer = setTimeout(() => {
        if (!cancelled) nextStep();
      }, delayMs);
    };

    if (voiceoverEnabled) {
      void (async () => {
        const blob = await loadStepAudioBlob(step.id);
        if (cancelled) return;
        let blobUrl: string | null = null;
        if (blob) {
          blobUrl = URL.createObjectURL(blob);
          objectUrlRef.current = blobUrl;
        }
        voiceover.speak(step.narration || step.title, {
          rate: doc.meta.voiceover?.rate ?? 1,
          audioBlobUrl: blobUrl,
          onComplete: () => {
            if (tourPlaying && !cancelled) {
              scheduleAdvance(900);
            }
          },
        });
      })();
    } else if (tourPlaying) {
      scheduleAdvance(step.autoAdvanceMs ?? 5000);
    }

    return () => {
      cancelled = true;
      if (advanceTimer) clearTimeout(advanceTimer);
      voiceover.stop();
    };
  }, [
    tourActive,
    tourPlaying,
    activeStepIndex,
    voiceoverEnabled,
    step,
    doc.meta.voiceover?.rate,
    nextStep,
  ]);

  if (!tourActive || steps.length === 0) return null;

  return (
    <div
      role="region"
      aria-label="Walkthrough playback controls"
      className="pointer-events-auto absolute bottom-4 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-rule-strong bg-paper-card/96 px-3 py-1.5 shadow-[0_10px_30px_-14px_rgba(20,20,19,0.28)] backdrop-blur-sm"
    >
      <button
        type="button"
        onClick={prevStep}
        disabled={activeStepIndex === 0}
        aria-label="Previous step"
        className="rounded-full p-1.5 text-ink transition-colors duration-150 hover:bg-paper-subtle disabled:opacity-35"
      >
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
      </button>

      <button
        type="button"
        onClick={toggleTourPlaying}
        aria-label={tourPlaying ? 'Pause walkthrough' : 'Play walkthrough'}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-cobalt text-white transition-colors duration-150 hover:bg-cobalt-hover"
      >
        {tourPlaying ? (
          <Pause className="h-3.5 w-3.5" strokeWidth={2} />
        ) : (
          <Play className="h-3.5 w-3.5 translate-x-[0.5px]" strokeWidth={2} />
        )}
      </button>

      <button
        type="button"
        onClick={nextStep}
        disabled={activeStepIndex >= steps.length - 1}
        aria-label="Next step"
        className="rounded-full p-1.5 text-ink transition-colors duration-150 hover:bg-paper-subtle disabled:opacity-35"
      >
        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
      </button>

      <div className="mx-1 h-4 w-px bg-rule" />

      {/* Step progress dots */}
      <div className="flex items-center gap-1.5 px-1">
        {steps.map((s, idx) => (
          <button
            key={s.id}
            type="button"
            onClick={() => goToStep(idx)}
            aria-label={`Go to step ${idx + 1}: ${s.title}`}
            aria-current={idx === activeStepIndex ? 'step' : undefined}
            className={
              idx === activeStepIndex
                ? 'h-2 w-5 rounded-full bg-cobalt transition-all duration-150'
                : 'h-2 w-2 rounded-full bg-rule-strong transition-colors duration-150 hover:bg-ink-muted'
            }
          />
        ))}
      </div>

      <div className="mx-1 h-4 w-px bg-rule" />

      <button
        type="button"
        onClick={toggleVoiceover}
        aria-label={voiceoverEnabled ? 'Mute voiceover' : 'Enable voiceover'}
        aria-pressed={voiceoverEnabled}
        className={
          voiceoverEnabled
            ? 'rounded-full bg-cobalt-tint p-1.5 text-cobalt transition-colors duration-150'
            : 'rounded-full p-1.5 text-ink-muted transition-colors duration-150 hover:bg-paper-subtle hover:text-ink'
        }
      >
        {voiceoverEnabled ? (
          <Volume2 className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <VolumeX className="h-4 w-4" strokeWidth={1.75} />
        )}
      </button>

      {allowExit && (
        <button
          type="button"
          onClick={stopTour}
          aria-label="Exit walkthrough"
          className="rounded-full p-1.5 text-ink-muted transition-colors duration-150 hover:bg-paper-subtle hover:text-ink"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}
    </div>
  );
}
