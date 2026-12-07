"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api";
import { isUnauthorized } from "@/lib/vocab";

/** Executa um pedido à IA cuidando de "carregando", erro e senha inválida. */
export function usePracticeRunner(onUnauthorized: () => void) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setLoading(true);
    setError("");
    try {
      return await fn();
    } catch (err) {
      if (isUnauthorized(err)) onUnauthorized();
      else setError(errorMessage(err));
      return null;
    } finally {
      setLoading(false);
    }
  }

  return { loading, error, setError, run };
}
