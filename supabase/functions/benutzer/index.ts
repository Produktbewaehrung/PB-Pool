// PB-Pool: Benutzerverwaltung für den Admin (Supabase Edge Function "benutzer").
// Aufruf aus der App: sb.functions.invoke('benutzer', {body:{aktion:..., ...}})
// Nur angemeldete Benutzer mit app_metadata.rolle = 'admin' dürfen sie nutzen.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const secret = (() => {
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; } catch { return undefined; }
})() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin = createClient(Deno.env.get('SUPABASE_URL')!, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const ROLLEN = ['admin', '', 'lesen'];
const user = (u: any) => ({
  id: u.id,
  email: u.email,
  name: u.user_metadata?.name || '',
  rolle: u.app_metadata?.rolle || '',
  gesperrt: !!u.banned_until && new Date(u.banned_until) > new Date(),
  zuletzt: u.last_sign_in_at || null,
  angelegt: u.created_at,
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: me, error: meErr } = await admin.auth.getUser(token);
    if (meErr || !me?.user) return json({ fehler: 'Bitte neu anmelden.' }, 401);
    if (me.user.app_metadata?.rolle !== 'admin') return json({ fehler: 'Nur der Admin darf Benutzer verwalten.' }, 403);

    const b = await req.json().catch(() => ({}));
    const self = b.id && b.id === me.user.id;

    if (b.aktion === 'liste') {
      const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
      if (error) throw error;
      return json({ benutzer: data.users.map(user) });
    }

    if (b.aktion === 'anlegen') {
      const email = String(b.email || '').trim().toLowerCase();
      const pw = String(b.passwort || '');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ fehler: 'Bitte eine gültige E-Mail-Adresse eingeben.' }, 400);
      if (pw.length < 8) return json({ fehler: 'Das Startpasswort braucht mindestens 8 Zeichen.' }, 400);
      if (!ROLLEN.includes(b.rolle ?? '')) return json({ fehler: 'Unbekannte Rolle.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({
        email, password: pw, email_confirm: true,
        user_metadata: { name: String(b.name || '').trim() },
        app_metadata: { rolle: b.rolle || '' },
      });
      if (error) return json({ fehler: /already|exists|registered/i.test(error.message) ? 'Diese E-Mail-Adresse gibt es schon.' : error.message }, 400);
      return json({ benutzer: user(data.user) });
    }

    if (b.aktion === 'aendern') {
      if (!b.id) return json({ fehler: 'Benutzer fehlt.' }, 400);
      const { data: cur, error: gErr } = await admin.auth.admin.getUserById(b.id);
      if (gErr || !cur?.user) return json({ fehler: 'Benutzer nicht gefunden.' }, 404);
      const upd: Record<string, unknown> = {};
      if ('rolle' in b) {
        if (!ROLLEN.includes(b.rolle ?? '')) return json({ fehler: 'Unbekannte Rolle.' }, 400);
        if (self && b.rolle !== 'admin') return json({ fehler: 'Du kannst dir selbst die Admin-Rechte nicht nehmen.' }, 400);
        upd.app_metadata = { ...cur.user.app_metadata, rolle: b.rolle || '' };
      }
      if ('name' in b) upd.user_metadata = { ...cur.user.user_metadata, name: String(b.name || '').trim() };
      if (b.passwort) {
        if (String(b.passwort).length < 8) return json({ fehler: 'Das Passwort braucht mindestens 8 Zeichen.' }, 400);
        upd.password = String(b.passwort);
      }
      if ('gesperrt' in b) {
        if (self) return json({ fehler: 'Du kannst dich nicht selbst sperren.' }, 400);
        upd.ban_duration = b.gesperrt ? '876000h' : 'none';
      }
      const { data, error } = await admin.auth.admin.updateUserById(b.id, upd);
      if (error) return json({ fehler: error.message }, 400);
      return json({ benutzer: user(data.user) });
    }

    return json({ fehler: 'Unbekannte Aktion.' }, 400);
  } catch (e) {
    return json({ fehler: 'Serverfehler: ' + ((e as Error)?.message || e) }, 500);
  }
});
