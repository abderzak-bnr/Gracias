export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res
      .status(500)
      .json({ ok: false, error: 'Missing Supabase env vars' });
  }

  const endpoint = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/store_settings?select=id,is_accepting_orders&limit=1`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return res.status(502).json({
        ok: false,
        status: response.status,
        error: errorText || 'Supabase keep-alive query failed',
      });
    }

    const data = await response.json();
    return res.status(200).json({
      ok: true,
      alive: true,
      timestamp: new Date().toISOString(),
      rows: Array.isArray(data) ? data.length : 0,
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Supabase keep-alive error',
    });
  }
}
