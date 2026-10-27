import { NextRequest, NextResponse } from 'next/server'

/** OpenAI-compatible model listing for the Yao Agents provider bridge. */

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const token = process.env.YAO_BRIDGE_TOKEN ?? ''
  const auth = req.headers.get('authorization') ?? ''
  if (!token || auth !== `Bearer ${token}`) {
    return NextResponse.json(
      { error: { message: 'Invalid or missing bearer token', type: 'invalid_request_error' } },
      { status: 401 }
    )
  }
  return NextResponse.json({
    object: 'list',
    data: [
      { id: 'glm-4.6', object: 'model', created: 1735689600, owned_by: 'z-ai' },
      { id: 'glm-4.5', object: 'model', created: 1735689600, owned_by: 'z-ai' },
    ],
  })
}
