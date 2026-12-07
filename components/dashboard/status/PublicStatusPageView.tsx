"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ExternalLink,
  Eye,
  FileText,
  MessageCircle,
  Trash2,
} from "lucide-react";

import { useAuthStore } from "@/store/authStore";
import { ApiError, DEFAULT_GROUP_ACCENT_CHOICES, type AuthTokens } from "@/utils/scuibApi";
import {
  deleteStatus,
  fetchStatusById,
  recordStatusView,
  type ApiStatusRecord,
} from "@/utils/scuibStatusApi";
import { StatusCommentSheet } from "./StatusCommentSheet";

type PublicStatusPageViewProps = {
  statusId: string;
  highlightedCommentId?: number | null;
  replyToken?: string | null;
};

export function PublicStatusPageView({
  statusId,
  highlightedCommentId = null,
  replyToken = null,
}: PublicStatusPageViewProps) {
  const currentUser = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const tokenType = useAuthStore((state) => state.tokenType);
  const setTokens = useAuthStore((state) => state.setTokens);

  const [hasHydrated, setHasHydrated] = useState(
    () => useAuthStore.persist?.hasHydrated() ?? false,
  );
  const [status, setStatus] = useState<ApiStatusRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(
    Boolean(highlightedCommentId || replyToken),
  );
  const [deleted, setDeleted] = useState(false);

  const recordedViewRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = useAuthStore.persist?.onFinishHydration(() => {
      setHasHydrated(true);
    });
    return () => unsubscribe?.();
  }, []);

  const handleAuthRefresh = useCallback(
    (refreshedTokens: AuthTokens) => {
      setTokens(refreshedTokens.accessToken, refreshedTokens.refreshToken, refreshedTokens.tokenType);
    },
    [setTokens],
  );

  const tokens = useMemo<Partial<AuthTokens>>(
    () => ({ accessToken, refreshToken, tokenType }),
    [accessToken, refreshToken, tokenType],
  );

  const loadStatus = useCallback(async () => {
    if (!hasHydrated) return;

    setIsLoading(true);
    setLoadError(null);
    setIsNotFound(false);

    try {
      const fetched = await fetchStatusById(
        statusId,
        accessToken ? tokens : null,
        accessToken ? handleAuthRefresh : undefined,
      );
      setStatus(fetched);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setIsNotFound(true);
      } else {
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "Couldn't load this status right now.",
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [hasHydrated, statusId, accessToken, tokens, handleAuthRefresh]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const isOwnStatus = Boolean(
    currentUser &&
      status &&
      (status.authorId === currentUser.id ||
        (currentUser.email && status.authorId === currentUser.email) ||
        (currentUser.username && status.authorId === currentUser.username)),
  );

  // Record view if user is logged in and not viewing their own status
  useEffect(() => {
    if (!status || !accessToken || isOwnStatus) return;
    if (recordedViewRef.current === status.id) return;

    recordedViewRef.current = status.id;
    recordStatusView(status.id, tokens, handleAuthRefresh).catch(() => {
      recordedViewRef.current = null;
    });
  }, [status, accessToken, isOwnStatus, tokens, handleAuthRefresh]);

  const handleDelete = async () => {
    if (!status || !accessToken) return;
    try {
      await deleteStatus(status.id, tokens, handleAuthRefresh);
      setDeleted(true);
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : "Unable to delete status.",
      );
    }
  };

  if (deleted) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FAF6F1] px-6 text-center">
        <h1 className="text-xl font-bold text-[#3B2C24]">Status deleted</h1>
        <p className="mt-2 text-sm text-[#7D6B60]">This status has been removed.</p>
        <Link
          href={accessToken ? "/dashboard" : "/"}
          className="mt-6 rounded-full bg-[#4F3422] px-6 py-2.5 text-sm font-semibold text-white"
        >
          Back to statuses
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#FAF6F1]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#3aa757] border-t-transparent" />
      </div>
    );
  }

  if (isNotFound || !status) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#FAF6F1] px-6 text-center">
        <h1 className="text-xl font-bold text-[#3B2C24]">
          {isNotFound ? "Status not found or expired" : "Unable to load status"}
        </h1>
        <p className="mt-2 max-w-sm text-sm text-[#7D6B60]">
          {loadError ||
            "Statuses expire automatically after 24 hours, or this link may no longer exist."}
        </p>
        <div className="mt-6 flex gap-3">
          {!isNotFound && (
            <button
              type="button"
              onClick={() => void loadStatus()}
              className="rounded-full border border-[#4F3422]/20 px-5 py-2.5 text-sm font-semibold text-[#4F3422]"
            >
              Retry
            </button>
          )}
          <Link
            href={accessToken ? "/dashboard" : "/"}
            className="rounded-full bg-[#4F3422] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Back to statuses
          </Link>
        </div>
      </div>
    );
  }

  const authorName = status.authorName ?? "Scuib User";

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#FAF6F1]">
      {/* Top Bar */}
      <header className="flex shrink-0 items-center justify-between border-b border-[#EAE3DE] bg-white px-4 py-3">
        <Link
          href={accessToken ? "/dashboard" : "/"}
          className="flex items-center gap-2 text-sm font-semibold text-[#4F3422] hover:opacity-80"
        >
          <ArrowLeft size={18} />
          <span>Back to statuses</span>
        </Link>

        <div className="flex items-center gap-2">
          {isOwnStatus && accessToken ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              className="flex items-center gap-1 rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              <Trash2 size={14} />
              Delete
            </button>
          ) : null}
          {!accessToken ? (
            <Link
              href="/signin"
              className="rounded-full bg-[#4F3422] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#3d2718]"
            >
              Sign in
            </Link>
          ) : null}
        </div>
      </header>

      {/* Main Content: Responsive Split (Mobile full viewer + sheet; Desktop split card + comment panel) */}
      <main className="flex flex-1 min-h-0 flex-col md:flex-row md:items-center md:justify-center md:gap-6 md:p-6">
        {/* Status Card */}
        <div className="relative flex-1 min-h-0 overflow-hidden bg-black md:h-full md:max-h-[780px] md:max-w-[430px] md:rounded-3xl md:shadow-2xl">
          {/* Author bar */}
          <div className="absolute left-0 right-0 top-0 z-20 flex items-center gap-3 bg-gradient-to-b from-black/70 to-transparent px-4 py-4">
            <div className="relative h-10 w-10 overflow-hidden rounded-full border border-white/40 bg-white/20">
              {status.authorAvatarUrl ? (
                <Image
                  src={status.authorAvatarUrl}
                  alt={authorName}
                  fill
                  sizes="40px"
                  className="object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-sm font-bold text-white">
                  {authorName.trim().charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-bold text-white drop-shadow">{authorName}</span>
              <span className="text-xs text-white/80 drop-shadow">
                {formatRelativeTime(status.createdAt)}
              </span>
            </div>
          </div>

          {/* Media content */}
          <PublicStatusMedia status={status} />

          {/* Bottom bar */}
          <div className="absolute bottom-5 left-4 right-4 z-20 flex items-center justify-between">
            <div className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
              <Eye size={14} />
              <span>{status.viewCount}</span>
            </div>

            <button
              type="button"
              onClick={() => setMobileCommentsOpen(true)}
              className="md:hidden flex items-center gap-1.5 rounded-full bg-black/60 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md"
            >
              <MessageCircle size={15} />
              <span>Comments</span>
            </button>
          </div>

          {/* Mobile Comment Sheet */}
          {mobileCommentsOpen ? (
            <div className="md:hidden">
              <StatusCommentSheet
                statusId={status.id}
                tokens={accessToken ? tokens : null}
                onAuthRefresh={accessToken ? handleAuthRefresh : undefined}
                highlightedCommentId={highlightedCommentId}
                replyToken={replyToken}
                onClose={() => setMobileCommentsOpen(false)}
              />
            </div>
          ) : null}
        </div>

        {/* Desktop Always-Visible Comment Panel */}
        <div className="hidden md:flex md:h-full md:max-h-[780px] md:w-[400px] md:flex-col md:overflow-hidden md:rounded-3xl md:border md:border-[#EAE3DE] md:bg-white md:shadow-xl">
          <StatusCommentSheet
            statusId={status.id}
            tokens={accessToken ? tokens : null}
            onAuthRefresh={accessToken ? handleAuthRefresh : undefined}
            highlightedCommentId={highlightedCommentId}
            replyToken={replyToken}
            embedded
          />
        </div>
      </main>
    </div>
  );
}

function PublicStatusMedia({ status }: { status: ApiStatusRecord }) {
  if (status.type === "text") {
    return (
      <div
        className="flex h-full w-full items-center justify-center p-8 text-center"
        style={{
          backgroundColor: status.backgroundColor ?? DEFAULT_GROUP_ACCENT_CHOICES[0],
        }}
      >
        <p className="max-w-xs text-2xl font-bold leading-relaxed text-white drop-shadow">
          {status.textContent ?? ""}
        </p>
      </div>
    );
  }

  if (status.type === "file" && status.mediaUrl) {
    const fileName = status.mediaUrl.split("/").pop()?.split("?")[0] || "Attached file";
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#1c1613] px-8 text-center">
        <div className="flex max-w-xs flex-col items-center gap-3 rounded-2xl bg-white/10 p-6 backdrop-blur-md">
          <FileText size={42} className="text-[#3aa757]" />
          <p className="w-full truncate text-sm font-semibold text-white">{fileName}</p>
          {status.textContent ? (
            <p className="text-sm text-white/85">{status.textContent}</p>
          ) : null}
          <a
            href={status.mediaUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-1 flex items-center gap-1.5 rounded-full bg-[#3aa757] px-4 py-2 text-xs font-semibold text-white hover:bg-[#32934b]"
          >
            <ExternalLink size={14} />
            Open file
          </a>
        </div>
      </div>
    );
  }

  if (status.type === "video" && status.mediaUrl) {
    return (
      <div className="relative h-full w-full bg-black">
        <video
          src={status.mediaUrl}
          controls
          autoPlay
          playsInline
          className="h-full w-full object-contain"
        />
        {status.textContent ? (
          <div className="pointer-events-none absolute bottom-16 left-0 right-0 px-6 text-center">
            <p className="inline-block rounded-xl bg-black/55 px-3.5 py-1.5 text-sm font-medium text-white backdrop-blur-sm">
              {status.textContent}
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  if (status.mediaUrl) {
    return (
      <div className="relative h-full w-full bg-black">
        <Image
          src={status.mediaUrl}
          alt={status.textContent ?? "Status image"}
          fill
          sizes="(max-width: 768px) 100vw, 430px"
          className="object-contain"
          priority
        />
        {status.textContent ? (
          <div className="pointer-events-none absolute bottom-16 left-0 right-0 px-6 text-center">
            <p className="inline-block rounded-xl bg-black/55 px-3.5 py-1.5 text-sm font-medium text-white backdrop-blur-sm">
              {status.textContent}
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return <div className="h-full w-full bg-black" />;
}

function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return "Yesterday";
}
