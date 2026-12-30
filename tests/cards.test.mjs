import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const base = 'https://ha.test/local/community/ha-carlinko-cards/';
const source = read('dist/ha-carlinko-cards.js');
// The classic script runner has no import.meta.
const bundle = source.replace('import.meta.url', JSON.stringify(base + 'ha-carlinko-cards.js?v=1'));
const artworkFiles = JSON.parse(source.match(/const artworkFiles = (\{[^}]+\});/)[1]);
const packPrelude = bundle.split('\n// Card registrations\n')[0];
const withPacks = source => packPrelude + '\n' + source + '\n}';
const names = ['chery-car-card', 'chery-condition-card', 'chery-trips-card'];
function runtime() {
  const elements = new Map();
  const context = createContext({
    URL, window: {}, module: { exports: {} },
    HTMLElement: class { attachShadow() { this.shadowRoot = { querySelector: () => null }; } },
    document: { createElement: tag => ({ tag }) },
    customElements: {
      get: key => elements.get(key),
      define(key, Constructor) {
        assert.equal(elements.has(key), false, key);
        elements.set(key, Constructor);
      }
    }
  });
  return { elements, context };
}
test('individual card registrations and repeated bundle loads register each card and editor once', () => {
  for (const legacyFirst of [false, true]) {
    const { elements, context } = runtime();
    if (legacyFirst) for (const name of names) runInContext(withPacks(read('src/' + name + '.js')), context);
    runInContext(bundle, context);
    runInContext(bundle, context);
    assert.equal(elements.size, 6);
    assert.deepEqual(Array.from(context.window.customCards, row => row.type), names);
    for (const name of names) assert.equal(elements.get(name).getConfigElement().tag, name + '-editor');
  }
});
test('HACS manifest names the module and dist holds every artwork file unchanged', () => {
  assert.deepEqual(JSON.parse(read('hacs.json')), { name: 'CarLinko Cards', filename: 'ha-carlinko-cards.js' });
  const images = Object.entries(artworkFiles);
  assert.equal(images.length, 19);
  assert.deepEqual(readdirSync(new URL('../dist/', import.meta.url)).filter(name => !name.startsWith('.')).sort(),
    [...images.map(([, file]) => file), 'ha-carlinko-cards.js'].sort());
  for (const [name, file] of images) {
    const bytes = readFileSync(new URL('../dist/' + file, import.meta.url));
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
    assert.ok(bytes.equals(readFileSync(new URL('../assets/' + name + '.webp', import.meta.url))));
  }
});
test('legacy Vehicle YAML, discovery, manual override, BLE and unavailable readings', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  const card = new (elements.get(names[0]))();
  card.draw = () => {};
  const entry = translation_key => ({ device_id: 'demo', platform: 'carlinko', translation_key });
  const hass = {
    entities: { 'sensor.soc': entry('soc'), 'binary_sensor.home': entry('at_home') },
    states: { 'sensor.soc': { state: '60' }, 'binary_sensor.home': { state: 'on' },
      'sensor.alt': { state: '10', attributes: { unit_of_measurement: 'mi' } } }
  };
  card.setConfig({ full_range_km: 200 });
  card.hass = hass;
  assert.equal(card.location(), 'home');
  assert.equal(card.n('battery'), 60);
  card.setConfig({ entities: { range: 'sensor.alt', battery: 'sensor.missing' } });
  assert.equal(card.n('battery'), null);
  assert.equal(card.read('range', 'distance'), 16.09344);
  hass.states['binary_sensor.home'].state = 'unavailable';
  card.hass = hass;
  assert.equal(card.location(), 'unknown');
});
test('Recorder reconstruction retains delayed odometer and flags unreliable speed', () => {
  const { context } = runtime();
  runInContext(bundle, context);
  const { cfg, findEntities, reconstruct, summaries, convert } = context.module.exports;
  const entities = { odometer: 'sensor.odo', speed: 'sensor.speed', soc: 'sensor.soc', ignition: 'binary_sensor.ready', charging: 'binary_sensor.charging' };
  const start = Date.UTC(2026, 0, 1);
  const history = {};
  const add = (key, unit, rows) => {
    history[entities[key]] = rows.map(([seconds, state]) =>
      ({ t: start + seconds * 1000, state: String(state), attributes: { unit_of_measurement: unit } }));
  };
  add('odometer', 'km', [[0, 100], [61, 101], [120, 102], [185, 104]]);
  add('speed', 'km/h', [[0, 0], [61, 20], [180, 0]]);
  add('soc', '%', [[0, 80], [185, 78]]);
  add('ignition', '', [[0, 'off'], [61.1, 'on'], [180, 'off']]);
  add('charging', '', [[0, 'off']]);
  assert.equal(findEntities({ entities }, {}).charging, entities.charging);
  assert.equal(cfg({ source: 'reconstruct', recent_trip_count: 40 }).source, undefined);
  assert.equal(cfg({ recent_trip_count: 40 }).recent_trip_count, 30);
  assert.equal(convert(10, 'mph', 'speed'), 16.09344);
  const data = reconstruct(history, entities, { battery_kwh: 40 }, start, start + 600000);
  assert.equal(data.trips.length, 1);
  const [trip] = data.trips;
  assert.equal(trip.distance, 4);
  assert.equal(trip.consumption, 20);
  assert.equal(trip.confidence.duration, 'reduced');
  assert.equal(trip.avg_speed, null);
  assert.equal(summaries({ trips: [trip, trip] }, 1).recent.length, 1);
});
test('Vehicle distinguishes active AC charging, connected idle and missing telemetry', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  const card = new (elements.get(names[0]))();
  card.setConfig({ show_image: false, entities: { battery: 'sensor.battery', charging: 'binary_sensor.charge', connector: 'sensor.connector' } });
  const states = { 'sensor.battery': { state: '60' }, 'binary_sensor.charge': { state: 'on' }, 'sensor.connector': { state: 'ac' } };
  card.hass = { states };
  assert.match(card.shadowRoot.innerHTML, /Charging · AC/);
  states['binary_sensor.charge'].state = 'off';
  card.hass = { states };
  assert.match(card.shadowRoot.innerHTML, /Plugged In · Not Charging/);
  states['binary_sensor.charge'].state = 'unavailable';
  card.hass = { states };
  assert.match(card.shadowRoot.innerHTML, /Plugged In · Charging Status Unknown/i);
});
test('paint helpers keep the custom colour and restore the previous preset', () => {
  for (const name of names.slice(0, 2)) {
    const { context } = runtime();
    const source = read('src/' + name + '.js');
    const hook = "  if(!customElements.get('" + name + "-editor'))";
    assert.ok(source.includes(hook));
    runInContext(withPacks(source.replace(hook, "  globalThis.paint = { paintHex, clearPaint };\n" + hook)), context);
    const { paintHex, clearPaint } = context.paint;
    const config = { vehicle_colour: 'custom', custom_colour: '#B32948', colour_preset: 'silver' };
    assert.equal(paintHex(config).toLowerCase(), '#b32948');
    const restored = clearPaint(config);
    assert.equal(restored.vehicle_colour, 'silver');
    assert.equal(restored.custom_colour, undefined);
    assert.equal(restored.colour_preset, undefined);
  }
});

