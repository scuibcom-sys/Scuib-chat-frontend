"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { LogoIcon, EyeIcon } from "@/utils/icons";
import {
  fetchStatusFeed,
  groupStatusesByAuthor,
  isStatusActive,
  sortStatusFeedPinnedFirst,
  type ApiStatusRecord,
} from "@/utils/scuibStatusApi";
import { DEFAULT_GROUP_ACCENT_CHOICES } from "@/utils/scuibApi";
import { StatusCommentSheet } from "@/components/dashboard/status/StatusCommentSheet";
import { StatusRingAvatar } from "@/components/dashboard/status/StatusRingAvatar";
import { useStoryGestures } from "@/components/dashboard/status/useStoryGestures";
import {
  Users,
  MessageCircle,
  User,
  CircleDot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FileText,
  Heart,
  Share2,
  X,
} from "lucide-react";

// ─── Status item & fallback mock data ─────────────────────────────────────────

type LandingStatus = {
  id: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  avatarUrl?: string | null;
  type: "image" | "video" | "file" | "text";
  imageUrl: string;
  caption: string;
  backgroundColor?: string | null;
  views: number;
  time: string;
  hasUnseen: boolean;
  isLive: boolean;
};

type LandingAuthorGroup = {
  authorId: string;
  name: string;
  avatarColor: string;
  avatarInitials: string;
  avatarUrl?: string | null;
  statuses: LandingStatus[];
};

const AVATAR_PALETTE = ["#2D6A4F", "#ED7E1C", "#4F3422", "#736B66", "#926247", "#2B6BED"];

function formatLandingRelativeTime(isoString: string | null): string {
  if (!isoString) return "Recently";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Recently";
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return "Yesterday";
}

function toLandingStatus(record: ApiStatusRecord, index: number): LandingStatus {
  const name = record.authorName ?? "Scuib User";
  const parts = name.trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase()
      : name.trim().slice(0, 2).toUpperCase() || "SC";

  return {
    id: record.id,
    name,
    avatarColor: AVATAR_PALETTE[index % AVATAR_PALETTE.length],
    avatarInitials: initials,
    avatarUrl: record.authorAvatarUrl,
    type: record.type,
    imageUrl: record.mediaUrl ?? "",
    caption: record.textContent ?? "",
    backgroundColor: record.backgroundColor,
    views: record.viewCount,
    time: formatLandingRelativeTime(record.createdAt),
    hasUnseen: !record.viewedByMe,
    isLive: true,
  };
}

function toAuthorGroups(records: ApiStatusRecord[]): LandingAuthorGroup[] {
  const sorted = sortStatusFeedPinnedFirst(records);
  const grouped = groupStatusesByAuthor(sorted);
  const groups: LandingAuthorGroup[] = [];
  let colorIndex = 0;

  for (const [authorId, authorStatuses] of grouped.entries()) {
    if (!authorStatuses.length) continue;
    const latest = authorStatuses[authorStatuses.length - 1];
    const mapped = authorStatuses.map((r) => toLandingStatus(r, colorIndex));
    const first = mapped[0];

    groups.push({
      authorId,
      name: latest.authorName ?? first.name,
      avatarColor: first.avatarColor,
      avatarInitials: first.avatarInitials,
      avatarUrl: latest.authorAvatarUrl ?? null,
      statuses: mapped,
    });
    colorIndex += 1;
  }

  return groups;
}

