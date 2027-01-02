const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const source = path.resolve(__dirname, '../scripts/mcp-server.js');
const starter = {
  layers: [{ id: 'synthetic', title: 'Fixture', items: [] }],
  milestones: [],
  unrelated: { privateNote: 'synthetic only' },
};

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'journey-mcp-fixture-'));
  const pkg = path.join(root, 'package');
  const user = path.join(root, 'selected-user');
  const home = path.join(root, 'home');
  fs.mkdirSync(path.join(pkg, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(pkg, 'data'));
  fs.mkdirSync(home);
  const script = path.join(pkg, 'scripts', 'mcp-server.js');
  const template = path.join(pkg, 'data', 'roadmap.json');
  fs.copyFileSync(source, script);
  const templateBytes = JSON.stringify(starter);
  fs.writeFileSync(template, templateBytes);
  const env = { ...process.env, HOME: home, USERPROFILE: home, JOURNEY_DATA_PATH: user };
  const call = (id, name, args = {}) => ({ jsonrpc: '2.0', id, method: 'tools/call', params: { name, arguments: args } });
  const args = title => ({ layerId: 'synthetic', title });
  const invoke = (requests, override = {}) => execFileSync(process.execPath, [script], {
    input: requests.map(r => JSON.stringify(r)).join('\n') + '\n',
    encoding: 'utf8', env: { ...env, ...override }, timeout: 10000
  }).trim().split('\n').map(JSON.parse);
  const seed = (data = starter) => {
    fs.mkdirSync(user, { recursive: true });
    fs.writeFileSync(path.join(user, 'roadmap.json'), JSON.stringify(data));
  };
  const result = response => JSON.parse(response.result.content[0].text);
  const checkPackage = () => {
    assert.equal(fs.readFileSync(template, 'utf8'), templateBytes);
    assert.deepEqual(fs.readdirSync(path.join(pkg,'data')), ['roadmap.json']);
  };
  const read = name => JSON.parse(fs.readFileSync(path.join(user, name), 'utf8'));
  const noTemps = () => assert(!fs.readdirSync(user).some(n => n.endsWith('.tmp')));
  return { root, pkg, user, home, script, env, template, call, args, invoke, seed, result, checkPackage, read, noTemps,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('first MCP mutation bootstraps and writes only selected user roadmap and history', t => {
  const f = fixture(); t.after(f.cleanup);
  const r = f.result(f.invoke([f.call(1,'add_goal',f.args('synthetic task'))])[0]);
  assert.equal(r.success, true);
  assert.equal(f.read('roadmap.json').layers[0].items.length, 1);
  assert.equal(f.read('progress_history.json').length, 1);
  assert.deepEqual(f.read('roadmap.json').unrelated, starter.unrelated);
  f.checkPackage(); f.noTemps();
});

test('existing user roadmap with missing history never writes package fallback', t => {
  const f = fixture(); t.after(f.cleanup);
  f.seed();
  const r = f.result(f.invoke([f.call(1,'add_goal',f.args('first'))])[0]);
  assert.equal(r.success, true);
  const id = r.item.id;
  const update = f.result(f.invoke([f.call(2,'update_item_status',{type:'layer',layerId:'synthetic',itemId:id,status:'done'})])[0]);
  assert.equal(update.success, true);
  assert.equal(f.read('roadmap.json').layers[0].items[0].status,'done');
  assert.deepEqual(f.read('progress_history.json').map(x=>x.action), ['add_goal','update_status']);
  f.checkPackage(); f.noTemps();
});

test('20 concurrent incoming stdio requests preserve all unique goals, history and response order', t => {
  const f = fixture(); t.after(f.cleanup);
  const requests = Array.from({length:20},(_,i)=>f.call(i,'add_goal',f.args('synthetic-'+i)));
  const responses = f.invoke(requests);
  assert.equal(responses.length,20);
  assert.deepEqual(responses.map(r=>r.id),requests.map(r=>r.id));
  assert(responses.every(r=>f.result(r).success));
  const items=f.read('roadmap.json').layers[0].items;
  const history=f.read('progress_history.json');
  assert.equal(items.length,20);
  assert.equal(new Set(items.map(x=>x.id)).size,20);
  assert.equal(history.length,20);
  assert.deepEqual(history.map(x=>x.details.itemId),items.map(x=>x.id));
  f.checkPackage(); f.noTemps();
});

test('corrupt roadmap / history are not reset, valid roadmap not changed on bad history', t => {
  const f = fixture(); t.after(f.cleanup);
  f.seed();
  const road=path.join(f.user,'roadmap.json'),hist=path.join(f.user,'progress_history.json');
  for(const malformed of ['{bad json','{"layers":null,"milestones":[]}']){
    fs.writeFileSync(road,malformed);
    const r=f.invoke([f.call(0,'add_goal',f.args('not written'))])[0];
    assert.equal(r.id,0);assert(r.error);
    assert.equal(fs.readFileSync(road,'utf8'),malformed);
    assert(!fs.existsSync(hist));
  }
  f.seed();
  const before=fs.readFileSync(road,'utf8');
  for(const malformed of ['[broken','{"not":"array"}']){
    fs.writeFileSync(hist,malformed);
    assert(f.invoke([f.call(0,'add_goal',f.args('not written'))])[0].error);
    assert.equal(fs.readFileSync(road,'utf8'),before);
    assert.equal(fs.readFileSync(hist,'utf8'),malformed);
  }
  f.checkPackage();f.noTemps();
});

test('invalid status and blank goal cannot alter existing roadmap/history', t => {
  const f = fixture(); t.after(f.cleanup);
  f.seed();
  const before=fs.readFileSync(path.join(f.user,'roadmap.json'),'utf8');
  const r=f.invoke([f.call(0,'update_item_status',{type:'layer',itemId:'nothing',status:'unknown'}),f.call(1,'add_goal',f.args('   '))]);
  assert(r.every(x=>x.error));
  assert.equal(fs.readFileSync(path.join(f.user,'roadmap.json'),'utf8'),before);
  assert(!fs.existsSync(path.join(f.user,'progress_history.json')));
  f.checkPackage();f.noTemps();
});

test('default home is isolated and writable package directory is rejected', t => {
  const f = fixture(); t.after(f.cleanup);
  const r=f.invoke([f.call(1,'get_roadmap')],{JOURNEY_DATA_PATH:''});
  assert.deepEqual(f.result(r[0]),starter);
  assert(fs.existsSync(path.join(f.home,'.journey','data','roadmap.json')));
  const forbidden=f.invoke([f.call(0,'add_goal',f.args('must not write'))],{JOURNEY_DATA_PATH:path.join(f.pkg,'data')});
  assert(forbidden[0].error);
  f.checkPackage();
});

test('exclusive first-read bootstrap across two MCP processes never overwrites user or template', async t => {
  const f=fixture();t.after(f.cleanup);
  const start = () => new Promise((resolve,reject)=>{
    const child=require('node:child_process').spawn(process.execPath,[f.script],{env:f.env,stdio:['pipe','pipe','pipe']});
    let output='',error='';
    const timer=setTimeout(()=>{child.kill();reject(new Error('fixture timeout'));},10000);
    child.stdout.on('data',c=>output+=c);child.stderr.on('data',c=>error+=c);
    child.on('error',err=>{clearTimeout(timer);reject(err);});
    child.on('close',code=>{clearTimeout(timer);if(code!==0)return reject(new Error(error));try{resolve(JSON.parse(output.trim()));}catch(e){reject(e);}});
    child.stdin.end(JSON.stringify(f.call(1,'get_roadmap'))+'\n');
  });
  const results=await Promise.all([start(),start()]);
  assert(results.every(r=>JSON.stringify(f.result(r))===JSON.stringify(starter)));
  assert.deepEqual(f.read('roadmap.json'),starter);
  f.checkPackage();f.noTemps();
});

test('selected data alias to installed package and symlink file are rejected', {skip:process.platform==='win32'}, t=>{
  const f=fixture();t.after(f.cleanup);
  const alias=path.join(f.root,'alias');fs.symlinkSync(path.join(f.pkg,'data'),alias,'dir');
  const r=f.invoke([f.call(0,'get_roadmap')],{JOURNEY_DATA_PATH:path.join(alias,'missing')});
  assert(r[0].error);assert(!fs.existsSync(path.join(f.pkg,'data','missing')));
  fs.mkdirSync(f.user);
  fs.symlinkSync(f.template,path.join(f.user,'roadmap.json'));
  assert(f.invoke([f.call(1,'add_goal',f.args('no'))])[0].error);
  assert(fs.lstatSync(path.join(f.user,'roadmap.json')).isSymbolicLink());
  f.checkPackage();f.noTemps();
});

test('injected atomic rename failure preserves old roadmap and cleans staging; partial history failure is explicit', t => {
  const f=fixture();t.after(f.cleanup);
  f.seed();
  const roadmap=path.join(f.user,'roadmap.json'), history=path.join(f.user,'progress_history.json');
  fs.writeFileSync(history,'[]');
  const before=fs.readFileSync(roadmap,'utf8');
  const mock=path.join(f.root,'fail-rename.cjs');
  fs.writeFileSync(mock, [
    "const fs=require('node:fs');",
    "const original=fs.promises.rename;",
    "fs.promises.rename=async function(from,to){",
    "if(require('node:path').basename(to)===process.env.JOURNEY_FIXTURE_FAIL_RENAME){",
    "const e=new Error('synthetic rename failure');e.code='EIO';throw e;",
    "}",
    "return original.call(this,from,to);",
    "};"
  ].join(';'));
  const fail = (file, title) => f.invoke([f.call(0,'add_goal',f.args(title))],{
    NODE_OPTIONS:'--require='+mock, JOURNEY_FIXTURE_FAIL_RENAME:file
  })[0];
  const response=fail('roadmap.json','not persisted');
  assert(response.error);
  assert.equal(fs.readFileSync(roadmap,'utf8'),before);
  assert.equal(fs.readFileSync(history,'utf8'),'[]');
  f.noTemps();
  const partial=fail('progress_history.json','roadmap persisted');
  assert(partial.error.message.includes('Roadmap change persisted, but progress history write failed'));
  assert.equal(f.read('roadmap.json').layers[0].items.length,1);
  assert.equal(fs.readFileSync(history,'utf8'),'[]');
  f.checkPackage();f.noTemps();
});

test('sparse imported goal IDs cannot collide; update after restart targets the new record', t => {
  const f=fixture();t.after(f.cleanup);
  const original=[
    {id:'item_synthetic_3_report',title:'Imported original',status:'pending',goal:'Keep unchanged'},
    {id:'item_synthetic_3_report_2',title:'Imported secondary',status:'pending'},
  ];
  const imported={...starter,layers:[{...starter.layers[0],items:original}]};
  f.seed(imported);
  const added=f.result(f.invoke([f.call(1,'add_goal',{...f.args('report'),goal:'New fictional record'})])[0]);
  assert.equal(added.success,true);
  assert(!original.some(item=>item.id===added.item.id), 'new ID must not reuse an imported ID');
  assert.match(added.item.id,/^item_synthetic_3_report/);
  const update=f.result(f.invoke([f.call(2,'update_item_status',{
    type:'layer',layerId:'synthetic',itemId:added.item.id,status:'done',
  })])[0]);
  assert.equal(update.success,true);
  const after=f.result(f.invoke([f.call(3,'get_roadmap')])[0]);
  assert.deepEqual(after.layers[0].items.slice(0,2),original);
  assert.deepEqual(after.layers[0].items[2],{...added.item,status:'done'});
  assert.equal(new Set(after.layers[0].items.map(item=>item.id)).size,3);
  assert.deepEqual(f.read('progress_history.json').map(entry=>[entry.action,entry.details.itemId]),[
    ['add_goal',added.item.id],['update_status',added.item.id],
  ]);
  assert.deepEqual(after.unrelated,starter.unrelated);
  f.checkPackage();f.noTemps();
});

test('duplicate legacy item and milestone IDs refuse ambiguous status changes and preserve records', t => {
  const f=fixture();t.after(f.cleanup);
  const duplicate=[{id:'same-item',title:'Existing one',status:'pending'},{id:'same-item',title:'Existing two',status:'pending'}];
  const imported={...starter,
    layers:[{...starter.layers[0],items:duplicate}],
    milestones:[{id:'same-mile',title:'Milestone A',status:'pending'},{id:'same-mile',title:'Milestone B',status:'pending'}],
  };
  f.seed(imported);
  const roadmap=path.join(f.user,'roadmap.json'),history=path.join(f.user,'progress_history.json');
  const before=fs.readFileSync(roadmap,'utf8');
  const historyBefore='[{"action":"synthetic prior record"}]\n';
  fs.writeFileSync(history,historyBefore);
  const responses=f.invoke([
    f.call(1,'update_item_status',{type:'layer',layerId:'synthetic',itemId:'same-item',status:'done'}),
    f.call(2,'update_item_status',{type:'milestone',itemId:'same-mile',status:'done'}),
    f.call(3,'get_roadmap'),
  ]);
  assert(responses[0].error?.message.match(/ambiguous/i));
  assert(responses[1].error?.message.match(/ambiguous/i));
  assert.deepEqual(f.result(responses[2]),imported);
  assert.equal(fs.readFileSync(roadmap,'utf8'),before);
  assert.equal(fs.readFileSync(history,'utf8'),historyBefore);
  f.checkPackage();f.noTemps();
});

test('duplicate layer IDs cannot receive a new or updated item; distinct layers keep scoped IDs', t => {
  const f=fixture();t.after(f.cleanup);
  const item={id:'shared',title:'Fictional goal',status:'pending'};
  const layers=[{...starter.layers[0],items:[item]},{id:'synthetic',title:'Second imported layer',items:[item]}];
  f.seed({...starter,layers});
  const file=path.join(f.user,'roadmap.json');
  const before=fs.readFileSync(file,'utf8');
  const responses=f.invoke([
    f.call(1,'add_goal',f.args('ambiguous layer')),
    f.call(2,'update_item_status',{type:'layer',layerId:'synthetic',itemId:'shared',status:'done'}),
  ]);
  assert(responses.every(response=>response.error?.message.match(/ambiguous/i)));
  assert.equal(fs.readFileSync(file,'utf8'),before);
  assert(!fs.existsSync(path.join(f.user,'progress_history.json')));
  // The existing API scopes item updates to one unique layer ID.
  f.seed({...starter,layers:[layers[0],{...layers[1],id:'second'}]});
  const update=f.result(f.invoke([f.call(3,'update_item_status',{type:'layer',layerId:'second',itemId:'shared',status:'done'})])[0]);
  assert.equal(update.success,true);
  assert.equal(f.read('roadmap.json').layers[0].items[0].status,'pending');
  assert.equal(f.read('roadmap.json').layers[1].items[0].status,'done');
  const normal=f.result(f.invoke([f.call(4,'add_goal',f.args('normal title'))])[0]);
  assert.equal(normal.item.id,'item_synthetic_2_normal_title');
  f.checkPackage();f.noTemps();
});