function vehicleRegistry(...devices) {
  const entities = {}, states = {};
  for (const device_id of devices) {
    for (const translation_key of ['soc', 'range', 'pressure_front_left', 'speed', 'odometer']) {
      const id = 'sensor.' + device_id + '_' + translation_key;
      entities[id] = { device_id, platform: 'carlinko', translation_key };
      states[id] = { state: '65', attributes: {} };
    }
  }
  return { entities, states };
}

// Model the ha-form data contract. Exercise the real editor event handlers.
function editorFixture(name, config, hass) {
  const { elements, context } = runtime();
  context.queueMicrotask = queueMicrotask;
  context.CustomEvent = class { constructor(type, options) { Object.assign(this, options, { type }); } };
  runInContext(bundle, context);
  const editor = new (elements.get(name + '-editor'))();
  const events = [], controls = new Map();
  editor.isConnected = true;
  editor.dispatchEvent = event => events.push(event.detail.config);
  editor.renderConsumption = () => {};
  editor.loadWheel = () => {};
  editor.shadowRoot.querySelector = selector => {
    if (!controls.has(selector)) controls.set(selector, {
      style: {}, querySelector: editor.shadowRoot.querySelector,
      addEventListener(type, fn) { this[type] = fn; }
    });
    return controls.get(selector);
  };
  editor.shadowRoot.querySelectorAll = () => Array.from(
    editor.shadowRoot.innerHTML.matchAll(/<ha-form data-section="(\w+)"/g),
    ([, section]) => ({
      dataset: { section },
      addEventListener(type, fn) { this[type] = fn; }
    })
  );
  editor.setConfig(config);
  editor.hass = hass;
  const field = key => Object.values(editor._forms).find(f => f.schema.some(x => x.name === key));
  const edit = (key, value) => {
    const form = field(key);
    form['value-changed']({ stopPropagation() {}, detail: { value: { ...form.data, [key]: value } } });
  };
  return { editor, events, controls, field, edit };
}

