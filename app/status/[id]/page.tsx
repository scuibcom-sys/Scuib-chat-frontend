import type { Metadata } from "next";
import { PublicStatusPageView } from "@/components/dashboard/status/PublicStatusPageView";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export const metadata: Metadata = {
  title: "Status — Scuib Chat",
  description: "View status update and join the conversation on Scuib Chat.",
};

function readSingleParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (Array.isArray(value) && value.length > 0) {
    const trimmed = value[0]?.trim();
    return trimmed || null;
  }
  return null;
}

export default async function PublicStatusPage({ params, searchParams }: Props) {
  const { id } = await params;
  const resolvedSearchParams = await searchParams;

  const commentParam = readSingleParam(resolvedSearchParams.comment);
  const parsedCommentId = commentParam ? Number(commentParam) : NaN;
  const highlightedCommentId = Number.isFinite(parsedCommentId) ? parsedCommentId : null;
  const replyToken = readSingleParam(resolvedSearchParams.token);

  return (
    <PublicStatusPageView
      statusId={id}
      highlightedCommentId={highlightedCommentId}
      replyToken={replyToken}
    />
  );
}
