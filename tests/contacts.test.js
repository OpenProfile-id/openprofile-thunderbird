import test from 'node:test';
import assert from 'node:assert/strict';
import {reference, normalize, fetchProfile} from '../extension/profiles.js';
import {apply, changes, contactLabel} from '../extension/cards.js';
import {manager} from '../extension/links.js';

const publicData = {profileType:'person',id:'per_demo_7b4132e8',handle:'nora-winter',
  displayName:'Nora Winter',firstName:'Nora',lastName:'Winter',organization:'Studio',
  jobTitle:'Lead Designer',emails:[{address:'work@example.org'}],phones:[{number:'+49 30 55'}],
  wallets:['ignored'],bio:'must not replace notes'};
const profile=normalize(publicData,'nora-winter');
const local='BEGIN:VCARD\r\nVERSION:4.0\r\nUID:private-uid\r\nFN:Nora Winter\r\nN:Winter;Nora;;Dr.;\r\nTITLE:My title\r\nNOTE:Private note\r\nX-LOCAL:Keep\r\nEMAIL:home@example.org\r\nTEL;TYPE=HOME:4711\r\nEND:VCARD\r\n';
test('reference is restricted to public profiles on the configured origin',()=>{
  for (const input of ['@Nora-Winter','nora-winter','https://openprofile.id/nora-winter/','openprofile.id/nora-winter.json']) assert.equal(reference(input),profile.handle);
  for (const id of ['per_x','org_a1']) assert.equal(reference('https://openprofile.id/id/'+id+'.json'),id);
  for (const bad of ['https://other.example/nora-winter','https://openprofile.id@evil.example/me','/id/foo','id/nora-winter','abc#123','../me','a','per_','org_'+'a'.repeat(37)]) assert.throws(()=>reference(bad));
});
test('honors ID scope and HTTP revalidation without forwarding credentials',async()=>{
  let count=0;
  const request=async(url,params)=>{
    count++;
    assert.equal(params.credentials,'omit');
    assert.equal(params.redirect,'error');
    if(count===1){
      assert.equal(url,'https://openprofile.id/nora-winter.json');
      assert.equal(params.headers['If-None-Match'],undefined);
    } else assert.equal(url,'https://openprofile.id/id/'+profile.id+'.json');
    if(count===3){assert.equal(params.headers['If-None-Match'],'W/"abc"');return new Response(null,{status:304});}
    return new Response(JSON.stringify(publicData),{headers:{etag:'W/"abc"'}});
  };
  assert.equal((await fetchProfile(profile.handle,'',request)).etag,'');
  const {etag}=await fetchProfile(profile.id,'',request);
  assert.equal(await fetchProfile(profile.id,etag,request),null);
  for(const status of [403,404,410,500]) await assert.rejects(fetchProfile(profile.id,'',async()=>new Response(null,{status})));
});
test('mismatched and invalid profiles fail closed',()=>{
  assert.throws(()=>normalize(publicData,'per_different'));
  assert.throws(()=>normalize({...publicData,profileType:'organization'},profile.id));
  assert.throws(()=>normalize({...publicData,displayName:''},profile.id));
  assert.equal(profile.wallets,undefined);assert.equal(profile.bio,undefined);
});
test('organization profiles and Unicode vCards round-trip',()=>{
  const org=normalize({profileType:'organization',id:'org_example',handle:'studio',displayName:'Studio Müller, Köln'},'studio');
  const rows=changes('',org);
  const added=apply('',org,{},rows.map((r,i)=>i));
  assert.deepEqual(changes(added.vCard,org,added.managed),[]);
  assert.equal(contactLabel(added.vCard),'Studio Müller, Köln');
});
test('selected fields do not displace unrelated values',()=>{
  const rows=changes(local,profile);
  assert.equal(rows.find(r=>r.key==='title').selected,false);
  const saved=apply(local,profile,{},rows.flatMap((r,i)=>r.selected?[i]:[]));
  for (const part of ['EMAIL:home@example.org','work@example.org','My title','UID:private-uid','X-LOCAL:Keep','NOTE:Private note','4711','Dr.']) assert.ok(saved.vCard.includes(part),part);
  const next=changes(saved.vCard,{...profile,email:[]},saved.managed);
  assert.deepEqual(next.filter(r=>r.key==='email'),[{key:'email',current:'work@example.org',next:'',selected:false}]);
});
test('missing fields are never removed without approval',()=>{
  const added=apply('',profile,{},changes('',profile).map((_,i)=>i));
  const next={...profile,title:'',email:[]};
  const rows=changes(added.vCard,next,added.managed);
  assert.ok(rows.every(r=>!r.selected));
  assert.match(apply(added.vCard,next,added.managed,[]).vCard,/Lead Designer/);
  const final=apply(added.vCard,next,added.managed,rows.map((r,i)=>i));
  assert.doesNotMatch(final.vCard,/Lead Designer|work@example.org/);
});
test('preview rejects concurrent edits and checks never write contacts',async()=>{
  const store={};
  let card=local,remote=profile,writes=0,readonly=false;
  const contacts={
    async get(){return {id:'abc',parentId:'book',vCard:card};},
    async list(){return [await contacts.get()];},
    async update(id,text){writes++;card=text;}
  };
  const links=manager({
    storage:{local:{async set(value){Object.assign(store,value);},async get(){return store;},async remove(key){delete store[key];}}},
    addressBooks:{contacts,async get(){return {readOnly:readonly};}}
  },async()=>({profile:remote,etag:''}));
  const draft=await links.preview(profile.handle,'book','abc');
  card=card.replace('Private note','Changed locally');
  await assert.rejects(links.save(draft,[0]),/changed/);
  assert.equal(writes,0);
  const current=await links.preview(profile.handle,'book','abc');
  await links.save(current,[0]);
  remote={...profile,handle:'renamed'};
  await links.check((await links.all())[0]);
  assert.equal((await links.all())[0].state,'pending');
  assert.equal(writes,1);
  await links.unlink(profile.id);
  assert.deepEqual(await links.all(),[]);
  assert.equal(writes,1);
  readonly=true;
  await assert.rejects(links.preview(profile.id,'book','abc'),/book/);
});
