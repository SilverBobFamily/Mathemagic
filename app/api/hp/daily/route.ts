// Hit Points daily leaderboard. One entry per player per day; the player id is a random
// client-generated string, stored only as a hash. Service-role only tables.
import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase-service';
import { hashPid, validDailyEntry, validDay , hpConfigError } from '@/lib/hitPoints';

export async function GET(request: NextRequest) {
  const day = request.nextUrl.searchParams.get('day');
  if (!validDay(day)) return NextResponse.json({ error: 'Invalid day' }, { status: 400 });
  const cfg = hpConfigError();
  if (cfg) return NextResponse.json({ error: 'Server not configured', code: cfg }, { status: 503 });
  const db = createSupabaseServiceClient();
  const { data, error } = await db.from('hp_daily')
    .select('name, wins, losses, champ, team')
    .eq('day', day)
    .order('champ', { ascending: false })
    .order('wins', { ascending: false })
    .order('losses', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(25);
  if (error) {
    console.error('[hp/daily] load failed:', error.message);
    return NextResponse.json({ error: 'Internal server error', code: error.code || null }, { status: 500 });
  }
  return NextResponse.json({ rows: data || [] });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  if (!validDailyEntry(body)) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  const cfg = hpConfigError();
  if (cfg) return NextResponse.json({ error: 'Server not configured', code: cfg }, { status: 503 });
  const db = createSupabaseServiceClient();
  const { error } = await db.from('hp_daily').upsert({
    day: body.day, pid_hash: hashPid(body.pid), name: body.name.trim(),
    wins: body.wins, losses: body.losses, champ: body.champ, team: body.team,
  }, { onConflict: 'day,pid_hash', ignoreDuplicates: true });
  if (error) {
    console.error('[hp/daily] post failed:', error.message);
    return NextResponse.json({ error: 'Internal server error', code: error.code || null }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
