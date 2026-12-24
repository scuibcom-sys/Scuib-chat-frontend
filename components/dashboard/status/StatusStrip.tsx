"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { useAuthStore } from "@/store/authStore";
import { StatusRingAvatar } from "./StatusRingAvatar";
import {
  fetchMyStatuses,
  fetchStatusFeed,
  fetchStatusPins,
  groupStatusesByAuthor,
  mergeStatusesWithOwn,
  sortStatusFeedPinnedFirst,
  type ApiStatusRecord,
} from "@/utils/scuibStatusApi";
import { ApiError, type AuthTokens } from "@/utils/scuibApi";

/**
 * One row per author in the strip: their latest status plus whether any of
 * their statuses are unviewed (drives the solid-vs-dashed ring, matching the
 * WhatsApp-style convention from the Figma reference).
 */
export type StatusStripEntry = {
  authorId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  latestStatus: ApiStatusRecord;
  totalCount: number;
  viewedCount: number;
  hasUnviewed: boolean;
  isPinnedAuthor: boolean;
};

type StatusStripProps = {
  /** Called when the user taps their own "My Status" circle. */
  onComposeStatus: () => void;
  /** Called when the user taps someone else's circle, to open the viewer. */
  onOpenStatus: (entry: StatusStripEntry) => void;
  /** Optional — lets the parent re-fetch the strip after a successful post. */
  refreshKey?: number;
  /**
   * Optional — reports the freshly-loaded feed up to the parent, so it can
   * give StatusViewer every status from a tapped author, not just their
   * latest one. Called from inside the async fetch, never synchronously in
   * an effect body.
   */
  onFeedLoaded?: (feed: ApiStatusRecord[]) => void;
};