const MOCK_STATUSES: LandingStatus[] = [
  {
    id: "arjun",
    name: "Arjun das",
    avatarColor: "#2D6A4F",
    avatarInitials: "AD",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=800&q=80",
    caption: "Exploring new horizons 🌄",
    views: 247,
    time: "2h ago",
    hasUnseen: false,
    isLive: false,
  },
  {
    id: "elisa",
    name: "Elisa das",
    avatarColor: "#ED7E1C",
    avatarInitials: "ED",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&q=80",
    caption: "Golden hour vibes ✨",
    views: 183,
    time: "4h ago",
    hasUnseen: true,
    isLive: false,
  },
  {
    id: "karthick",
    name: "Karthick...",
    avatarColor: "#4F3422",
    avatarInitials: "KV",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1522529599102-193c0d76b5b6?w=800&q=80",
    caption: "Late night coding sessions 💻",
    views: 312,
    time: "5h ago",
    hasUnseen: true,
    isLive: false,
  },
  {
    id: "antony",
    name: "Antony..",
    avatarColor: "#736B66",
    avatarInitials: "AM",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&q=80",
    caption: "New project dropping soon 🚀",
    views: 128,
    time: "8h ago",
    hasUnseen: false,
    isLive: false,
  },
  {
    id: "priya",
    name: "Priya S.",
    avatarColor: "#926247",
    avatarInitials: "PS",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1489424731084-a5d8b219a5bb?w=800&q=80",
    caption: "Weekend adventures 🏕️",
    views: 95,
    time: "10h ago",
    hasUnseen: true,
    isLive: false,
  },
  {
    id: "ravi",
    name: "Ravi K.",
    avatarColor: "#2B6BED",
    avatarInitials: "RK",
    type: "image",
    imageUrl:
      "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=800&q=80",
    caption: "Shipped a new feature today! 🎉",
    views: 204,
    time: "12h ago",
    hasUnseen: false,
    isLive: false,
  },
];

const MOCK_GROUPS: LandingAuthorGroup[] = MOCK_STATUSES.map((s) => ({
  authorId: s.id,
  name: s.name,
  avatarColor: s.avatarColor,
  avatarInitials: s.avatarInitials,
  avatarUrl: s.avatarUrl ?? null,
  statuses: [s],
}));

// ─── Avatar bubble ────────────────────────────────────────────────────────────

function StoryAvatar({
  group,
  isActive,
  viewedIds,
  onClick,
  size = "md",
}: {
  group: LandingAuthorGroup;
  isActive?: boolean;
  viewedIds: Set<string>;
  onClick: () => void;
  size?: "sm" | "md";
}) {
  const px = size === "sm" ? 56 : 64;
  const viewedCount = group.statuses.filter((s) => viewedIds.has(s.id) || !s.hasUnseen).length;
  const allViewed = viewedCount >= group.statuses.length;

  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 flex-shrink-0 group"
      type="button"
    >
      <StatusRingAvatar
        label={group.name}
        avatarUrl={group.avatarUrl ?? null}
        initials={group.avatarInitials}
        avatarBgColor={group.avatarColor}
        totalCount={group.statuses.length}
        viewedCount={viewedCount}
        isSelected={isActive}
        unviewedColor="#ED7E1C"
        viewedColor="#C2BCB6"
        size={px}
      />
      <span
        className={`text-[11px] max-w-[3.75rem] truncate ${
          isActive
            ? "font-bold text-[#4F3422]"
            : allViewed
              ? "font-medium text-[#8E857F]"
              : "font-semibold text-[#4F3422]"
        }`}
      >
        {group.name}
      </span>
    </button>
  );
}

// ─── Progress bars ────────────────────────────────────────────────────────────

function StoryProgressBar({
  total,
  current,
  progress,
}: {
  total: number;
  current: number;
  progress: number;
}) {
  return (
    <div className="flex gap-1 w-full px-3 pt-3 absolute top-0 left-0 right-0 z-20">
      {Array.from({ length: total }).map((_, i) => (
        <div
          key={i}
          className="flex-1 h-0.5 rounded-full bg-white/30 overflow-hidden"
        >
          <div
            className="h-full bg-white rounded-full"
            style={{
              width:
                i < current ? "100%" : i === current ? `${progress}%` : "0%",
              transition: i === current ? "none" : undefined,
            }}
          />
        </div>
      ))}
    </div>
  );
}

// ─── Status viewer ────────────────────────────────────────────────────────────

