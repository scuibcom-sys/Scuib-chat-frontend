"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, FileText, Image as ImageIcon, Type, X } from "lucide-react";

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
  const accessToken = useAuthStore((state) => state.accessToken);
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const tokenType = useAuthStore((state) => state.tokenType);
  const setTokens = useAuthStore((state) => state.setTokens);

  const [text, setText] = useState("");
  const [backgroundColor, setBackgroundColor] = useState<string>(STATUS_BACKGROUND_CHOICES[0]);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFileType, setPendingFileType] = useState<"image" | "video" | "file" | null>(null);
  const [isPosting, setIsPosting] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const mediaInputRef = useRef<HTMLInputElement>(null);
  const fileDocInputRef = useRef<HTMLInputElement>(null);

  const handleAuthRefresh = useCallback(
    (refreshedTokens: AuthTokens) => {
      setTokens(refreshedTokens.accessToken, refreshedTokens.refreshToken, refreshedTokens.tokenType);
    },
    [setTokens],
  );

  const tokens: Partial<AuthTokens> = { accessToken, refreshToken, tokenType };

  async function handleFileSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    setPostError(null);

    if (!file) {
      setPendingFile(null);
      setPendingFileType(null);
      return;
    }

    try {
      const validatedType = await validateStatusMediaFile(file);
      setPendingFile(file);
      setPendingFileType(validatedType);
    } catch (error) {
      setPendingFile(null);
      setPendingFileType(null);
      setPostError(
        error instanceof ApiError
          ? error.message
          : "This file cannot be uploaded. Please choose a different file.",
      );
    }
  }

  async function handlePost() {
    if (isPosting) return;
    setPostError(null);

    if (pendingFile && pendingFileType) {
      setIsPosting(true);
      try {
        const uploaded = await uploadStatusMedia(
          pendingFile,
          pendingFileType,
          tokens,
          handleAuthRefresh,
        );
        const created = await createMediaStatus(
          {
            ...uploaded,
            text: text.trim() || null,
          },
          tokens,
          handleAuthRefresh,
        );
        onPosted(created);
        onClose();
      } catch (error) {
        setPostError(
          error instanceof ApiError
            ? error.message
            : "Something went wrong posting your status. Please try again.",
        );
      } finally {
        setIsPosting(false);
      }
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) {
      setPostError("Write something before posting, or attach a photo or video.");
      return;
    }

    setIsPosting(true);
    try {
      const created = await createTextStatus({ text: trimmed, backgroundColor }, tokens, handleAuthRefresh);
      // The server's 201 response may omit background_color; patch it from
      // local state so the viewer renders the colour the user actually chose.
      onPosted({ ...created, backgroundColor });
      onClose();
    } catch (error) {
      setPostError(
        error instanceof ApiError ? error.message : "Couldn't post your status. Please try again.",
      );
    } finally {
      setIsPosting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div
        className="relative flex h-full w-full max-w-[480px] flex-col sm:h-[92vh] sm:rounded-2xl"
        style={{ backgroundColor: pendingFile ? "#000000" : backgroundColor }}
      >
        <input
          ref={mediaInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,video/avi"
          className="hidden"
          onChange={(e) => void handleFileSelected(e)}
        />
        <input
          ref={fileDocInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/zip,text/plain"
          className="hidden"
          onChange={(e) => void handleFileSelected(e)}
        />

        <div className="flex items-center justify-between px-4 pt-6">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-white/90 hover:bg-white/10"
          >
            <X size={22} />
          </button>

          <div className="flex items-center gap-1">
            {!pendingFile ? (
              <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-2 py-1.5">
                {STATUS_BACKGROUND_CHOICES.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Use background ${color}`}
                    onClick={() => setBackgroundColor(color)}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      backgroundColor === color ? "scale-110 border-white" : "border-transparent"
                    }`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setPendingFile(null);
                  setPendingFileType(null);
                  setPostError(null);
                }}
                aria-label="Remove attached file"
                className="rounded-full p-2 text-white/90 hover:bg-white/10"
              >
                <Type size={20} />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center px-6 overflow-hidden">
          {pendingFile ? (
            <>
              <div className="flex flex-1 w-full items-center justify-center min-h-0 py-2">
                <StatusMediaPreview
                  key={`${pendingFile.name}-${pendingFile.size}`}
                  file={pendingFile}
                  statusType={pendingFileType}
                />
              </div>
              <input
                type="text"
                value={text}
                onChange={(event) => setText(event.target.value.slice(0, MAX_STATUS_TEXT_LENGTH))}
                placeholder="Add a caption (optional)…"
                className="mt-3 mb-2 w-full rounded-full bg-white/15 px-4 py-2.5 text-sm text-white placeholder:text-white/60 focus:bg-white/20 focus:outline-none"
              />
            </>
          ) : (
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, MAX_STATUS_TEXT_LENGTH))}
              placeholder="Type a status"
              autoFocus
              rows={4}
              className="w-full resize-none border-none bg-transparent text-center text-2xl font-semibold leading-relaxed text-white placeholder:text-white/70 focus:outline-none"
            />
          )}
        </div>

        {!pendingFile ? (
          <div className="flex flex-wrap justify-center gap-2.5 px-4 pb-3">
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/25 transition-colors"
            >
              <ImageIcon size={16} />
              Photo or video
            </button>
            <button
              type="button"
              onClick={() => fileDocInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/25 transition-colors"
            >
              <FileText size={16} />
              Document / file
            </button>
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-medium text-white hover:bg-white/25 transition-colors"
            >
              <Camera size={16} />
              Camera
            </button>
          </div>
        ) : null}

        {postError ? (
          <p className="px-6 pb-2 text-center text-sm font-medium text-red-200">{postError}</p>
        ) : null}

        <div className="px-4 pb-6">
          <button
            type="button"
            onClick={() => void handlePost()}
            disabled={isPosting || (!text.trim() && !pendingFile)}
            className="w-full rounded-full bg-white py-3 text-center text-base font-semibold text-[#1f2733] disabled:opacity-50"
          >
            {isPosting ? "Uploading & posting…" : "Post status"}
          </button>

          {!text.trim() && !pendingFile ? null : (
            <p className="mt-2 text-center text-xs text-white/70">
              {pendingFile
                ? `${pendingFile.name} (${(pendingFile.size / (1024 * 1024)).toFixed(1)} MB)`
                : `${text.trim().length}/${MAX_STATUS_TEXT_LENGTH}`}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Owns its own object-URL lifecycle in complete isolation. Mounted fresh
 * (via `key` from the parent) whenever a different file is picked, so the
 * URL is created exactly once via useState's lazy initializer — which runs
 * during the initial render of this specific mount, not reactively inside
 * an effect — and is revoked only on unmount. This sidesteps
 * react-hooks/set-state-in-effect entirely, since no setState call ever
 * happens inside an effect body here.
 */
function StatusMediaPreview({
  file,
  statusType,
}: {
  file: File;
  statusType: "image" | "video" | "file" | null;
}) {
  const [previewUrl] = useState(() => URL.createObjectURL(file));

  useEffect(() => {
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  if (statusType === "video") {
    return <video src={previewUrl} controls className="max-h-full max-w-full object-contain" />;
  }

  if (statusType === "image") {
    return (
      <div className="relative h-full w-full">
        <Image src={previewUrl} alt="Selected status media" fill sizes="480px" className="object-contain" unoptimized />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-white/15 px-8 py-6 text-center text-white backdrop-blur-sm">
      <FileText size={40} className="text-white/90" />
      <p className="max-w-[260px] truncate text-base font-semibold">{file.name}</p>
      <span className="text-xs text-white/75">
        {(file.size / (1024 * 1024)).toFixed(2)} MB
      </span>
    </div>
  );
}
