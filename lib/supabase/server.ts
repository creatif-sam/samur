import { createServerClient } from "@supabase/ssr";
import { AuthSessionMissingError, type SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { isConnectedApp } from "./connectedApp";

const SIXTY_DAYS_SECONDS = 60 * 24 * 60 * 60

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 *
 * Requests from the mobile app (mastery_mobile) have no cookies; they send the
 * user's access token as `Authorization: Bearer <token>` instead. The client
 * then queries as that user (RLS applies) and `auth.getUser()` checks the token
 * with Supabase Auth, so API routes work the same for both apps.
 *
 * Connected AI apps (Claude, ChatGPT) are never signed in here: they only get /api/mcp.
 */
export async function createClient() {
  const token = await bearerToken()
  if (token) return createBearerClient(token)

  const cookieStore = await cookies();

  return withoutConnectedApps(createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookieOptions: {
        maxAge: SIXTY_DAYS_SECONDS,
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have proxy refreshing
            // user sessions.
          }
        },
      },
    },
  ));
}

// Some routes go on to use the service role, which the database rules don't hold back
function withoutConnectedApps(client: SupabaseClient, token?: string) {
  const getUser = client.auth.getUser.bind(client.auth)
  client.auth.getUser = async (jwt?: string) => {
    const used = jwt ?? token ?? (await client.auth.getSession()).data.session?.access_token
    if (used && isConnectedApp(used)) return { data: { user: null }, error: new AuthSessionMissingError() }
    // Without a stored session, getUser() needs the token itself
    return getUser(jwt ?? token)
  }
  return client
}

async function bearerToken(): Promise<string | null> {
  try {
    const value = (await headers()).get("authorization")
    const token = value?.match(/^Bearer\s+(\S+)$/i)?.[1]
    // Only a JWT is a user session; cron jobs send `Bearer $CRON_SECRET`, which must
    // keep using the plain (anonymous) client as before
    if (!token || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null
    if (process.env.CRON_SECRET && token === process.env.CRON_SECRET) return null
    return token
  } catch {
    // headers() is unavailable outside a request (build time)
    return null
  }
}

function createBearerClient(token: string) {
  return withoutConnectedApps(createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      cookies: {
        getAll() {
          return [];
        },
        setAll() {},
      },
    },
  ), token)
}
