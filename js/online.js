// Crown Dash — online: player name (shared with Powder Rush, Crown Racers and Crown Chess) and community levels.
export const LB = { url: 'https://qcwrkqcoehmpftdwwkwj.supabase.co', key: 'sb_publishable_S1aFNRGCgsl8yxPbBEGd6g_g6iJyaj9' };

// Powder Rush keeps your player in 'pr2_me' on this same website, so all games share one name
const shared = {
  get(k, d) { try { const v = localStorage.getItem('pr2_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pr2_' + k, JSON.stringify(v)); } catch (e) {} },
};

export const net = { me: null, listeners: new Set(), onChange(f) { this.listeners.add(f); }, emit() { for (const f of this.listeners) f(this.me); } };
{ const m = shared.get('me', null); net.me = m && m.id && m.token ? m : null; }

function headers() {
  const h = { 'Content-Type': 'application/json', apikey: LB.key };
  if (LB.key.startsWith('eyJ')) h.Authorization = 'Bearer ' + LB.key;
  return h;
}
async function call(url, opts, ms = 12000) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...opts, signal: ctl.signal });
    if (!r.ok && r.status >= 500) throw new Error('http ' + r.status);
    return await r.json();
  } finally { clearTimeout(to); }
}
export const rpc = (fn, args) => call(LB.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: headers(), body: JSON.stringify(args || {}) });

let joining = null;
function ensureJoined() {
  if (net.me) return Promise.resolve(net.me);
  if (joining) return joining;
  joining = rpc('pr_join').then(r => {
    if (r && r.id && r.token) { net.me = { id: r.id, token: r.token, name: r.name }; shared.set('me', net.me); net.emit(); }
    return net.me;
  }).catch(() => null).finally(() => { joining = null; });
  return joining;
}

export async function syncMe() {
  if (!net.me) return null;
  try {
    const r = await rpc('pr_me', { p_id: net.me.id, p_token: net.me.token });
    if (r && r.ok) { net.me.name = r.name; net.me.verified = !!r.verified; shared.set('me', net.me); net.emit(); }
    else if (r && r.error === 'auth') { net.me = null; shared.set('me', null); net.emit(); }
  } catch (e) {}
  return net.me;
}

export const isDefaultName = n => /^player\s*\d+$/i.test(n || '');
export const hasName = () => !!(net.me && net.me.name && !isDefaultName(net.me.name));

/* ---------- name rules (the database checks these again) ---------- */
const BAD_SUB = ['fuck', 'fuk', 'fck', 'fvck', 'phuck', 'shit', 'bitch', 'biatch', 'cunt', 'dick', 'cocksuck', 'pussy', 'penis', 'vagina', 'porn', 'sex', 'nigg', 'nigr', 'faggot', 'fagot', 'retard', 'raper', 'rapist', 'whore', 'slut', 'bastard', 'asshole',
  'dumbass', 'jackass', 'fatass', 'smartass', 'motherf', 'wank', 'twat', 'hitler', 'nazi', 'boob', 'nude', 'naked', 'horny', 'dildo', 'blowjob', 'jerkoff', 'jizz', 'testicle', 'butthole', 'milf', 'hentai', 'xxx', 'kkk',
  'blyat', 'blyad', 'bljad', 'pizd', 'ebat', 'ebal', 'yebat', 'eblan', 'mudak', 'pidor', 'pidar', 'pidr', 'gandon', 'zalupa', 'shluh', 'dolboeb', 'jalab', 'qotaq'];
