import {
  ApiError,
  type AuthTokens,
  apiRequest,
  buildDisplayName,
  extractArrayPayload,
  getNestedRecord,
  isRecord,
  readBoolean,
  readMediaUrl,
  readNumber,
  readString,
  readStringArray,
  refreshAccessToken,
  type ApiRecord,
} from "@/utils/scuibApi";

/**
 * Status feature API client aligned with FRONTEND.md:
 *   GET    /api/statuses/                   Public feed — active statuses, pinned first
 *   GET    /api/statuses/<pk>/              Public single status (404 if expired unless owner)
 *   POST   /api/statuses/                   Create status (login)
 *   GET    /api/statuses/me/                Own statuses + view counts (login)
 *   DELETE /api/statuses/<pk>/              Delete own status (login)
 *   POST   /api/statuses/<pk>/view/         Record view (login)
 *   GET    /api/statuses/<pk>/view/         View count + viewer list (owner only)
 *   GET    /api/statuses/pins/              List pinned contacts (login)
 *   POST   /api/statuses/pins/              Pin contact (login)
 *   DELETE /api/statuses/pins/<user_id>/    Unpin contact (login)
 *   POST   /api/statuses/media/signature/   Cloudinary direct upload signature (login)
 *   GET/POST/DELETE /api/statuses/<pk>/comments/              Public GET & guest/auth POST
 *   GET/POST/DELETE /api/statuses/comments/<cid>/replies/     Public GET & guest/token/auth POST
 */

export const STATUS_DAILY_QUOTA = 50;
export const STATUS_MAX_PINNED_CONTACTS = 10;
export const STATUS_MAX_VIDEO_SECONDS = 5 * 60;
export const STATUS_EXPIRY_MS = 24 * 60 * 60 * 1000;

export const STATUS_MAX_IMAGE_BYTES = 16 * 1024 * 1024;
export const STATUS_MAX_VIDEO_BYTES = 100 * 1024 * 1024;
export const STATUS_MAX_FILE_BYTES = 50 * 1024 * 1024;

export const ACCEPTED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/gif",
  "image/webp",
]);

export const ACCEPTED_VIDEO_MIMES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/avi",
  "video/x-msvideo",
]);

export const ACCEPTED_FILE_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/zip",
  "application/x-zip-compressed",
  "text/plain",
]);

const STATUS_COLLECTION_PATH = "/api/statuses/";
const STATUS_OWN_PATH = "/api/statuses/me/";
const STATUS_PINS_PATH = "/api/statuses/pins/";
const STATUS_MEDIA_SIGNATURE_PATH = "/api/statuses/media/signature/";
const STATUS_BG_CACHE_KEY = "scuib_status_bg_colors";

function readCachedStatusBgColor(statusId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STATUS_BG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const color = parsed?.[statusId];
    return typeof color === "string" && color.trim() ? color : null;
  } catch {
    return null;
  }
}

