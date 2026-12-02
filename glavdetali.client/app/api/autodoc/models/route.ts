import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const brandId = url.searchParams.get("brandId");
  const max = url.searchParams.get("max") ?? "25";

  if (!brandId) {
    return NextResponse.json(
      { message: "Missing required query param: brandId" },
      { status: 400 }
    );
  }

  const upstream = await fetch(
    `https://web.autodoc.ru/api/catalog-service/cars/models?BrandId=${encodeURIComponent(
      brandId
    )}&MaxResultCount=${encodeURIComponent(max)}`,
    {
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
      "content-type":
        upstream.headers.get("content-type") ??
        "application/json; charset=utf-8",
      "cache-control": "public, max-age=60",
    },
  });
}

