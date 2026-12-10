export function GET() {
  return Response.json(
    { status: "ok", service: "asakai-media" },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
