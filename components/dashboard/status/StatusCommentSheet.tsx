"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, Mail, MessageCircle, Send, Trash2, X } from "lucide-react";
import Link from "next/link";

import { useAuthStore } from "@/store/authStore";
import { ApiError, type AuthTokens } from "@/utils/scuibApi";
import {
  deleteCommentReply,
  deleteStatusComment,
  fetchCommentReplies,
  fetchStatusComments,
  postCommentReply,
  postStatusComment,
  type ApiStatusCommentRecord,
  type ApiStatusReplyRecord,
} from "@/utils/scuibStatusApi";

const GUEST_EMAIL_STORAGE_KEY = "scuib_guest_comment_email";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type SheetView = "comments" | "replies";

type StatusCommentSheetProps = {
  statusId: string;
  tokens?: Partial<AuthTokens> | null;
  onAuthRefresh?: (tokens: AuthTokens) => void;
  onClose?: () => void;
  highlightedCommentId?: number | null;
  replyToken?: string | null;
  embedded?: boolean;
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function StatusCommentSheet({
  statusId,
  tokens,
  onAuthRefresh,
  onClose,
  highlightedCommentId = null,
  replyToken = null,
  embedded = false,
}: StatusCommentSheetProps) {
  const currentUser = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const isLoggedIn = Boolean(currentUser && (tokens?.accessToken ?? accessToken));

  const [view, setView] = useState<SheetView>("comments");
  const [activeComment, setActiveComment] = useState<ApiStatusCommentRecord | null>(null);

  // -- Comments state --
  const [comments, setComments] = useState<ApiStatusCommentRecord[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(true);
  const [commentsError, setCommentsError] = useState<string | null>(null);

  // -- Replies state --
  const [replies, setReplies] = useState<ApiStatusReplyRecord[]>([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [repliesError, setRepliesError] = useState<string | null>(null);
  const [replyCountsByCommentId, setReplyCountsByCommentId] = useState<Record<number, number>>({});
  const [repliesCacheByCommentId, setRepliesCacheByCommentId] = useState<
    Record<number, ApiStatusReplyRecord[]>
  >({});

  // -- Guest email & notification reply token state --
  const [guestEmail, setGuestEmail] = useState(() =>
    typeof window !== "undefined" ? window.localStorage.getItem(GUEST_EMAIL_STORAGE_KEY) ?? "" : "",
  );
  const [activeReplyToken, setActiveReplyToken] = useState<string | null>(() => replyToken ?? null);
  const [tokenExpiredNotice, setTokenExpiredNotice] = useState<string | null>(null);
  const autoOpenedForHighlightRef = useRef<string | null>(null);

  // -- Shared input state --
  const [inputText, setInputText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const highlightedCommentElRef = useRef<HTMLLIElement | null>(null);

  // ---------------------------------------------------------------------------
  // Load comments
  // ---------------------------------------------------------------------------

  const loadComments = useCallback(async () => {
    setCommentsLoading(true);
    setCommentsError(null);
    try {
      const fetched = await fetchStatusComments(statusId, tokens, onAuthRefresh);
      setComments(fetched);

      const initialCounts: Record<number, number> = {};
      const commentsMissingCount: ApiStatusCommentRecord[] = [];
      for (const comment of fetched) {
        if (comment.replyCount !== null) {
          initialCounts[comment.id] = comment.replyCount;
        } else {
          commentsMissingCount.push(comment);
        }
      }
      if (Object.keys(initialCounts).length > 0) {
        setReplyCountsByCommentId((prev) => ({ ...prev, ...initialCounts }));
      }

      if (commentsMissingCount.length > 0) {
        const replyResults = await Promise.allSettled(
          commentsMissingCount.map(async (comment) => ({
            commentId: comment.id,
            items: await fetchCommentReplies(comment.id, tokens, onAuthRefresh),
          })),
        );
        const discoveredCounts: Record<number, number> = {};
        const discoveredCache: Record<number, ApiStatusReplyRecord[]> = {};
        for (const result of replyResults) {
          if (result.status === "fulfilled") {
            discoveredCounts[result.value.commentId] = result.value.items.length;
            discoveredCache[result.value.commentId] = result.value.items;
          }
        }
        if (Object.keys(discoveredCounts).length > 0) {
          setReplyCountsByCommentId((prev) => ({ ...prev, ...discoveredCounts }));
          setRepliesCacheByCommentId((prev) => ({ ...prev, ...discoveredCache }));
        }
      }
    } catch (error) {
      setCommentsError(
        error instanceof ApiError ? error.message : "Couldn't load comments right now.",
      );
    } finally {
      setCommentsLoading(false);
    }
  }, [statusId, tokens, onAuthRefresh]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  // ---------------------------------------------------------------------------
  // Load replies for a specific comment
  // ---------------------------------------------------------------------------

  const openReplies = useCallback(
    async (comment: ApiStatusCommentRecord) => {
      const cachedReplies = repliesCacheByCommentId[comment.id];
      setActiveComment(comment);
      setView("replies");
      setReplies(cachedReplies ?? []);
      setRepliesLoading(!cachedReplies);
      setRepliesError(null);
      setInputText("");
      setSubmitError(null);

      try {
        const fetched = await fetchCommentReplies(comment.id, tokens, onAuthRefresh);
        setReplies(fetched);
        setRepliesCacheByCommentId((prev) => ({ ...prev, [comment.id]: fetched }));
        setReplyCountsByCommentId((prev) => ({ ...prev, [comment.id]: fetched.length }));
      } catch (error) {
        if (!cachedReplies) {
          setRepliesError(
            error instanceof ApiError ? error.message : "Couldn't load replies right now.",
          );
        }
      } finally {
        setRepliesLoading(false);
      }
    },
    [repliesCacheByCommentId, tokens, onAuthRefresh],
  );

  // Scroll to highlighted comment and auto-open reply box when deep-linked with token
  useEffect(() => {
    if (commentsLoading || !highlightedCommentId) return;

    const targetComment = comments.find((c) => c.id === highlightedCommentId);
    if (!targetComment) return;

    if (highlightedCommentElRef.current) {
      highlightedCommentElRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    const deepLinkKey = `${statusId}:${highlightedCommentId}:${replyToken ?? ""}`;
    if (replyToken && activeReplyToken && autoOpenedForHighlightRef.current !== deepLinkKey) {
      autoOpenedForHighlightRef.current = deepLinkKey;
      void openReplies(targetComment);
    }
  }, [
    commentsLoading,
    comments,
    highlightedCommentId,
    replyToken,
    activeReplyToken,
    statusId,
    openReplies,
  ]);

  const backToComments = useCallback(() => {
    setView("comments");
    setActiveComment(null);
    setInputText("");
    setSubmitError(null);
  }, []);

  // ---------------------------------------------------------------------------
  // Scroll list to bottom only when appending without deep-link highlight
  // ---------------------------------------------------------------------------

  const isTokenReplyActive = Boolean(
    view === "replies" &&
      activeReplyToken &&
      activeComment &&
      (!highlightedCommentId || activeComment.id === highlightedCommentId),
  );

  // ---------------------------------------------------------------------------
  // Submit: post a new comment or reply
  // ---------------------------------------------------------------------------

  const handleSubmit = useCallback(async () => {
    const trimmed = inputText.trim();
    if (!trimmed || submitting) return;

    const trimmedEmail = guestEmail.trim();
    const needsGuestEmail = !isLoggedIn && !isTokenReplyActive;
    if (needsGuestEmail && (!trimmedEmail || !trimmedEmail.includes("@"))) {
      setSubmitError("Please enter a valid email address so your comment can be posted.");
      return;
    }

    if (trimmedEmail && typeof window !== "undefined") {
      window.localStorage.setItem(GUEST_EMAIL_STORAGE_KEY, trimmedEmail);
    }

    setSubmitting(true);
    setSubmitError(null);
    setTokenExpiredNotice(null);

    try {
      if (view === "comments") {
        await postStatusComment(
          statusId,
          isLoggedIn ? { text: trimmed } : { text: trimmed, email: trimmedEmail },
          isLoggedIn ? tokens : null,
          onAuthRefresh,
        );
        setInputText("");
        await loadComments();
      } else if (activeComment) {
        if (isTokenReplyActive && activeReplyToken) {
          await postCommentReply(
            activeComment.id,
            { text: trimmed, token: activeReplyToken },
            null,
            undefined,
          );
        } else {
          await postCommentReply(
            activeComment.id,
            isLoggedIn ? { text: trimmed } : { text: trimmed, email: trimmedEmail },
            isLoggedIn ? tokens : null,
            onAuthRefresh,
          );
        }
        setInputText("");
        const fetched = await fetchCommentReplies(activeComment.id, tokens, onAuthRefresh);
        setReplies(fetched);
        setRepliesCacheByCommentId((prev) => ({ ...prev, [activeComment.id]: fetched }));
        setReplyCountsByCommentId((prev) => ({ ...prev, [activeComment.id]: fetched.length }));
      }
      if (listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && isTokenReplyActive) {
        // FRONTEND.md §5: Expired/invalid reply token falls back to guest email form
        setActiveReplyToken(null);
        setTokenExpiredNotice(
          error.message || "This reply link is invalid or has expired. Enter your email to reply.",
        );
      } else if (error instanceof ApiError && error.status === 429) {
        setSubmitError(
          "You're sending too many requests. Please wait about 60 seconds and try again.",
        );
      } else {
        setSubmitError(
          error instanceof ApiError ? error.message : "Something went wrong. Please try again.",
        );
      }
    } finally {
      setSubmitting(false);
      inputRef.current?.focus();
    }
  }, [
    inputText,
    submitting,
    guestEmail,
    isLoggedIn,
    isTokenReplyActive,
    view,
    statusId,
    activeComment,
    activeReplyToken,
    tokens,
    onAuthRefresh,
    loadComments,
  ]);

  // Submit on Enter (Shift+Enter inserts newline)
  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        handleSubmit();
      }
    },
    [handleSubmit],
  );

  // ---------------------------------------------------------------------------
  // Delete a comment
  // ---------------------------------------------------------------------------

  const handleDeleteComment = useCallback(
    async (comment: ApiStatusCommentRecord) => {
      if (!tokens) return;
      try {
        await deleteStatusComment(statusId, comment.id, tokens, onAuthRefresh);
        setComments((prev) => prev.filter((c) => c.id !== comment.id));
      } catch (error) {
        setSubmitError(
          error instanceof ApiError ? error.message : "Couldn't delete comment.",
        );
      }
    },
    [statusId, tokens, onAuthRefresh],
  );

  // ---------------------------------------------------------------------------
  // Delete a reply
  // ---------------------------------------------------------------------------

  const handleDeleteReply = useCallback(
    async (reply: ApiStatusReplyRecord) => {
      if (!activeComment || !tokens) return;
      try {
        await deleteCommentReply(activeComment.id, reply.id, tokens, onAuthRefresh);
        setReplies((prev) => {
          const updated = prev.filter((r) => r.id !== reply.id);
          setRepliesCacheByCommentId((cache) => ({ ...cache, [activeComment.id]: updated }));
          setReplyCountsByCommentId((counts) => ({ ...counts, [activeComment.id]: updated.length }));
          return updated;
        });
      } catch (error) {
        setSubmitError(
          error instanceof ApiError ? error.message : "Couldn't delete reply.",
        );
      }
    },
    [activeComment, tokens, onAuthRefresh],
  );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const placeholder = view === "comments" ? "Write a comment\u2026" : "Write a reply\u2026";
  const containerClass = embedded
    ? "flex h-full w-full flex-col bg-white"
    : "absolute inset-x-0 bottom-0 z-30 flex max-h-[75%] flex-col rounded-t-3xl bg-white shadow-2xl";

  return (
    <div className={containerClass} onPointerDown={(e) => e.stopPropagation()}>
      {!embedded ? (
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[#DFD7D0]" />
      ) : null}
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#e7ebf1] px-4 py-3">
        <div className="flex items-center gap-2">
          {view === "replies" ? (
            <button
              type="button"
              onClick={backToComments}
              aria-label="Back to comments"
              className="flex items-center gap-1 text-sm font-medium text-[#3aa757]"
            >
              <ChevronLeft size={18} />
              Comments
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <MessageCircle size={16} className="text-[#3aa757]" />
              <span className="text-sm font-semibold text-[#1f2733]">Comments</span>
              {!commentsLoading && (
                <span className="rounded-full bg-[#e9fbf0] px-1.5 py-0.5 text-xs font-semibold text-[#3aa757]">
                  {comments.length}
                </span>
              )}
            </div>
          )}
        </div>

        {view === "replies" && activeComment && (
          <span className="max-w-[50%] truncate text-xs text-[#7a8595]">
            Replying to {activeComment.displayName}: &ldquo;{activeComment.text}&rdquo;
          </span>
        )}

        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="rounded-full p-1 text-[#7a8595] hover:bg-[#f3f5f8]"
          >
            <X size={18} />
          </button>
        ) : null}
      </div>

      {/* Content list */}
      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-3">
        {view === "comments" ? (
          <CommentList
            comments={comments}
            replyCountsByCommentId={replyCountsByCommentId}
            isLoading={commentsLoading}
            loadError={commentsError}
            currentUserId={currentUser?.id ?? null}
            highlightedCommentId={highlightedCommentId}
            highlightedCommentElRef={highlightedCommentElRef}
            onRetry={loadComments}
            onOpenReplies={openReplies}
            onDelete={handleDeleteComment}
          />
        ) : (
          <ReplyList
            replies={replies}
            isLoading={repliesLoading}
            loadError={repliesError}
            currentUserId={currentUser?.id ?? null}
            onDelete={handleDeleteReply}
          />
        )}
      </div>

      {/* Sticky input — supports logged-in, guest email, and notification token reply */}
      <div className="border-t border-[#e7ebf1] px-4 pb-4 pt-3">
        {tokenExpiredNotice ? (
          <p className="mb-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800">
            {tokenExpiredNotice}
          </p>
        ) : null}

        {isTokenReplyActive ? (
          <p className="mb-2 text-[11px] font-medium text-[#3aa757]">
            Replying directly via email notification link
          </p>
        ) : null}

        {!isLoggedIn && !isTokenReplyActive ? (
          <div className="mb-2">
            <div className="relative flex items-center">
              <Mail size={14} className="pointer-events-none absolute left-3 text-[#8a94a6]" />
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="Your email (required for guests)"
                disabled={submitting}
                className="w-full rounded-xl border border-[#e2e7ee] bg-[#f9fafb] py-2 pl-8 pr-3 text-xs text-[#1f2733] placeholder:text-[#9aa5b5] focus:border-[#3aa757] focus:outline-none"
              />
            </div>
            <div className="mt-1 flex items-center justify-between px-0.5 text-[11px] text-[#7a8595]">
              <span>Your email stays your handle until you sign up.</span>
              <Link href="/signin" className="font-semibold text-[#4F3422] hover:underline">
                Sign in
              </Link>
            </div>
          </div>
        ) : null}

        {submitError ? (
          <p className="mb-2 text-xs font-medium text-red-500">{submitError}</p>
        ) : null}

        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={submitting}
            className="flex-1 resize-none rounded-xl border border-[#e2e7ee] bg-[#f9fafb] px-3 py-2 text-sm text-[#1f2733] placeholder:text-[#b0bac5] focus:border-[#3aa757] focus:outline-none disabled:opacity-60"
            style={{ maxHeight: "96px" }}
          />
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!inputText.trim() || submitting}
            aria-label="Send"
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#3aa757] text-white transition-opacity disabled:opacity-40"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CommentList sub-component
// ---------------------------------------------------------------------------

function CommentList({
  comments,
  replyCountsByCommentId,
  isLoading,
  loadError,
  currentUserId,
  highlightedCommentId,
  highlightedCommentElRef,
  onRetry,
  onOpenReplies,
  onDelete,
}: {
  comments: ApiStatusCommentRecord[];
  replyCountsByCommentId: Record<number, number>;
  isLoading: boolean;
  loadError: string | null;
  currentUserId: string | null;
  highlightedCommentId: number | null;
  highlightedCommentElRef: React.MutableRefObject<HTMLLIElement | null>;
  onRetry: () => void;
  onOpenReplies: (comment: ApiStatusCommentRecord) => void;
  onDelete: (comment: ApiStatusCommentRecord) => void;
}) {
  if (isLoading) {
    return <ListSkeleton count={3} />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <p className="text-sm text-red-500">{loadError}</p>
        <button
          type="button"
          onClick={onRetry}
          className="text-sm font-semibold text-[#3aa757] underline"
        >
          Retry
        </button>
      </div>
    );
  }

  if (comments.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-[#7a8595]">
        No comments yet. Be the first!
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {comments.map((comment) => {
        const isHighlighted = highlightedCommentId === comment.id;
        const replyCount = comment.replyCount ?? replyCountsByCommentId[comment.id] ?? 0;

        return (
          <li
            key={comment.id}
            ref={isHighlighted ? highlightedCommentElRef : undefined}
            className="flex flex-col gap-1"
          >
            <div className="flex items-start gap-2">
              <UserInitialAvatar label={comment.displayName} />
              <div
                className={`flex-1 rounded-xl px-3 py-2 transition-colors ${
                  isHighlighted
                    ? "bg-[#e9fbf0] ring-2 ring-[#3aa757]"
                    : "bg-[#f3f5f8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-[#1f2733]">
                    {comment.displayName}
                  </span>
                  <span className="shrink-0 text-[11px] text-[#9aa5b5]">
                    {formatRelativeTime(comment.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-[#1f2733]">{comment.text}</p>
              </div>
              {currentUserId && currentUserId === comment.userId ? (
                <button
                  type="button"
                  onClick={() => onDelete(comment)}
                  aria-label="Delete comment"
                  className="mt-1 rounded p-1 text-[#b0bac5] hover:text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              ) : null}
            </div>
            <div className="ml-10 flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenReplies(comment)}
                className="text-left text-xs font-medium text-[#3aa757] hover:underline"
              >
                Reply
              </button>
              {replyCount > 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenReplies(comment)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#4F3422] hover:text-[#3aa757]"
                >
                  <span className="h-px w-4 bg-[#D4CBC4]" />
                  <span>
                    View {replyCount} {replyCount === 1 ? "reply" : "replies"}
                  </span>
                  <ChevronDown size={13} />
                </button>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// ReplyList sub-component
// ---------------------------------------------------------------------------

function ReplyList({
  replies,
  isLoading,
  loadError,
  currentUserId,
  onDelete,
}: {
  replies: ApiStatusReplyRecord[];
  isLoading: boolean;
  loadError: string | null;
  currentUserId: string | null;
  onDelete: (reply: ApiStatusReplyRecord) => void;
}) {
  if (isLoading) {
    return <ListSkeleton count={2} />;
  }

  if (loadError) {
    return (
      <p className="py-6 text-center text-sm text-red-500">{loadError}</p>
    );
  }

  if (replies.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-[#7a8595]">
        No replies yet. Start the conversation!
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {replies.map((reply) => (
        <li key={reply.id} className="flex items-start gap-2">
          <UserInitialAvatar label={reply.displayName} />
          <div className="flex-1 rounded-xl bg-[#f3f5f8] px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold text-[#1f2733]">
                {reply.displayName}
              </span>
              <span className="shrink-0 text-[11px] text-[#9aa5b5]">
                {formatRelativeTime(reply.createdAt)}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-[#1f2733]">{reply.text}</p>
          </div>
          {currentUserId && currentUserId === reply.userId ? (
            <button
              type="button"
              onClick={() => onDelete(reply)}
              aria-label="Delete reply"
              className="mt-1 rounded p-1 text-[#b0bac5] hover:text-red-500"
            >
              <Trash2 size={14} />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Shows a deterministic coloured initial circle derived from the displayName string. */
function UserInitialAvatar({ label }: { label: string }) {
  const PALETTE = [
    "#3aa757",
    "#4294F7",
    "#EB72B6",
    "#FF9B42",
    "#B184F5",
    "#F3C623",
  ];
  const colorIndex =
    label
      .split("")
      .reduce((acc, char) => acc + char.charCodeAt(0), 0) % PALETTE.length;
  const bg = PALETTE[colorIndex];
  const initial = label.trim().charAt(0).toUpperCase() || "?";

  return (
    <span
      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
      style={{ backgroundColor: bg }}
    >
      {initial}
    </span>
  );
}

function ListSkeleton({ count }: { count: number }) {
  return (
    <ul className="flex flex-col gap-3">
      {Array.from({ length: count }).map((_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: skeleton list, order is stable
        <li key={i} className="flex items-start gap-2">
          <div className="h-8 w-8 flex-shrink-0 animate-pulse rounded-full bg-[#e7ebf1]" />
          <div className="flex flex-1 flex-col gap-1.5 pt-1">
            <div className="h-3 w-3/4 animate-pulse rounded bg-[#e7ebf1]" />
            <div className="h-2.5 w-1/2 animate-pulse rounded bg-[#e7ebf1]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function formatRelativeTime(isoString: string | null): string {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  return "Yesterday";
}