const cases = [
  ['chery-car-card', 'battery', 'soc', 'Vehicle Overview', false],
  ['chery-condition-card', 'pressure_front_left', 'pressure_front_left', 'Vehicle Condition', true],
  ['chery-trips-card', 'soc', 'soc', 'Vehicle Trips', true]
];
for (const [name, key, suffix, title, visible] of cases) {
  const selector = 'entity_' + key;
  test(name + ' persists one vehicle once, keeps discovered values out of YAML and tracks availability', async () => {
    const hass = vehicleRegistry('one', 'disabled');
    for (const entry of Object.values(hass.entities)) if (entry.device_id === 'disabled') entry.disabled_by = 'user';
    const { editor, events, field, edit } = editorFixture(name, {}, hass);
    await Promise.resolve();
    assert.equal(events.length, 1);
    assert.equal(events[0].device, 'one');
    assert.equal(events[0].entities, undefined);
    const id = 'sensor.one_' + suffix;
    assert.equal(field(selector).data[selector], id);
    edit(selector, id);
    editor.setConfig(events[0]);
    hass.states[id].state = 'unavailable';
    editor.hass = hass;
    assert.match(field(selector).schema.find(x => x.name === selector).label, /Auto.*Unavailable/);
    editor.hass = vehicleRegistry('two');
    await Promise.resolve();
    assert.equal(field('device').data.device, 'one');
    assert.equal(field(selector).data[selector], undefined);
    assert.equal(events.length, 1);
  });

  test(name + ' requires a choice for multiple vehicles and restores discovery without losing settings', async () => {
    const config = { name: 'Custom', images: { default: '/local/demo.webp' }, consumption_tiles: [{ entity: 'sensor.week' }] };
    const hass = vehicleRegistry('one','two');
    const { field, edit, events, controls, editor } = editorFixture(name, config, hass);
    await Promise.resolve();
    assert.equal(events.length, 0);
    assert.equal(field(selector).data[selector], undefined);
    editor.setConfig({ ...config, device_id: 'one' });
    assert.equal(field('device').data.device, 'one');
    assert.equal(field(selector).data[selector], 'sensor.one_' + suffix);
    edit(selector, 'sensor.external');
    edit('device', 'two');
    assert.equal(events.at(-1).device_id, undefined);
    assert.equal(events.at(-1).entities[key], 'sensor.external');
    assert.match(field(selector).schema.find(x => x.name === selector).label, /Manual/);
    edit(selector, '');
    assert.equal(field(selector).data[selector], 'sensor.two_' + suffix);
    edit(selector, 'sensor.external');
    controls.get('[data-restore]').onclick();
    const saved = events.at(-1);
    assert.equal(saved.entities, undefined);
    assert.equal(saved.device, 'two');
    assert.equal(saved.name, 'Custom');
    assert.deepEqual(saved.images, config.images);
    assert.deepEqual(saved.consumption_tiles, config.consumption_tiles);
  });

  test(name + ' title defaults, saved visibility and escaped headings', () => {
    const hass = vehicleRegistry('one');
    const { field, edit, events, editor } = editorFixture(name, {device:'one'}, hass);
    assert.equal(field('show_title').data.show_title, visible);
    assert.equal(field('name').data.name, title);
    edit('name', '<b>Family EV</b>');
    edit('show_title', true);
    const { elements, context } = runtime();
    runInContext(bundle, context);
    const card = new (elements.get(name))();
    card.setConfig(events.at(-1));
    card.hass = hass;
    assert.match(card.shadowRoot.innerHTML, /&lt;b&gt;Family EV/);
    edit('show_title', false);
    editor.setConfig(events.at(-1));
    assert.equal(field('show_title').data.show_title, false);
    assert.equal(field('name').data.name, '<b>Family EV</b>');
    card.setConfig(events.at(-1));
    assert.doesNotMatch(card.shadowRoot.innerHTML, /class="title"/);
    if (name === names[2]) assert.match(card.shadowRoot.innerHTML, /Refresh history/);
  });
}

test('picker names and Vehicle Card external range, image priority and consumption labels', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  assert.deepEqual(Array.from(context.window.customCards, x => x.name),
    ['CarLinko Vehicle Card','CarLinko Vehicle Condition Card','CarLinko Trips Card']);
  const card = new (elements.get(names[0]))();
  const states = {
    'sensor.alt': { state:'183', attributes:{unit_of_measurement:'km'} },
    'sensor.soc': { state:'67' }, 'binary_sensor.charge': { state:'off' },
    'binary_sensor.home': { state:'on' }, 'sensor.week': { state:'12.34', attributes:{unit_of_measurement:'kWh/100km'} }
  };
  card.setConfig({ range_entity:'sensor.alt', images:{default:'/local/all.webp','car-day':'/local/home.webp'},
    entities:{battery:'sensor.soc',charging:'binary_sensor.charge',at_home:'binary_sensor.home'},
    consumption_tiles:[{entity:'sensor.week',name:'Seven days',decimals:1}] });
  card.hass = { states };
  assert.match(card.shadowRoot.innerHTML, /183<small>km/);
  assert.match(card.shadowRoot.innerHTML, /src="\/local\/home.webp"/);
  assert.match(card.shadowRoot.innerHTML, /Seven days 12.3 kWh/);
});

for (const name of names.slice(0, 2)) {
  test(name + ' keeps the wheel next to the selector and restores paint without resetting the editor', () => {
    const initial = { device:'one', vehicle_colour:'purple', show_title:false, background:'night' };
    const { editor, events, edit, field, controls } = editorFixture(name, initial, vehicleRegistry('one'));
    const appearance = field('vehicle_colour');
    assert.deepEqual(Array.from(appearance.schema, x => x.name), ['vehicle_colour']);
    assert.match(editor.shadowRoot.innerHTML, /data-section="appearance"><\/ha-form><div data-paint-picker hidden>/);
    assert.equal(editor._picker.hidden, true);
    edit('vehicle_colour','custom');
    assert.equal(editor._picker.hidden, false);
    const saved = events.at(-1);
    assert.equal(saved.colour_preset, 'purple');
    assert.match(saved.custom_colour, /^#[a-f0-9]{6}$/i);
    editor.setConfig({ ...saved });
    controls.get('button').click();
    assert.equal(events.at(-1).vehicle_colour, 'purple');
    assert.equal(events.at(-1).background, 'night');
    assert.equal(events.at(-1).show_title, false);
    assert.equal(editor._picker.hidden, true);
    assert.equal(field('vehicle_colour'), appearance);
  });
}

const model = 'jaecoo_j5_ev';
const j5Asset = scene => base + artworkFiles['jaecoo-j5-ev/' + scene];

test('side views keep operational state independent of the selected pack and its fallbacks', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  const Card = elements.get(names[0]);
  const chery = new Card(), j5 = new Card();
  const entities = {
    battery:'sensor.soc', at_home:'binary_sensor.home', speed:'sensor.speed',
    charging:'binary_sensor.charging', connector:'sensor.connector'
  };
  const hass = {states:{
    [entities.battery]:{state:'55'}, [entities.at_home]:{state:'on'},
    [entities.charging]:{state:'off'}, [entities.connector]:{state:'unknown'},
    [entities.speed]:{state:'0',attributes:{unit_of_measurement:'km/h'}},
    'sun.sun':{state:'above_horizon'}
  }};
  chery.setConfig({entities});
  j5.setConfig({entities,vehicle_model:model});
  chery.hass = j5.hass = hass;
  const src = card => card.shadowRoot.innerHTML.match(/<img[^>]+src="([^"]+)"/)?.[1];
  assert.equal(src(chery), base + artworkFiles['chery-q-ev/car-day']);
  assert.equal(src(j5), j5Asset('car-day'));
  assert.notEqual(src(chery), src(j5));

  const change = (values, sun) => {
    for (const [key,state] of Object.entries(values)) hass.states[entities[key]].state=state;
    if (sun) hass.states['sun.sun'].state=sun;
    chery.hass = j5.hass = hass;
  };
  change({charging:'on',connector:'ac'},'below_horizon');
  assert.equal(src(j5), j5Asset('car-night'));
  assert.match(j5.shadowRoot.innerHTML,/Charging · AC · Home/);
  assert.notEqual(src(chery),src(j5));
  change({charging:'on',connector:'dc',at_home:'off'},'above_horizon');
  assert.equal(src(j5), j5Asset('town-day'));
  assert.match(j5.shadowRoot.innerHTML,/Charging · DC · Away/);
  change({charging:'off',connector:'unknown',speed:'45',at_home:'on'},'below_horizon');
  assert.equal(src(j5), j5Asset('town-night'));
  assert.match(j5.shadowRoot.innerHTML,/On the Road · Home/);
  change({speed:'0',at_home:'unavailable'});
  assert.equal(src(j5), undefined);
  assert.match(j5.shadowRoot.innerHTML,/Location Unknown/);
  change({at_home:'on',charging:'on',connector:'ac'});
  j5.setConfig({entities,vehicle_model:model,images:{default:'/local/default.webp','plug-night':'/local/plug.webp'}});
  assert.equal(src(j5),'/local/plug.webp');
  j5.setConfig({entities,vehicle_model:model,image_pack:'none',images:{default:'/local/default.webp'}});
  assert.equal(src(j5),'/local/default.webp');
  j5.setConfig({entities,vehicle_model:model,show_image:false,images:{default:'/local/default.webp'}});
  assert.equal(src(j5),undefined);
  j5.setConfig({entities,vehicle_model:'invalid'});
  assert.equal(src(j5),src(chery));
});

