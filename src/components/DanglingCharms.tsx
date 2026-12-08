"use client";

import React, { useEffect, useRef, useState } from "react";
import { TagColor } from "@/types/note";
import { playSpringBoing } from "@/lib/sound";

export interface CharmItem {
  tag: string;
  color: TagColor;
  count: number;
  baseLength: number;
}

interface DanglingCharmsProps {
  charms: CharmItem[];
  activeTag: string | null;
  soundEnabled: boolean;
  onSelectTag: (tag: string | null) => void;
}

interface PhysicsState {
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  dragging: boolean;
  startX: number;
  startY: number;
  moved: boolean;
}

const TAG_CSS_VARS: Record<TagColor, string> = {
  terracotta: "var(--tag-terracotta)",
  sky: "var(--tag-sky)",
  forest: "var(--tag-forest)",
  amber: "var(--tag-amber)",
  plum: "var(--tag-plum)",
  teal: "var(--tag-teal)",
};

function SingleCharm({
  item,
  selected,
  soundEnabled,
  onClick,
}: {
  item: CharmItem;
  selected: boolean;
  soundEnabled: boolean;
  onClick: () => void;
}) {
  const [offset, setOffset] = useState({ dx: 0, dy: 0 });
  const physRef = useRef<PhysicsState>({
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0,
    dragging: false,
    startX: 0,
    startY: 0,
    moved: false,
  });
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const startSpringLoop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    const step = () => {
      const p = physRef.current;
      if (p.dragging) return;

      // Damped spring toward (0, 0)
      const stiffness = 0.16;
      const damping = 0.82;
      p.vx = (p.vx - p.dx * stiffness) * damping;
      p.vy = (p.vy - p.dy * stiffness) * damping;
      p.dx += p.vx;
      p.dy += p.vy;

      if (
        Math.abs(p.dx) < 0.25 &&
        Math.abs(p.dy) < 0.25 &&
        Math.abs(p.vx) < 0.25 &&
        Math.abs(p.vy) < 0.25
      ) {
        p.dx = 0;
        p.dy = 0;
        p.vx = 0;
        p.vy = 0;
        setOffset({ dx: 0, dy: 0 });
        rafRef.current = null;
        return;
      }

      setOffset({ dx: p.dx, dy: p.dy });
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const p = physRef.current;
    p.dragging = true;
    p.startX = e.clientX - p.dx;
    p.startY = e.clientY - p.dy;
    p.moved = false;
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const p = physRef.current;
    if (!p.dragging) return;
    const rawDx = e.clientX - p.startX;
    const rawDy = e.clientY - p.startY;
    // Slight resistance when pulling far
    const clampedDx = Math.max(-75, Math.min(75, rawDx * 0.82));
    const clampedDy = Math.max(-14, Math.min(96, rawDy * 0.82));
    if (Math.hypot(clampedDx, clampedDy) > 6) {
      p.moved = true;
    }
    p.dx = clampedDx;
    p.dy = clampedDy;
    setOffset({ dx: clampedDx, dy: clampedDy });
  };

  const handlePointerUp = () => {
    const p = physRef.current;
    if (!p.dragging) return;
    p.dragging = false;
    if (p.moved) {
      if (p.dy > 24) {
        playSpringBoing(soundEnabled);
      }
      startSpringLoop();
    } else {
      startSpringLoop();
      onClick();
    }
  };

  const stringHeight = Math.max(8, item.baseLength + offset.dy);
  const tiltDeg = Math.max(-18, Math.min(18, -offset.dx * 0.24));

  return (
    <div
      className="charm-anchor"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      title={`Filter #${item.tag} (${item.count}) — or tug to stretch!`}
    >
      <div
        className="charm-string"
        style={{
          height: `${stringHeight}px`,
          transform: `skewX(${(-offset.dx * 0.55).toFixed(1)}deg)`,
        }}
      />
      <div
        className={`charm-tag ${selected ? "selected" : ""}`}
        style={{
          backgroundColor: TAG_CSS_VARS[item.color] ?? "var(--tag-teal)",
          transform: `translate(${offset.dx.toFixed(1)}px, 0px) rotate(${tiltDeg.toFixed(1)}deg)`,
        }}
      >
        <span>#{item.tag}</span>
        <span style={{ opacity: 0.78, fontSize: "0.66rem" }}>{item.count}</span>
      </div>
    </div>
  );
}

export function DanglingCharms({
  charms,
  activeTag,
  soundEnabled,
  onSelectTag,
}: DanglingCharmsProps) {
  if (charms.length === 0) return null;

  return (
    <div className="charms-strip" data-wren-perch="charms">
      {charms.map((item) => (
        <SingleCharm
          key={item.tag}
          item={item}
          selected={activeTag === item.tag}
          soundEnabled={soundEnabled}
          onClick={() => onSelectTag(activeTag === item.tag ? null : item.tag)}
        />
      ))}
      <span className="charms-hint">Drag a tag. Pull further to let it spring back.</span>
    </div>
  );
}
