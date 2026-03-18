export function extractVideoId(url: string): { platform: "youtube" | "other"; videoId: string } {
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) return { platform: "youtube", videoId: ytMatch[1] };

  return { platform: "other", videoId: "" };
}

export function getEmbedUrl(url: string): string {
  const { videoId } = extractVideoId(url);
  return `https://www.youtube.com/embed/${videoId}?autoplay=0&rel=0&modestbranding=1&enablejsapi=1&origin=${typeof window !== "undefined" ? window.location.origin : ""}`;
}

export function getThumbnailUrl(url: string): string {
  const { platform, videoId } = extractVideoId(url);

  if (platform === "youtube") {
    return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  }

  return "";
}

export function timeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString();
}
