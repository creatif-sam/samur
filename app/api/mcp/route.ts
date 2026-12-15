import { createMcpHandler, requireBearerAuth } from '@modelcontextprotocol/server'
import type { CalendarUser } from '@/lib/mcp/calendar'
import { MCP_PATH, METADATA_PATH, buildServer, publicOrigin, verifyAccessToken } from '@/lib/mcp/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const mcp = createMcpHandler(({ authInfo }) => buildServer(authInfo!.extra!.user as CalendarUser), {
  maxRequestBodySize: 64 * 1024,
})

// Without a valid sign-in the answer is a 401 that tells the AI app where to sign in
async function handle(request: Request) {
  const gate = requireBearerAuth({
    verifier: { verifyAccessToken },
    resourceMetadataUrl: `${publicOrigin(request)}${METADATA_PATH}${MCP_PATH}`,
  })
  const auth = await gate(request)
  return auth instanceof Response ? auth : mcp.fetch(request, { authInfo: auth })
}

export { handle as GET, handle as POST, handle as DELETE }
