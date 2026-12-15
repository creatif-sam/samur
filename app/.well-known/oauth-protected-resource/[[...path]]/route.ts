import { MCP_PATH, publicOrigin } from '@/lib/mcp/server'

export const dynamic = 'force-dynamic'

// Tells an AI app that wants the calendar (app/api/mcp) to sign people in with Supabase Auth
export function GET(request: Request) {
  return Response.json(
    {
      resource: `${publicOrigin(request)}${MCP_PATH}`,
      authorization_servers: [`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ['header'],
      resource_name: 'Mastery calendar',
    },
    { headers: { 'Access-Control-Allow-Origin': '*' } },
  )
}