function StatusViewer({
  status,
  totalCount,
  statusIndex,
  onNext,
  onPrev,
  hasPrev,
  hasNext,
  isCollapsed,
  onToggleCollapse,
}: {
  status: LandingStatus;
  totalCount: number;
  statusIndex: number;
  onNext: () => void;
  onPrev: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pausedAtRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  const DURATION = 6000;

  const startProgress = useCallback(() => {
    setProgress(0);
    elapsedRef.current = 0;
    pausedAtRef.current = 0;
    const startTime = Date.now();
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      if (!pausedAtRef.current) {
        const elapsed = Date.now() - startTime + elapsedRef.current;
        const pct = Math.min((elapsed / DURATION) * 100, 100);
        setProgress(pct);
        if (pct >= 100) {
          clearInterval(intervalRef.current!);
          onNext();
        }
      }
    }, 50);
  }, [onNext]);

  useEffect(() => {
    setShowComments(false);
    if (status.type !== "video") {
      startProgress();
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.id]);

  // Pause / resume handlers
  const handlePauseStart = useCallback(() => {
    setIsPaused(true);
    if (!pausedAtRef.current) {
      pausedAtRef.current = Date.now();
    }
  }, []);

  const handlePauseEnd = useCallback(() => {
    if (pausedAtRef.current) {
      elapsedRef.current += Date.now() - pausedAtRef.current;
      pausedAtRef.current = 0;
    }
    setIsPaused(false);
  }, []);

  useEffect(() => {
    if (showComments) {
      handlePauseStart();
    } else {
      handlePauseEnd();
    }
  }, [showComments, handlePauseStart, handlePauseEnd]);

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (isPaused || showComments) videoEl.pause();
    else videoEl.play().catch(() => {});
  }, [isPaused, showComments, status.id]);

  const storyGestureHandlers = useStoryGestures({
    onPrev,
    onNext,
    onPauseChange: (paused) => {
      if (paused) handlePauseStart();
      else handlePauseEnd();
    },
    disabled: showComments,
  });

  return (
    <div className="relative w-full h-full overflow-hidden bg-black select-none">
      {/* Status media content */}
      {status.type === "text" ? (
        <div
          className="absolute inset-0 flex items-center justify-center p-8 text-center"
          style={{
            backgroundColor: status.backgroundColor ?? DEFAULT_GROUP_ACCENT_CHOICES[0],
          }}
        >
          <p className="max-w-xs text-2xl font-bold leading-relaxed text-white drop-shadow">
            {status.caption}
          </p>
        </div>
      ) : status.type === "file" && status.imageUrl ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1c1613] px-8 text-center">
          <div className="relative z-20 flex max-w-xs flex-col items-center gap-3 rounded-2xl bg-white/10 p-6 backdrop-blur-md">
            <FileText size={40} className="text-[#3aa757]" />
            <p className="w-full truncate text-sm font-semibold text-white">
              {status.imageUrl.split("/").pop()?.split("?")[0] || "Attached file"}
            </p>
            <a
              href={status.imageUrl}
              target="_blank"
              rel="noreferrer noopener"
              onPointerDown={(e) => e.stopPropagation()}
              className="flex items-center gap-1.5 rounded-full bg-[#3aa757] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32934b]"
            >
              <ExternalLink size={14} />
              Open file
            </a>
          </div>
        </div>
      ) : status.type === "video" && status.imageUrl ? (
        <video
          key={status.id}
          ref={videoRef}
          src={status.imageUrl}
          autoPlay
          playsInline
          onEnded={onNext}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <AnimatePresence mode="wait">
          <motion.img
            key={status.id}
            src={status.imageUrl}
            alt={status.caption || status.name}
            className="absolute inset-0 w-full h-full object-cover"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          />
        </AnimatePresence>
      )}

      {/* Gradient overlays */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65 pointer-events-none" />

      {/* Progress bars */}
      <StoryProgressBar
        total={totalCount}
        current={statusIndex}
        progress={progress}
      />

      {/* Top header */}
      <div className="absolute top-6 left-0 right-0 flex items-center gap-3 px-4 z-10 pointer-events-none">
        <div
          className="h-9 w-9 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 border-2 border-white/60 pointer-events-auto"
          style={{ backgroundColor: status.avatarColor }}
        >
          {status.avatarInitials}
        </div>
        <div className="flex-1">
          <p className="text-white text-sm font-bold leading-tight drop-shadow">
            {status.name}
          </p>
          <p className="text-white/70 text-xs drop-shadow">{status.time}</p>
        </div>
      </div>

      {/* Floating expand/collapse circular button (Matches Figma mobile collapsed view node-id=375-4879) */}
      {isCollapsed && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Expand all statuses"
          className="md:hidden absolute top-4 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1C1613] shadow-[0_4px_16px_rgba(0,0,0,0.28)] active:scale-90 transition-transform"
        >
          <ChevronUp className="h-5 w-5 stroke-[2.5]" />
        </button>
      )}

      {/* Unified WhatsApp-style gesture layer: tap left/right, hold to pause, swipe left/right */}
      <div
        aria-label="Status navigation"
        {...storyGestureHandlers}
        className="absolute inset-0 z-10 cursor-pointer touch-pan-y select-none"
      />

      {/* Pause indicator pill */}
      {isPaused && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none">
          <div className="flex gap-1.5 rounded-full bg-black/40 px-3.5 py-2 backdrop-blur-sm">
            <div className="w-1.5 h-6 rounded-full bg-white/90" />
            <div className="w-1.5 h-6 rounded-full bg-white/90" />
          </div>
        </div>
      )}

      {/* Desktop chevron buttons */}
      {hasPrev && (
        <button
          onClick={onPrev}
          className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 items-center justify-center rounded-full bg-white/20 hover:bg-white/35 text-white backdrop-blur-sm transition-colors"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}
      {hasNext && (
        <button
          onClick={onNext}
          className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 items-center justify-center rounded-full bg-white/20 hover:bg-white/35 text-white backdrop-blur-sm transition-colors"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {/* Bottom overlay – caption + view count + comment button */}
      <div className="absolute bottom-[7.5rem] md:bottom-6 left-0 right-0 px-4 z-20">
        {status.caption && status.type !== "text" ? (
          <p className="text-white text-base font-semibold drop-shadow mb-2">
            {status.caption}
          </p>
        ) : null}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 backdrop-blur-md">
              <EyeIcon className="h-4 w-4 text-white" />
              <span className="text-white text-xs font-bold">{status.views}</span>
            </div>
            {status.isLive ? (
              <button
                type="button"
                onClick={() => setShowComments(true)}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-white text-xs font-semibold backdrop-blur-md hover:bg-black/65 transition-colors"
              >
                <MessageCircle className="h-4 w-4" strokeWidth={2} />
                <span>Comment</span>
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {status.isLive ? (
              <Link
                href={`/status/${status.id}`}
                onPointerDown={(e) => e.stopPropagation()}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md hover:bg-black/65 transition-colors"
                aria-label="Share or open status link"
              >
                <Share2 className="h-4 w-4" strokeWidth={2} />
              </Link>
            ) : (
              <>
                <Link
                  href="/signin"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md hover:bg-black/65 transition-colors"
                  aria-label="Like"
                >
                  <Heart className="h-4 w-4" strokeWidth={2} />
                </Link>
                <Link
                  href="/signin"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/45 text-white backdrop-blur-md hover:bg-black/65 transition-colors"
                  aria-label="Share"
                >
                  <Share2 className="h-4 w-4" strokeWidth={2} />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Public guest comment sheet */}
      {showComments && status.isLive ? (
        <StatusCommentSheet
          statusId={status.id}
          onClose={() => setShowComments(false)}
        />
      ) : null}
    </div>
  );
}

// ─── Desktop left icon rail ────────────────────────────────────────────────────

function DesktopRail() {
  return (
    <div className="hidden md:flex flex-col items-center gap-5 w-[60px] flex-shrink-0 bg-[#4F3422] py-5">
      <Link href="/signin" className="h-10 w-10 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 transition-colors">
        <LogoIcon className="h-6 w-6 text-white brightness-0 invert" />
      </Link>
      <div className="flex-1 flex flex-col items-center gap-5 mt-2">
        {/* Status – active (current page, no redirect) */}
        <div className="relative">
          <button
            type="button"
            aria-label="Statuses"
            className="h-10 w-10 rounded-full bg-[#7B5138] flex items-center justify-center text-white shadow-sm cursor-default"
          >
            <CircleDot className="h-5 w-5" strokeWidth={2.2} />
          </button>
          <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-[#ED7E1C] flex items-center justify-center text-[9px] font-bold text-white shadow">
            7
          </span>
        </div>
        <Link href="/signin" className="h-10 w-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-colors">
          <Users className="h-5 w-5" />
        </Link>
        <Link href="/signin" className="h-10 w-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-colors">
          <MessageCircle className="h-5 w-5" />
        </Link>
      </div>
      <Link href="/signin" className="h-10 w-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white transition-colors">
        <User className="h-5 w-5" />
      </Link>
    </div>
  );
}

// ─── Desktop status list sidebar ───────────────────────────────────────────────

function DesktopStatusList({
  groups,
  activeAuthorId,
  viewedIds,
  onSelect,
}: {
  groups: LandingAuthorGroup[];
  activeAuthorId: string;
  viewedIds: Set<string>;
  onSelect: (authorId: string) => void;
}) {
  return (
    <div className="hidden md:flex flex-col w-[280px] flex-shrink-0 bg-[#FAF6F1] border-r border-[#4F3422]/10">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#4F3422]/10">
        <span className="text-[#4F3422] text-lg font-extrabold">Status</span>
        <Link href="/signin" className="text-[#4F3422]/50 hover:text-[#4F3422] transition-colors">
          <ChevronDown className="h-5 w-5" />
        </Link>
      </div>

      {/* My Status – sign in to add */}
      <Link href="/signin" className="px-4 py-3 border-b border-[#4F3422]/10 hover:bg-[#4F3422]/[0.04] transition-colors">
        <div className="flex items-center gap-3">
          <div className="relative flex-shrink-0">
            <div className="h-12 w-12 rounded-full bg-[#E8DED5] flex items-center justify-center border-2 border-[#4F3422]/15">
              <User className="h-5 w-5 text-[#4F3422]/40" />
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#2D6A4F] border-2 border-white flex items-center justify-center">
              <span className="text-white text-[10px] font-bold">+</span>
            </div>
          </div>
          <div>
            <p className="text-[#4F3422] text-sm font-bold">My Status</p>
            <p className="text-[#736B66] text-xs">Sign in to add status</p>
          </div>
        </div>
      </Link>

      {/* Contact list */}
      <div className="flex-1 overflow-y-auto">
        {groups.map((g) => {
          const viewedCount = g.statuses.filter((s) => viewedIds.has(s.id) || !s.hasUnseen).length;
          const allViewed = viewedCount >= g.statuses.length;
          const isActive = g.authorId === activeAuthorId;
          const latest = g.statuses[g.statuses.length - 1];
          return (
            <button
              key={g.authorId}
              type="button"
              onClick={() => onSelect(g.authorId)}
              className={`w-full flex items-center gap-3 px-4 py-3 transition-colors text-left ${
                isActive ? "bg-[#4F3422]/[0.07]" : "hover:bg-[#4F3422]/[0.04]"
              }`}
            >
              <StatusRingAvatar
                label={g.name}
                avatarUrl={g.avatarUrl ?? null}
                initials={g.avatarInitials}
                avatarBgColor={g.avatarColor}
                totalCount={g.statuses.length}
                viewedCount={viewedCount}
                isSelected={isActive}
                unviewedColor="#ED7E1C"
                viewedColor="#C2BCB6"
                size={50}
              />
              <div className="flex-1 min-w-0">
                <p
                  className={`text-sm truncate ${
                    isActive
                      ? "font-extrabold text-[#4F3422]"
                      : allViewed
                        ? "font-semibold text-[#8E857F]"
                        : "font-bold text-[#4F3422]"
                  }`}
                >
                  {g.name}
                </p>
                <p className="text-[#736B66] text-xs">{latest?.time ?? "Recently"}</p>
              </div>
              {isActive && (
                <div className="h-2 w-2 rounded-full bg-[#ED7E1C] flex-shrink-0" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Mobile top header ─────────────────────────────────────────────────────────

function MobileHeader({
  onToggleCollapse,
}: {
  onToggleCollapse: () => void;
}) {
  return (
    <div className="md:hidden flex items-center gap-2 px-4 py-2.5 bg-white/95 backdrop-blur-md border-b border-[#4F3422]/10 flex-shrink-0">
      <Link
        href="/signin"
        aria-label="Cliques"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EFEA] text-[#4F3422] hover:bg-[#EAE0D7] transition-colors"
      >
        <Users className="h-[18px] w-[18px]" strokeWidth={2} />
      </Link>
      <Link
        href="/signin"
        aria-label="Messages"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EFEA] text-[#4F3422] hover:bg-[#EAE0D7] transition-colors"
      >
        <MessageCircle className="h-[18px] w-[18px]" strokeWidth={2} />
      </Link>
      <div className="flex-1 flex justify-center">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex items-center gap-1 rounded-full px-3 py-1 text-[#ED7E1C] text-[15px] font-extrabold hover:bg-[#FFF5EC] active:opacity-80"
        >
          <span>Status</span>
        </button>
      </div>
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label="Collapse other statuses"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F5EFEA] text-[#4F3422] hover:bg-[#EAE0D7] transition-colors active:scale-90"
      >
        <ChevronDown className="h-[18px] w-[18px]" strokeWidth={2.2} />
      </button>
    </div>
  );
}

// ─── Mobile story strip ────────────────────────────────────────────────────────

function MobileStoryStrip({
  groups,
  activeAuthorId,
  viewedIds,
  onSelect,
}: {
  groups: LandingAuthorGroup[];
  activeAuthorId: string;
  viewedIds: Set<string>;
  onSelect: (authorId: string) => void;
}) {
  return (
    <div className="md:hidden bg-white flex-shrink-0 border-b border-[#4F3422]/10 px-3 py-3">
      <div className="flex gap-3.5 overflow-x-auto scrollbar-none">
        {/* My status – sign in to add */}
        <Link href="/signin" className="flex flex-col items-center gap-1.5 flex-shrink-0">
          <div className="relative h-14 w-14 rounded-full bg-[#F5EFEA] border-2 border-[#E0D8D1] flex items-center justify-center">
            <User className="h-5 w-5 text-[#4F3422]/45" />
            <div className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#3aa757] border-2 border-white flex items-center justify-center shadow-xs">
              <span className="text-white text-[10px] font-bold">+</span>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[#4F3422]">My Status</span>
        </Link>

        {groups.map((g) => (
          <StoryAvatar
            key={g.authorId}
            group={g}
            isActive={g.authorId === activeAuthorId}
            viewedIds={viewedIds}
            onClick={() => onSelect(g.authorId)}
            size="sm"
          />
        ))}
      </div>
    </div>
  );
}

// ─── Desktop top bar ───────────────────────────────────────────────────────────

function DesktopTopBar() {
  return (
    <div className="hidden md:flex items-center justify-between px-6 py-3 bg-white/95 backdrop-blur-sm border-b border-[#4F3422]/10 flex-shrink-0">
      <div className="flex items-center gap-2">
        <div className="h-7 w-7 rounded-full bg-[#4F3422] flex items-center justify-center">
          <LogoIcon className="h-4 w-4 text-white brightness-0 invert" />
        </div>
        <span className="text-[#4F3422] text-base font-extrabold">Scuib Chat</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm text-[#736B66] font-medium hidden lg:block">
          Join the gifted ones 🌟
        </span>
        <Link
          href="/signin"
          className="px-4 py-1.5 rounded-full border border-[#4F3422]/20 text-[#4F3422] text-sm font-bold hover:bg-[#4F3422]/5 transition-colors"
        >
          Sign In
        </Link>
        <Link
          href="/signup"
          className="px-4 py-1.5 rounded-full bg-[#4F3422] text-white text-sm font-bold hover:bg-[#3d2718] transition-colors"
        >
          Sign Up
        </Link>
      </div>
    </div>
  );
}

// ─── Mobile Sign-in CTA overlay ────────────────────────────────────────────────

function MobileSignInCta() {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 20 }}
      transition={{ delay: 0.5 }}
      className="md:hidden absolute bottom-0 left-0 right-0 z-30 p-4"
    >
      <div className="relative rounded-2xl bg-white/92 backdrop-blur-md shadow-[0_20px_60px_rgba(79,52,34,0.22)] p-4 border border-[#4F3422]/10">
        {/* Dismiss button */}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Close"
          className="absolute top-2 right-2 h-6 w-6 flex items-center justify-center rounded-full bg-[#4F3422]/10 text-[#4F3422]/60 hover:bg-[#4F3422]/20 transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        <p className="text-center text-[#4F3422] text-sm font-bold mb-3 pr-4">
          Join the gifted ones 🌟
        </p>
        <div className="flex gap-3">
          <Link
            href="/signup"
            className="flex-1 py-2.5 rounded-xl bg-[#4F3422] text-white text-sm font-bold text-center hover:bg-[#3d2718] transition-colors"
          >
            Sign Up
          </Link>
          <Link
            href="/signin"
            className="flex-1 py-2.5 rounded-xl border border-[#4F3422]/20 text-[#4F3422] text-sm font-bold text-center hover:bg-[#4F3422]/5 transition-colors"
          >
            Sign In
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Root component ────────────────────────────────────────────────────────────

export function StatusLandingPage() {
  const [groups, setGroups] = useState<LandingAuthorGroup[]>(MOCK_GROUPS);
  const [activeAuthorIndex, setActiveAuthorIndex] = useState(0);
  const [activeStatusIndex, setActiveStatusIndex] = useState(0);
  const [viewedIds, setViewedIds] = useState<Set<string>>(() => new Set([MOCK_STATUSES[0].id]));
  const [stripCollapsed, setStripCollapsed] = useState(false);

  const markStatusViewed = useCallback((id: string) => {
    setViewedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    fetchStatusFeed()
      .then((records) => {
        const activeRecords = records.filter((r) => isStatusActive(r));
        if (!active || activeRecords.length === 0) return;
        const grouped = toAuthorGroups(activeRecords);
        if (grouped.length === 0) return;
        setGroups(grouped);
        setActiveAuthorIndex(0);
        setActiveStatusIndex(0);
        if (grouped[0]?.statuses[0]) {
          markStatusViewed(grouped[0].statuses[0].id);
        }
      })
      .catch(() => {
        // Keep fallback showcase statuses if public feed is unreachable
      });
    return () => {
      active = false;
    };
  }, [markStatusViewed]);

  const currentGroup = groups[activeAuthorIndex] ?? groups[0];
  const clampedStatusIndex = Math.min(
    Math.max(activeStatusIndex, 0),
    Math.max(currentGroup.statuses.length - 1, 0),
  );
  const activeStatus = currentGroup.statuses[clampedStatusIndex] ?? currentGroup.statuses[0];

  const hasPrev = activeAuthorIndex > 0 || clampedStatusIndex > 0;
  const hasNext =
    activeAuthorIndex < groups.length - 1 ||
    clampedStatusIndex < currentGroup.statuses.length - 1;

  const handleNext = useCallback(() => {
    if (clampedStatusIndex + 1 < currentGroup.statuses.length) {
      const nextStatusIdx = clampedStatusIndex + 1;
      setActiveStatusIndex(nextStatusIdx);
      markStatusViewed(currentGroup.statuses[nextStatusIdx].id);
      return;
    }

    if (activeAuthorIndex + 1 < groups.length) {
      const nextAuthorIdx = activeAuthorIndex + 1;
      setActiveAuthorIndex(nextAuthorIdx);
      setActiveStatusIndex(0);
      const nextStatus = groups[nextAuthorIdx]?.statuses[0];
      if (nextStatus) markStatusViewed(nextStatus.id);
    }
  }, [clampedStatusIndex, currentGroup.statuses, activeAuthorIndex, groups, markStatusViewed]);

  const handlePrev = useCallback(() => {
    if (clampedStatusIndex > 0) {
      const prevStatusIdx = clampedStatusIndex - 1;
      setActiveStatusIndex(prevStatusIdx);
      markStatusViewed(currentGroup.statuses[prevStatusIdx].id);
      return;
    }

    if (activeAuthorIndex > 0) {
      const prevAuthorIdx = activeAuthorIndex - 1;
      const prevGroup = groups[prevAuthorIdx];
      const prevStatusIdx = Math.max(0, prevGroup.statuses.length - 1);
      setActiveAuthorIndex(prevAuthorIdx);
      setActiveStatusIndex(prevStatusIdx);
      const prevStatus = prevGroup.statuses[prevStatusIdx];
      if (prevStatus) markStatusViewed(prevStatus.id);
    }
  }, [clampedStatusIndex, currentGroup.statuses, activeAuthorIndex, groups, markStatusViewed]);

  const handleSelectAuthor = useCallback(
    (authorId: string) => {
      const idx = groups.findIndex((g) => g.authorId === authorId);
      if (idx === -1) return;
      const group = groups[idx];
      const firstUnviewedIdx = group.statuses.findIndex(
        (s) => s.hasUnseen && !viewedIds.has(s.id),
      );
      const targetIdx = firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0;
      setActiveAuthorIndex(idx);
      setActiveStatusIndex(targetIdx);
      const targetStatus = group.statuses[targetIdx];
      if (targetStatus) markStatusViewed(targetStatus.id);
    },
    [groups, viewedIds, markStatusViewed],
  );

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden bg-[#FAF6F1]">
      {/* Desktop top bar */}
      <DesktopTopBar />

      <div className="flex flex-1 min-h-0">
        {/* Desktop icon rail */}
        <DesktopRail />

        {/* Desktop story list */}
        <DesktopStatusList
          groups={groups}
          activeAuthorId={currentGroup.authorId}
          viewedIds={viewedIds}
          onSelect={handleSelectAuthor}
        />

        {/* Main content column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Mobile header & story strip (collapsible) */}
          <AnimatePresence initial={false}>
            {!stripCollapsed && (
              <motion.div
                key="mobile-top-area"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                className="overflow-hidden md:hidden flex-shrink-0"
              >
                <MobileHeader onToggleCollapse={() => setStripCollapsed(true)} />
                <MobileStoryStrip
                  groups={groups}
                  activeAuthorId={currentGroup.authorId}
                  viewedIds={viewedIds}
                  onSelect={handleSelectAuthor}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* Viewer */}
          <div className="relative flex-1 min-h-0">
            <StatusViewer
              status={activeStatus}
              totalCount={currentGroup.statuses.length}
              statusIndex={clampedStatusIndex}
              onNext={handleNext}
              onPrev={handlePrev}
              hasPrev={hasPrev}
              hasNext={hasNext}
              isCollapsed={stripCollapsed}
              onToggleCollapse={() => setStripCollapsed((v) => !v)}
            />

            {/* Mobile CTA */}
            <MobileSignInCta />
          </div>
        </div>
      </div>
    </div>
  );
}
