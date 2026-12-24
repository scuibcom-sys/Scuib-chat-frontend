"use client";

import Image from "next/image";
import { Pin, Plus } from "lucide-react";

type StatusRingAvatarProps = {
  label: string;
  avatarUrl?: string | null;
  initials?: string;
  avatarBgColor?: string;
  totalCount: number;
  viewedCount: number;
  isSelected?: boolean;
  isEmptyMine?: boolean;
  isPinned?: boolean;
  showAddBadge?: boolean;
  onAddClick?: () => void;
  size?: number;
  unviewedColor?: string;
  viewedColor?: string;
};

/**
 * WhatsApp-style SVG status ring:
 * - Unviewed segments: vibrant accent color (`unviewedColor`)
 * - Viewed segments: muted grey (`viewedColor` = #C2BCB6)
 * - Empty state ("My Status" with no updates): subtle neutral ring
 */
export function StatusRingAvatar({
  label,
  avatarUrl = null,
  initials,
  avatarBgColor = "#F5EFEA",
  totalCount,
  viewedCount,
  isSelected = false,
  isEmptyMine = false,
  isPinned = false,
  showAddBadge = false,
  onAddClick,
  size = 62,
  unviewedColor = "#3aa757",
  viewedColor = "#C2BCB6",
}: StatusRingAvatarProps) {
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const segments = Math.max(totalCount, 1);
  const gapPx = segments > 1 ? 4 : 0;
  const segmentLength = Math.max((circumference - segments * gapPx) / segments, 2);
  const innerSize = size - 8;
  const resolvedInitials = initials ?? (label.trim().charAt(0).toUpperCase() || "?");
  const hasExplicitBg = avatarBgColor !== "#F5EFEA";

  return (
    <div
      className={`relative flex items-center justify-center transition-transform ${
        isSelected ? "scale-105" : ""
      }`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0 -rotate-90"
        aria-hidden="true"
      >
        {isEmptyMine ? (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E0D8D1"
            strokeWidth={strokeWidth}
          />
        ) : (
          Array.from({ length: segments }).map((_, idx) => {
            const isSegmentViewed = idx < viewedCount;
            const dashOffset = -(idx * (segmentLength + gapPx));

            return (
              <circle
                key={idx}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={isSegmentViewed ? viewedColor : unviewedColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${segmentLength} ${circumference}`}
                strokeDashoffset={dashOffset}
              />
            );
          })
        )}
      </svg>

      <div
        className={`relative overflow-hidden rounded-full ${
          isSelected ? "ring-2 ring-[#4F3422]/25 ring-offset-1" : ""
        }`}
        style={{
          width: innerSize,
          height: innerSize,
          backgroundColor: avatarBgColor,
        }}
      >
        {avatarUrl ? (
          <Image
            src={avatarUrl}
            alt={label}
            fill
            sizes={`${innerSize}px`}
            className="object-cover"
          />
        ) : (
          <span
            className={`flex h-full w-full items-center justify-center text-sm font-bold ${
              hasExplicitBg ? "text-white" : "text-[#6B452E]"
            }`}
          >
            {resolvedInitials}
          </span>
        )}
      </div>

      {isPinned ? (
        <span
          title="Pinned contact"
          className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#4F3422] text-white shadow-sm"
        >
          <Pin size={10} className="fill-current" />
        </span>
      ) : null}

      {showAddBadge ? (
        <span
          role={onAddClick ? "button" : undefined}
          tabIndex={onAddClick ? 0 : undefined}
          onClick={(e) => {
            if (!onAddClick) return;
            e.stopPropagation();
            onAddClick();
          }}
          onKeyDown={(e) => {
            if (!onAddClick) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              onAddClick();
            }
          }}
          title="Add new status"
          className="absolute bottom-0 right-0 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#3aa757] text-white shadow-sm transition-transform hover:scale-110"
        >
          <Plus size={12} strokeWidth={3} />
        </span>
      ) : null}
    </div>
  );
}
