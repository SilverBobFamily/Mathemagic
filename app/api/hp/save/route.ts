// Hit Points cloud save. No login: the client holds a secret 12-character sync code.
// Only a SHA-256 hash of the code is stored. Tables are service-role only (RLS, no policies).
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase-service';
import { HP_SAVE_MAX_BYTES, hashSaveCode, validSaveCode , hpConfigError } from '@/lib/hitPoints';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  if (!validSaveCode(code)) return NextResponse.json({ error: 'Invalid code' }, { status: 400 });
  const cfg = hpConfigError();
  if (cfg) return NextResponse.json({ error: 'Server not configured', code: cfg }, { status: 503 });
  const db = createSupabaseServiceClient();
  const { data, error } = await db.from('hp_saves').select('data, updated_at').eq('code_hash', hashSaveCode(code)).maybeSingle();
  if (error) {
    console.error('[hp/save] load failed:', error.message);
    return NextResponse.json({ error: 'Internal server error', code: error.code || null }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ data: data.data, updated_at: data.updated_at });
}

export async function PUT(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > HP_SAVE_MAX_BYTES) return NextResponse.json({ error: 'Save too large' }, { status: 413 });
  let body: { code?: unknown; data?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  if (!validSaveCode(body.code) || !body.data || typeof body.data !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const cfg = hpConfigError();
  if (cfg) return NextResponse.json({ error: 'Server not configured', code: cfg }, { status: 503 });
  const db = createSupabaseServiceClient();
  const { error } = await db.from('hp_saves').upsert({ code_hash: hashSaveCode(body.code), data: body.data, updated_at: new Date().toISOString() });
  if (error) {
    console.error('[hp/save] save failed:', error.message);
    return NextResponse.json({ error: 'Internal server error', code: error.code || null }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
