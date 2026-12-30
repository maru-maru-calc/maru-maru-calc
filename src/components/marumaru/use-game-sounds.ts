// The sounds of the game.
import { useCallback, useEffect, useRef } from 'react';

import { SFX } from '@/audio/sfx';
import { useOneShotAudio } from '@/audio/use-one-shot-audio';

/**
 * Everything the game can be heard doing. The sound of a cleared stage and of a failed one play
 * by themselves, once each time the stage becomes that; the others are played by whoever does
 * what they are the sound of.
 */
export function useGameSounds(isClear: boolean, isFailed: boolean) {
  const { fadeOut: fadeOutClearSfx, play: playClearSfx } = useOneShotAudio(SFX.clear.source, SFX.clear.volume);
  const { fadeOut: fadeOutFailSfx, play: playFailSfx } = useOneShotAudio(SFX.fail.source, SFX.fail.volume);
  const { play: playBeadTouchSfx } = useOneShotAudio(SFX.beadTouch.source, SFX.beadTouch.volume);
  const { play: playBubblePopSfx } = useOneShotAudio(SFX.bubblePop.source, SFX.bubblePop.volume);
  const { play: playBackgroundBubbleSfx } = useOneShotAudio(SFX.backgroundBubble.source, SFX.backgroundBubble.volume);
  const { play: playUiActionSfx } = useOneShotAudio(SFX.uiAction.source, SFX.uiAction.volume);
  const { play: playMergeSfx } = useOneShotAudio(SFX.merge.source, SFX.merge.volume);
  const { play: playAnnihilationSfx } = useOneShotAudio(SFX.annihilation.source, SFX.annihilation.volume);
  /** Lets the sound of a result die away: the board is moving on. */
  const fadeOutResultSfx = useCallback(() => {
    fadeOutClearSfx();
    fadeOutFailSfx();
  }, [fadeOutClearSfx, fadeOutFailSfx]);
  const didPlayClearSfxRef = useRef(false);
  const didPlayFailSfxRef = useRef(false);

  useEffect(() => {
    if (!isClear) {
      didPlayClearSfxRef.current = false;
      return;
    }

    if (didPlayClearSfxRef.current) {
      return;
    }

    didPlayClearSfxRef.current = true;
    playClearSfx();
  }, [isClear, playClearSfx]);

  useEffect(() => {
    if (!isFailed) {
      didPlayFailSfxRef.current = false;
      return;
    }

    if (didPlayFailSfxRef.current) {
      return;
    }

    didPlayFailSfxRef.current = true;
    playFailSfx();
  }, [isFailed, playFailSfx]);

  return { playFailSfx, playBeadTouchSfx, playBubblePopSfx, playBackgroundBubbleSfx, playUiActionSfx, playMergeSfx, playAnnihilationSfx, fadeOutResultSfx };
}