test('J5 has five separate masks and a local transparent top view across Condition Card backgrounds', () => {
  const { elements, context } = runtime();
  runInContext(packPrelude+'\nglobalThis.packs = vehiclePacks;\n}',context);
  const config = {vehicle_model:model,vehicle_colour:'custom',custom_colour:'#aacccc'};
  const side = context.packs.get(config,'side'), condition = context.packs.get(config,'condition');
  const artwork = [...Object.values(side.images),condition.day];
  assert.equal(artwork.length,5);
  assert.equal(new Set(artwork.map(image => image.mask.paint)).size,5);
  for (const [key,image] of Object.entries(side.images)) assert.equal(image.src,j5Asset(key));
  assert.equal(condition.day.src,j5Asset('top'));
  assert.equal(condition.night,condition.day);
  const top = readFileSync(new URL('../assets/jaecoo-j5-ev/top.webp', import.meta.url));
  assert.ok(top.includes(Buffer.from('ALPH')) || (top.toString('ascii',12,16)==='VP8X' && (top[20]&0x10)));
  runInContext(bundle,context);
  const card = new (elements.get(names[1]))();
  for (const background of ['day','night','studio']) {
    card.setConfig({...config,vehicle_colour:'original',background});
    card.hass = {states:{}};
    assert.ok(card.shadowRoot.innerHTML.includes(j5Asset('top')));
    assert.match(card.shadowRoot.innerHTML,/--marker-edge:67%/);
  }
});

for (const name of names.slice(0,2)) {
  test(name+' persists model independently of device and retains supported custom colour and overrides', () => {
    const { editor, events, field, edit } = editorFixture(name,{
      device:'one',vehicle_colour:'purple',entities:{battery:'sensor.override'}, labels:{range:'Custom'}
    },vehicleRegistry('one','two'));
    assert.equal(field('vehicle_model').data.vehicle_model,'chery_q_ev');
    edit('vehicle_model',model);
    const saved = events.at(-1);
    assert.equal(saved.vehicle_model,model);
    assert.equal(saved.device,'one');
    assert.equal(saved.entities.battery,'sensor.override');
    assert.equal(saved.labels.range,'Custom');
    assert.equal(saved.vehicle_colour,'original');
    editor.setConfig(saved);
    assert.equal(field('vehicle_model').data.vehicle_model,model);
    const choices = field('vehicle_colour').schema[0].selector.select.options;
    assert.deepEqual(Array.from(choices, x=>x.value),['original','white','silver','black','custom']);
    edit('vehicle_colour','custom');
    editor.setConfig({...events.at(-1),custom_colour:'#124578'});
    edit('vehicle_model','chery_q_ev');
    assert.equal(events.at(-1).vehicle_colour,'custom');
    assert.equal(events.at(-1).custom_colour,'#124578');
  });
}

// Translation keys, entity IDs and states as created by the ha-carlinko integration.
function carlinkoFixture(rows) {
  const entities = {}, states = {};
  for (const [id, translation_key, state, unit] of rows) {
    entities[id] = { device_id: 'demo', platform: 'carlinko', translation_key };
    states[id] = { state, attributes: { unit_of_measurement: unit } };
  }
  return { entities, states };
}

test('Condition discovers the ha-carlinko 12 V battery by key or entity ID', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  for (const row of [['sensor.demo_bateria_12v', 'volt12', '13.0', 'V'], ['sensor.demo_12v_battery', undefined, '13.0', 'V']]) {
    const card = new (elements.get(names[1]))();
    card.setConfig({ device: 'demo' });
    card.hass = carlinkoFixture([['sensor.demo_battery_level', 'battery', '91', '%'], row]);
    assert.match(card.shadowRoot.innerHTML, new RegExp('data-e="' + row[0] + '"[^>]*>.*?13\\.0 V'));
  }
});

