import { checkPassword, passwordErrorResponse } from "@/lib/server/auth";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const result = checkPassword(body?.password);
  if (result !== "ok") return passwordErrorResponse(result);
  return Response.json({ ok: true });
}
