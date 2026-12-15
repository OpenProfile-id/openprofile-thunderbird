import {apply, changes} from './cards.js';
import {digest, fetchProfile} from './profiles.js';

export function manager(api, load = fetchProfile) {
  const storage = api.storage.local, contacts = api.addressBooks.contacts;
  const key = id => 'profile:' + id;
  const get = async id => (await storage.get(key(id)))[key(id)];
  const put = async value => storage.set({[key(value.id)]:value});
  const all = async () => Object.entries(await storage.get(null))
    .filter(([name])=>name.startsWith('profile:')).map(([,value])=>value);
  const writable = node => node && !node.readOnly && !node.remote;
  async function local(book, contact, fresh = true) {
    const target = await api.addressBooks.get(book).catch(()=>null);
    if (!writable(target)) throw new Error('book');
    if (!contact) return '';
    // A get() in Thunderbird 140 can still return a previous revision.
    // Read the book snapshot for previews and the final pre-write check.
    const node = fresh ? (await contacts.list(book)).find(item=>item.id===contact)
      : await contacts.get(contact).catch(()=>null);
    if (!writable(node) || node.parentId !== book || !node.vCard) throw new Error('missing');
    return node.vCard;
  }
  async function preview(raw,book,contact) {
    const {profile,etag} = await load(raw);
    const link = await get(profile.id);
    if (link) {
      book = link.book;
      contact = link.contact;
    } else if (contact && (await all()).some(l=>l.contact===contact)) throw new Error('duplicate');
    const card = await local(book,contact);
    const rows = changes(card,profile,link?.managed);
    return {profile,book,contact,card,etag,rows,revision:link?.revision || '', linked:!!link};
  }
  let writing = false;
  async function save(draft,selected) {
    if (writing) throw new Error('changed');
    writing = true;
    try {
      const {profile,book,contact,card,etag,revision} = draft;
      const link = await get(profile.id);
      if ((link?.revision || '') !== revision) throw new Error('changed');
      const existing = await all();
      if (!link && existing.length >= 100) throw new Error('limit');
      if (contact && existing.some(l=>l.contact===contact && l.id!==profile.id)) throw new Error('duplicate');
      const fingerprint = await digest(profile);
      const built = apply(card,profile,link?.managed || {},selected);
      if (await local(book,contact) !== card) throw new Error('changed');
      let id = contact;
      if (!id) id = await contacts.create(book,built.vCard);
      else if (selected.length) await contacts.update(id,built.vCard);
      await put({id:profile.id,book,contact:id, name:profile.fn, handle:profile.handle,
        fingerprint,managed:built.managed,revision:crypto.randomUUID(),etag,
        checked:Date.now(),state:'current'});
      return id;
    } finally { writing = false; }
  }
  async function check(link) {
    const updated = {...link, checked:Date.now()};
    try {
      await local(link.book,link.contact,false);
      const result = await load(link.id,link.state==='current' ? link.etag : '');
      updated.state = !result || await digest(result.profile) === link.fingerprint ? 'current' : 'pending';
      if (result) updated.etag = result.etag;
    } catch (e) {
      updated.state = ['missing','book','unavailable','mismatch'].includes(e.message) ? e.message : 'offline';
      updated.etag = '';
    }
    if (!writing && (await get(link.id))?.revision === link.revision) await put(updated);
  }
  return {all, preview, save, check, unlink:id=>storage.remove(key(id))};
}
