// Prints SQL that puts the starter levels (data/community.json) into gd_levels with ids 1001+,
// the same ids the game uses when it shows them offline. Run: node tools/seed-sql.mjs > /tmp/seed.sql
import { readFileSync } from 'node:fs';
import { lengthOf, T } from '../js/objects.js';
const list = JSON.parse(readFileSync(new URL('../data/community.json', import.meta.url)));
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const rows = list.map((l, i) => `(${1001 + i}, null, ${q(l.author)}, ${q(l.name)}, ${q(l.desc)}, ${q(JSON.stringify(l.data))}, ${l.song}, ${l.diff}, ${lengthOf(l.seconds)}, ${l.objects}, ${(l.data.o || []).filter(o => o[0] === T.COIN).length}, true, ${l.featured}, ${l.plays}, ${l.likes}, ${l.completions}, now() - interval '${l.ageDays} days' - interval '${(i * 37) % 600} minutes')`);
console.log(`insert into public.gd_levels (id, author_id, author_name, name, description, data, song, difficulty, length, objects, coins, is_public, featured, plays, likes, completions, created_at) values\n${rows.join(',\n')}\non conflict (id) do nothing;\nselect setval(pg_get_serial_sequence('public.gd_levels', 'id'), greatest(1100, (select max(id) from public.gd_levels)));`);