export function StatusStrip({ onComposeStatus, onOpenStatus, refreshKey, onFeedLoaded }: StatusStripProps) {
  const currentUser = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const tokenType = useAuthStore((state) => state.tokenType);
  const setTokens = useAuthStore((state) => state.setTokens);

  const [feed, setFeed] = useState<ApiStatusRecord[]>([]);
  const [ownStatusIds, setOwnStatusIds] = useState<Set<string>>(() => new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // setTokens takes three positional args, not a single AuthTokens object —
  // this adapts the API client's onAuthRefresh callback shape to the store's
  // actual signature (see store/authStore.ts).
  const handleAuthRefresh = useCallback(
    (refreshedTokens: AuthTokens) => {
      setTokens(refreshedTokens.accessToken, refreshedTokens.refreshToken, refreshedTokens.tokenType);
    },
    [setTokens],
  );

  const [hasHydrated, setHasHydrated] = useState(
    () => useAuthStore.persist?.hasHydrated() ?? false,
  );

  useEffect(() => {
    const unsubscribe = useAuthStore.persist?.onFinishHydration(() => {
      setHasHydrated(true);
    });
    return () => unsubscribe?.();
  }, []);

  const loadFeed = useCallback(async () => {
    if (!hasHydrated) {
      // Still waiting for the auth store to finish hydrating from
      // localStorage — stay in loading state (skeletons) rather than
      // bailing out, so onFinishHydration triggers a proper re-fetch
      // instead of the user seeing a false "Request failed" error.
      setIsLoading(true);
      return;
    }

    if (!accessToken) {
      setFeed([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);

    try {
      const tokens: Partial<AuthTokens> = { accessToken, refreshToken, tokenType };
      const [feedResult, ownResult, pinsResult] = await Promise.allSettled([
        fetchStatusFeed(tokens, handleAuthRefresh),
        fetchMyStatuses(tokens, handleAuthRefresh),
        fetchStatusPins(tokens, handleAuthRefresh),
      ]);

      if (feedResult.status === "rejected" && ownResult.status === "rejected") {
        throw feedResult.reason;
      }

      const feedStatuses = feedResult.status === "fulfilled" ? feedResult.value : [];
      const ownStatuses = ownResult.status === "fulfilled" ? ownResult.value : [];
      const pinnedIds = new Set(
        pinsResult.status === "fulfilled" ? pinsResult.value.map((p) => p.userId) : [],
      );

      const merged = mergeStatusesWithOwn(feedStatuses, ownStatuses).map((status) => ({
        ...status,
        isPinnedAuthor:
          Boolean(status.authorId && pinnedIds.has(status.authorId)) || status.isPinnedAuthor,
      }));
      setOwnStatusIds(new Set(ownStatuses.map((s) => s.id)));
      setFeed(merged);
      onFeedLoaded?.(merged);
    } catch (error) {
      setLoadError(
        error instanceof ApiError ? error.message : "Couldn't load statuses right now.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [hasHydrated, accessToken, refreshToken, tokenType, handleAuthRefresh, onFeedLoaded]);

  useEffect(() => {
    loadFeed();
    // refreshKey is an intentional re-fetch trigger from the parent
    // (e.g. after posting a new status), not a value read in the body.
  }, [loadFeed, refreshKey]);

  const { myEntry, otherEntries } = useMemo(() => {
    const grouped = groupStatusesByAuthor(feed);
    const entries: Array<StatusStripEntry & { isOwn: boolean }> = [];

    for (const [authorId, statusesForAuthor] of grouped.entries()) {
      const latestStatus = statusesForAuthor[statusesForAuthor.length - 1];
      if (!latestStatus) continue;

      const viewedCount = statusesForAuthor.filter((status) => status.viewedByMe).length;
      const normalizedAuthorId = authorId.trim().toLowerCase();
      const isOwn = Boolean(
        statusesForAuthor.some((status) => ownStatusIds.has(status.id)) ||
          (currentUser &&
            (normalizedAuthorId === currentUser.id.trim().toLowerCase() ||
              (currentUser.email &&
                normalizedAuthorId === currentUser.email.trim().toLowerCase()) ||
              (currentUser.username &&
                normalizedAuthorId === currentUser.username.trim().toLowerCase()))),
      );

      entries.push({
        authorId,
        authorName: latestStatus.authorName ?? "Unknown",
        authorAvatarUrl: latestStatus.authorAvatarUrl,
        latestStatus,
        totalCount: statusesForAuthor.length,
        viewedCount,
        hasUnviewed: viewedCount < statusesForAuthor.length,
        isPinnedAuthor: latestStatus.isPinnedAuthor,
        isOwn,
      });
    }

    const sorted = sortStatusFeedPinnedFirst(entries.map((entry) => entry.latestStatus));
    const sortedAuthorIds = sorted.map((status) => status.authorId ?? status.id);
    entries.sort((a, b) => sortedAuthorIds.indexOf(a.authorId) - sortedAuthorIds.indexOf(b.authorId));

    const mine = entries.find((entry) => entry.isOwn);
    const others = entries.filter((entry) => !entry.isOwn);

    return { myEntry: mine ?? null, otherEntries: others };
  }, [feed, currentUser, ownStatusIds]);

  if (loadError) {
    return (
      <div className="flex items-center gap-2 px-4 py-3 text-sm text-red-600">
        <span>{loadError}</span>
        <button type="button" onClick={loadFeed} className="font-semibold underline">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex gap-4 overflow-x-auto px-4 py-3 scrollbar-none">
      <button
        type="button"
        onClick={myEntry ? () => onOpenStatus(myEntry) : onComposeStatus}
        className="flex w-16 flex-shrink-0 flex-col items-center gap-1.5 text-center"
      >
        <StatusRingAvatar
          label="My Status"
          avatarUrl={myEntry?.authorAvatarUrl ?? currentUser?.avatarUrl ?? null}
          initials={currentUser?.username?.charAt(0).toUpperCase() || "Me"}
          totalCount={myEntry?.totalCount ?? 0}
          viewedCount={0}
          isEmptyMine={!myEntry}
          showAddBadge={!myEntry}
          size={62}
        />
        <span className="w-full truncate text-xs font-medium text-[#1f2733]">My Status</span>
      </button>

      {isLoading
        ? Array.from({ length: 4 }).map((_, index) => <StatusStripSkeleton key={index} />)
        : otherEntries.map((entry) => (
            <button
              key={entry.authorId}
              type="button"
              onClick={() => onOpenStatus(entry)}
              className="flex w-16 flex-shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <StatusRingAvatar
                label={entry.authorName}
                avatarUrl={entry.authorAvatarUrl}
                totalCount={entry.totalCount}
                viewedCount={entry.viewedCount}
                isPinned={entry.isPinnedAuthor}
                size={62}
              />
              <span
                className={`w-full truncate text-xs ${
                  entry.hasUnviewed ? "font-medium text-[#1f2733]" : "font-normal text-[#8E857F]"
                }`}
              >
                {entry.authorName}
              </span>
            </button>
          ))}
    </div>
  );
}

function StatusStripSkeleton() {
  return (
    <div className="flex w-16 flex-shrink-0 flex-col items-center gap-1.5">
      <div className="h-16 w-16 animate-pulse rounded-full bg-[#e7ebf1]" />
      <div className="h-2.5 w-10 animate-pulse rounded bg-[#e7ebf1]" />
    </div>
  );
}