function cacheStatusBgColor(statusId: string, color: string | null | undefined) {
  if (typeof window === "undefined" || !statusId || !color) return;
  try {
    const raw = window.localStorage.getItem(STATUS_BG_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const entries = Object.entries(parsed).slice(-99);
    const next = Object.fromEntries([...entries, [statusId, color]]);
    window.localStorage.setItem(STATUS_BG_CACHE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function statusDetailPath(statusId: string) {
  return `/api/statuses/${statusId}/`;
}

function statusViewPath(statusId: string) {
  return `/api/statuses/${statusId}/view/`;
}

function statusPinPath(userId: string) {
  return `/api/statuses/pins/${userId}/`;
}

function statusCommentsPath(statusId: string) {
  return `/api/statuses/${statusId}/comments/`;
}

function commentRepliesPath(commentId: string | number) {
  return `/api/statuses/comments/${commentId}/replies/`;
}

type StatusRequestInit = Omit<RequestInit, "body" | "headers"> & {
  auth?: Partial<AuthTokens> | null;
  body?: unknown;
  headers?: HeadersInit;
  onAuthRefresh?: (tokens: AuthTokens) => void;
};

async function authenticatedApiRequest<T>(
  path: string,
  init: StatusRequestInit,
): Promise<T> {
  try {
    return await apiRequest<T>(path, init);
  } catch (error) {
    const isExpiredToken =
      error instanceof ApiError &&
      (error.status === 401 ||
        (error.status === 403 &&
          error.message.trim().toLowerCase().includes("token not valid")));

    if (isExpiredToken && init.auth?.refreshToken) {
      const refreshedTokens = await refreshAccessToken(init.auth.refreshToken);
      init.onAuthRefresh?.(refreshedTokens);

      return apiRequest<T>(path, {
        ...init,
        auth: refreshedTokens,
      });
    }

    throw error;
  }
}

export type StatusContentType = "image" | "video" | "file" | "text";

export type ApiStatusRecord = {
  id: string;
  authorId: string | null;
  authorName: string | undefined;
  authorAvatarUrl: string | null;
  type: StatusContentType;
  mediaUrl: string | null;
  mimeType: string | null;
  textContent: string | null;
  backgroundColor: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  viewCount: number;
  viewedByMe: boolean;
  isPinnedAuthor: boolean;
  isExpired: boolean;
};

export type ApiStatusPinRecord = {
  userId: string;
  name: string | undefined;
  avatarUrl: string | null;
};

export type ApiStatusViewerRecord = {
  userId: string;
  name: string | undefined;
  avatarUrl: string | null;
  viewedAt: string | null;
};

function getAuthorRecord(statusRecord: ApiRecord): ApiRecord | null {
  if (isRecord(statusRecord.author)) return statusRecord.author;
  if (isRecord(statusRecord.user)) return statusRecord.user;
  if (isRecord(statusRecord.owner)) return statusRecord.owner;
  return statusRecord;
}

function resolveStatusType(record: ApiRecord): StatusContentType {
  const explicitType = readString(record, ["type", "content_type", "contentType", "kind"]);
  if (
    explicitType === "image" ||
    explicitType === "video" ||
    explicitType === "file" ||
    explicitType === "text"
  ) {
    return explicitType;
  }

  const mimeType = readString(record, ["mime_type", "mimeType"]);
  if (mimeType?.startsWith("video/")) return "video";
  if (mimeType?.startsWith("image/")) return "image";
  if (mimeType) return "file";

  const mediaUrl = readMediaUrl(record, ["media_url", "mediaUrl", "url", "file_url", "fileUrl"]);
  if (mediaUrl) {
    const lowerUrl = mediaUrl.toLowerCase();
    if (/\.(mp4|mov|webm|avi|m4v)(\?|#|$)/.test(lowerUrl)) return "video";
    if (/\.(jpe?g|png|gif|webp|avif|svg)(\?|#|$)/.test(lowerUrl)) return "image";
    if (/\.(pdf|docx?|xlsx?|zip|txt)(\?|#|$)/.test(lowerUrl)) return "file";
    return "image";
  }

  return "text";
}

function normalizeStatus(rawStatus: unknown): ApiStatusRecord | null {
  if (!isRecord(rawStatus)) return null;

  const id = readString(rawStatus, ["id", "pk", "status_id", "statusId"]);
  if (!id) return null;

  const authorRecord = getAuthorRecord(rawStatus);
  const isNestedAuthor = authorRecord !== rawStatus;

  return {
    id,
    authorId:
      (isNestedAuthor && authorRecord
        ? readString(authorRecord, ["id", "user_id", "userId", "pk"])
        : null) ?? readString(rawStatus, ["user_id", "userId", "user"]),
    authorName: buildDisplayName(authorRecord),
    authorAvatarUrl: readMediaUrl(authorRecord, [
      "avatar_url",
      "avatarUrl",
      "avatar",
      "profile_picture",
      "profilePicture",
      "image",
    ]),
    type: resolveStatusType(rawStatus),
    mediaUrl: readMediaUrl(rawStatus, ["media_url", "mediaUrl", "url", "file_url", "fileUrl"]),
    mimeType: readString(rawStatus, ["mime_type", "mimeType"]),
    textContent: readString(rawStatus, ["text", "text_content", "textContent", "caption", "content"]),
    backgroundColor:
      readString(rawStatus, ["background_color", "backgroundColor", "bg_color", "bgColor"]) ??
      readCachedStatusBgColor(id),
    createdAt: readString(rawStatus, ["created_at", "createdAt"]),
    expiresAt: readString(rawStatus, ["expires_at", "expiresAt"]),
    viewCount: readNumber(rawStatus, ["view_count", "viewCount", "views"]) ?? 0,
    viewedByMe: readBoolean(rawStatus, ["viewed_by_me", "viewedByMe", "is_viewed", "isViewed"]) ?? false,
    isPinnedAuthor: readBoolean(rawStatus, ["is_pinned_author", "isPinnedAuthor", "author_is_pinned"]) ?? false,
    isExpired: readBoolean(rawStatus, ["is_expired", "isExpired"]) ?? false,
  };
}

function normalizeStatusPin(rawPin: unknown): ApiStatusPinRecord | null {
  if (!isRecord(rawPin)) return null;

  const userRecord = isRecord(rawPin.user)
    ? rawPin.user
    : isRecord(rawPin.pinned_user)
      ? rawPin.pinned_user
      : null;

  const userId =
    readString(rawPin, ["user_id", "userId", "pinned_user_id", "pinnedUserId"]) ??
    (userRecord ? readString(userRecord, ["id", "user_id", "userId", "pk"]) : null) ??
    readString(rawPin, ["id", "pk"]);
  if (!userId) return null;

  const profileSource = userRecord ?? rawPin;

  return {
    userId,
    name: buildDisplayName(profileSource),
    avatarUrl: readMediaUrl(profileSource, [
      "avatar_url",
      "avatarUrl",
      "avatar",
      "profile_picture",
      "profilePicture",
    ]),
  };
}

function normalizeStatusViewer(rawViewer: unknown): ApiStatusViewerRecord | null {
  if (!isRecord(rawViewer)) return null;

  const userRecord = isRecord(rawViewer.user) ? rawViewer.user : rawViewer;
  const userId = readString(userRecord, ["id", "user_id", "userId", "pk"]);
  if (!userId) return null;

  return {
    userId,
    name: buildDisplayName(userRecord),
    avatarUrl: readMediaUrl(userRecord, ["avatar_url", "avatarUrl", "avatar", "profile_picture", "profilePicture"]),
    viewedAt: readString(rawViewer, ["viewed_at", "viewedAt", "created_at", "createdAt"]),
  };
}

/** GET /api/statuses/ — feed, pinned contacts first (public or logged in). */
export async function fetchStatusFeed(
  tokens?: Partial<AuthTokens> | null,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  const payload = await authenticatedApiRequest<unknown>(STATUS_COLLECTION_PATH, {
    auth: tokens,
    onAuthRefresh,
  });

  return extractArrayPayload(payload, ["statuses", "results", "items", "data"])
    .map((status) => normalizeStatus(status))
    .filter((status): status is ApiStatusRecord => Boolean(status));
}

/** GET /api/statuses/<pk>/ — single status detail (public; expired returns 404 unless owner). */
export async function fetchStatusById(
  statusId: string,
  tokens?: Partial<AuthTokens> | null,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<ApiStatusRecord> {
  const payload = await authenticatedApiRequest<unknown>(statusDetailPath(statusId), {
    auth: tokens,
    onAuthRefresh,
  });

  const candidate = getNestedRecord(payload, ["status", "data", "result"]) ?? payload;
  const normalized = normalizeStatus(candidate);
  if (!normalized) {
    throw new ApiError("Unable to read status details from the API response.", 500, payload);
  }
  return normalized;
}

/** GET /api/statuses/me/ — your own active statuses + view counts. */
export async function fetchMyStatuses(
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  const payload = await authenticatedApiRequest<unknown>(STATUS_OWN_PATH, {
    auth: tokens,
    onAuthRefresh,
  });

  return extractArrayPayload(payload, ["statuses", "results", "items", "data"])
    .map((status) => normalizeStatus(status))
    .filter((status): status is ApiStatusRecord => Boolean(status));
}

/** POST /api/statuses/ — create a text-only status. */
export async function createTextStatus(
  input: { text: string; backgroundColor?: string | null },
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  const trimmedText = input.text.trim();
  if (!trimmedText) {
    throw new ApiError("Status text cannot be empty.", 400);
  }

  const payload = await authenticatedApiRequest<unknown>(STATUS_COLLECTION_PATH, {
    method: "POST",
    auth: tokens,
    onAuthRefresh,
    body: {
      content_type: "text",
      text_content: trimmedText,
      background_color: input.backgroundColor ?? null,
    },
  });

  const candidate = getNestedRecord(payload, ["status", "data", "result"]) ?? payload;
  const created = normalizeStatus(candidate);
  if (!created) {
    throw new ApiError("Unable to read the created status from the API response.", 500, payload);
  }

  const resolvedColor = created.backgroundColor ?? input.backgroundColor ?? null;
  if (resolvedColor) {
    cacheStatusBgColor(created.id, resolvedColor);
  }

  return {
    ...created,
    backgroundColor: resolvedColor,
  };
}

/**
 * POST /api/statuses/ — create a photo/video/file status from an
 * already-uploaded Cloudinary URL (FRONTEND.md §3b Step 3).
 */
export async function createMediaStatus(
  input: {
    mediaUrl: string;
    mimeType: string | null;
    type: "image" | "video" | "file";
    text?: string | null;
  },
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  const trimmedCaption = input.text?.trim();
  const payload = await authenticatedApiRequest<unknown>(STATUS_COLLECTION_PATH, {
    method: "POST",
    auth: tokens,
    onAuthRefresh,
    body: {
      content_type: input.type,
      media_url: input.mediaUrl,
      ...(trimmedCaption ? { text_content: trimmedCaption } : {}),
    },
  });

  const candidate = getNestedRecord(payload, ["status", "data", "result"]) ?? payload;
  const created = normalizeStatus(candidate);
  if (!created) {
    throw new ApiError("Unable to read the created status from the API response.", 500, payload);
  }

  return created;
}

function inferStatusMediaType(file: File): "image" | "video" | "file" {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (["jpg", "jpeg", "png", "gif", "webp"].includes(ext)) return "image";
  if (["mp4", "mov", "webm", "avi"].includes(ext)) return "video";
  return "file";
}

function formatFileSizeMb(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Validates size, MIME type, and video duration client-side per FRONTEND.md §3.
 */
export async function validateStatusMediaFile(
  file: File,
): Promise<"image" | "video" | "file"> {
  const contentType = inferStatusMediaType(file);
  const mime = file.type.toLowerCase();
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

  if (contentType === "image") {
    if (mime && !ACCEPTED_IMAGE_MIMES.has(mime)) {
      throw new ApiError(
        `'${file.type}' is not allowed for image statuses. Accepted: jpeg, png, gif, webp.`,
        400,
      );
    }
    if (file.size > STATUS_MAX_IMAGE_BYTES) {
      throw new ApiError(
        `File is too large (${formatFileSizeMb(file.size)}). Maximum size for image statuses is 16 MB.`,
        400,
      );
    }
  } else if (contentType === "video") {
    if (mime && !ACCEPTED_VIDEO_MIMES.has(mime)) {
      throw new ApiError(
        `'${file.type}' is not allowed for video statuses. Accepted: mp4, mov, webm, avi.`,
        400,
      );
    }
    if (file.size > STATUS_MAX_VIDEO_BYTES) {
      throw new ApiError(
        `File is too large (${formatFileSizeMb(file.size)}). Maximum size for video statuses is 100 MB.`,
        400,
      );
    }
    const durationSeconds = await readVideoDurationSeconds(file).catch(() => null);
    if (durationSeconds !== null && durationSeconds > STATUS_MAX_VIDEO_SECONDS) {
      throw new ApiError(
        `Video duration (${durationSeconds.toFixed(0)}s) exceeds the 5-minute limit.`,
        400,
      );
    }
  } else {
    const allowedExts = new Set(["pdf", "doc", "docx", "xls", "xlsx", "zip", "txt"]);
    if ((mime && !ACCEPTED_FILE_MIMES.has(mime)) && !allowedExts.has(ext)) {
      throw new ApiError(
        `'${file.type || ext || "unknown"}' is not allowed for file statuses. Accepted: pdf, doc, docx, xls, xlsx, zip, txt.`,
        400,
      );
    }
    if (file.size > STATUS_MAX_FILE_BYTES) {
      throw new ApiError(
        `File is too large (${formatFileSizeMb(file.size)}). Maximum size for file statuses is 50 MB.`,
        400,
      );
    }
  }

  return contentType;
}

/**
 * Direct-to-CDN upload flow per FRONTEND.md §3b:
 *   Step 1 — POST /api/statuses/media/signature/
 *   Step 2 — POST https://api.cloudinary.com/v1_1/{cloud_name}/upload
 *            with strictly: file, api_key, timestamp, signature, folder
 *   Step 3 — Caller invokes createMediaStatus() -> POST /api/statuses/ with media_url
 */
export async function uploadStatusMedia(
  file: File,
  contentType: "image" | "video" | "file",
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
  statusId?: string,
) {
  await validateStatusMediaFile(file);

  // Step 1: Request signature from backend
  const sigPayload = await authenticatedApiRequest<unknown>(STATUS_MEDIA_SIGNATURE_PATH, {
    method: "POST",
    auth: tokens,
    onAuthRefresh,
    body: statusId ? { status_id: statusId } : {},
  });

  const sigRecord =
    getNestedRecord(sigPayload, ["data", "result"]) ??
    getNestedRecord(sigPayload, ["data"]) ??
    getNestedRecord(sigPayload, ["result"]) ??
    (isRecord(sigPayload) ? sigPayload : null);

  const cloudName = readString(sigRecord, ["cloud_name", "cloudName"]);
  const apiKey = readString(sigRecord, ["api_key", "apiKey"]);
  const signature = readString(sigRecord, ["signature"]);
  const timestamp = readString(sigRecord, ["timestamp"]);
  const folder = readString(sigRecord, ["folder"]);

  if (!cloudName || !apiKey || !signature || !timestamp || !folder) {
    throw new ApiError(
      "The upload signature response is missing required Cloudinary fields.",
      500,
      sigPayload,
    );
  }

  // Step 2: Upload straight to Cloudinary with ONLY the signed params
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/upload`;
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("timestamp", timestamp);
  formData.append("signature", signature);
  formData.append("folder", folder);

  const uploadResponse = await fetch(uploadUrl, { method: "POST", body: formData });
  const uploadResponseText = await uploadResponse.text();
  let uploadedFilePayload: unknown = null;
  try {
    uploadedFilePayload = uploadResponseText ? JSON.parse(uploadResponseText) : null;
  } catch {
    uploadedFilePayload = uploadResponseText || null;
  }

  const uploadedRecord = isRecord(uploadedFilePayload) ? uploadedFilePayload : null;
  const secureUrl = readString(uploadedRecord, ["secure_url", "url", "file_url", "public_url"]);

  if (!uploadResponse.ok || !secureUrl) {
    throw new ApiError(
      uploadResponse.status === 401
        ? "Cloudinary rejected the upload signature."
        : "Unable to upload the selected file.",
      uploadResponse.status || 500,
      uploadedFilePayload,
    );
  }

  return {
    mediaUrl: secureUrl,
    mimeType: file.type || null,
    type: contentType,
  };
}

function readVideoDurationSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const videoEl = document.createElement("video");
    videoEl.preload = "metadata";
    videoEl.onloadedmetadata = () => {
      URL.revokeObjectURL(videoEl.src);
      resolve(videoEl.duration);
    };
    videoEl.onerror = () => reject(new Error("Could not read video metadata."));
    videoEl.src = URL.createObjectURL(file);
  });
}

/** DELETE /api/statuses/<pk>/ — only the owner can delete their own status. */
export async function deleteStatus(
  statusId: string,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  await authenticatedApiRequest<unknown>(statusDetailPath(statusId), {
    method: "DELETE",
    auth: tokens,
    onAuthRefresh,
  });
}

/** POST /api/statuses/<pk>/view/ — record that the current user viewed a status. */
export async function recordStatusView(
  statusId: string,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  await authenticatedApiRequest<unknown>(statusViewPath(statusId), {
    method: "POST",
    auth: tokens,
    onAuthRefresh,
  });
}

/** GET /api/statuses/<pk>/view/ — view count + viewer list. Owner-only on the backend. */
export async function fetchStatusViewers(
  statusId: string,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  const payload = await authenticatedApiRequest<unknown>(statusViewPath(statusId), {
    auth: tokens,
    onAuthRefresh,
  });

  const viewCount =
    readNumber(payload, ["view_count", "viewCount", "views"]) ??
    extractArrayPayload(payload, ["viewers", "results", "items", "data"]).length;

  const viewers = extractArrayPayload(payload, ["viewers", "results", "items", "data"])
    .map((viewer) => normalizeStatusViewer(viewer))
    .filter((viewer): viewer is ApiStatusViewerRecord => Boolean(viewer));

  return { viewCount, viewers };
}

/** GET /api/statuses/pins/ — list your pinned contacts (max 10). */
export async function fetchStatusPins(
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  const payload = await authenticatedApiRequest<unknown>(STATUS_PINS_PATH, {
    auth: tokens,
    onAuthRefresh,
  });

  return extractArrayPayload(payload, ["pins", "results", "items", "data"])
    .map((pin) => normalizeStatusPin(pin))
    .filter((pin): pin is ApiStatusPinRecord => Boolean(pin));
}

/**
 * POST /api/statuses/pins/ — pin a contact so their status always surfaces
 * first. Mirrors the server's max-10 rule client-side for instant feedback;
 * the server remains the source of truth and will reject past the limit.
 */
export async function pinStatusContact(
  userId: string,
  currentPinCount: number,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  if (currentPinCount >= STATUS_MAX_PINNED_CONTACTS) {
    throw new ApiError(
      `You can only pin up to ${STATUS_MAX_PINNED_CONTACTS} contacts. Unpin someone first.`,
      400,
    );
  }

  const pinnedUserId = /^\d+$/.test(userId.trim()) ? Number(userId.trim()) : userId.trim();

  await authenticatedApiRequest<unknown>(STATUS_PINS_PATH, {
    method: "POST",
    auth: tokens,
    onAuthRefresh,
    body: { pinned_user_id: pinnedUserId },
  });
}

/** DELETE /api/statuses/pins/<user_id>/ — unpin a contact. */
export async function unpinStatusContact(
  userId: string,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
) {
  await authenticatedApiRequest<unknown>(statusPinPath(userId), {
    method: "DELETE",
    auth: tokens,
    onAuthRefresh,
  });
}

/**
 * Client-side guard matching the 24-hour automatic expiry rule
 * (`Status.save() + expires_at`). Returns false if `isExpired` is set or
 * `expiresAt` is in the past.
 */
export function isStatusActive(status: ApiStatusRecord, nowMs = Date.now()): boolean {
  if (status.isExpired) return false;
  if (!status.expiresAt) return true;
  const expiresMs = new Date(status.expiresAt).getTime();
  return Number.isNaN(expiresMs) || expiresMs > nowMs;
}

/**
 * Merges `GET /api/statuses/me/` with `GET /api/statuses/` and removes any
 * expired items. Prefers records from `ownStatuses` when IDs overlap so the
 * owner's live view counts are always preserved.
 */
export function mergeStatusesWithOwn(
  feed: ApiStatusRecord[],
  ownStatuses: ApiStatusRecord[],
): ApiStatusRecord[] {
  const byId = new Map<string, ApiStatusRecord>();

  for (const status of feed) {
    if (isStatusActive(status)) {
      byId.set(status.id, status);
    }
  }

  for (const ownStatus of ownStatuses) {
    if (isStatusActive(ownStatus)) {
      const existing = byId.get(ownStatus.id);
      byId.set(ownStatus.id, existing ? { ...existing, ...ownStatus } : ownStatus);
    }
  }

  return Array.from(byId.values());
}

/**
 * Sorts a feed so pinned authors' statuses lead, preserving relative order
 * within each group. Use this client-side as a safety net even though the
 * backend already orders pinned-first — defends against feed responses that
 * get merged/paginated out of order on the client.
 */
export function sortStatusFeedPinnedFirst(statuses: ApiStatusRecord[]): ApiStatusRecord[] {
  const pinned = statuses.filter((status) => status.isPinnedAuthor);
  const everyoneElse = statuses.filter((status) => !status.isPinnedAuthor);
  return [...pinned, ...everyoneElse];
}

/** Groups a flat status feed into one entry per author, newest status first. */
export function groupStatusesByAuthor(statuses: ApiStatusRecord[]) {
  const byAuthor = new Map<string, ApiStatusRecord[]>();

  for (const status of statuses) {
    const key = status.authorId ?? status.id;
    const existing = byAuthor.get(key) ?? [];
    existing.push(status);
    byAuthor.set(key, existing);
  }

  for (const statusesForAuthor of byAuthor.values()) {
    statusesForAuthor.sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return aTime - bTime;
    });
  }

  return byAuthor;
}

// ---------------------------------------------------------------------------
// Comments & Replies
// ---------------------------------------------------------------------------

export type ApiStatusCommentRecord = {
  id: number;
  userId: string;
  statusId: string;
  text: string;
  createdAt: string | null;
  displayName: string;
  email: string | null;
  isGuest: boolean;
  replyCount: number | null;
};

export type ApiStatusReplyRecord = {
  id: number;
  userId: string;
  commentId: number;
  text: string;
  createdAt: string | null;
  displayName: string;
  email: string | null;
  isGuest: boolean;
};

function normalizeComment(raw: unknown, fallbackStatusId?: string): ApiStatusCommentRecord | null {
  if (!isRecord(raw)) return null;

  const rawId = raw.id;
  const id = typeof rawId === "number" ? rawId : typeof rawId === "string" ? Number(rawId) : NaN;
  if (!Number.isFinite(id)) return null;

  const userId = readString(raw, ["user", "user_id", "userId"]) ?? "";
  const statusId = readString(raw, ["status", "status_id", "statusId"]) ?? fallbackStatusId ?? "";
  if (!statusId) return null;

  const text = readString(raw, ["text", "content", "body"]);
  if (!text) return null;

  const email = readString(raw, ["email"]);
  const displayName =
    readString(raw, ["display_name", "displayName", "username", "author_name", "authorName"]) ??
    email ??
    (userId ? `User ${userId}` : "Guest");

  const explicitReplyCount = readNumber(raw, [
    "reply_count",
    "replies_count",
    "replyCount",
    "repliesCount",
    "num_replies",
    "numReplies",
  ]);
  const replyCount =
    explicitReplyCount !== null
      ? explicitReplyCount
      : Array.isArray(raw.replies)
        ? raw.replies.length
        : null;

  return {
    id,
    userId,
    statusId,
    text,
    createdAt: readString(raw, ["created_at", "createdAt"]),
    displayName,
    email,
    isGuest: readBoolean(raw, ["is_guest", "isGuest"]) ?? false,
    replyCount,
  };
}

function normalizeReply(raw: unknown, fallbackCommentId?: number): ApiStatusReplyRecord | null {
  if (!isRecord(raw)) return null;

  const rawId = raw.id;
  const id = typeof rawId === "number" ? rawId : typeof rawId === "string" ? Number(rawId) : NaN;
  if (!Number.isFinite(id)) return null;

  const userId = readString(raw, ["user", "user_id", "userId"]) ?? "";

  const rawCommentId = raw.comment ?? raw.comment_id ?? raw.commentId;
  const parsedCommentId =
    typeof rawCommentId === "number"
      ? rawCommentId
      : typeof rawCommentId === "string"
        ? Number(rawCommentId)
        : NaN;
  const commentId = Number.isFinite(parsedCommentId) ? parsedCommentId : (fallbackCommentId ?? NaN);
  if (!Number.isFinite(commentId)) return null;

  const text = readString(raw, ["text", "content", "body"]);
  if (!text) return null;

  const email = readString(raw, ["email"]);
  const displayName =
    readString(raw, ["display_name", "displayName", "username", "author_name", "authorName"]) ??
    email ??
    (userId ? `User ${userId}` : "Guest");

  return {
    id,
    userId,
    commentId,
    text,
    createdAt: readString(raw, ["created_at", "createdAt"]),
    displayName,
    email,
    isGuest: readBoolean(raw, ["is_guest", "isGuest"]) ?? false,
  };
}

/** GET /api/statuses/<status_id>/comments/ — public, sorted oldest-first by the server. */
export async function fetchStatusComments(
  statusId: string,
  tokens?: Partial<AuthTokens> | null,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<ApiStatusCommentRecord[]> {
  const payload = await authenticatedApiRequest<unknown>(statusCommentsPath(statusId), {
    auth: tokens,
    onAuthRefresh,
  });

  return extractArrayPayload(payload, ["comments", "results", "items", "data"])
    .map((item) => normalizeComment(item, statusId))
    .filter((item): item is ApiStatusCommentRecord => Boolean(item));
}

/**
 * POST /api/statuses/<status_id>/comments/ — public (guest via email or logged-in via token).
 */
export async function postStatusComment(
  statusId: string,
  input: { text: string; email?: string } | string,
  tokens?: Partial<AuthTokens> | null,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<ApiStatusCommentRecord | null> {
  const rawText = typeof input === "string" ? input : input.text;
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new ApiError("Comment text cannot be empty.", 400);
  }

  const email = typeof input === "string" ? undefined : input.email?.trim();
  const isLoggedIn = Boolean(tokens?.accessToken);

  if (!isLoggedIn && !email) {
    throw new ApiError("Email is required to comment without an account.", 400);
  }

  const body = isLoggedIn ? { text: trimmed } : { email, text: trimmed };
  const payload = await authenticatedApiRequest<unknown>(statusCommentsPath(statusId), {
    method: "POST",
    auth: isLoggedIn ? tokens : null,
    onAuthRefresh: isLoggedIn ? onAuthRefresh : undefined,
    body,
  });

  const commentObj = getNestedRecord(payload, ["comment", "data", "result"]) ?? payload;
  return normalizeComment(commentObj, statusId);
}

/** DELETE /api/statuses/<status_id>/comments/ — delete a comment you authored. */
export async function deleteStatusComment(
  statusId: string,
  commentId: number,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<void> {
  await authenticatedApiRequest<unknown>(statusCommentsPath(statusId), {
    method: "DELETE",
    auth: tokens,
    onAuthRefresh,
    body: { comment_id: commentId },
  });
}

/** GET /api/statuses/comments/<comment_id>/replies/ — public nested replies for a comment. */
export async function fetchCommentReplies(
  commentId: number,
  tokens?: Partial<AuthTokens> | null,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<ApiStatusReplyRecord[]> {
  const payload = await authenticatedApiRequest<unknown>(commentRepliesPath(commentId), {
    auth: tokens,
    onAuthRefresh,
  });

  return extractArrayPayload(payload, ["replies", "results", "items", "data"])
    .map((item) => normalizeReply(item, commentId))
    .filter((item): item is ApiStatusReplyRecord => Boolean(item));
}

/**
 * POST /api/statuses/comments/<comment_id>/replies/ — public (email, signed token, or login).
 * When `token` is provided from a notification email link, sends strictly `{ token, text }`.
 */
export async function postCommentReply(
  commentId: number,
  input: { text: string; email?: string; token?: string } | string,
  tokens?: Partial<AuthTokens> | null,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<ApiStatusReplyRecord | null> {
  const rawText = typeof input === "string" ? input : input.text;
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new ApiError("Reply text cannot be empty.", 400);
  }

  const replyToken = typeof input === "string" ? undefined : input.token?.trim();
  const email = typeof input === "string" ? undefined : input.email?.trim();
  const isLoggedIn = Boolean(tokens?.accessToken);

  let body: Record<string, unknown>;
  let authToSend: Partial<AuthTokens> | null | undefined = null;

  if (replyToken) {
    body = { token: replyToken, text: trimmed };
  } else if (isLoggedIn) {
    body = { text: trimmed };
    authToSend = tokens;
  } else if (email) {
    body = { email, text: trimmed };
  } else {
    throw new ApiError("Email is required to reply without an account.", 400);
  }

  const payload = await authenticatedApiRequest<unknown>(commentRepliesPath(commentId), {
    method: "POST",
    auth: authToSend,
    onAuthRefresh: authToSend ? onAuthRefresh : undefined,
    body,
  });

  const replyObj = getNestedRecord(payload, ["reply", "data", "result"]) ?? payload;
  return normalizeReply(replyObj, commentId);
}

/** DELETE /api/statuses/comments/<comment_id>/replies/ — delete a reply you authored. */
export async function deleteCommentReply(
  commentId: number,
  replyId: number,
  tokens: Partial<AuthTokens>,
  onAuthRefresh?: (tokens: AuthTokens) => void,
): Promise<void> {
  await authenticatedApiRequest<unknown>(commentRepliesPath(commentId), {
    method: "DELETE",
    auth: tokens,
    onAuthRefresh,
    body: { reply_id: replyId },
  });
}

export { readStringArray };

