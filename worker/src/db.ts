// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * db.ts: how the Worker calls a database function, with the secret key.
 *
 * Why: the TV and Private Opinions routes both call functions that only
 * the Worker may run (service_role). One copy of the call, read in one go.
 *
 * Never: send the secret key anywhere but SUPABASE_URL, or pass the
 * database's error text on to a caller.
 */

// What the Worker needs from its settings (wrangler.jsonc and its secrets).
export interface DbEnv {
  SUPABASE_URL?: string
  SUPABASE_SECRET_KEY?: string
}

export async function rpc(
  env: DbEnv,
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_SECRET_KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!res.ok) throw new Error(`rpc ${name} ${res.status}`)
  return res.json()
}
