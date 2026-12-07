import { createHash, timingSafeEqual } from "node:crypto";

export type PasswordCheck = "ok" | "wrong" | "not-configured";

/** Compara a senha enviada com APP_PASSWORD sem vazar informação pelo tempo de resposta. */
export function checkPassword(sent: unknown): PasswordCheck {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return "not-configured";
  if (typeof sent !== "string" || !sent) return "wrong";
  const a = createHash("sha256").update(sent).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b) ? "ok" : "wrong";
}

export function passwordErrorResponse(result: Exclude<PasswordCheck, "ok">): Response {
  if (result === "not-configured") {
    return Response.json(
      { error: "O servidor está sem senha configurada (APP_PASSWORD)." },
      { status: 500 },
    );
  }
  return Response.json({ error: "Senha incorreta." }, { status: 401 });
}
