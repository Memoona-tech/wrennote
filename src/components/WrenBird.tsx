"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { playBirdChirp } from "@/lib/sound";

interface WrenBirdProps {
  enabled: boolean;
  soundEnabled: boolean;
  isTyping: boolean;
  reaction?: { id: number; text: string } | null;
}

interface Point {
  x: number;
  y: number;
}

const IDLE_CHIRPS = [
  "chirp!",
  "all yours, offline",
  "no ads here ♪",
  "stored on device",
  "tiny quiet note",
  "flap flap",
  "zero cloud!",
];

export function WrenBird({
  enabled,
  soundEnabled,
  isTyping,
  reaction,
}: WrenBirdProps) {
  const [pos, setPos] = useState<Point>({ x: 320, y: 80 });
  const [facing, setFacing] = useState<1 | -1>(1);
  const [flying, setFlying] = useState(false);
  const [wingPhase, setWingPhase] = useState(0);
  const [hopOffset, setHopOffset] = useState(0);
  const [blinking, setBlinking] = useState(false);
  const [headTilt, setHeadTilt] = useState(0);
  const [bubble, setBubble] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const posRef = useRef<Point>({ x: 320, y: 80 });
  const flyingRef = useRef(false);
  const perchNameRef = useRef<string>("");
  const animRafRef = useRef<number | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);

  const showBubble = useCallback((msg: string, duration = 2200) => {
    setBubble(msg);
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubble(null);
    }, duration);
  }, []);

  const findPerches = useCallback((): Array<{ name: string; point: Point }> => {
    if (typeof document === "undefined") return [];
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-wren-perch]"));
    const results: Array<{ name: string; point: Point }> = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 12 || rect.height < 12) continue;
      if (rect.top < 42) continue;
      if (rect.right < 0 || rect.left > vw || rect.bottom < 0 || rect.top > vh) continue;
      const name = el.dataset.wrenPerch || "spot";
      const align = el.dataset.wrenAlign || "right";
      let x = rect.right - 56;
      if (align === "left") x = rect.left + 26;
      if (align === "center") x = rect.left + rect.width * 0.5 - 20;
      const y = rect.top - 36;
      x = Math.max(16, Math.min(vw - 58, x));
      if (y < vh - 56) {
        results.push({ name, point: { x, y } });
      }
    }
    return results;
  }, []);

  // Initial perch placement
  useEffect(() => {
    if (!enabled) return;
    const placeInitial = () => {
      const perches = findPerches();
      const preferred =
        perches.find((p) => p.name === "paper-top") ??
        perches[0] ?? {
          name: "fallback",
          point: { x: Math.min(window.innerWidth - 90, 520), y: 112 },
        };
      posRef.current = preferred.point;
      perchNameRef.current = preferred.name;
      setPos(preferred.point);
      setReady(true);
    };

    const t = window.setTimeout(placeInitial, 120);
    return () => window.clearTimeout(t);
  }, [enabled, findPerches]);

  // Keep perched neatly on resize
  useEffect(() => {
    if (!enabled) return;
    const onResize = () => {
      if (flyingRef.current) return;
      const perches = findPerches();
      const same = perches.find((p) => p.name === perchNameRef.current) ?? perches[0];
      if (same) {
        posRef.current = same.point;
        setPos(same.point);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [enabled, findPerches]);

  const flyTo = useCallback((target: Point, targetName: string) => {
    if (animRafRef.current) cancelAnimationFrame(animRafRef.current);

    const start = { ...posRef.current };
    const dx = target.x - start.x;
    const dy = target.y - start.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 14) return;

    setFacing(dx >= 0 ? 1 : -1);
    setFlying(true);
    flyingRef.current = true;

    // Control point arches gracefully above midpoint
    const mid: Point = {
      x: (start.x + target.x) / 2,
      y: Math.min(start.y, target.y) - Math.min(130, 35 + dist * 0.25),
    };

    const duration = Math.min(1650, Math.max(680, dist * 2.1));
    const startTime = performance.now();

    const frame = (now: number) => {
      const rawT = Math.min(1, (now - startTime) / duration);
      // Ease in-out cubic
      const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      const oneMinusT = 1 - t;
      const x = oneMinusT * oneMinusT * start.x + 2 * oneMinusT * t * mid.x + t * t * target.x;
      const y = oneMinusT * oneMinusT * start.y + 2 * oneMinusT * t * mid.y + t * t * target.y;

      posRef.current = { x, y };
      setPos({ x, y });
      setWingPhase((now * 0.025) % (Math.PI * 2));

      if (rawT < 1) {
        animRafRef.current = requestAnimationFrame(frame);
      } else {
        flyingRef.current = false;
        perchNameRef.current = targetName;
        setFlying(false);
        setWingPhase(0);
        // Little landing bounce
        setHopOffset(-5);
        window.setTimeout(() => setHopOffset(0), 150);
      }
    };

    animRafRef.current = requestAnimationFrame(frame);
  }, []);

  const flyToAnotherPerch = useCallback(() => {
    const perches = findPerches();
    if (perches.length === 0) return;
    const others = perches.filter((p) => p.name !== perchNameRef.current);
    const pool = others.length > 0 ? others : perches;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    if (chosen) {
      flyTo(chosen.point, chosen.name);
    }
  }, [findPerches, flyTo]);

  // Autonomous flight loop (pauses politely while user is typing)
  useEffect(() => {
    if (!enabled || !ready) return;
    const interval = window.setInterval(() => {
      if (flyingRef.current || isTyping) return;
      if (Math.random() < 0.72) {
        flyToAnotherPerch();
      } else {
        // Quick playful hop in place
        setHopOffset(-7);
        window.setTimeout(() => setHopOffset(0), 140);
      }
    }, 11500);

    return () => window.clearInterval(interval);
  }, [enabled, ready, isTyping, flyToAnotherPerch]);

  // Idle blinks & head tilts
  useEffect(() => {
    if (!enabled) return;
    const blinkInterval = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 140);
      if (!flyingRef.current && Math.random() < 0.45) {
        setHeadTilt(Math.random() < 0.5 ? -8 : 8);
        window.setTimeout(() => setHeadTilt(0), 650);
      }
    }, 3600);
    return () => window.clearInterval(blinkInterval);
  }, [enabled]);

  // Reaction to user milestones (pinning, checking off todo, etc.)
  useEffect(() => {
    if (!enabled || !reaction) return;
    setHopOffset(-9);
    window.setTimeout(() => setHopOffset(0), 160);
    showBubble(reaction.text, 2000);
    playBirdChirp(soundEnabled);
  }, [enabled, reaction, soundEnabled, showBubble]);

  useEffect(() => {
    return () => {
      if (animRafRef.current) cancelAnimationFrame(animRafRef.current);
      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    };
  }, []);

  if (!enabled || !ready) return null;

  const handleBirdClick = () => {
    playBirdChirp(soundEnabled);
    const line = IDLE_CHIRPS[Math.floor(Math.random() * IDLE_CHIRPS.length)];
    showBubble(line, 2000);
    setHopOffset(-10);
    window.setTimeout(() => {
      setHopOffset(0);
      flyToAnotherPerch();
    }, 120);
  };

  const wingY = flying ? Math.sin(wingPhase) * 9 : 0;
  const wingRot = flying ? Math.sin(wingPhase) * 28 : 0;

  return (
    <div className="wren-layer" aria-hidden="false">
      <div
        className="wren-actor"
        role="button"
        tabIndex={0}
        aria-label="Wrennote bird companion — click to chirp and fly"
        title="Click me to chirp or fly to another spot!"
        onClick={handleBirdClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleBirdClick();
          }
        }}
        style={{
          transform: `translate3d(${pos.x.toFixed(1)}px, ${(pos.y + hopOffset).toFixed(1)}px, 0)`,
          transition: flying ? "none" : "transform 0.16s ease-out",
        }}
      >
        {bubble && <div className="wren-bubble">{bubble}</div>}

        <svg
          width="46"
          height="42"
          viewBox="0 0 48 44"
          fill="none"
          style={{
            transform: `scaleX(${facing}) rotate(${(flying ? -8 : headTilt * 0.35).toFixed(1)}deg)`,
            transition: "transform 0.18s ease",
            overflow: "visible",
          }}
        >
          {/* Upturned wren tail */}
          <path
            d="M13 24 L3 12 L8 26 Z"
            fill="#1f5b60"
            stroke="#153f43"
            strokeWidth="1"
            strokeLinejoin="round"
          />

          {/* Legs when perched */}
          {!flying && (
            <g stroke="#2a2f2b" strokeWidth="1.7" strokeLinecap="round">
              <path d="M22 32 L20 39 M20 39 L24 39" />
              <path d="M27 32 L28 39 M28 39 L32 39" />
            </g>
          )}

          {/* Main plump wren body */}
          <path
            d="M12 25 C10 16, 17 9, 27 10 C34 11, 38 17, 35 25 C31 33, 17 33, 12 25 Z"
            fill="#28757a"
          />

          {/* Warm cream-buff belly */}
          <path
            d="M18 24 C20 30, 29 31, 33 24 C30 20, 22 20, 18 24 Z"
            fill="#dec29b"
          />

          {/* Beak */}
          <path d="M35 14 L44 13 L36 18 Z" fill="#23302c" />

          {/* Animated wing */}
          <g
            style={{
              transformOrigin: "23px 19px",
              transform: `translateY(${wingY.toFixed(1)}px) rotate(${wingRot.toFixed(1)}deg)`,
            }}
          >
            <path
              d={
                flying
                  ? "M17 19 C14 7, 25 2, 30 13 C27 19, 21 22, 17 19 Z"
                  : "M16 20 C17 15, 25 14, 28 20 C25 24, 19 24, 16 20 Z"
              }
              fill="#1d5b60"
              stroke="#16464a"
              strokeWidth="0.9"
            />
          </g>

          {/* Eye */}
          {blinking ? (
            <path
              d="M29.5 14.5 Q31.5 16 33.5 14.5"
              stroke="#12211c"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ) : (
            <>
              <circle cx="31.5" cy="14.5" r="2.1" fill="#12211c" />
              <circle cx="32.1" cy="13.8" r="0.7" fill="#ffffff" />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
