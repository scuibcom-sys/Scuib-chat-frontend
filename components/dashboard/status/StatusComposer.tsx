"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus, Loader2, Send, X } from "lucide-react";

import { useAuthStore } from "@/store/authStore";
import { ApiError, DEFAULT_GROUP_ACCENT_CHOICES, type AuthTokens } from "@/utils/scuibApi";
import {
  createMediaStatus,
  createTextStatus,
  uploadStatusMedia,
  validateStatusMediaFile,
  type ApiStatusRecord,
} from "@/utils/scuibStatusApi";

const STATUS_BACKGROUND_CHOICES = DEFAULT_GROUP_ACCENT_CHOICES;
const MAX_STATUS_TEXT_LENGTH = 280;

type StatusComposerProps = {
  onClose: () => void;
  onPosted: (status: ApiStatusRecord) => void;
};

export function StatusComposer({ onClose, onPosted }: StatusComposerProps) {
  const router = useRouter();
  const accessToken = useAuthStore((state) => state.accessToken);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const tokenType = useAuthStore((state) => state.tokenType);
  const setTokens = useAuthStore((state) => state.setTokens);

  const [text, setText] = useState("");
  const [backgroundColor, setBackgroundColor] = useState<string>(STATUS_BACKGROUND_CHOICES[0]);
  const [isPosting, setIsPosting] = useState(false);
  const [postingLabel, setPostingLabel] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleAuthRefresh = useCallback(
    (refreshedTokens: AuthTokens) => {
      setTokens(refreshedTokens.accessToken, refreshedTokens.refreshToken, refreshedTokens.tokenType);
    },
    [setTokens],
  );

  const tokens: Partial<AuthTokens> = { accessToken, refreshToken, tokenType };

  /**
   * Instant gallery/camera post: validates photo or video and immediately
   * uploads + publishes without any preview step.
   */
  async function handleMediaPicked(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file || isPosting) return;

    if (!accessToken) {
      onClose();
      router.push("/signin");
      return;
    }

    setPostError(null);
    setIsPosting(true);
    setPostingLabel("Uploading to your status…");

    try {
      const validatedType = await validateStatusMediaFile(file);
      if (validatedType !== "image" && validatedType !== "video") {
        throw new ApiError("Only photos and videos are supported for media statuses.", 400);
      }

      const uploaded = await uploadStatusMedia(
        file,
        validatedType,
        tokens,
        handleAuthRefresh,
      );
      setPostingLabel("Publishing…");

      const created = await createMediaStatus(uploaded, tokens, handleAuthRefresh);
      onPosted(created);
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onClose();
        router.push("/signin");
        return;
      }
      setPostError(
        error instanceof ApiError
          ? error.message
          : "Something went wrong posting your status. Please try again.",
      );
    } finally {
      setIsPosting(false);
      setPostingLabel(null);
    }
  }

  async function handlePostText() {
    if (isPosting) return;

    if (!accessToken) {
      onClose();
      router.push("/signin");
      return;
    }

    setPostError(null);

    const trimmed = text.trim();
    if (!trimmed) {
      setPostError("Write something before posting, or pick a photo or video.");
      return;
    }

    setIsPosting(true);
    setPostingLabel("Posting…");
    try {
      const created = await createTextStatus({ text: trimmed, backgroundColor }, tokens, handleAuthRefresh);
      onPosted({ ...created, backgroundColor });
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onClose();
        router.push("/signin");
        return;
      }
      setPostError(
        error instanceof ApiError ? error.message : "Couldn't post your status. Please try again.",
      );
    } finally {
      setIsPosting(false);
      setPostingLabel(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div
        className="relative flex h-full w-full max-w-[460px] flex-col overflow-hidden transition-colors duration-300 sm:h-[90vh] sm:rounded-3xl sm:shadow-2xl"
        style={{ backgroundColor }}
      >
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,video/avi"
          className="hidden"
          onChange={(e) => void handleMediaPicked(e)}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm"
          capture="environment"
          className="hidden"
          onChange={(e) => void handleMediaPicked(e)}
        />

        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 pt-5">
          <button
            type="button"
            onClick={onClose}
            disabled={isPosting}
            aria-label="Close"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-black/20 text-white backdrop-blur-md transition hover:bg-black/35 disabled:opacity-50"
          >
            <X size={20} strokeWidth={2.2} />
          </button>

          <div className="flex items-center gap-1.5 rounded-full bg-black/20 px-2.5 py-1.5 backdrop-blur-md">
            {STATUS_BACKGROUND_CHOICES.map((color) => (
              <button
                key={color}
                type="button"
                disabled={isPosting}
                aria-label={`Use background ${color}`}
                onClick={() => setBackgroundColor(color)}
                className={`h-6 w-6 rounded-full border-2 transition-transform ${
                  backgroundColor === color ? "scale-110 border-white shadow-sm" : "border-white/30"
                }`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        {/* Center Text Input */}
        <div className="flex flex-1 flex-col items-center justify-center px-6">
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, MAX_STATUS_TEXT_LENGTH))}
            placeholder="Type a status…"
            autoFocus
            disabled={isPosting}
            rows={4}
            className="w-full resize-none border-none bg-transparent text-center text-2xl font-bold leading-relaxed text-white placeholder:text-white/65 focus:outline-none disabled:opacity-60"
          />
        </div>

        {postError ? (
          <div className="mx-5 mb-3 rounded-2xl bg-black/45 px-4 py-2.5 text-center text-xs font-medium text-red-100 backdrop-blur-md">
            {postError}
          </div>
        ) : null}

        {/* Bottom Action Bar: Instant Gallery Pick + Camera + Post Text */}
        <div className="flex flex-col gap-3 px-4 pb-6">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isPosting}
                onClick={() => galleryInputRef.current?.click()}
                className="flex items-center gap-2 rounded-full bg-black/25 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-black/40 disabled:opacity-50"
              >
                <ImagePlus size={18} strokeWidth={2} />
                <span>Photo / Video</span>
              </button>
              <button
                type="button"
                disabled={isPosting}
                onClick={() => cameraInputRef.current?.click()}
                aria-label="Open camera"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/25 text-white backdrop-blur-md transition hover:bg-black/40 disabled:opacity-50"
                title="Camera"
              >
                <Camera size={18} strokeWidth={2} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handlePostText()}
              disabled={isPosting || !text.trim()}
              className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1f2733] shadow-lg transition hover:scale-[1.02] active:scale-95 disabled:opacity-45"
            >
              <Send size={15} strokeWidth={2.2} />
              <span>Post</span>
            </button>
          </div>

          <p className="text-center text-[11px] font-medium text-white/75">
            {text.trim()
              ? `${text.trim().length}/${MAX_STATUS_TEXT_LENGTH}`
              : "Pick a photo or video to post immediately, or type text above"}
          </p>
        </div>

        {/* Immediate Upload Progress Overlay */}
        {isPosting ? (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/55 backdrop-blur-sm">
            <Loader2 size={36} className="animate-spin text-white" />
            <p className="text-sm font-semibold text-white">
              {postingLabel ?? "Posting status…"}
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
