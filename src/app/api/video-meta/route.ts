import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json();
    if (!url) {
      return NextResponse.json({ error: "URL required" }, { status: 400 });
    }

    // Try noembed (works for YouTube, TikTok, etc. — no API key needed)
    const oembed = await fetch(
      `https://noembed.com/embed?url=${encodeURIComponent(url)}`
    );
    const data = await oembed.json();

    if (data.error) {
      return NextResponse.json({ error: "Could not fetch metadata" }, { status: 404 });
    }

    return NextResponse.json({
      title: data.title || "",
      author: data.author_name || "",
      authorUrl: data.author_url || "",
      thumbnailUrl: data.thumbnail_url || "",
      providerName: data.provider_name || "",
    });
  } catch (error) {
    console.error("Video meta error:", error);
    return NextResponse.json({ error: "Failed to fetch metadata" }, { status: 500 });
  }
}
