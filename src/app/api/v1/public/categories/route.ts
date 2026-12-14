import { NextResponse } from "next/server";
import { categories } from "@/lib/site";

export async function GET() {
  return NextResponse.json(
    { categories },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=1800" } },
  );
}
