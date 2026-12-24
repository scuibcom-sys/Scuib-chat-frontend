"use client";

import { useCallback, useEffect, useRef } from "react";

type UseStoryGesturesOptions = {
  onPrev: () => void;
  onNext: () => void;
  onPauseChange: (paused: boolean) => void;
  disabled?: boolean;
};

const HOLD_DELAY_MS = 200;
const SWIPE_THRESHOLD_PX = 45;
const TAP_MOVE_LIMIT_PX = 14;

/**
 * Unified WhatsApp-style status gestures on a single full-screen overlay:
 * - Quick tap on the left half  -> previous status
 * - Quick tap on the right half -> next status
 * - Hold (>= 200 ms) anywhere    -> pause while held, resume on release
 * - Horizontal swipe            -> left-to-right (dx > 0) = previous, right-to-left (dx < 0) = next
 */
export function useStoryGestures({
  onPrev,
  onNext,
  onPauseChange,
  disabled = false,
}: UseStoryGesturesOptions) {
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const activePointerIdRef = useRef<number | null>(null);
  const isHoldRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearHoldTimer, [clearHoldTimer]);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (disabled) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;

      activePointerIdRef.current = event.pointerId;
      startXRef.current = event.clientX;
      startYRef.current = event.clientY;
      isHoldRef.current = false;

      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }

      onPauseChange(true);
      clearHoldTimer();
      holdTimerRef.current = setTimeout(() => {
        isHoldRef.current = true;
      }, HOLD_DELAY_MS);
    },
    [disabled, onPauseChange, clearHoldTimer],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      const dx = event.clientX - startXRef.current;
      const dy = event.clientY - startYRef.current;

      if (Math.hypot(dx, dy) > TAP_MOVE_LIMIT_PX) {
        clearHoldTimer();
      }
    },
    [clearHoldTimer],
  );

  const onPointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      activePointerIdRef.current = null;

      clearHoldTimer();
      const wasHold = isHoldRef.current;
      isHoldRef.current = false;
      onPauseChange(false);

      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore
      }

      if (disabled) return;

      const dx = event.clientX - startXRef.current;
      const dy = event.clientY - startYRef.current;

      if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.15) {
        if (dx > 0) {
          onPrev();
        } else {
          onNext();
        }
        return;
      }

      if (!wasHold && Math.hypot(dx, dy) <= TAP_MOVE_LIMIT_PX) {
        const rect = event.currentTarget.getBoundingClientRect();
        const relX = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5;
        if (relX < 0.5) {
          onPrev();
        } else {
          onNext();
        }
      }
    },
    [disabled, clearHoldTimer, onPauseChange, onPrev, onNext],
  );

  const onPointerCancel = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      activePointerIdRef.current = null;
      clearHoldTimer();
      isHoldRef.current = false;
      onPauseChange(false);
    },
    [clearHoldTimer, onPauseChange],
  );

  const onContextMenu = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onContextMenu,
  };
}