test('Condition shows indirect tyre status only without a pressure entity', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  const html = (rows, config = {}) => {
    const card = new (elements.get(names[1]))();
    card.setConfig(config);
    card.hass = carlinkoFixture(rows);
    return card.shadowRoot.innerHTML;
  };
  const state = value => ['sensor.demo_tyre_front_left_status', 'tyre_front_left_state', value];
  assert.match(html([state('normal')]), /value status normal"[^>]*>Normal</);
  assert.match(html([state('insufficient')]), /value status warning"[^>]*>Insufficient</);
  assert.match(html([state('under_inflated')]), /value status critical"[^>]*>Under-inflated</);
  assert.match(html([state('unavailable')]), /value status unknown"[^>]*>Unknown</);
  assert.doesNotMatch(html([state('normal')], { display: { pressure: 'warnings' } }), /value status/);
  const both = html([state('normal'), ['sensor.demo_tyre_front_left_pressure', 'tyre_front_left_pressure', '44.2', 'psi']]);
  assert.doesNotMatch(both, /value status/);
  assert.match(both, />3\.0<span class="unit">bar/);
});

test('Trips discovers the ha-carlinko battery regardless of its entity ID and never the 12 V one', () => {
  const { context } = runtime();
  runInContext(bundle, context);
  const { findEntities } = context.module.exports;
  const twelve = ['sensor.demo_12v_battery', 'volt12', '13.0', 'V'];
  const others = [twelve, ['sensor.demo_odometer', 'odometer', '1', 'km']];
  for (const id of ['sensor.demo_battery_level', 'sensor.demo_nivel_de_bateria'])
    assert.equal(findEntities({}, carlinkoFixture([...others, [id, 'battery', '91', '%']])).soc, id);
  assert.equal(findEntities({}, carlinkoFixture(others)).soc, undefined);
});

test('Trips keeps drives that follow any ha-carlinko charging state', () => {
  const { context } = runtime();
  runInContext(bundle, context);
  const { reconstruct } = context.module.exports;
  const entities = { odometer: 'sensor.odo', speed: 'sensor.speed', soc: 'sensor.soc', ignition: 'binary_sensor.ignition', charging: 'sensor.status' };
  const start = Date.UTC(2026, 0, 1);
  const drive = (charging, ignition = [[0, 'off'], [600, 'on'], [1200, 'off']]) => {
    const history = {};
    const add = (key, unit, rows) => {
      history[entities[key]] = rows.map(([seconds, state]) =>
        ({ t: start + seconds * 1000, state: String(state), attributes: { unit_of_measurement: unit } }));
    };
    add('odometer', 'km', [[0, 100], [900, 105], [1200, 110]]);
    add('speed', 'km/h', [[0, 0], [610, 60], [900, 61], [1195, 0]]);
    add('soc', '%', [[0, 80], [1200, 76]]);
    add('ignition', '', ignition);
    add('charging', '', charging);
    return reconstruct(history, entities, { battery_kwh: 50 }, start, start + 3600000).trips;
  };
  for (const state of ['idle', 'charge_complete', 'charge_canceled', 'stop_charging'])
    assert.equal(drive([[0, state]]).length, 1, state);
  for (const state of ['charging', 'hot_charging', 'charge_complete']) {
    const trips = drive([[0, state], [600, 'idle']]);
    assert.equal(trips.length, 1, state + ' ends with ignition-on');
    assert.equal(trips[0].distance, 10);
  }
  for (const state of ['charging', 'hot_charging']) assert.equal(drive([[0, state]]).length, 0, state);
  // Without a known parked state the start of the drive is unknown.
  assert.equal(drive([[0, 'charging'], [600, 'idle']], [[0, 'on'], [1200, 'off']]).length, 0);
});

test('Condition updates the reading age without rebuilding the card and reuses painted artwork', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) });
  const { elements, context } = runtime();
  context.Date = Date;
  runInContext(bundle, context);
  const card = new (elements.get(names[1]))();
  const diag = { textContent: '' };
  let html = '', writes = 0;
  card.shadowRoot = {
    get innerHTML() { return html; },
    set innerHTML(value) { html = value; writes++; },
    querySelector: selector => selector === '.diag' ? diag : null
  };
  const hass = carlinkoFixture([['sensor.demo_last_reading', 'last_reading', new Date().toISOString()], ['lock.demo_lock', 'lock', 'locked']]);
  const paints = [];
  card.applyPaint = (...args) => paints.push(args);
  card.setConfig({ vehicle_model: model, vehicle_colour: 'black', stale_after_minutes: 2 });
  card.hass = hass;
  assert.equal(writes, 1);
  assert.match(html, /Last Reading 0 s Ago/);
  t.mock.timers.tick(5000);
  card.hass = hass;
  assert.equal(writes, 1);
  assert.equal(diag.textContent, 'Last Reading 5 s Ago');
  assert.equal(paints.length, 1);
  const [hex, night, image] = paints[0];
  card._packPaint = { image, hex, night, url: 'data:painted' };
  hass.states['lock.demo_lock'].state = 'unlocked';
  card.hass = hass;
  assert.equal(writes, 2);
  assert.match(html, /<img class="car"[^>]*src="data:painted"/);
  assert.equal(paints.length, 1);
  t.mock.timers.tick(120000);
  card.hass = hass;
  assert.equal(writes, 3);
  assert.match(html, /diag warning".*Data May Be Stale · Last Reading 2 min Ago/);
});

