import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.toLowerCase().trim();
  if (!q) {
    return NextResponse.json({ results: [] });
  }

  // Use the client SDK approach — fetch all approved commercials and filter
  // For scale, you'd want Algolia/Typesense, but this works for MVP
  const { db, collection, getDocs, query, where } = await import("@/lib/firebase");

  const snapshot = await getDocs(
    query(collection(db, "commercials"), where("status", "==", "approved"))
  );

  const terms = q.split(/\s+/).filter(Boolean);

  const results = snapshot.docs
    .map((doc) => {
      const data = doc.data();
      const allTags = (data.tags || []).map((t: string) => t.toLowerCase());
      const title = (data.title || "").toLowerCase();
      const brand = (data.brand || "").toLowerCase();

      // Score based on how many search terms match
      let score = 0;
      for (const term of terms) {
        if (allTags.some((tag: string) => tag.includes(term))) score += 2;
        if (title.includes(term)) score += 3;
        if (brand.includes(term)) score += 3;
      }

      return { id: doc.id, ...data, _score: score };
    })
    .filter((r) => r._score > 0)
    .sort((a, b) => b._score - a._score);

  return NextResponse.json({ results });
}
