import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const max = url.searchParams.get("max") ?? "25";

  const upstream = await fetch(
    `https://web.autodoc.ru/api/catalog-service/cars/brands?MaxResultCount=${encodeURIComponent(max)}`,
    {
      // Don't cache in Next.js data cache; we want fresh-ish data.
      cache: "no-store",
      headers: {
        accept: "application/json",
      },
    }
  );

  const text = await upstream.text();

  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "application/json; charset=utf-8",
      // Optional: small CDN/browser caching on YOUR domain.
      "cache-control": "public, max-age=60",
    },
  });
}