test('Trips shows distance and duration without a battery capacity', async () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  const card = new (elements.get(names[2]))();
  const now = Date.now();
  const rows = (id, unit, values) => values.map(([minutes, state]) => ({ entity_id: id, state: String(state),
    attributes: { unit_of_measurement: unit }, last_changed: new Date(now + minutes * 60000).toISOString() }));
  const hass = carlinkoFixture([
    ['sensor.demo_odometer', 'odometer', '112', 'km'], ['sensor.demo_speed', 'speed', '0', 'km/h'],
    ['sensor.demo_battery_level', 'battery', '72', '%'], ['binary_sensor.demo_ignition', 'ignition', 'off'],
    ['sensor.demo_charging_status', 'charging_status', 'idle']
  ]);
  let calls = 0;
  hass.callApi = async () => { calls++; return [
    rows('sensor.demo_odometer', 'km', [[-40, 100], [-15, 112]]), rows('sensor.demo_speed', 'km/h', [[-40, 0], [-29, 50], [-15, 0]]),
    rows('sensor.demo_battery_level', '%', [[-40, 76], [-15, 72]]), rows('binary_sensor.demo_ignition', '', [[-40, 'off'], [-30, 'on'], [-15, 'off']]),
    rows('sensor.demo_charging_status', '', [[-40, 'idle']])
  ]; };
  card.setConfig({ history_days: 1 });
  card.hass = hass;
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(calls, 1);
  const html = card.shadowRoot.innerHTML;
  assert.doesNotMatch(html, /in the card editor/);
  assert.match(html, /Distance<\/div><div class="value">12\.0/);
  assert.match(html, /Consumption<\/div><div class="value">–/);
  assert.match(html, /Duration<\/div><div class="value">15/);
});

test('Trips keeps a drive whose charging status updates after ignition-on', () => {
  const { context } = runtime();
  runInContext(bundle, context);
  const { reconstruct } = context.module.exports;
  const entities = { odometer: 'sensor.odo', speed: 'sensor.speed', soc: 'sensor.soc', ignition: 'binary_sensor.ignition', charging: 'sensor.status' };
  const start = Date.UTC(2026, 0, 1);
  const drive = (charging, overrides = {}) => {
    const series = {
      odometer: [[0, 100], [900, 105], [1200, 110]], speed: [[0, 0], [630, 60], [900, 61], [1195, 0]],
      soc: [[0, 80], [1200, 76]], ignition: [[0, 'off'], [600, 'on'], [1200, 'off']], charging, ...overrides
    };
    const units = { odometer: 'km', speed: 'km/h', soc: '%' };
    const history = Object.fromEntries(Object.entries(series).map(([key, rows]) => [entities[key], rows.map(([seconds, state]) =>
      ({ t: start + seconds * 1000, state: String(state), attributes: { unit_of_measurement: units[key] } }))]));
    return reconstruct(history, entities, { battery_kwh: 50 }, start, start + 3600000).trips;
  };
  // Status changes before moving: the trip starts when charging ends.
  let trips = drive([[0, 'charging'], [610, 'idle']]);
  assert.equal(trips.length, 1);
  assert.equal(trips[0].distance, 10);
  assert.equal(trips[0].duration, 590);
  // Status changes while already moving: the trip starts at the first movement.
  trips = drive([[0, 'charging'], [700, 'idle']]);
  assert.equal(trips.length, 1);
  assert.equal(trips[0].distance, 10);
  assert.equal(trips[0].duration, 570);
  assert.equal(trips[0].consumption, 20);
  assert.equal(trips[0].confidence.duration, 'reduced');
  // Sitting in a charging car is not a trip, nor is time after an unknown state.
  assert.equal(drive([[0, 'charging'], [610, 'idle']], { odometer: [[0, 100]], speed: [[0, 0]] }).length, 0);
  assert.equal(drive([[0, 'charging'], [605, 'unavailable'], [610, 'idle']]).length, 0);
  assert.equal(drive([[0, 'charging'], [610, 'idle']], { ignition: [[0, 'on'], [1200, 'off']] }).length, 0);
  assert.equal(drive([[0, 'charging']]).length, 0);
});

test('Vehicle uses the optional scene for an unknown location without claiming a location', () => {
  const { elements, context } = runtime();
  runInContext(bundle, context);
  const hass = carlinkoFixture([['sensor.demo_battery_level', 'battery', '91', '%'], ['binary_sensor.demo_charging', 'charging', 'off'], ['sensor.demo_charging_status', 'charging_status', 'idle']]);
  const src = (config, home) => {
    const card = new (elements.get(names[0]))();
    card.setConfig({ vehicle_model: model, ...config });
    card.hass = home ? { ...hass, states: { ...hass.states, 'sensor.place': { state: home } } } : hass;
    const html = card.shadowRoot.innerHTML;
    if (!home) assert.match(html, /Parked · Location Unknown/);
    return html.match(/<img[^>]+src="([^"]+)"/)?.[1];
  };
  for (const value of [undefined, 'none', 'invalid']) assert.equal(src({ unknown_location_scene: value }), undefined);
  assert.equal(src({ unknown_location_scene: 'home' }), j5Asset('car-day'));
  assert.equal(src({ unknown_location_scene: 'away' }), j5Asset('town-day'));
  assert.equal(src({ unknown_location_scene: 'home', location: 'sensor.place' }, 'not_home'), j5Asset('town-day'));
});