const BAD_WHOLE = ['ass', 'arse', 'cum', 'tit', 'tits', 'hoe', 'hoes', 'sexy', 'damn', 'crap', 'cock', 'cocks', 'anal', 'anus', 'rape', 'fag', 'fags', 'piss', 'suka', 'hui', 'huy', 'kos', 'kir', 'sik', 'poo', 'butt'];
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i', '|': 'i', '8': 'b' };
const normName = t => t.toLowerCase().replace(/[013457@$!|8]/g, c => LEET[c]).replace(/[^a-z]/g, '');
const squash = s => s.replace(/(.)\1+/g, '$1');
export const cleanName = n => String(n || '').replace(/\s+/g, ' ').trim();
const nameKey = t => t.toLowerCase().replace(/[01!|3@4$578]/g, c => LEET[c] || c).replace(/[^a-z0-9]/g, '');
export function nameError(n) {
  const t = cleanName(n), lo = t.toLowerCase();
  if (t.length < 3) return 'short';
  if (t.length > 16) return 'long';
  if (!/^[A-Za-z0-9 _.-]+$/.test(t) || !/[A-Za-z]/.test(t)) return 'chars';
  const key = nameKey(t);
  if (key.startsWith('player') || ['admin', 'owner', 'moderator', 'mod', 'system', 'powderrush', 'hexracers', 'crownracers', 'crownchess', 'crowndash'].includes(key)) return 'reserved';
  const flat = normName(t), sq = squash(flat);
  if (BAD_SUB.some(w => flat.includes(w) || sq.includes(w))) return 'rude';
  if (BAD_WHOLE.includes(flat) || BAD_WHOLE.includes(sq)) return 'rude';
  for (const w of lo.split(/[ _.-]+/)) { const nw = normName(w); if (BAD_WHOLE.includes(nw) || BAD_WHOLE.includes(squash(nw))) return 'rude'; }
  return null;
}
export const NAME_MSG = {
  short: 'Names need at least 3 characters.', long: 'Names can be up to 16 characters.',
  chars: 'Use letters and numbers. Spaces, - _ and . are OK too.', reserved: 'That name is saved for something else. Pick another!',
  rude: "Let's keep it friendly. Pick another name!", taken: 'Someone already has that name. Pick a different one!',
  auth: 'Something went wrong. Try again in a moment.', net: "Can't reach the internet right now. Try again later.",
};

export async function setName(v) {
  const err = nameError(v); if (err) return { ok: false, error: err };
  const p = await ensureJoined(); if (!p) return { ok: false, error: 'net' };
  try {
    const r = await rpc('pr_rename', { p_id: p.id, p_token: p.token, p_name: cleanName(v) });
    if (!r || !r.ok) {
      if (r && r.error === 'auth') { net.me = null; shared.set('me', null); }
      return { ok: false, error: (r && r.error) || 'auth' };
    }
    net.me.name = r.name; shared.set('me', net.me); net.emit();
    return { ok: true, name: r.name };
  } catch (e) { return { ok: false, error: 'net' }; }
}

/* ---------- levels ---------- */
const auth = () => net.me ? { p_id: net.me.id, p_token: net.me.token } : { p_id: 0, p_token: '00000000-0000-0000-0000-000000000000' };
export const search = (opts = {}) => rpc('gd_search', { p_query: opts.q || '', p_sort: opts.sort || 'featured', p_diff: opts.diff ?? null, p_page: opts.page || 0, p_id: net.me ? net.me.id : null });
export const getLevel = id => rpc('gd_get', { p_level: id, p_id: net.me ? net.me.id : null });
export const myUploads = () => rpc('gd_mine', auth());
export const upload = l => rpc('gd_upload', { ...auth(), p_level: l.onlineId || null, p_name: l.name, p_desc: l.desc || '', p_data: JSON.stringify(l.data), p_song: l.song | 0, p_diff: l.diff | 0, p_len: l.len | 0, p_objects: l.objects | 0, p_coins: l.coins | 0, p_public: !!l.public });
export const setPublic = (id, pub) => rpc('gd_set_public', { ...auth(), p_level: id, p_public: !!pub });
export const removeLevel = id => rpc('gd_delete', { ...auth(), p_level: id });
export const like = id => rpc('gd_like', { ...auth(), p_level: id });
export const played = (id, percent, completed) => net.me ? rpc('gd_play', { ...auth(), p_level: id, p_percent: Math.max(0, Math.min(100, Math.round(percent))), p_completed: !!completed }).catch(() => null) : Promise.resolve(null);
