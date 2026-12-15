import {manager} from './links.js';

const links = manager(messenger);
const alarm = 'openprofile-check';
messenger.action.onClicked.addListener(()=>messenger.tabs.create({url:messenger.runtime.getURL('contacts.html')}));
async function badge() {
  const count = (await links.all()).filter(link=>link.state !== 'current').length;
  await messenger.action.setBadgeText({text:count ? String(count) : ''});
}
async function schedule() {
  const {automatic} = await messenger.storage.local.get('automatic');
  if (automatic === false) await messenger.alarms.clear(alarm);
  else if (!await messenger.alarms.get(alarm)) messenger.alarms.create(alarm,{periodInMinutes:360});
  await badge();
}
messenger.alarms.onAlarm.addListener(async event=>{
  if (event.name !== alarm) return;
  for (const link of await links.all()) {
    if ((await messenger.storage.local.get('automatic')).automatic === false) break;
    await links.check(link);
  }
  await badge();
});
messenger.storage.onChanged.addListener((diff,area)=>{
  if (area === 'local') return diff.automatic ? schedule() : badge();
});
messenger.runtime.onStartup.addListener(schedule);
messenger.runtime.onInstalled.addListener(schedule);
schedule();