test('all cards share one discovery table for ha-carlinko entities', () => {
  const { context } = runtime();
  runInContext(packPrelude + '\nglobalThis.discovery = vehicleDiscovery;\n}', context);
  const { registry, matches, resolve, vehicles } = context.discovery;
  const hass = carlinkoFixture([
    ['sensor.demo_wltp_range', 'wltp_range'], ['sensor.demo_12v_battery', 'volt12'], ['sensor.demo_battery_level', 'battery'],
    ['binary_sensor.demo_charging', 'charging'], ['sensor.demo_charging_status', 'charging_status'],
    ['binary_sensor.demo_window_front_left', 'window_front_left'], ['cover.demo_window_front_left', 'window_front_left'],
    ['sensor.demo_custom_odometer', undefined]
  ]);
  const entries = registry(hass);
  const first = (role, exact) => matches(entries, role, exact)[0];
  assert.equal(first('battery'), 'sensor.demo_battery_level');
  assert.equal(first('voltage'), 'sensor.demo_12v_battery');
  assert.equal(first('range'), undefined);
  assert.equal(first('charging_activity'), 'sensor.demo_charging_status');
  assert.equal(first('window_front_left'), 'cover.demo_window_front_left');
  assert.equal(first('odometer'), 'sensor.demo_custom_odometer');
  assert.equal(first('odometer', true), undefined);
  assert.deepEqual(Array.from(vehicles(entries, ['battery'])), ['demo']);
  assert.equal(resolve(hass, { entities: { soc: 'sensor.other' } }, { soc: 'battery' }).out.soc, 'sensor.other');
});

// Enough DOM to render cards and editors, with every text that lacks a translation recorded.
function localizedRuntime() {
  const { elements, context } = runtime();
  const node = section => ({
    section, dataset: { section }, style: {}, listeners: {}, append() {}, replaceChildren() {}, setAttribute() {},
    addEventListener(type, listener) { this.listeners[type] = listener; },
    querySelector: () => node(), querySelectorAll: () => []
  });
  context.HTMLElement = class {
    attachShadow() {
      const nodes = new Map();
      this.shadowRoot = {
        innerHTML: '', addEventListener() {},
        querySelector: selector => {
          if (selector === '.car' || selector === '.hero img') return null;
          if (!nodes.has(selector)) nodes.set(selector, node());
          return nodes.get(selector);
        },
        querySelectorAll() {
          return this.forms ||= [...this.innerHTML.matchAll(/<ha-form data-section="(\w+)"/g)].map(match => node(match[1]));
        }
      };
    }
    dispatchEvent() {}
  };
  context.CustomEvent = class { constructor(type, init) { Object.assign(this, { type }, init); } };
  context.setTimeout = () => 0;
  context.clearTimeout = () => {};
  context.document.createElement = tag => Object.assign(node(), { tag });
  context.missing = new Set();
  const lookup = 'entries && Object.hasOwn(entries, text) ? entries[text] : text';
  assert.ok(bundle.includes(lookup));
  runInContext(bundle.replace(lookup, 'entries && Object.hasOwn(entries, text) ? entries[text] : (entries && missing.add(text), text)'), context);
  return { elements, context };
}
const spanish = { language: 'es-419', number_format: 'decimal_comma' };
const localizedHass = (rows, locale = spanish) => {
  const entities = {}, states = {};
  for (const [key, state, unit_of_measurement] of rows) {
    const domain = /^(door_|ignition|charging$|at_home)/.test(key) ? 'binary_sensor' : /^(window_|liftgate|sunroof)/.test(key) ? 'cover' :
      { lock: 'lock', ac: 'climate' }[key] || 'sensor';
    const id = domain + '.' + key;
    entities[id] = { device_id: 'demo', platform: 'carlinko', translation_key: key };
    states[id] = { state, attributes: { unit_of_measurement } };
  }
  return { entities, states, locale, callApi: async () => [] };
};
const wheels = ['front_left', 'front_right', 'rear_left', 'rear_right'];
const vehicleRows = (changes = {}) => Object.entries({
  battery: ['80.4', '%'], battery_range: ['300', 'km'], consumption: ['14.7', 'kWh/100km'], speed: ['0', 'km/h'],
  odometer: ['1000', 'km'], charging_status: ['idle'], charging: ['off'], ignition: ['off'], at_home: ['on'],
  lock: ['locked'], liftgate: ['closed'], volt12: ['12.6', 'V'], last_reading: [new Date().toISOString()],
  ...Object.fromEntries(wheels.flatMap(wheel => [
    ['door_' + wheel, ['off']], ['window_' + wheel, ['closed']],
    ['tyre_' + wheel + '_pressure', ['2.5', 'bar']], ['tyre_' + wheel + '_temperature', ['25', '°C']]
  ])), ...changes
}).filter(([, value]) => value).map(([key, value]) => [key, ...value]);

