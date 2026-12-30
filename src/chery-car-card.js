/* Chery car card for Home Assistant. Version 2.9, 27 Dec 2026. Free to use and change.
 * Pictures load from the same folder as this module. It loads nothing from the internet and sends nothing anywhere.
 * Entity-based, with CarLinko auto-discovery; no dependency on any analytics integration.
 * Setup and options: README.txt
 */
(() => {
  const BAD = new Set(['unknown','unavailable','none','null','',undefined,null]);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const norm = s => String(s ?? '').trim().toLowerCase();
  const num = v => v !== null && v !== undefined && String(v).trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
  const pos = v => v !== null && v > 0;
  const states = (v) => Array.isArray(v) ? v : v ? [v] : [];
  const ROLES={battery:'battery',range:'range',consumption:'consumption',energy_left:'energy_left',charge_power:'charge_power',
    charge_remaining:'charge_remaining',connector:'connector',charging:'charging',charging_status:'charging_status',plugged_in:'plugged_in',
    at_home:'at_home',speed:'speed',moving:'moving',ignition:'ignition',hv_state:'hv_state',odometer:'odometer',last_reading:'last_reading',
    lock:'lock',boot:'boot',sunroof:'sunroof',air_con:'climate'};
  const DOORS=['doors','door_driver','door_passenger',...vehicleDiscovery.positions.map(p=>'door_'+p)];
  const WINDOWS=['windows',...vehicleDiscovery.positions.map(p=>'window_'+p)];
  const OPTIONS=['charger_power','volts','amps','charged','message','toggle','location','range_entity','charge_target'];
  const MODES=['vehicle','external','consumption','fixed'];
  const POWER_MODES=['auto','vehicle','external','estimated'];
  const MILE=1.609344;

  // All calculations use km, kWh and hours internally. Missing or incompatible units stay unknown.
  function convert(v,u,type) {
    if(v===null) return null;
    u=norm(u).replace(/\s/g,'');
    const factors={
      distance:{km:1,mi:MILE,mile:MILE,miles:MILE,m:0.001},
      speed:{'km/h':1,'kmh':1,'kph':1,'mph':MILE,'mi/h':MILE,'m/s':3.6},
      power:{w:0.001,kw:1,mw:1000},
      energy:{wh:0.001,kwh:1,mwh:1000},
      duration:{s:1/3600,sec:1/3600,min:1/60,minutes:1/60,h:1,hr:1,hours:1,d:24},
      consumption:{'kwh/100km':1,'wh/km':0.1,'kwh/km':100,'kwh/100mi':1/MILE,'wh/mi':0.1/MILE,'kwh/mi':100/MILE}
    };
    if(type==='consumption' && ['km/kwh','mi/kwh'].includes(u)) return v>0 ? 100/v/(u==='mi/kwh'?MILE:1) : null;
    return Object.hasOwn(factors[type]||{},u)?v*factors[type][u]:null;
  }
  // Coordinates in the built-in artwork's 800 x 443 reference frame.
  const paintHex=c=>vehiclePacks.colour(c,'side');

  class CheryCarCard extends HTMLElement {
    applyPaint(pack,scene,pic,hex,night){
      const node=this.shadowRoot.querySelector('.hero img');
      if(!node||!hex){this._paint=null;return;}
      if(this._paint?.scene===scene && this._paint.hex===hex){node.replaceWith(this._paint.canvas);return;}
      const render=()=>{
        if(!node.naturalWidth||node.getRootNode()!==this.shadowRoot)return;
        try{
          const canvas=scene.mask?vehiclePacks.paint(node,scene.mask,hex,night):pack.paint(node,pic,hex);
          canvas.setAttribute('aria-hidden','true');
          this._paint={scene,hex,canvas};
          node.replaceWith(canvas);
        }catch(error){console.warn('Vehicle colour unavailable',error);}
      };
      if(node.complete)render();else node.addEventListener('load',render,{once:true});
    }
    constructor(){ super(); this.attachShadow({mode:'open'}); }
    setConfig(c){
      this._c=c||{}; this._sig=null; this._ents=null; this._all=null;
      if(this._c.range_method && !MODES.includes(this._c.range_method)) throw Error('Invalid range_method');
      if(this._c.power_source && !POWER_MODES.includes(this._c.power_source)) throw Error('Invalid power_source');
      if(this._c.charging_efficiency!==undefined && !(num(this._c.charging_efficiency)>0 && num(this._c.charging_efficiency)<=1)) throw Error('charging_efficiency must be >0 and <=1');
      if(this._c.target_soc!==undefined && !(num(this._c.target_soc)>0 && num(this._c.target_soc)<=100)) throw Error('target_soc must be >0 and <=100');
      if(this._c.battery_kwh!==undefined && !pos(num(this._c.battery_kwh))) throw Error('battery_kwh must be positive');
      if(this._c.full_range_km!==undefined && !(num(this._c.full_range_km)>=0)) throw Error('full_range_km must be non-negative');
      if(this._c.tiles!==undefined && !Array.isArray(this._c.tiles)) throw Error('tiles must be a list');
      if(this._c.consumption_tiles!==undefined && !Array.isArray(this._c.consumption_tiles)) throw Error('consumption_tiles must be a list');
      if(this._hass) this.hass=this._hass;
    }
    static getStubConfig(){return {};}
    static getConfigElement(){return document.createElement('chery-car-card-editor');}
    getCardSize(){return 7;}
    getGridOptions(){return {columns:12,min_columns:6};}
    set hass(h){
      this._hass=h;
      if(!this._all || this._ents!==h.entities){this._ents=h.entities;this.find();}
      const sig=JSON.stringify([localize.signature(h),this._e,this._doors,this._windows,this._all.map(id=>{let s=h.states[id];return s?[s.state,s.attributes?.unit_of_measurement,s.attributes?.friendly_name,s.attributes?.hvac_action]:null;}),Math.floor(Date.now()/60000)]);
      if(sig===this._sig)return;
      this._sig=sig;this.draw();
    }
    connectedCallback(){
      clearInterval(this._timer);this._timer=setInterval(()=>{if(this._hass)this.hass=this._hass;},60000);
      if(this._bound)return;this._bound=true;
      const act=ev=>{
        const t=ev.target.closest('[data-toggle]'), e=ev.target.closest('[data-e]');
        if(t)this._hass.callService('homeassistant',t.getAttribute('aria-checked')==='true'?'turn_off':'turn_on',{entity_id:t.dataset.toggle});
        else if(e?.dataset.e)this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:e.dataset.e},bubbles:true,composed:true}));
      };
      this.shadowRoot.addEventListener('click',act);
      this.shadowRoot.addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.matches('[data-e]:not(button)')){ev.preventDefault();act(ev);}});
    }
    disconnectedCallback(){clearInterval(this._timer);}
    find(){
      const own=this._c.entities||{};
      const reg=vehicleDiscovery.registry(this._hass).filter(e=>e.carlinko);
      const candidates=vehicleDiscovery.vehicles(reg,['battery'],true);
      const explicit=this._c.device||this._c.device_id;
      this._multiple=!explicit && candidates.length>1;
      const only=candidates.length===1 ? candidates[0] : null;
      const batteryDevice=reg.find(e=>e.entity_id===own.battery)?.device_id;
      const dev=this._device=explicit || (batteryDevice && batteryDevice!==only ? null : only);
      const mine=dev?reg.filter(e=>e.device_id===dev):[];
      // This card shows readings without a review step, so it trusts translation keys only.
      const pick=role=>vehicleDiscovery.matches(mine,role,true);
      this._e={};
      for(const [k,role] of Object.entries(ROLES))this._e[k]=Object.hasOwn(own,k)?own[k]:pick(role)[0];
      for(const k of OPTIONS)this._e[k]=Object.hasOwn(own,k)?own[k]:this._c[k];
      this._doors=Object.hasOwn(own,'doors')?states(own.doors):[...new Set(DOORS.flatMap(pick))];
      this._windows=Object.hasOwn(own,'windows')?states(own.windows):[...new Set(WINDOWS.flatMap(pick))];
      this._tiles=(this._c.tiles||[]).filter(t=>t&&typeof t.entity==='string');
      this._consumptionTiles=(this._c.consumption_tiles||[]).filter(t=>t&&typeof t.entity==='string'&&t.entity);
      this._all=[...new Set([...Object.values(this._e),...this._doors,...this._windows,...this._tiles.map(t=>t.entity),...this._consumptionTiles.map(t=>t.entity),'sun.sun'].filter(Boolean))];
    }
    state(id){return this._hass.states[id];}
    s(id){return this.state(id)?.state;}
    value(k){return this.s(this._e[k]);}
    ok(k){return !BAD.has(norm(this.value(k)));}
    n(k){return num(this.value(k));}
    unit(k){return this.state(this._e[k])?.attributes?.unit_of_measurement||'';}
    read(k,type){return convert(this.n(k),this.unit(k),type);}
    binary(k){const v=norm(this.value(k));return v==='on'?true:v==='off'?false:null;}
    location(){
      const use=this._e.location?'location':'at_home',s=norm(this.value(use));
      if(BAD.has(s))return 'unknown';
      if(s==='on'||s==='off'){const homeOn=use==='at_home'||this._c.location_on_means_home!==false;return (s==='on')===homeOn?'home':'away';}
      if(s==='home')return 'home';
      return 'away';
    }
    connector(){const s=norm(this.value('connector'));return ['ac','ac_slow','slow','ac (slow)'].includes(s)?'ac':['dc','dc_fast','fast','dc (fast)'].includes(s)?'dc':null;}
    isConsumptionTile(t){
      return t.entity===this._e.consumption||convert(1,this.state(t.entity)?.attributes?.unit_of_measurement,'consumption')!==null;
    }
    consumptionSpecs(){
      if(Array.isArray(this._c.consumption_tiles))return this._consumptionTiles;
      const legacy=this._tiles.filter(t=>this.isConsumptionTile(t));
      const id=this._e.consumption;
      return id&&!legacy.some(t=>t.entity===id)?[{entity:id,name:this._c.consumption_label||localize.translator(this._hass)('Primary'),decimals:1},...legacy]:legacy;
    }
    tileHtml(x,consumption=false){
      const st=this.state(x.entity),v=num(st?.state),dec=Number.isInteger(x.decimals)?Math.max(0,Math.min(6,x.decimals)):consumption?1:null;
      const val=BAD.has(norm(st?.state))?'–':v!==null&&dec!==null?localize.number(this._hass,v.toFixed(dec)):v!==null?localize.number(this._hass,st.state):st.state;
      const rawUnit=x.unit??st?.attributes?.unit_of_measurement??'';
      const unit=String(rawUnit).replace(/kwh\s*\/\s*100\s*(km|mi)/i,'kWh/100 $1');
      const label=x.name||st?.attributes?.friendly_name||x.entity;
      return `<div class="tile" data-e="${esc(x.entity)}" tabindex="0" role="button" aria-label="${esc(label+' '+val+' '+unit)}"><span class="soft tile-label" title="${esc(label)}">${x.icon?`<ha-icon icon="${esc(x.icon)}"></ha-icon> `:''}${esc(label)}</span><b class="tile-value">${esc(val)}</b><span class="tile-unit soft">${val==='–'?'':esc(unit)}</span></div>`;
    }
    isOpen(id){return ['on','open','opening','unlocked'].includes(norm(this.s(id)));}
    clock(h){const l=this._hass.locale||{},tz=l.time_zone==='server'?this._hass.config?.time_zone:undefined;return new Date(Date.now()+h*36e5).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:tz});}
    draw(){
      const E=this._e,C=this._c,T=localize.translator(this._hass),N=v=>localize.number(this._hass,v);
      const cardHeading=C.show_title===true?`<div class="title" role="heading" aria-level="2">${esc(C.name||T('Vehicle Overview'))}</div>`:'';
      if(!E.battery){this._h=null;this.shadowRoot.innerHTML='<style>'+CSS+'</style><ha-card>'+cardHeading+'<div style="padding:16px">'+T(this._multiple?'Multiple cars found. Select a vehicle device.':'No car found. Select a device or manually configure entities.battery.')+'</div></ha-card>';return;}
      const rawPct=this.n('battery'),pct=rawPct!==null&&rawPct>=0&&rawPct<=100?rawPct:null;
      const location=this.location(),connector=this.connector();
      const vehiclePower=this.read('charge_power','power'),wallPower=this.read('charger_power','power');
      const scope=C.charger_scope||'home',meterAllowed=connector!=='dc'&&(scope==='any'||location==='home');
      const threshold=pos(num(C.charging_threshold_kw))?num(C.charging_threshold_kw):0.3;
      const primary=this.binary('charging'),chargeStatus=norm(this.value('charging_status'));
      const stopped=['idle','charge_complete','charging_complete','complete','completed','charge_canceled','charge_cancelled','canceled','cancelled','stop_charging','stopping','not_charging','paused'].includes(chargeStatus);
      const active=['charging','hot_charging'].includes(chargeStatus);
      // A scoped dedicated AC wallbox can distinguish connected from actually
      // drawing power. Unknown/negative readings and ineligible meters never veto.
      const meterIdle=C.verify_charging_with_meter!==false&&connector==='ac'&&meterAllowed&&wallPower!==null&&wallPower>=0&&wallPower<threshold;
      const fallback=C.charging_power_fallback===true?(meterAllowed&&wallPower!==null?wallPower:vehiclePower):null;
      const charging=primary===false||stopped||meterIdle?false:primary===true||active?true:fallback!==null?fallback>=threshold:null;
      const isCharging=charging===true;
      const speed=this.read('speed','speed'),moving=this.binary('moving');
      const driving=!isCharging&&(moving===true||(speed!==null&&speed>0));
      const connectedReading=this.binary('plugged_in');
      const connected=isCharging||(!driving&&(connectedReading!==null?connectedReading:connector!==null));
      const complete=connected&&charging===false&&['charge_complete','charging_complete','complete','completed'].includes(norm(this.value('charging_status')));
      const ready=!driving&&!isCharging&&(this.binary('ignition')===true||norm(this.value('hv_state'))==='ready');
      const sizeConfigured=num(C.battery_kwh),energySensor=this.read('energy_left','energy');
      const energy=energySensor!==null&&energySensor>=0?energySensor:pos(sizeConfigured)&&pct!==null?sizeConfigured*pct/100:null;
      const size=pos(sizeConfigured)?sizeConfigured:pct>5&&energy>0?energy*100/pct:null;
      const consRaw=this.read('consumption','consumption'),cons=pos(consRaw)?consRaw:pos(num(C.fixed_consumption))?num(C.fixed_consumption):null;
      const rawOem=this.read('range','distance'),oem=rawOem!==null&&rawOem>=0?rawOem:null,method=C.range_method||(E.range_entity?'external':pos(num(C.full_range_km))?'fixed':'vehicle');
      const external=this.read('range_entity','distance');
      let km=method==='external'?external:method==='consumption'?(energy!==null&&cons!==null?energy*100/cons:null):method==='fixed'?(pct!==null&&pos(num(C.full_range_km))?pct*num(C.full_range_km)/100:null):oem;
      let source={vehicle:'Vehicle Estimate',external:'External Range',consumption:'Consumption Estimate',fixed:'Fixed Range'}[method];
      let rangeId=method==='external'?E.range_entity:method==='consumption'?E.consumption:method==='fixed'?E.battery:E.range;
      if(km!==null&&km<0)km=null;
      if(km===null&&method!=='vehicle'&&C.range_fallback!==false&&oem!==null){km=oem;source='Vehicle Estimate (Fallback)';rangeId=E.range;}
      if(km!==null&&km<0)km=null;
      const distUnit=C.distance_unit==='mi'?'mi':C.distance_unit==='km'?'km':norm(this.unit(method==='external'?'range_entity':'range'))==='mi'?'mi':'km';
      const d=v=>v===null?'–':String(Math.round(v/(distUnit==='mi'?MILE:1)));
      const remaining=this.read('charge_remaining','duration'),t=isCharging&&remaining>0&&remaining<48?remaining:null;
      const targetRead=this.n('charge_target'),target=targetRead!==null&&targetRead>0&&targetRead<=100?targetRead:num(C.target_soc)??100;
      const eff=num(C.charging_efficiency)??0.88;
      const guess=t&&pct!==null&&pos(size)&&target>pct?(target-pct)/100*size/t:null;
      let kw=null,powerKind=null,powerId=null;
      const meterValid=meterAllowed&&wallPower!==null&&wallPower>=threshold,vehicleValid=vehiclePower!==null&&vehiclePower>=threshold;
      const order={auto:['external','vehicle','estimated'],vehicle:['vehicle'],external:['external'],estimated:['estimated']}[C.power_source||'auto'];
      if(isCharging)for(const m of order){
        if(m==='external'&&meterValid){kw=wallPower;powerKind='Wall power';powerId=E.charger_power;break;}
        if(m==='vehicle'&&vehicleValid){kw=vehiclePower;powerKind='Vehicle power';powerId=E.charge_power;break;}
        if(m==='estimated'&&pos(guess)){kw=guess;powerKind='Estimated battery power';powerId=E.charge_remaining;break;}
      }
      const into=kw!==null?(powerKind==='Wall power'?kw*eff:kw):null;
      const gain=into!==null&&cons!==null?into*100/cons:into!==null&&pos(energy)&&km!==null?into*km/energy:null;
      const volts=this.n('volts'),amps=powerKind==='Wall power'?(this.n('amps')??(volts>90&&C.derive_amps===true?kw*1000/volts:null)):null;
      const head=isCharging?T('Charging')+(connector?' · '+T(connector.toUpperCase()):''):T(driving?'On the Road':complete?'Charge Complete · Plugged In':connected?(charging===false?'Plugged In · Not Charging':'Plugged In · Charging Status Unknown'):charging===null?'Charging Status Unknown':ready?'Ready · Stationary':pct===null?'Battery Unavailable':'Parked');
      const locLabel=T(location==='home'?'Home':location==='away'?'Away':'Location Unknown');
      // Optional artwork choice only. The reported location and charger scope stay unknown.
      const place=location==='unknown'&&['home','away'].includes(C.unknown_location_scene)?C.unknown_location_scene:location;
      const scenario=connected?(connector==='dc'?'fast':connector==='ac'&&place==='home'?'plug':connector==='ac'&&place==='away'?'public-ac':null):driving?'road':charging===false?(place==='home'?'car':place==='away'?'town':null):null;
      const night=this.s('sun.sun')==='below_horizon',pic=scenario?scenario+(night?'-night':'-day'):null;
      const custom=C.images||{},localImage=custom[pic]||custom[scenario]||custom.default;
      const safeLocal=typeof localImage==='string'&&/^\/(?:local|media)\//.test(localImage)?localImage:null;
      const pack=vehiclePacks.get(C,'side');
      const builtIn=vehiclePacks.sideImage(pack,scenario,{driving,location:place,lighting:night?'night':'day'});
      const img=C.show_image===false?null:safeLocal||(C.image_pack!=='none'?builtIn?.src:null);
      const dot=isCharging?'#22b455':driving?'#3d94f2':complete?'#22b455':connected?(charging===false?'#ffab40':'#aab6c4'):charging===null?'#aab6c4':ready?'#2dd4bf':pct===null?'#ebae57':'#aab6c4';
      const screen=kw===null||C.show_charging===false?'':`<div class="mt ${connector==='dc'?'far':''}" data-e="${esc(powerId)}" tabindex="0" role="button"><b>${kw>=10?Math.round(kw):N(kw.toFixed(1))}<small> kW</small></b><span>${esc(T({'Wall power':'Wall Power','Vehicle power':'Vehicle Power','Estimated battery power':'Estimated Battery Power'}[powerKind]||powerKind))}</span>${amps!==null?`<span>${volts>90?T('{current} A at {voltage} V',{current:Math.round(amps),voltage:Math.round(volts)}):Math.round(amps)+' A'}</span>`:''}</div>`;
      const charged=this.read('charged','energy');
      const label=(key,def)=>typeof C.labels?.[key]==='string'&&C.labels[key].trim()?C.labels[key]:def;
      const cells=isCharging?[
        gain!==null&&gain>0?{value:'+'+d(gain),label:label('charging_gain',T('Range Added')),unit:T('{unit}/h (Est.)',{unit:distUnit}),entity:rangeId}:null,
        charged!==null&&charged>=0&&meterAllowed?{value:'+'+N(charged.toFixed(1)),label:label('charged',T('Energy Charged')),unit:'kWh',entity:E.charged}:null,
        t?{value:this.clock(t),label:label('charge_complete',T('Ready at')),unit:T('Estimated'),entity:E.charge_remaining}:null
      ].filter(Boolean):[];
      const chip=(id,label,icon)=>`<span class="chip" data-e="${esc(id)}" tabindex="0" role="button"><ha-icon icon="${icon}"></ha-icon>${label}</span>`;
      const chips=[],door=this._doors.find(x=>this.isOpen(x)),win=this._windows.find(x=>this.isOpen(x));
      if(door)chips.push(chip(door,T('Door Open'),'mdi:car-door'));
      if(win)chips.push(chip(win,T('Window Open'),'mdi:car-door'));
      if(this.isOpen(E.sunroof))chips.push(chip(E.sunroof,T('Sunroof Open'),'mdi:window-open-variant'));
      if(this.isOpen(E.boot))chips.push(chip(E.boot,T('Boot Open'),'mdi:car-back'));
      if(this.isOpen(E.lock))chips.push(chip(E.lock,T('Unlocked'),'mdi:lock-open-variant'));
      if(this.ok('air_con')&&!['off','idle','on_hold'].includes(norm(this.value('air_con')))&&norm(this.state(E.air_con)?.attributes?.hvac_action)!=='idle')chips.push(chip(E.air_con,T('Climate On'),'mdi:fan'));
      const consumptionSpecs=this.consumptionSpecs();
      const consumptionIds=new Set(consumptionSpecs.map(x=>x.entity));
      const tileHtml=this._tiles.filter(x=>!this.isConsumptionTile(x)&&!consumptionIds.has(x.entity)).map(x=>this.tileHtml(x));
      const consumptionHtml=C.show_consumption!==false?consumptionSpecs.map(x=>this.tileHtml(x,true)):[];
      const heading=C.consumption_heading===undefined?T('Consumption'):C.consumption_heading;
      const date=Date.parse(this.value('last_reading')),age=Number.isFinite(date)?Math.max(0,(Date.now()-date)/1000):null;
      const stale=pos(num(C.stale_after_minutes))&&age!==null&&age>num(C.stale_after_minutes)*60;
      const diag=C.show_diagnostics===true||stale;
      const status=diag?`<div class="soft diag">${stale?T('Data May Be Stale')+' · ':''}${age===null?T('Last Reading Unknown'):age<60?T('Last Reading {count} s Ago',{count:Math.floor(age)}):T('Last Reading {count} min Ago',{count:Math.floor(age/60)})}</div>`:'';
      const hex=img&&!safeLocal?paintHex(C):null;
      const html=`<style>${CSS}</style><ha-card>
        ${cardHeading}
        <div class="hero ${img?'':'plain'}" data-e="${esc(E.battery)}" tabindex="0" role="button">${img?`<img data-paint="${hex||''}" src="${esc(img)}" alt="">`:''}<div class="st"><i class="${isCharging?'pulse':''}" style="background:${dot}"></i>${esc(head)} · ${esc(locLabel)}</div>${screen}</div>
        ${C.show_charging!==false&&cells.length?`<div class="fg tiles charging-tiles">${cells.map(x=>`<div class="tile" data-e="${esc(x.entity)}" tabindex="0" role="button" aria-label="${esc(x.label+' '+x.value+' '+x.unit)}"><span class="soft tile-label">${esc(x.label)}</span><b class="tile-value">${esc(x.value)}</b><span class="soft tile-unit">${esc(x.unit)}</span></div>`).join('')}</div>`:''}
        <div class="nums"><div class="big" data-e="${esc(rangeId||E.battery)}" tabindex="0" role="button">${d(km)}<small>${distUnit}</small></div><div class="rng"><b>${pct===null?T('Battery Unavailable'):T('{percent}% Battery',{percent:Math.round(pct)})}</b><span class="soft">${esc(T(source))}${C.show_oem_range!==false&&rangeId!==E.range&&oem!==null?' · '+T('Vehicle {range}',{range:d(oem)+' '+distUnit}):''}</span>${C.show_energy===true&&energy!==null?`<span class="soft">${T('{energy} kWh Remaining',{energy:N(energy.toFixed(1))})}</span>`:''}</div></div>
        <div class="bar" aria-label="${pct===null?T('Battery Unavailable'):T('{percent}% Battery',{percent:N(pct)})}"><i class="${isCharging?'chg':''}" style="width:${pct??0}%;background-color:${pct!==null&&pct<12?'#eb5757':'#c9b98f'}"></i></div>
        ${C.show_tiles!==false&&consumptionHtml.length?`<div class="consumption-block">${heading?`<div class="tile-heading">${esc(heading)}</div>`:''}<div class="tiles consumption-tiles">${consumptionHtml.join('')}</div></div>`:''}
        ${C.show_tiles!==false&&tileHtml.length?`<div class="tiles">${tileHtml.join('')}</div>`:''}
        ${this.ok('message')?`<div class="msg">${esc(this.value('message'))}</div>`:''}${C.show_condition!==false&&chips.length?`<div class="chips">${chips.join('')}</div>`:''}
        ${C.show_controls!==false&&this.binary('toggle')!==null?`<button data-toggle="${esc(E.toggle)}" role="switch" aria-checked="${this.binary('toggle')}">${esc(C.toggle_name||this.state(E.toggle)?.attributes?.friendly_name||T('Switch'))}<i></i></button>`:''}
        ${status}</ha-card>`;
      if(html!==this._h){this._h=html;this.shadowRoot.innerHTML=html;this.applyPaint(pack,builtIn,pic,hex,night);}
    }
  }
  const CSS = `
    :host{display:block;container-type:inline-size;} .title{font-size:clamp(16px,4.8cqw,22px);line-height:1.25;font-weight:700;text-align:left;overflow-wrap:anywhere;min-width:0} .title{padding:16px 0 12px} ha-card{background:var(--ha-card-background,var(--card-background-color,#1c1c1c));display:flex;flex-direction:column;overflow:hidden;border-radius:20px;height:100%;box-sizing:border-box;padding:0 18px 16px;color:var(--primary-text-color,#eee);}
    [data-e],[data-toggle]{cursor:pointer;} :is([data-e],[data-toggle]):focus-visible{outline:2px solid #4eb3ff;outline-offset:2px;} .big:focus-visible,button:focus-visible{border-radius:4px;}
    /* The card clips its edges, so the image draws its focus outline inside. */
    .hero:focus-visible{outline:none;} .hero:focus-visible::before{content:"";position:absolute;inset:4px;z-index:2;border:2px solid #4eb3ff;border-radius:16px;pointer-events:none;}
    .soft{color:var(--secondary-text-color,#aaa);} button{font:inherit;}
    .hero{position:relative;margin:0 -18px;aspect-ratio:1280/708;background:#1a2230;} .hero img,.hero canvas{position:absolute;inset:0;width:100%;height:100%;display:block;}
    .hero::after{content:"";position:absolute;inset:auto 0 -1px;height:7cqw;background:linear-gradient(transparent,var(--ha-card-background,var(--card-background-color,#1c1c1c)) calc(100% - 2px));}
    .st{position:absolute;left:12px;top:12px;font-size:12.5px;font-weight:600;color:#fff;display:flex;align-items:center;gap:8px;padding:5px 11px 5px 9px;border-radius:15px;background:rgba(10,16,26,.68);} .st i{width:10px;height:10px;border-radius:50%;} .pulse{animation:pu 1.8s ease-in-out infinite;} @keyframes pu{50%{box-shadow:0 0 0 7px rgba(34,180,85,.22);}}
    .mt{position:absolute;right:21%;top:3%;display:flex;flex-direction:column;align-items:flex-end;padding:4px 10px 5px;border-radius:12px;background:rgba(9,15,26,.82);color:#fff;font-size:11px;line-height:1.2;} .mt.far{right:12%;} .mt b{font-size:18px;line-height:1.1;} .mt small{font-size:12px;font-weight:600;} .mt span{color:#dbe3ee;white-space:nowrap;}
    .fg.charging-tiles{margin-top:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,86px),1fr));} .fg.charging-tiles .tile{background:color-mix(in srgb,#22b455 14%,var(--secondary-background-color,#80808020));}
    .nums{display:flex;align-items:flex-end;gap:16px;margin-top:14px;} .big{font-size:56px;font-weight:700;line-height:.95;letter-spacing:-.02em;} .big small{font-size:26px;font-weight:500;margin-left:2px;} .rng{display:flex;flex-direction:column;font-size:14px;line-height:1.3;} .rng b{font-size:19px;font-weight:600;}
    .bar{height:14px;border-radius:7px;background:var(--divider-color,#8886);margin-top:8px;overflow:hidden;} .bar i{display:block;height:100%;border-radius:7px;transition:width .6s;} .chg{background-image:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.55) 50%,transparent 70%);background-size:200% 100%;animation:sh 1.8s linear infinite;} @keyframes sh{from{background-position:150% 0;}to{background-position:-50% 0;}}
    .msg{margin-top:14px;font-size:15px;line-height:1.45;} .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;} .chip{display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:600;padding:7px 10px;border-radius:99px;background:color-mix(in srgb,#f0932b 18%,transparent);} .chip ha-icon{--mdc-icon-size:18px;color:#f0932b;}
    button{width:100%;display:flex;justify-content:space-between;align-items:center;margin-top:14px;border:0;border-top:1px solid var(--divider-color,#8886);background:none;color:inherit;font-size:15px;min-height:50px;padding:6px 0 0;} button i{flex:none;width:42px;height:25px;border-radius:13px;background:var(--divider-color,#8886);position:relative;} button i::after{content:"";position:absolute;width:19px;height:19px;border-radius:50%;background:#fff;top:3px;left:3px;box-shadow:0 1px 3px rgba(0,0,0,.4);} button[aria-checked=true] i{background:#3d94f2;} button[aria-checked=true] i::after{left:20px;}
    .hero.plain{aspect-ratio:auto;min-height:78px;background:var(--secondary-background-color,#80808020);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:12px;gap:8px;box-sizing:border-box;} .hero.plain .st,.hero.plain .mt{position:static;} .hero.plain::after{display:none;}
    .consumption-block{margin-top:12px;} .tile-heading{font-size:14px;font-weight:600;margin:0 0 6px;}
    .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,82px),1fr));gap:8px;margin-top:12px;} .consumption-block .tiles{margin-top:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,86px),1fr));}
    .tile{display:grid;grid-template-rows:auto auto auto;align-content:center;justify-items:center;text-align:center;gap:3px;border-radius:12px;padding:12px 5px;background:var(--secondary-background-color,#80808020);min-width:0;}
    .tile-label{font-size:12px;line-height:1.15;align-self:center;overflow-wrap:anywhere;max-width:100%;} .tile-value{font-size:20px;line-height:1.2;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;max-width:100%;} .tile-unit{font-size:10px;line-height:1.2;overflow-wrap:anywhere;letter-spacing:-.15px;max-width:100%;} .tile ha-icon{--mdc-icon-size:14px;vertical-align:middle;} .diag{font-size:12px;margin-top:10px;}
    .mt{z-index:1;right:10px;top:49px;} .mt.far{right:10px;} .st{z-index:1;max-width:calc(100% - 44px);overflow-wrap:anywhere;} .nums{flex-wrap:wrap;} .msg,.rng{overflow-wrap:anywhere;min-width:0} .hero.plain .st{max-width:100%} .tile{grid-template-columns:minmax(0,1fr)} .big{font-size:clamp(36px,8vw,56px);}
    @container(max-width:355px){.hero:not(.plain) .mt{top:auto;bottom:8px}.st{font-size:11px;top:8px;left:8px}}
    @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;}}`;

  // Native HA forms grouped into persistent disclosure sections. Hidden fields
  // remain in the config, and edits affect only the changed visible fields.
  // HA's light wheel uses degrees and fractional saturation. Keep hex in YAML.
  function clearPaint(c){
    const next={...c,vehicle_colour:vehiclePacks.preset(c,'side',c.colour_preset ?? '')[0]};
    delete next.colour_preset;
    delete next.custom_colour;
    return next;
  }
  function paintHSV(hex){
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
    const hue=!d?0:v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4;
    return [(hue*60+360)%360,v?d/v:0,v];
  }
  function paintRGB([h,s,v]){
    return '#'+[5,3,1].map(n=>{
      const k=(n+h/60)%6;
      return Math.round(v*(1-s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0');
    }).join('');
  }
  const EDITOR_DEFAULTS={
    vehicle_colour:'cream',location_on_means_home:true,charger_scope:'home',power_source:'auto',
    charging_power_fallback:false,verify_charging_with_meter:true,charging_threshold_kw:0.3,charging_efficiency:0.88,
    target_soc:100,distance_unit:'auto',show_oem_range:true,show_image:true,unknown_location_scene:'none',
    show_consumption:true,show_energy:false,show_diagnostics:false,show_condition:true,
    stale_after_minutes:0
  };
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj||{},key);
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const cleared=v=>v===undefined||v===null||v==='';
  const editorValue=(c,key)=>{
    if(key.startsWith('entity_'))return c.entities?.[key.slice(7)];
    if(key.startsWith('label_'))return c.labels?.[key.slice(6)]??{charging_gain:'Range Added',charge_complete:'Ready at',charged:'Energy Charged'}[key.slice(6)];
    if(key==='device')return c.device||c.device_id;
    if(key==='vehicle_model')return vehiclePacks.model(c);
    if(key==='vehicle_colour')return c.vehicle_colour==='custom'?'custom':vehiclePacks.preset(c,'side')[0];
    if(key==='range_method'){
      const ext=own(c.entities,'range_entity')?c.entities.range_entity:c.range_entity;
      return c.range_method||(ext?'external':pos(num(c.full_range_km))?'fixed':'vehicle');
    }
    if(OPTIONS.includes(key)&&own(c.entities,key))return c.entities[key];
    if(key==='consumption_heading')return c.consumption_heading??'Consumption';
    if(key==='consumption_label')return c.consumption_label??'Primary';
    return own(c,key)?c[key]:EDITOR_DEFAULTS[key];
  };
  function applyEditorValues(c,schema,before,after){
    const next={...c},entities={...c.entities},labels={...c.labels};
    let changed=false,nestedChanged=false,labelsChanged=false;
    for(const {name:key} of schema){
      const prev=before[key],value=after[key];
      // HA emits the complete form data. Missing keys are cleared only if
      // there was a meaningful displayed value; zero/false/blank heading work.
      if(same(prev,value)||(cleared(prev)&&cleared(value)))continue;
      changed=true;
      if(key==='vehicle_model')return vehiclePacks.editModel(c,'side',value);
      if(key==='vehicle_colour')return vehiclePacks.editColour(c,'side',value);
      if(key.startsWith('label_')){
        const k=key.slice(6);labelsChanged=true;
        if(cleared(value)||!String(value).trim())delete labels[k];else labels[k]=value;
      }else if(key.startsWith('entity_')){
        const k=key.slice(7);nestedChanged=true;
        if(cleared(value)||(Array.isArray(value)&&!value.length))delete entities[k];else entities[k]=value;
      }else if(key==='device'){
        delete next.device_id;
        if(cleared(value))delete next.device;else next.device=value;
      }else if(OPTIONS.includes(key)&&own(c.entities,key)){
        nestedChanged=true;
        if(cleared(value)){delete entities[key];delete next[key];}
        else entities[key]=value;
      }else if(key==='consumption_heading'){
        next[key]=value??'';
      }else{
        if(cleared(value))delete next[key];else next[key]=value;
      }
    }
    if(!changed)return c;
    if(nestedChanged){if(Object.keys(entities).length)next.entities=entities;else delete next.entities;}
    if(labelsChanged){if(Object.keys(labels).length)next.labels=labels;else delete next.labels;}
    return next;
  }
  const select=(name,label,options)=>({name,label,selector:{select:{options:options.map(([value,label])=>({value,label})),mode:'dropdown'}}});
  const entity=(name,label,domain)=>({name,label,selector:{entity:domain?{domain}:{}}});
  const number=(name,label,min,max,step)=>({name,label,selector:{number:{min,max,step,mode:'box'}}});
  const bool=(name,label)=>({name,label,selector:{boolean:{}}});
  const textField=(name,label)=>({name,label,selector:{text:{}}});
  const OVERRIDES=[
    entity('entity_battery','Battery SOC','sensor'),
    entity('entity_range','Vehicle-reported range','sensor'),
    entity('entity_energy_left','Remaining battery energy','sensor'),
    entity('location','Home/away location'),
    entity('entity_at_home','BLE home/away','binary_sensor'),
    entity('entity_charging','Active Charging','binary_sensor'),
    entity('entity_connector','Charging connector type','sensor'),
    entity('entity_charging_status','Charging Status Sensor','sensor'),
    entity('entity_plugged_in','Plugged-in status','binary_sensor'),
    entity('entity_charge_power','Vehicle charging power','sensor'),
    entity('entity_charge_remaining','Charging time remaining','sensor'),
    entity('entity_speed','Vehicle Speed','sensor'),
    entity('entity_moving','Moving'),
    entity('entity_ignition','Ignition / HV Ready'),
    entity('entity_hv_state','HV State'),
    entity('entity_lock','Lock Status'),
    entity('entity_boot','Boot Status'),
    entity('entity_sunroof','Sunroof'),
    entity('entity_air_con','Climate'),
    ...['doors','windows'].map(key=>({name:'entity_'+key,label:key==='doors'?'Doors':'Windows',selector:{entity:{multiple:true}}})),
    entity('entity_last_reading','Last Reading Timestamp','sensor')
  ];
  const titleFields=[
    {name:'show_title',label:'Show Card Title',selector:{boolean:{}}},
    {name:'name',label:'Card Title',selector:{text:{}}}
  ];
  function editorSchemas(c){
    const v=k=>editorValue(c,k),method=v('range_method'),power=v('power_source');
    const wallMode=['auto','external'].includes(power);
    const estimateMode=['auto','estimated'].includes(power);
    const fallback=v('charging_power_fallback')===true,verifyMeter=v('verify_charging_with_meter')!==false;
    const wallConfigured=!!v('charger_power');
    const wallRelevant=wallMode&&wallConfigured;
    const meterScopeRelevant=(wallMode||fallback||verifyMeter)&&wallConfigured||!!v('charged');
    const schemas={
      vehicle:[{name:'device',label:'Vehicle Device (Optional)',selector:{device:{}}}],
      range:[
        select('range_method','Range calculation method',[['vehicle','Vehicle reported'],['external','External range sensor'],['consumption','Consumption based'],['fixed','Fixed full range']]),
        ...(method==='external'?[entity('range_entity','External range sensor','sensor')]:[]),
        ...(method==='fixed'?[number('full_range_km','Full battery range (km)',0,1500,1)]:[]),
        entity('entity_consumption','Consumption used for range and charging gain','sensor'),
        number('battery_kwh','Usable Battery Capacity (kWh)',1,300,0.1),
        ...(method==='consumption'||v('show_charging')!==false?[number('fixed_consumption','Fallback consumption (kWh/100 km)',1,100,0.1)]:[])
      ],
      charging:[
        select('power_source','Charging power source',[['auto','Automatic (home meter first)'],['vehicle','Vehicle only'],['external','External only'],['estimated','Estimated only']]),
        bool('charging_power_fallback','Allow power-based charging fallback'),
        ...(wallMode||fallback||wallConfigured?[entity('charger_power','External charger power','sensor')]:[]),
        ...(wallConfigured?[bool('verify_charging_with_meter','Use AC wallbox power to detect idle charging')]:[]),
        ...(meterScopeRelevant?[select('charger_scope','External meter location',[['home','Home only'],['any','Any location']])]:[]),
        ...((power!=='estimated'||fallback||(verifyMeter&&wallConfigured))?[number('charging_threshold_kw','Power threshold (kW)',0.01,10,0.01)]:[]),
        ...(wallRelevant?[number('charging_efficiency','Wall-to-battery efficiency (0–1)',0.01,1,0.01),entity('volts','Charger voltage','sensor'),entity('amps','Charger current','sensor')]:[]),
        ...(wallRelevant&&v('volts')&&!v('amps')?[bool('derive_amps','Estimate current from voltage (single phase)')]:[]),
        ...(estimateMode?[number('target_soc','Default charge target (%)',1,100,1),entity('charge_target','Charge target sensor','sensor')]:[]),
        entity('charged','Session energy','sensor'),
        textField('label_charging_gain','Range Added label'),
        textField('label_charge_complete','Ready at label'),
        textField('label_charged','Energy Charged label')
      ],
      model:[select('vehicle_model','Vehicle Model',vehiclePacks.modelOptions)],
      appearance:[
        select('vehicle_colour','Vehicle Colour',vehiclePacks.colourOptions(c,'side')),
      ],
      appearanceOptions:[
        select('distance_unit','Display Units',[['auto','Automatic'],['km','Kilometres'],['mi','Miles']]),
        bool('show_oem_range','Show OEM range'),bool('show_image','Show image'),
        select('unknown_location_scene','Scene for Unknown Location',[['none','Plain Header'],['home','Home'],['away','Away']]),
        bool('show_energy','Show remaining energy'),bool('show_condition','Show warnings')
      ],
      overrides:OVERRIDES.flatMap(f=>f.name==='location'&&v('location')?[f,bool('location_on_means_home','Location binary sensor on means home')]:[f]),
      diagnostics:[bool('show_diagnostics','Show last reading'),number('stale_after_minutes','Stale Warning Threshold (Minutes)',0,1440,1)],
      consumption:[bool('show_consumption','Show consumption section'),textField('consumption_heading','Section heading (blank hides it)'),...(!Array.isArray(c.consumption_tiles)?[textField('consumption_label','Automatic primary consumption label')]:[])]
    };
    return schemas;
  }
  class CheryCarCardEditor extends HTMLElement {
    constructor(){super();this.attachShadow({mode:'open'});}
    setConfig(c){this._config=c||{};this.render();}
    set hass(h){this._hass=h;this.render();}
    fieldValue(key,c,resolved,read){
      if(key==='device')return resolved.device;
      if(key==='show_title')return c.show_title??false;
      if(key==='name')return c.name??localize.translator(this._hass)('Vehicle Overview');
      if(key==='entity_doors'||key==='entity_windows')return resolved.out[key.slice(7)]||[];
      if(key.startsWith('entity_'))return resolved.out[key.slice(7)];
      return read(c,key);
    }
    describeFields(fields,c,resolved){
      const T=localize.translator(this._hass);
      return fields.map(item=>localize.field(T,item)).map(field=>{
        if(!field.name.startsWith('entity_'))return field;
        const key=field.name.slice(7), id=resolved.out[key];
        const manual=Object.hasOwn(c.entities||{},key);
        if((!id||!id.length)&&!manual)return field;
        const unavailable=states(id).some(item=>BAD.has(norm(this._hass.states?.[item]?.state)));
        const mode=manual?(id?'Manual':'Disabled'):'Auto';
        return {...field,label:field.label+' · '+T(mode)+(unavailable?' · '+T('Unavailable'):'')};
      });
    }
    updateDiscovery(c,resolved){
      const T=localize.translator(this._hass);
      const overrides=[...Object.keys(ROLES),"doors","windows"].filter(key=>Object.hasOwn(c.entities||{},key));
      const restore=this.shadowRoot.querySelector('[data-restore]');
      restore.hidden=this.shadowRoot.querySelector('[data-scope]').hidden=!overrides.length;
      restore.onclick=()=>{
        const next={...c,entities:{...c.entities}};
        for(const key of overrides)delete next.entities[key];
        if(!Object.keys(next.entities).length)delete next.entities;
        this.emitConfig(next);
      };
      const status=this.shadowRoot.querySelector('[data-discovery]');
      const missing=resolved.device&&!Object.values(this._hass.entities||{}).some(e=>e.device_id===resolved.device&&!e.disabled_by);
      const notice=resolved.multiple?T('Multiple vehicles available. Choose a device for discovery.'):missing?T('Selected device unavailable.'):'';
      const manual=overrides.length?T('Review manual mappings: {sensors}',{sensors:overrides.join(', ')}):'';
      const message=[notice,manual].filter(Boolean).join(' ');
      if(status.textContent!==message)status.textContent=message;
      status.hidden=!status.textContent;
      // Wait for HA to attach its change listener. Never persist inferred entity IDs.
      if(this.isConnected && resolved.device && !c.device && !c.device_id){
        this._pendingDevice=resolved.device;
        queueMicrotask(()=>{
          if(this.isConnected && this._config===c && this._pendingDevice===resolved.device)
            this.emitConfig({...c,device:resolved.device});
        });
      }else this._pendingDevice=null;
    }
    connectedCallback(){this.render();}
    init(){
      const T=localize.translator(this._hass);
      this.shadowRoot.innerHTML=`<style>
        :host{display:block;} p{color:var(--secondary-text-color,#aaa);font-size:13px;line-height:1.45;margin:8px 0;}
        [data-restore]{font:inherit;color:var(--primary-color,#2675ac);cursor:pointer;background:none;border:1px solid var(--divider-color,#888);border-radius:10px;padding:9px}details{margin-top:10px;padding:12px;border:1px solid var(--divider-color,#8886);border-radius:12px;}
        summary{cursor:pointer;font-weight:600;line-height:1.4;min-height:24px;}
        summary .count{font-weight:400;color:var(--secondary-text-color,#aaa);font-size:12px;margin-left:5px;}
        details[open] summary{margin-bottom:10px;}
        [data-paint-picker]{margin:12px 0;}
        [data-wheel] ha-hs-color-picker{display:block;width:min(100%,255px);aspect-ratio:1;margin:14px auto;}
        .paint-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;}
        .paint-actions span{width:26px;height:26px;border:1px solid var(--divider-color,#8886);border-radius:50%;}
        .paint-actions button{margin-left:auto;font:inherit;cursor:pointer;color:var(--primary-color);background:none;border:1px solid var(--divider-color,#8886);padding:10px;border-radius:10px;}
        [data-brightness]{width:100%;accent-color:var(--primary-color);margin:10px 0;}
        .cons-options{margin:8px 0} .cons-row{padding:10px 0;border-top:1px solid var(--divider-color,#8886)}
        .cons-buttons{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 8px;}
        .cons-editor button{font:inherit;color:var(--primary-text-color,#eee);background:var(--secondary-background-color,#80808020);border:1px solid var(--divider-color,#8886);border-radius:8px;padding:6px 10px;cursor:pointer;}
        .cons-editor button:disabled{opacity:.45;cursor:default}
      </style><p>${T('Choose a vehicle to discover compatible CarLinko sensors, or select entities manually.')}</p><p data-discovery role="status"></p><button type="button" data-restore hidden>${T('Restore Automatic Discovery')}</button><p data-scope hidden>${T('Clears the listed sensor overrides on this card only.')}</p>
      <ha-form data-section="vehicle"></ha-form>
      <details open><summary>${T('Range Estimation')}</summary><ha-form data-section="range"></ha-form></details>
      <details class="cons-editor"><summary>${T('Consumption Display')}</summary><p>${T('Choose which consumption readings appear, independently of the calculation source.')}</p><div class="cons-options"><ha-form data-section="consumption"></ha-form><div class="cons-buttons"><button type="button" data-mode></button></div></div><div class="cons-rows"></div></details>
      <details><summary>${T('Charging Settings')}</summary><ha-form data-section="charging"></ha-form></details>
      <details><summary>${T('Vehicle Appearance')}</summary><ha-form data-section="model"></ha-form><ha-form data-section="appearance"></ha-form><div data-paint-picker hidden>
        <div data-wheel></div><p role="status" data-loading></p>
        <label>${T('Brightness')} <input data-brightness type="range" min="0" max="255" step="1"></label>
        <div class="paint-actions"><span></span><code></code><button type="button">${T('Clear Custom Colour')}</button></div>
      </div><ha-form data-section="appearanceOptions"></ha-form><p>${T('Paint colours apply to built-in artwork only. Chery Q preset shades are approximate. Custom images and non-consumption tiles can be configured in YAML.')}</p></details>
      <details><summary>${T('Sensor Overrides')} <span class="count" data-override-count></span></summary><p>${T('Clear a manual selection to resume discovery.')}</p><ha-form data-section="overrides"></ha-form></details>
      <details><summary>${T('Diagnostics')}</summary><ha-form data-section="diagnostics"></ha-form></details>`;
      this._picker=this.shadowRoot.querySelector('[data-paint-picker]');
      this._brightness=this._picker.querySelector('[data-brightness]');
      this._picker.querySelector('button').addEventListener('click',()=>{
        this.emitConfig(clearPaint(this._config));
      });
      this._brightness.addEventListener('input',()=>{
        if(!this._hsv)return;
        this._hsv[2]=Number(this._brightness.value);
        if(this._wheel)this._wheel.colorBrightness=this._hsv[2];
        this.paintPreview(this._hsv);
      });
      this._brightness.addEventListener('change',()=>this.commitPaint());
      this._forms={};
      for(const f of this.shadowRoot.querySelectorAll('ha-form[data-section]')){
        this._forms[f.dataset.section]=f;f.computeLabel=s=>s.label||s.name;
        f.addEventListener('value-changed',e=>{
          e.stopPropagation();
          const d=e.detail?.value;if(!d||!f._cardSchema)return;
          const before=f._cardData||{};
          const next=applyEditorValues(this._config,f._cardSchema,before,d);
          if(next!==this._config)this.emitConfig(next);
        });
      }
      this.shadowRoot.querySelector('[data-mode]').addEventListener('click',()=>{
        const next={...this._config};
        if(Array.isArray(next.consumption_tiles))delete next.consumption_tiles;
        else {const m=Object.create(CheryCarCard.prototype);m._c=next;m._hass=this._hass;m.find();next.consumption_tiles=m.consumptionSpecs().map(t=>({...t}));}
        this.emitConfig(next);
      });
    }
    paintPreview(hsv){
      const colour=paintRGB(hsv);
      this._picker.querySelector('code').textContent=colour.toUpperCase();
      this._picker.querySelector('.paint-actions span').style.backgroundColor=colour;
    }
    commitPaint(){
      if(this._config.vehicle_colour!=='custom'||!this._hsv)return;
      const hex=paintRGB(this._hsv);
      this._paintValue=hex;
      this.paintPreview(this._hsv);
      if(hex!==this._config.custom_colour)this.emitConfig({...this._config,custom_colour:hex});
    }
    async loadWheel(){
      const T=localize.translator(this._hass);
      if(this._loadingWheel||this._wheel)return;
      this._loadingWheel=true;
      const name='ha-hs-color-picker',msg=this._picker.querySelector('[data-loading]');
      msg.textContent=T('Loading Home Assistant colour wheel…');
      const timer=setTimeout(()=>{msg.textContent=T('Colour wheel unavailable. Try opening an RGB light in Home Assistant, or select a preset.');},6000);
      try{
        if(!customElements.get(name)){
          const helpers=await window.loadCardHelpers?.();
          helpers?.importMoreInfoControl?.('light');
          await customElements.whenDefined(name);
        }
        const wheel=document.createElement(name);
        const update=(e,commit)=>{
          e.stopPropagation();
          if(this._picker.hidden||!this._hsv)return;
          const hs=e.detail?.value;
          if(!Array.isArray(hs)||!hs.every(Number.isFinite)||hs.length!==2){
            this.paintPreview(this._hsv);return;
          }
          const hsv=[hs[0],Math.max(0,Math.min(1,hs[1])),this._hsv[2]];
          this.paintPreview(hsv);
          if(commit){this._hsv=hsv;wheel.value=hsv.slice(0,2);this.commitPaint();}
        };
        wheel.addEventListener('cursor-moved',e=>update(e,false));
        wheel.addEventListener('value-changed',e=>update(e,true));
        this._wheel=wheel;
        this._picker.querySelector('[data-wheel]').append(wheel);
        msg.textContent='';
        this.syncWheel();
      }catch{
        msg.textContent=T('Unable to load the Home Assistant colour wheel. You can still select a preset.');
      }finally{clearTimeout(timer);this._loadingWheel=false;}
    }
    syncWheel(){
      if(!this._wheel||!this._hsv)return;
      this._wheel.value=this._hsv.slice(0,2);
      this._wheel.colorBrightness=this._hsv[2];
    }
    render(){
      if(!this._config||!this._hass)return;
      if(!this._forms)this.init();
      const c=this._config,schemas=editorSchemas(c);
      const model=Object.create(CheryCarCard.prototype);
      model._c=c;
      model._hass=this._hass;
      model.find();
      const resolved={device:model._device, multiple:model._multiple, out:{...model._e,doors:model._doors,windows:model._windows}};
      this.updateDiscovery(c,resolved);
      schemas.vehicle.push(...titleFields);
      this._picker.hidden=c.vehicle_colour!=='custom';
      if(this._picker.hidden){this._paintValue=null;this._hsv=null;}
      else{
        const colour=paintHex(c);
        if(this._paintValue!==colour){
          this._paintValue=colour;
          this._hsv=paintHSV(colour);
          this._brightness.value=String(this._hsv[2]);
          this.paintPreview(this._hsv);
          this.syncWheel();
        }
        this.loadWheel();
      }
      for(const [key,form] of Object.entries(this._forms)){
        const schema=this.describeFields(schemas[key],c,resolved),data={};
        for(const field of schema){const value=this.fieldValue(field.name,c,resolved,editorValue);if(value!==undefined&&value!==null)data[field.name]=value;}
        form.hass=this._hass;
        // Do not reset unchanged forms or recreate disclosure elements.
        if(!same(form._cardSchema,schema)){form._cardSchema=schema;form.schema=schema;}
        if(!same(form._cardData,data)){form._cardData={...data};form.data=data;}
      }
      const count=OVERRIDES.filter(f=>!cleared(editorValue(c,f.name))).length;
      this.shadowRoot.querySelector('[data-override-count]').textContent=count?localize.translator(this._hass)('({count} configured)',{count}):'';
      this.renderConsumption();
    }
    emitConfig(next){
      if(same(next,this._config))return;
      this._config=next;
      this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:next},bubbles:true,composed:true}));
      this.render();
    }
    renderConsumption(){
      const container=this.shadowRoot.querySelector('.cons-rows'),opts=this.shadowRoot.querySelector('.cons-options');
      if(!container||!opts)return;
      const T=localize.translator(this._hass),c=this._config,explicit=Array.isArray(c.consumption_tiles);
      opts.querySelector('[data-mode]').textContent=T(explicit?'Restore automatic consumption display':'Customise consumption tiles');
      if(!explicit){if(this._rowCount!==-1)container.replaceChildren();this._rowCount=-1;return;}
      const rows=c.consumption_tiles;
      if(this._rowCount!==rows.length||!container.querySelector('[data-add]')){
        container.replaceChildren();this._rowCount=rows.length;
        rows.forEach((_,i)=>{
          const el=document.createElement('div');el.className='cons-row';
          el.innerHTML='<ha-form></ha-form><div class="cons-buttons"><button type="button" data-up>'+T('Move up')+'</button><button type="button" data-down>'+T('Move down')+'</button><button type="button" data-remove>'+T('Remove')+'</button></div>';
          const f=el.querySelector('ha-form');f.computeLabel=x=>x.label||x.name;
          f.schema=[entity('entity','Consumption sensor','sensor'),textField('name','Tile label'),number('decimals','Decimal places',0,6,1)].map(item=>localize.field(T,item));
          f.addEventListener('value-changed',e=>{
            e.stopPropagation();const nextRows=this._config.consumption_tiles.map(t=>({...t})),d=e.detail.value||{};
            if(!nextRows[i])return;const row={...nextRows[i]};
            for(const k of ['entity','name','decimals']){
              if(same(f._cardData?.[k],d[k]))continue;
              if(cleared(d[k]))delete row[k];else row[k]=d[k];
            }
            if(same(row,nextRows[i]))return;
            nextRows[i]=row;this.emitConfig({...this._config,consumption_tiles:nextRows});
          });
          const action=kind=>{const nextRows=this._config.consumption_tiles.slice(),j=kind==='up'?i-1:i+1;
            if(kind==='remove')nextRows.splice(i,1);else if(j>=0&&j<nextRows.length)[nextRows[i],nextRows[j]]=[nextRows[j],nextRows[i]];
            this.emitConfig({...this._config,consumption_tiles:nextRows});};
          for(const kind of ['up','down','remove'])el.querySelector('[data-'+kind+']').addEventListener('click',()=>action(kind));
          el.querySelector('[data-up]').disabled=i===0;el.querySelector('[data-down]').disabled=i===rows.length-1;
          container.append(el);
        });
        const add=document.createElement('button');add.type='button';add.dataset.add='';add.textContent=T('Add consumption tile');
        add.addEventListener('click',()=>this.emitConfig({...this._config,consumption_tiles:[...this._config.consumption_tiles,{decimals:1}]}));container.append(add);
      }
      const forms=container.querySelectorAll('ha-form');rows.forEach((t,i)=>{
        const f=forms[i],data={...t,decimals:t?.decimals??1};f.hass=this._hass;
        if(!same(f._cardData,data)){f._cardData={...data};f.data=data;}
      });
    }
  }
  if(!customElements.get('chery-car-card-editor'))customElements.define('chery-car-card-editor',CheryCarCardEditor);
  if(!customElements.get('chery-car-card'))customElements.define('chery-car-card',CheryCarCard);
  if(!(window.customCards||[]).some(x=>x.type==='chery-car-card'))(window.customCards=window.customCards||[]).push({type:'chery-car-card',name:'CarLinko Vehicle Card',description:'Configurable vehicle range, charge and condition card'});
})();
