export const origin = 'https://openprofile.id';
const stable = /^(per|org)_[a-z0-9_]{1,36}$/;
const handle = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

export function reference(raw) {
  let ref = String(raw ?? '').trim().toLowerCase();
  if (ref.startsWith(origin + '/')) ref = ref.slice(origin.length + 1);
  else if (ref.startsWith('openprofile.id/')) ref = ref.slice(15);
  else ref = ref.replace(/^@/, '');
  const byId = ref.startsWith('id/');
  ref = ref.replace(/^id\//, '').replace(/(?:\.json)?\/?$/, '');
  if (!stable.test(ref) && (byId || !handle.test(ref))) throw new Error('invalid');
  return ref;
}
function clean(s, length = 256) {
  return typeof s === 'string' && s.length <= length ? s.replace(/[\x00-\x1f\x7f]/g, ' ').trim() : '';
}
function list(values, key, valid) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(v => clean(v?.[key], 320)).filter(valid))].slice(0, 20);
}
export function normalize(data, ref) {
  const org = data?.profileType === 'organization';
  if (!data || (!org && data.profileType !== 'person') || typeof data.id !== 'string'
      || !stable.test(data.id) || !data.id.startsWith(org ? 'org_' : 'per_')
      || typeof data.handle !== 'string' || !handle.test(data.handle) || !clean(data.displayName)
      || (stable.test(ref) ? ref !== data.id : ref !== data.handle)) throw new Error('mismatch');
  const emails = data.emails ?? [{address: data.email}];
  return {id: data.id, handle: data.handle, fn: clean(data.displayName),
    given: org ? '' : clean(data.firstName), family: org ? '' : clean(data.lastName),
    org: clean(org ? data.name || data.displayName : data.organization),
    title: org ? '' : clean(data.jobTitle),
    email: list(emails, 'address', v => /^[^\s@,;]+@[^\s@,;]+$/.test(v)),
    tel: list(data.phones, 'number', v => /^\+?[\d(][\d\p{Z}()./#*x-]{1,64}$/u.test(v)),
    url: [origin + '/id/' + data.id]};
}
export async function fetchProfile(raw, tag = '', request = fetch) {
  const ref = reference(raw);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const headers = {Accept: 'application/json'};
    if (tag && stable.test(ref)) headers['If-None-Match'] = tag;
    const url = origin + (stable.test(ref) ? '/id/' : '/') + ref + '.json';
    const response = await request(url, {headers, signal:controller.signal, redirect:'error',
      credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer'});
    if (response.status === 304 && headers['If-None-Match']) return null;
    if ([403,404,410].includes(response.status)) throw new Error('unavailable');
    if (!response.ok) throw new Error('offline');
    const reader = response.body.getReader(), chunks = [];
    let size = 0;
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 7340032) { await reader.cancel(); throw new Error('invalidResponse'); }
      chunks.push(value);
    }
    const text = await new Blob(chunks).text();
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('invalidResponse'); }
    const etag = response.headers.get('etag') || '';
    return {profile: normalize(data, ref), etag: stable.test(ref) && /^(?:W\/)?"[a-zA-Z0-9_.:-]{1,150}"$/.test(etag) ? etag : ''};
  } finally { clearTimeout(timer); }
}
export async function digest(profile) {
  const bytes = new TextEncoder().encode(JSON.stringify(profile));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    n => n.toString(16).padStart(2, '0')).join('');
}