test('cards follow the user language, number format and custom titles', () => {
  const { elements, context } = localizedRuntime();
  const draw = (index, config, rows, locale) => {
    const card = new (elements.get(names[index]))();
    card.setConfig(config);
    card.hass = localizedHass(rows, locale);
    return { card, html: () => card.shadowRoot.innerHTML };
  };
  const vehicle = draw(0, { show_title: true, battery_kwh: 60, show_energy: true }, vehicleRows());
  for (const text of ['Resumen del vehículo', 'Estacionado · En casa', '80% de batería', '80,4% de batería', '14,7', 'Quedan 48,2 kWh'])
    assert.ok(vehicle.html().includes(text), text);
  vehicle.card.hass = { ...vehicle.card._hass, locale: { language: 'en' } };
  assert.ok(vehicle.html().includes('Parked · Home') && vehicle.html().includes('14.7'));

  const condition = draw(1, {}, vehicleRows({ door_front_left: ['on'], door_rear_left: ['on'], lock: ['unlocked'] }));
  for (const text of ['Estado del vehículo', '2 puertas abiertas', 'Ventanas cerradas', 'Desbloqueado', '12,6 V', 'Puerta trasera izquierda abierta', 'Última lectura hace'])
    assert.ok(condition.html().includes(text), text);
  const named = draw(1, { name: 'Mi auto' }, vehicleRows());
  assert.ok(named.html().includes('Mi auto') && !named.html().includes('Estado del vehículo'));

  const trips = draw(2, { labels: { distance: 'Km' } }, vehicleRows());
  for (const text of ['Viajes del vehículo', 'Viajes recientes', '>Km<', 'No hay viajes completados.']) assert.ok(trips.html().includes(text), text);
  const untranslated = draw(1, {}, vehicleRows(), { language: 'de', number_format: 'language' });
  assert.ok(untranslated.html().includes('Vehicle Condition') && untranslated.html().includes('12,6 V'));
  assert.deepEqual([...context.missing], []);
});
test('both vehicle cards show the sunroof', () => {
  const { elements, context } = localizedRuntime();
  const html = (index, state, config = {}) => {
    const card = new (elements.get(names[index]))();
    card.setConfig(config);
    card.hass = localizedHass(vehicleRows(state ? { sunroof: [state] } : {}), { language: 'en' });
    return card.shadowRoot.innerHTML.replace(/<style>[\s\S]*?<\/style>/g, '');
  };
  assert.match(html(0, 'open'), /data-e="cover\.sunroof"[^>]*>.*?Sunroof Open/);
  assert.doesNotMatch(html(0, 'closed'), /Sunroof/);
  assert.match(html(1, 'open'), /class="roof-marker" data-e="cover\.sunroof"/);
  assert.match(html(1, 'closed'), /Sunroof Closed/);
  assert.match(html(1, 'unavailable'), /Sunroof Unknown/);
  assert.doesNotMatch(html(1, 'closed'), /roof-marker/);
  assert.doesNotMatch(html(1, 'closed', { display: { sunroof: 'warnings' } }), /Sunroof/);
  assert.doesNotMatch(html(1, 'open', { display: { sunroof: 'hidden' } }), /unroof/);
  assert.doesNotMatch(html(1, null), /Sunroof/);
  assert.doesNotMatch(html(1, 'open'), /Window Open/);
  assert.deepEqual([...context.missing], []);
});
test('every card state and editor field has a Spanish translation', async () => {
  const { elements, context } = localizedRuntime();
  const unknown = ['unknown'];
  const charging = { charging: ['on'], charging_status: ['charging'], charging_connector: ['dc_fast'], charge_power: ['50', 'kW'], charging_remaining: ['1', 'h'] };
  const scenarios = [{}, charging, { speed: ['40', 'km/h'] }, { ignition: ['on'] }, { at_home: ['off'] }, { at_home: unknown },
    { charging_connector: ['ac_slow'], charging_status: ['charge_complete'] }, { charging_connector: ['ac_slow'] },
    { charging_connector: ['ac_slow'], charging: unknown, charging_status: unknown }, { charging: unknown, charging_status: unknown },
    { battery: unknown }, { battery: null }, { last_reading: unknown }, { last_reading: ['2020-01-01T00:00:00Z'] },
    { lock: ['unlocked'], liftgate: ['open'], sunroof: ['open'], ac: ['cool'], door_front_left: ['on'], window_front_left: ['open'], window_rear_left: ['open'] },
    { lock: unknown, liftgate: unknown, sunroof: unknown, ac: ['off'], volt12: unknown, door_front_left: unknown, window_front_left: unknown },
    ...['normal', 'insufficient', 'incompatible', 'under_inflated', 'unknown'].map(state =>
      Object.fromEntries(wheels.flatMap(wheel => [['tyre_' + wheel + '_pressure', null], ['tyre_' + wheel + '_state', [state]]])))];
  for (const changes of scenarios) {
    for (const [index, config] of [[0, { show_title: true, show_diagnostics: true, stale_after_minutes: 5 }], [1, { show_location: true, stale_after_minutes: 5 }], [2, {}]]) {
      const card = new (elements.get(names[index]))();
      card.setConfig(config);
      card.hass = localizedHass(vehicleRows(changes));
      await new Promise(resolve => setImmediate(resolve));
      card.render?.();
      // A placeholder that reaches the page means a value was not passed.
      assert.doesNotMatch(card.shadowRoot.innerHTML.replace(/<style>[\s\S]*?<\/style>/g, ''), /\{\w+\}/);
    }
  }
  const configs = [{}, { range_method: 'external', charger_power: 'sensor.wall', volts: 'sensor.volts', location: 'sensor.place' }, { range_method: 'fixed' },
    { vehicle_model: 'jaecoo_j5_ev', vehicle_colour: 'custom', entities: { battery: 'sensor.gone', soc: 'sensor.gone', lock: null } }];
  for (const name of names) for (const config of configs) {
    const editor = new (elements.get(name + '-editor'))();
    editor.setConfig(config);
    editor.hass = localizedHass(vehicleRows());
    assert.ok(editor.shadowRoot.forms.every(form => form.schema.length), name);
  }
  // Units and model names stay as they are.
  assert.deepEqual([...context.missing].sort(), ['Chery Q EV', 'Jaecoo J5 EV', 'bar', 'kPa', 'km', 'km/h', 'mph', 'psi', '°C', '°F'].sort());
});
