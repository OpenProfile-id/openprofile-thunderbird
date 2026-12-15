import ICAL from './vendor/ical.js';

const listKeys = ['email','tel','url'];
const singleKeys = ['fn','given','family','org','title'];
const equal = (a,b) => a === b;
function component(source) {
  if (!source) return new ICAL.Component(ICAL.parse('BEGIN:VCARD\r\nVERSION:4.0\r\nEND:VCARD\r\n'));
  const parsed = ICAL.parse(source);
  if (parsed[0] !== 'vcard') throw new Error('unsupported');
  const card = new ICAL.Component(parsed);
  if (!['3.0','4.0'].includes(card.getFirstPropertyValue('version'))) throw new Error('unsupported');
  return card;
}
function split(card,key) {
  const value = card.getFirstPropertyValue(key);
  return Array.isArray(value) ? [...value] : [value || ''];
}
function valueOf(prop) {
  const v = String(prop.getFirstValue() || '');
  return prop.name === 'tel' ? v.replace(/^tel:/i,'') : v;
}
function fields(card) {
  const n = split(card,'n');
  const data = {fn:card.getFirstPropertyValue('fn') || '', given:n[1] || '', family:n[0] || '',
    org:split(card,'org')[0] || '', title:card.getFirstPropertyValue('title') || ''};
  for (const key of listKeys) data[key] = card.getAllProperties(key).map(valueOf);
  return data;
}
export function contactLabel(source) {
  const local = fields(component(source));
  const name = local.fn || [local.given,local.family].filter(Boolean).join(' ') || local.org;
  return [name, local.email[0]].filter(Boolean).join(' · ') || '—';
}
// Every edit is opt-in. Extra values and vCard properties outside this list stay untouched.
export function changes(source, profile, managed = {}) {
  const local = fields(component(source));
  const rows = [];
  for (const key of singleKeys) {
    const current = local[key], next = profile[key];
    if (equal(current,next) || (!next && current !== managed[key])) continue;
    rows.push({key, current, next, selected: !current, required: !source && key === 'fn'});
  }
  for (const key of listKeys) {
    for (const next of profile[key]) {
      if (!local[key].includes(next)) rows.push({key, current:'', next, selected:true});
    }
    for (const current of managed[key] || []) {
      if (local[key].includes(current) && !profile[key].includes(current)) {
        rows.push({key, current, next:'', selected:false});
      }
    }
  }
  return rows;
}
export function apply(source, profile, managed, selection) {
  const card = component(source);
  const rows = changes(source,profile,managed);
  const owned = structuredClone(managed || {});
  for (const [i,row] of rows.entries()) {
    if (!row.required && !selection.includes(i)) continue;
    const {key,current,next} = row;
    if (listKeys.includes(key)) {
      const keys = new Set(owned[key] || []);
      if (next) {
        const prop = new ICAL.Property(key);
        if (key === 'tel') prop.resetType('text');
        prop.setValue(next);
        card.addProperty(prop);
        keys.add(next);
      } else {
        const prop = card.getAllProperties(key).find(p => valueOf(p) === current);
        if (prop) card.removeProperty(prop);
        keys.delete(current);
      }
      owned[key] = [...keys];
    } else {
      const name = ['given','family'].includes(key) ? 'n' : key;
      if (name === 'n' || key === 'org') {
        const parts = split(card,name);
        while (parts.length < (name === 'n' ? 5 : 1)) parts.push('');
        parts[key === 'given' ? 1 : 0] = next;
        card.updatePropertyWithValue(name,parts);
      } else if (next) card.updatePropertyWithValue(name,next);
      else card.removeProperty(name);
      if (next) owned[key] = next;
      else delete owned[key];
    }
  }
  if (!card.getFirstPropertyValue('fn') && !source) throw new Error('invalid');
  return {vCard:card.toString() + '\r\n', managed:owned};
}
