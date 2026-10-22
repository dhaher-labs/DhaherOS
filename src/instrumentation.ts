/**
 * Next.js instrumentation — runs once when the server process boots.
 * Boots the self-hosted Yao Agents hub (port 5099) as a detached child of
 * this server process so it persists for the whole session.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  try {
    const { ensureYaoHub } = await import('@/lib/yao-hub-manager')
    // Boot in the background; do not block server startup.
    setTimeout(() => {
      ensureYaoHub().catch(() => {})
    }, 1500)
  } catch {
    /* hub optional — never break the app */
  }
}
