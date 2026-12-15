import {manager} from './links.js';
import {contactLabel, changes} from './cards.js';
import {normalize} from './profiles.js';

const api = messenger, links = manager(api);
const $ = id=>document.getElementById(id);
const de = api.i18n.getUILanguage().startsWith('de');
const strings = {
  example:['See an example','Beispiel ansehen'],demo:['Fictional example · No data is sent or saved.','Fiktives Beispiel · Es werden keine Daten gesendet oder gespeichert.'],
  done:['Close example','Beispiel schließen'],
  headline:['Keep your contacts up to date','Kontakte aktuell halten'],
  intro:['Connect a public profile to a local contact. You decide which changes to apply.','Verknüpfe ein öffentliches Profil mit einem lokalen Kontakt. Du entscheidest, welche Änderungen du übernimmst.'],
  bookLabel:['Local address book','Lokales Adressbuch'], contact:['Contact','Kontakt'],
  source:['Username, OpenProfile ID or URL','Benutzername, OpenProfile-ID oder URL'],
  lookup:['Preview','Vorschau'],save:['Save selection','Auswahl speichern'],create:['Create contact','Kontakt anlegen'],
  add:['Create a new contact','Neuen Kontakt anlegen'], connected:['Linked profiles','Verknüpfte Profile'],
  refresh:['Check all','Alle prüfen'],cancel:['Cancel','Abbrechen'],review:['Review','Abgleichen'],
  hint:['Only selected fields will change. Notes and other contact details stay local.','Nur ausgewählte Felder ändern sich. Notizen und weitere Kontaktdaten bleiben lokal.'],
  privacy:['Only the profile reference is sent to openprofile.id. The link and selected field values are stored on this device.','An openprofile.id geht nur die Profilreferenz. Verknüpfung und übernommene Werte werden auf diesem Gerät gespeichert.'],
  auto:['Check linked profiles every six hours while Thunderbird is open. Never write changes automatically.','Bei geöffnetem Thunderbird alle sechs Stunden prüfen. Änderungen werden nie automatisch übernommen.'],
  unlink:['Unlink','Trennen'], confirm:['Unlink this profile? The local contact will be kept.','Verknüpfung trennen? Der lokale Kontakt bleibt erhalten.'],
  none:['No linked profiles yet.','Noch keine Profile verknüpft.'], pending:['Changes available','Änderungen verfügbar'],
  current:['Reviewed','Geprüft'], same:['No changes to review.','Keine Änderungen zum Übernehmen.'],
  changed:['The contact or link changed. Please preview again.','Kontakt oder Verknüpfung geändert. Bitte öffne eine neue Vorschau.'],
  duplicate:['This contact is already linked.','Dieser Kontakt ist schon verknüpft.'],limit:['Up to 100 links are supported.','Bis zu 100 Verknüpfungen sind möglich.'],
  missing:['Local contact unavailable. Unlink and reconnect.','Lokaler Kontakt fehlt. Bitte trenne die Verknüpfung und verbinde das Profil erneut.'],
  mismatch:['The returned profile does not match.','Das gelieferte Profil passt nicht zur Anfrage.'],
  unavailable:['Profile unavailable or unpublished.','Profil nicht verfügbar oder nicht veröffentlicht.'],
  offline:['Could not check the profile. Try again later.','Profil konnte nicht geprüft werden. Versuche es später erneut.'],
  invalid:['Enter a valid reference on openprofile.id.','Gib eine gültige Referenz auf openprofile.id ein.'],
  invalidResponse:['The server did not return valid profile data.','Der Server hat keine gültigen Profildaten geliefert.'],
  unsupported:['This contact format is unsupported.','Das Kontaktformat wird nicht unterstützt.'],
  book:['Choose a writable local address book.','Wähle ein beschreibbares lokales Adressbuch.'],
  permission:['Allow access to openprofile.id to check profiles.','Erlaube den Zugriff auf openprofile.id, um Profile abzurufen.'],
  saved:['Link saved.','Verknüpfung gespeichert.'], loading:['Checking…','Prüfung läuft …'],remove:['Remove','Entfernen'],
  fn:['Display name','Anzeigename'],given:['First name','Vorname'],family:['Last name','Nachname'],
  title:['Job title','Position'],org:['Organization','Organisation'],email:['Email','E-Mail'],tel:['Phone','Telefon'],url:['Profile URL','Profil-URL'],
  select:['Select the values to apply to','Übernahme für'],linked:['Already linked','Bereits verknüpft'],
  failed:['Could not complete the action. Reopen the preview and try again.','Aktion fehlgeschlagen. Öffne die Vorschau und versuche es erneut.']
};
const t = key => (strings[key] || strings.failed)[de ? 1 : 0];
document.documentElement.lang = de ? 'de':'en';
for (const el of document.querySelectorAll('[data-i]')) el.textContent = t(el.dataset.i);
const elem = (name, value, cls) => {
  const item=document.createElement(name);
  if (value) item.textContent=value;
  if (cls) item.className=cls;
  return item;
};
function status(message='',error=false) {
  $('status').className=error?'error':'';
  $('status').textContent=message ? t(message) : '';
}
let busy=false, draft=null;
async function run(fn) {
  if (busy) return;
  busy=true;
  const buttons = document.querySelectorAll('button,select');
  buttons.forEach(el=>el.disabled=true);
  try { status(); await fn(); }
  catch (e) { status(strings[e.message] ? e.message : 'failed',true); }
  finally { buttons.forEach(el=>el.disabled=false); busy=false; }
}
let hostAccess=false;
const originAccess={origins:['https://openprofile.id/*']};
api.permissions.onRemoved.addListener(()=>{hostAccess=false;});
async function permission() {
  if (hostAccess) return;
  hostAccess=await api.permissions.request(originAccess);
  if (!hostAccess) throw new Error('permission');
}
async function loadBook() {
  $('contact').replaceChildren(new Option(t('add'),''));
  if (!$('book').value) return;
  const nodes=await api.addressBooks.contacts.list($('book').value);
  const items=[];
  for (const node of nodes) {
    if (node.remote || node.readOnly) continue;
    try { items.push([contactLabel(node.vCard),node.id]); } catch { /* Leave unsupported contacts untouched. */ }
  }
  for (const [label,id] of items.sort((a,b)=>a[0].localeCompare(b[0]))) $('contact').add(new Option(label,id));
}
async function show(raw,book,contact) {
  await permission();
  status('loading');
  try { draft=await links.preview(raw,book,contact); }
  catch(e) { reset(); throw e; }
  const targetBook = await api.addressBooks.get(draft.book);
  renderPreview(draft,targetBook.name,false);
}
function renderPreview(data,bookName,example) {
  status();
  $('cancel').textContent=t(example?'done':'cancel');
  $('save').hidden=example;
  $('lookup').hidden=true;
  $('review').hidden=false;
  $('name').textContent=data.profile.fn;
  $('subtitle').textContent='@'+data.profile.handle+' · '+data.profile.id;
  const label = data.card ? contactLabel(data.card) : t('add');
  $('target').textContent=example?t('demo'):(data.linked?t('linked'):t('select'))+' · '+bookName+' / '+label;
  $('rows').replaceChildren();
  if (!data.rows.length) $('rows').append(elem('p',t('same'),'small'));
  data.rows.forEach((row,i)=>{
    const line=elem('label','','row'),box=elem('input');
    box.type='checkbox';box.value=i;box.checked=row.selected||row.required;box.disabled=row.required;
    line.append(box,elem('span',t(row.key)),elem('span',row.current||'—','old'),elem('span','→'),elem('strong',row.next||t('remove')));
    $('rows').append(line);
  });
  $('save').textContent=t(data.card?'save':'create');
  $('name').scrollIntoView({block:'nearest'});
}
function reset() {
  draft=null;$('lookup').hidden=false;$('review').hidden=true;
  $('source').value='';$('rows').replaceChildren();status();
}
function button(key,handler) {
  const b=elem('button',t(key),'light '+key);b.type='button';
  b.onclick=()=>run(handler);
  return b;
}
async function render() {
  const items=await links.all();
  $('list').replaceChildren();
  $('refresh').hidden=!items.length;
  if (!items.length) $('list').append(elem('p',t('none')));
  for (const link of items) {
    const row=elem('article','','entry'), info=elem('div');
    info.append(elem('strong',link.name+' · @'+link.handle),
      elem('small',t(link.state)+' · '+new Date(link.checked).toLocaleString(),link.state==='current'?'':'pending'));
    row.append(info,button('review',()=>show(link.id,link.book,link.contact)),button('unlink',async()=>{
      if (!confirm(t('confirm'))) return;
      await links.unlink(link.id);reset();await render();
    }));
    $('list').append(row);
  }
}
$('example').onclick=()=>{
  draft=null;
  const profile=normalize({id:'per_demo_7b4132e8',handle:'nora-winter',profileType:'person',displayName:'Nora Winter',
    firstName:'Nora',lastName:'Winter',jobTitle:'Lead Product Designer',organization:'Studio Morgen',
    emails:[{address:'nora.winter@example.org'}],phones:[{number:'+49 30 555 0199'}]},'nora-winter');
  const card='BEGIN:VCARD\r\nVERSION:4.0\r\nFN:Nora Winter\r\nN:Winter;Nora;;;\r\nTITLE:Product Designer\r\nORG:Studio Morgen\r\nEND:VCARD\r\n';
  renderPreview({profile,card,rows:changes(card,profile)},'',true);
};
$('book').onchange=()=>run(loadBook);
$('lookup').onsubmit=e=>{e.preventDefault();run(()=>show($('source').value,$('book').value,$('contact').value));};
$('review').onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
    if (!draft) return;
    const selected=[...$('rows').querySelectorAll('input:checked')].map(el=>Number(el.value));
    await navigator.locks.request('openprofile-write',()=>links.save(draft,selected));
    reset();await loadBook();await render();status('saved');
  });
};
$('cancel').onclick=reset;
$('refresh').onclick=()=>run(async()=>{
  await permission();status('loading');
  for (const item of await links.all()) await links.check(item);
  await render();status();
});
$('auto').onchange=()=>run(async()=>{
  try {
    if ($('auto').checked) await permission();
    await api.storage.local.set({automatic:$('auto').checked});
  } catch(e) { $('auto').checked=!$('auto').checked; throw e; }
});
run(async()=>{
  hostAccess=await api.permissions.contains(originAccess);
  $('auto').checked=(await api.storage.local.get('automatic')).automatic!==false;
  const books=(await api.addressBooks.list(false)).filter(b=>!b.readOnly&&!b.remote);
  for (const b of books) $('book').add(new Option(b.name,b.id));
  await render();
  if (!books.length) throw new Error('book');
  await loadBook();
});
