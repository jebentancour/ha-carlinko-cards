// Run from the repository root with Playwright available and MDI SVGs in MDI_DIR.
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const { bundleUrl, openDistPage } = require('./dist-page.cjs');

const icons = {};
for (const name of ['refresh', 'car-door', 'car-door-lock', 'car-back', 'window-open-variant', 'lock-open-variant', 'fan', 'lock', 'map-marker']) {
  icons[name] = readFileSync(process.env.MDI_DIR + '/' + name + '.svg', 'utf8');
}
const jaecoo = process.argv.includes('--jaecoo');

async function render(page, kind, variant) {
  await openDistPage(page);
  await page.setContent('<!doctype html><style>body{margin:16px;background:#151719;color:#eee;font:15px system-ui}main{width:408px}</style><main></main>');
  await page.addScriptTag({ url: bundleUrl, type: 'module' });
  await page.evaluate(({ kind, variant, icons, jaecoo }) => {
    Date.now = () => Date.UTC(2026, 5, 18, 17, 20);
    customElements.define('ha-icon', class extends HTMLElement {
      connectedCallback() {
        const svg = icons[this.getAttribute('icon')?.split(':')[1]];
        if (!svg) return;
        const root = this.attachShadow({ mode: 'open' });
        root.innerHTML = '<style>:host{display:inline-flex;width:var(--mdc-icon-size,18px);height:var(--mdc-icon-size,18px);vertical-align:middle}svg{width:100%;height:100%;fill:currentColor}</style>' + svg;
      }
    });
    const states = {}, entities = {};
    const add = (key, state, unit, domain = 'sensor') => {
      const id = domain + '.demo_' + key;
      entities[key] = id;
      states[id] = { state: String(state), attributes: { unit_of_measurement: unit } };
      return id;
    };
    const night = variant.includes('night');
    states['sun.sun'] = { state: night ? 'below_horizon' : 'above_horizon' };
    const hass = { states, themes: { darkMode: true }, config: { time_zone: 'UTC' } };
    let config;
    if (kind === 'car') {
      const ac = variant.startsWith('ac') || variant === 'idle', dc = variant === 'dc';
      add('battery', 72, '%'); add('range', 196, 'km');
      add('at_home', (jaecoo ? variant.startsWith('away') : night) || dc || variant === 'driving' ? 'off' : 'on', null, 'binary_sensor');
      add('charging', variant.startsWith('ac') || dc ? 'on' : 'off', null, 'binary_sensor');
      add('connector', ac ? 'ac' : dc ? 'dc' : 'disconnected');
      add('speed', variant === 'driving' ? 68 : 0, 'km/h');
      add('last_reading', new Date(Date.now() - 180000).toISOString());
      add('consumption', 14.8, 'kWh/100km'); add('since_charge', 15.4, 'kWh/100km'); add('week', 16.1, 'kWh/100km');
      if (ac) { add('charger_power', variant === 'idle' ? 0.05 : 7.2, 'kW'); add('volts', 230, 'V'); }
      if (dc) add('charge_power', 38, 'kW');
      if (ac || dc) add('charge_remaining', dc ? 12 : 49, 'min');
      if (variant === 'home') entities.doors = [add('driver_door', 'on', null, 'binary_sensor')];
      config = { entities, battery_kwh: 42.5, show_energy: true, show_diagnostics: true, derive_amps: true, target_soc: 90,
        vehicle_colour: ['purple', 'blue', 'custom'].includes(variant) ? variant : 'cream', custom_colour: '#176753',
        consumption_tiles: [['consumption', 'Last 50 km'], ['since_charge', 'Since Charge'], ['week', 'Last 7 Days']].map(([key, name]) => ({entity: entities[key], name, decimals: 1})) };
    } else if (kind === 'condition') {
      const warnings = variant === 'warnings' || jaecoo && variant==='day';
      for (const [index, position] of ['front_left', 'front_right', 'rear_left', 'rear_right'].entries()) {
        add('pressure_' + position, warnings && index === 0 ? 174 : 229 + index * 2, 'kPa');
        add('temperature_' + position, 28 + index, '°C');
        add('door_' + position, warnings && index === 0 ? 'on' : 'off', null, 'binary_sensor');
        add('window_' + position, warnings && index === 3 ? 'on' : 'off', null, 'binary_sensor');
      }
      add('boot', warnings ? 'on' : 'off', null, 'binary_sensor');
      add('lock', warnings ? 'unlocked' : 'locked', null, 'lock');
      add('voltage', warnings ? 11.7 : 12.6, 'V');
      config = { entities, background: variant === 'studio' || variant === 'custom' ? 'studio' : 'auto',
        vehicle_colour: variant === 'custom' ? 'custom' : 'white', custom_colour: '#155bb4',
        thresholds: { pressure_low: 2, pressure_critical_low: 1.8, voltage_low: 12 } };
    } else {
      const series = {};
      for (const [key, unit, initial] of [['odometer','km',1742], ['speed','km/h',0], ['soc','%',87], ['ignition',null,'off'], ['charging',null,'off']]) {
        add(key, initial, unit, unit ? 'sensor' : 'binary_sensor');
        series[key] = [[-7500, initial]];
      }
      let odo = 1742, soc = 87;
      for (const [index, distance] of [9, 16, 7, 21, 12].entries()) {
        const start = -6000 + 1300 * index;
        const delayed = index === 4 && variant === 'reduced';
        series.ignition.push([start + (delayed ? 1 : 0), 'on'], [start + distance + 1, 'off']);
        if (delayed) series.odometer.push([start, odo + 2]);
        for (let minute = 0; minute < distance; minute += 2) series.speed.push([start + minute, minute % 4 ? 61 : 59]);
        odo += distance;
        soc -= Math.ceil(distance / 3);
        series.odometer.push([start + distance, odo]);
        series.soc.push([start + distance, soc]);
        series.speed.push([start + distance, 0]);
      }
      if (variant === 'current') {
        series.ignition.push([-11, 'on']); series.speed.push([-11,58],[-8,62],[-4,56]);
        series.odometer.push([-2,odo+9]); series.soc.push([-2,soc-3]);
      }
      hass.callApi = async () => Object.entries(series).map(([key, rows]) => rows.map(([minutes, state]) => ({
        entity_id: entities[key], state: String(state), attributes: states[entities[key]].attributes,
        last_changed: new Date(Date.now() + minutes * 60000).toISOString()
      })));
      config = { entities, battery_kwh: 42.5, history_days: 7, recent_trip_count: 5 };
    }
    if (jaecoo) {
      config.vehicle_model = 'jaecoo_j5_ev';
      config.vehicle_colour = variant.startsWith('custom') ? 'custom' : 'original';
      config.custom_colour = kind==='car' ? '#103771' : '#155bb4';
      config.name = 'Jaecoo J5 EV';
      config.show_title = true;
    }
    if (kind === 'car' && !jaecoo) {
      config.show_title = true;
      config.name = 'Chery Q EV';
    }
    const card = document.createElement('chery-' + kind + '-card');
    card.setConfig(config);
    document.querySelector('main').append(card);
    card.hass = hass;
  }, { kind, variant, icons, jaecoo });
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
  try {
    const page = await browser.newPage({ viewport: { width: 440, height: 1050 }, deviceScaleFactor: 2, timezoneId: 'UTC' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const groups = jaecoo ? {
      car: {home:'Parked · Home', 'home-night':'Parked · Home', 'away-day':'Parked · Away',
        'ac-night':'Charging · AC · Home', driving:'On the Road', 'custom-night':'Parked · Home'},
      condition: {day:'Window Open', night:'Front Left', studio:'Front Left', custom:'Front Left'}
    } : {
      car: { home: 'Door Open', 'away-night': 'Parked · Away', ac: 'Range Added', idle: 'Plugged In · Not Charging', dc: 'Charging · DC', driving: 'On the Road', purple: 'Parked', blue: 'Parked', custom: 'Parked' },
      condition: { day: 'Front Left', night: 'Front Left', studio: 'Front Left', custom: 'Front Left', warnings: 'Window Open' },
      trips: { completed: 'Completed', current: 'In Progress', reduced: '~' }
    };
    for (const [kind, variants] of Object.entries(groups)) {
      for (const [variant, expected] of Object.entries(variants)) {
        await render(page, kind, variant);
        const card = page.locator('chery-' + kind + '-card');
        await card.locator('ha-card').waitFor();
        const content = await card.locator('ha-card').innerText();
        assert.ok(content.toLowerCase().includes(expected.toLowerCase()), kind + '/' + variant + ': ' + content);
        if (kind === 'trips') assert.equal(await card.locator('tbody tr').count(), 5);
        if (kind === 'car' && (variant.startsWith('custom') || ['purple','blue'].includes(variant))) await card.locator('canvas').waitFor();
        await card.evaluate(async el => { await Promise.all([...el.shadowRoot.querySelectorAll('img')].map(img => img.decode())); });
        if (kind === 'condition' && variant === 'custom') await card.locator('img[src^="data:image/png"]').waitFor();
        // Extend the capture below the card with the host background. Shared
        // overview images use the same canvas as their individual galleries.
        const bounds = await card.locator('ha-card').boundingBox();
        const charging = kind === 'car' && ['idle','ac','dc'].includes(variant);
        const j5Comparison = jaecoo && (kind === 'car' || variant === 'custom');
        const height = charging || j5Comparison ? 627 : 579;
        assert.equal(bounds.width, 408);
        assert.ok(bounds.height <= height, kind + '/' + variant + ' exceeds the gallery canvas');
        const png = await page.screenshot({ clip: { ...bounds, height }, animations: 'disabled' });
        execFileSync('convert', ['png:-', '-quality', '90', 'docs/screenshots/' + (jaecoo?'j5-':'') + kind + '-' + variant + '.webp'], { input: png });
        if (variant === 'completed') assert.equal(await card.locator('.title').innerText(), 'Vehicle Trips');
        await card.evaluate(el => {
          const config = { ...el._c, name: 'An exceptionally long dashboard title for a family vehicle', show_title: true };
          if (config.consumption_tiles) config.consumption_tiles[0].name = 'Consumption over the previous fifty kilometres';
          config.labels = { distance: 'Total distance travelled', avg_speed: 'Estimated average speed' };
          el.setConfig(config);
        });
        for (const width of [280, 320, 380, 480, 760]) {
          for (const dark of [false, true]) {
            const problems = await card.evaluate((el, { width, dark }) => {
              el.parentElement.style.width = width + 'px';
              el.style.setProperty('--ha-card-background', dark ? '#202020' : '#fff');
              el.style.setProperty('--primary-text-color', dark ? '#eee' : '#222');
              el.style.setProperty('--secondary-text-color', dark ? '#ccc' : '#555');
              el.style.setProperty('--secondary-background-color', dark ? '#333' : '#eee');
              el.hass = { ...el._hass, themes: { darkMode: dark } };
              const root = el.shadowRoot;
              const failures = [];
              for (const item of root.querySelectorAll('ha-card,.title,.tile,.value,.label,.unit,td,th,.tile-unit,.tile-label,.chip,.st')) {
                if (item.clientWidth && item.scrollWidth > item.clientWidth + 1) failures.push(item.className || item.tagName);
              }
              const tiles = [...root.querySelectorAll('.grid .tile')];
              if (el.localName === 'chery-trips-card' && (tiles.length !== 4 || new Set(tiles.map(t => t.offsetTop)).size !== 1)) failures.push('trip row');
              const status = root.querySelector('.st')?.getBoundingClientRect();
              const meter = root.querySelector('.mt')?.getBoundingClientRect();
              if (status && meter && status.bottom > meter.top && status.right > meter.left) failures.push('meter overlap');
              return failures;
            }, { width, dark });
            assert.deepEqual(problems, [], [kind, variant, width, dark, problems].join(' '));
          }
        }
      }
    }
    assert.deepEqual(errors, []);
    const count=Object.values(groups).reduce((total,scenes)=>total+Object.keys(scenes).length,0);
    console.log(count+' captures, '+count*10+' layout and theme checks passed');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
