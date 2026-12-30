// Vehicle entities shared by every card. Each card asks for the roles it needs.
const vehicleDiscovery = (() => {
  const positions = ['front_left', 'front_right', 'rear_left', 'rear_right'];
  const short = ['fl', 'fr', 'rl', 'rr'];
  const role = (domains, aliases, keys = []) => ({ domains, aliases, keys });
  const sensor = ['sensor'], state = ['binary_sensor', 'sensor', 'switch'], opening = ['cover', 'binary_sensor', 'sensor'];

  // aliases match a translation key, an entity ID or its suffix, in order of preference.
  // keys match a translation key only, for names that are ambiguous as a suffix:
  // 'battery' would also match a 12 V battery, and 'range' a WLTP range.
  const roles = {
    battery: role(sensor, ['battery_level', 'battery_pct', 'soc', 'battery_soc', 'state_of_charge', 'traction_battery_soc', 'battery_percentage'], ['battery']),
    range: role(sensor, [], ['battery_range', 'range', 'electric_range']),
    consumption: role(sensor, [], ['consumption', 'power_consumption', 'energy_consumption']),
    energy_left: role(sensor, [], ['energy_left', 'remaining_energy']),
    charge_power: role(sensor, [], ['charge_power', 'charging_power']),
    charge_remaining: role(sensor, [], ['charging_remaining', 'charge_remaining', 'charging_time_remaining']),
    connector: role(sensor, [], ['charging_connector', 'connector_type', 'charging_type']),
    charging: role(['binary_sensor'], [], ['charging', 'is_charging']),
    charging_status: role(sensor, [], ['charging_status', 'charge_status']),
    // Prefers the detailed status, because a charging binary sensor can mean connected.
    charging_activity: role(state, ['charging_status', 'charging_state', 'is_charging', 'charging', 'charge_status', 'charge_state']),
    plugged_in: role(['binary_sensor'], [], ['plugged_in', 'charging_connected']),
    at_home: role(['binary_sensor'], [], ['at_home']),
    location: role(['binary_sensor', 'device_tracker', 'sensor'], ['at_home', 'ble_at_home', 'home_away', 'location']),
    speed: role(sensor, ['speed', 'vehicle_speed', 'current_speed']),
    moving: role(['binary_sensor'], [], ['moving']),
    ignition: role(state, ['ignition', 'ignition_state', 'ignition_status', 'hv_ready', 'vehicle_ready', 'ready', 'power_state']),
    hv_state: role(sensor, [], ['hv_state']),
    odometer: role(sensor, ['odometer', 'total_mileage', 'total_distance', 'mileage']),
    last_reading: role(sensor, ['last_reading', 'last_update', 'last_updated']),
    lock: role(['lock', 'binary_sensor', 'sensor'], ['lock', 'door_lock', 'central_lock', 'vehicle_lock', 'lock_status']),
    boot: role(opening, ['liftgate', 'boot', 'trunk', 'tailgate', 'boot_open', 'trunk_open']),
    sunroof: role(opening, ['sunroof', 'sun_roof', 'moonroof', 'sunroof_open']),
    climate: role(['climate', 'binary_sensor', 'switch', 'sensor'], ['climate', 'ac', 'air_con', 'air_conditioning', 'ac_compressor']),
    voltage: role(sensor, ['volt12', '12v_battery', 'battery_12v_voltage', '12v_battery_voltage', 'auxiliary_battery_voltage', 'battery_voltage', '12v_voltage', 'aux_battery_voltage', 'low_voltage_battery', 'low_voltage_battery_voltage', 'battery_12v']),
    doors: role(opening, ['door', 'doors', 'door_open', 'doors_open']),
    door_driver: role(opening, [], ['door_driver']),
    door_passenger: role(opening, [], ['door_passenger']),
    windows: role(opening, ['windows', 'window', 'windows_open', 'window_open'])
  };
  positions.forEach((p, i) => {
    const q = short[i], reversed = p.split('_').reverse().join('_');
    const tyre = (name, extra = []) => role(sensor, [
      'tyre_' + name + '_' + p, 'tire_' + name + '_' + p, ...extra.flatMap(x => ['tyre_' + x + '_' + p, 'tire_' + x + '_' + p]),
      p + '_tyre_' + name, p + '_tire_' + name, name + '_' + p, 'tyre_' + p + '_' + name, 'tire_' + p + '_' + name,
      'tyre_' + name + '_' + q, 'tire_' + name + '_' + q, 'tpms_' + p + '_' + name,
      'tyre_' + name + '_' + reversed, 'tire_' + name + '_' + reversed, p + '_' + name
    ]);
    roles['pressure_' + p] = tyre('pressure');
    roles['temperature_' + p] = tyre('temperature', ['temp']);
    roles['tyre_state_' + p] = role(sensor, ['tyre_' + p + '_state', 'tire_' + p + '_state', 'tyre_' + p + '_status', 'tire_' + p + '_status']);
    roles['door_' + p] = role(opening, ['door_' + p, p + '_door', 'door_' + q, 'door_' + reversed, p + '_door_open', ...(['door_driver_left', 'door_driver_right'][i] ? [['door_driver_left', 'door_driver_right'][i]] : [])]);
    roles['window_' + p] = role(opening, ['window_' + p, p + '_window', 'window_' + q, 'window_' + reversed, p + '_window_open']);
  });

  const clean = value => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

  function registry(hass) {
    return Object.entries(hass.entities || {}).map(([id, entry]) => {
      const entity_id = entry.entity_id || id, [domain, name] = entity_id.split('.');
      return { entity_id, domain, name: clean(name), key: clean(entry.translation_key), device_id: entry.device_id,
        disabled: !!entry.disabled_by, carlinko: /car[_-]?linko/i.test(entry.platform || '') };
    }).filter(entry => !entry.disabled);
  }

  // Every match for a role, best first. With exact, only translation keys count.
  function matches(entries, name, exact = false) {
    const { domains, aliases, keys } = roles[name];
    const pool = domains.flatMap(domain => entries.filter(entry => entry.domain === domain));
    const found = keys.flatMap(key => pool.filter(entry => entry.key === key));
    for (const alias of aliases) {
      found.push(...pool.filter(entry => entry.key === alias));
      if (!exact) found.push(...pool.filter(entry => entry.name === alias || entry.name.endsWith('_' + alias)));
    }
    return [...new Set(found.map(entry => entry.entity_id))];
  }

  // CarLinko devices that have at least one of the roles.
  function vehicles(entries, names, exact = false) {
    const own = entries.filter(entry => entry.carlinko && entry.device_id);
    const ids = new Set(names.flatMap(name => matches(own, name, exact)));
    return [...new Set(own.filter(entry => ids.has(entry.entity_id)).map(entry => entry.device_id))];
  }

  // wanted maps each card field to a role. Configured entities always win.
  function resolve(hass, config, wanted) {
    const entries = registry(hass), found = vehicles(entries, Object.values(wanted));
    const explicit = config.device || config.device_id;
    const device = explicit || (found.length === 1 ? found[0] : null);
    const pool = device ? entries.filter(entry => entry.device_id === device) : [];
    const out = {};
    for (const [field, name] of Object.entries(wanted)) {
      const id = Object.hasOwn(config.entities || {}, field) ? config.entities[field] : matches(pool, name)[0];
      if (id !== undefined || Object.hasOwn(config.entities || {}, field)) out[field] = id;
    }
    return { out, device, multiple: !explicit && found.length > 1 };
  }

  return { positions, registry, matches, vehicles, resolve };
})();
