import { NextResponse } from "next/server";
import { authorizeApiAdmin } from "@/lib/api-auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await authorizeApiAdmin(request);
  if (auth.response) return auth.response;
  return NextResponse.json(
    { user: auth.user },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
