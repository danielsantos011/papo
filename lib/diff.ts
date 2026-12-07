// Compara o que você escreveu/falou com a frase certa, palavra por palavra
// (ou letra por letra em chinês e japonês, que não usam espaços).

export interface DiffToken {
  text: string;
  kind: "ok" | "missing" | "extra";
}

function units(s: string, byChar: boolean): string[] {
  const clean = s.replace(/[^\p{L}\p{N}\s'’-]/gu, " ");
  return byChar
    ? Array.from(clean.replace(/\s+/g, ""))
    : clean.split(/\s+/).filter(Boolean);
}

const norm = (s: string) => s.toLocaleLowerCase().replace(/’/g, "'");

/** Diferença baseada na maior subsequência comum (LCS). */
export function diffWords(expected: string, typed: string, byChar = false): { tokens: DiffToken[]; score: number } {
  const a = units(expected, byChar);
  const b = units(typed, byChar);
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = norm(a[i]) === norm(b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (norm(a[i]) === norm(b[j])) {
      tokens.push({ text: a[i], kind: "ok" });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ text: a[i++], kind: "missing" });
    } else {
      tokens.push({ text: b[j++], kind: "extra" });
    }
  }
  while (i < n) tokens.push({ text: a[i++], kind: "missing" });
  while (j < m) tokens.push({ text: b[j++], kind: "extra" });
  const score = n ? Math.round((dp[0][0] / Math.max(n, m)) * 100) : 0;
  return { tokens, score };
}

/** Corrige uma resposta. Em lacunas (___), aceita também só a palavra que falta. */
export function checkAnswer(item: { prompt: string; answer: string }, typed: string, byChar: boolean) {
  let best = diffWords(item.answer, typed, byChar);
  if (item.prompt.includes("___") && typed.trim()) {
    const filled = item.prompt.replace(/_{2,}/, typed.trim()).replace(/\s*\([^)]*\)/g, "");
    const viaBlank = diffWords(item.answer, filled, byChar);
    if (viaBlank.score > best.score) best = viaBlank;
  }
  return { ...best, correct: best.score >= 90 };
}
