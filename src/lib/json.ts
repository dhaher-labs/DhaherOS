// ── BLACKHORNET NEXUS — client-safe JSON helpers ─────────────────────────
// Shared by server routes and client libs without dragging the server SDK
// into the browser bundle.

// Tolerant JSON extraction — models wrap JSON in prose/fences.
export function extractJson<T>(text: string): T | null {
  if (!text) return null
  const candidates: string[] = []
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fence) candidates.push(fence[1].trim())
  const obj = text.match(/\{[\s\S]*\}/)
  if (obj) candidates.push(obj[0])
  const arr = text.match(/\[[\s\S]*\]/)
  if (arr) candidates.push(arr[0])
  candidates.push(text.trim())
  for (const c of candidates) {
    try {
      return JSON.parse(c) as T
    } catch {
      continue
    }
  }
  return null
}
