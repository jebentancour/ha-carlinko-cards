/* CarLinko Trips Card v0.1.5 — standalone Home Assistant dashboard card.
 * Historical reconstruction is an estimate, not a continuously recording integration.
 */
(() => {
  'use strict';
  const VERSION='0.1.5', DAY=86400000, MILE=1.609344;
  const REQUIRED=['odometer','speed','soc','ignition','charging'];
  const DEFAULTS={history_days:10,recent_trip_count:5,minimum_trip_km:2,refresh_minutes:2,units:'metric',speed_gap_minutes:5,late_update_minutes:6,
    ignition_on:'on, true, 1, ready, hv ready, hv_ready, running, driving, active',
    ignition_off:'off, false, 0, not ready, not_ready, parked, inactive, stopped',
    charging_on:'on, true, 1, charging, active, ac charging, dc charging, ac_charging, dc_charging, charging_ac, charging_dc, charging ac, charging dc, hot_charging',
    charging_off:'off, false, 0, not charging, not_charging, notcharging, idle, stopped, complete, completed, charged, plugged in, plugged_in, plugged, connected, disconnected, awaiting charge, waiting, paused, charge_complete, charge_canceled, stop_charging'};
  const TITLES={current:'Current / Last Trip',recent:'Recent Trips'};
  const METRICS={distance:['Distance','distance'],consumption:['Consumption','consumption'],duration:['Duration','duration'],avg_speed:['Average Speed','speed']};
  const ALIASES={odometer:['odometer','total_mileage','total_distance','mileage'],speed:['speed','vehicle_speed','current_speed'],soc:['soc','battery_soc','state_of_charge','traction_battery_soc','battery_level','battery_percentage'],ignition:['ignition','ignition_state','ignition_status','hv_ready','vehicle_ready','ready','power_state'],charging:['charging_status','charging_state','is_charging','charging','charge_status','charge_state']};
  // Exact translation keys only: as an entity ID suffix, 'battery' also matches a 12 V battery.
  const TRANSLATION_KEYS={soc:['battery']};
  const norm=v=>String(v??'').trim().toLowerCase(), key=v=>norm(v).replace(/[^a-z0-9]+/g,'_');
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const num=v=>v===null||v===undefined||typeof v==='boolean'||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v);
  const nonnegative=v=>v!==null&&v>=0;
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const asList=v=>String(v??'').split(',').map(norm).filter(Boolean);
  const bool=(v,on,off)=>{const s=norm(v);const a=asList(on).includes(s),b=asList(off).includes(s);return a===b?null:a};
  const ts=v=>{if(v===null||v===undefined||v==='')return null;if(typeof v==='number')return Number.isFinite(v)?(v<1e12?v*1000:v):null;const t=Date.parse(v);return Number.isFinite(t)?t:null};
  // Accept older YAML, but strip obsolete trip-source fields from the runtime
  // configuration and from the next saved visual-editor change.
  function cleanConfig(c){
    const next={...c};delete next.source;
    for(const k of Object.keys(next))if(k.startsWith('external_')||/^history_(attribute|order|distance_unit|speed_unit|consumption_unit|.*_field)$/.test(k))delete next[k];
    if(next.entities)next.entities=Object.fromEntries(Object.entries(next.entities).filter(([k])=>REQUIRED.includes(k)));
    return next;
  }
  const cfg=c=>({...DEFAULTS,...cleanConfig(c),history_days:clamp(Math.floor(num(c.history_days)??10),1,30),recent_trip_count:clamp(Math.floor(num(c.recent_trip_count)??5),1,30),minimum_trip_km:Math.max(0.1,num(c.minimum_trip_km)??2),refresh_minutes:clamp(num(c.refresh_minutes)??2,1,60),speed_gap_minutes:clamp(num(c.speed_gap_minutes)??5,1,30),late_update_minutes:clamp(num(c.late_update_minutes)??6,0,10)});
  const unitKey=u=>norm(u).replace(/\s+/g,'').replace(/kilometers?/g,'km').replace(/kilometres?/g,'km').replace(/miles?/g,'mi').replace(/hours?/g,'h').replace(/minutes?/g,'min').replace(/seconds?/g,'s');
  function convert(v,unit,type,fallback){
    v=num(v);if(v===null)return null;const u=unitKey(unit||fallback);
    const f={distance:{km:1,mi:MILE,m:.001},speed:{'km/h':1,kmh:1,kph:1,mph:MILE,'mi/h':MILE,'m/s':3.6},energy:{kwh:1,wh:.001,mwh:1000},duration:{s:1,min:60,h:3600,sec:1,hr:3600},soc:{'%':1,percent:1},consumption:{'kwh/100km':1,'wh/km':.1,'kwh/km':100,'kwh/100mi':1/MILE,'wh/mi':.1/MILE,'kwh/mi':100/MILE}};
    if(type==='consumption'&&['km/kwh','mi/kwh'].includes(u))return v>0?100/(v*(u==='mi/kwh'?MILE:1)):null;
    return Object.hasOwn(f[type]||{},u)?v*f[type][u]:null;
  }
  function stateValue(k,row,c,unit){
    const s=row?.state??row?.s;if(k==='ignition')return bool(s,c.ignition_on,c.ignition_off);
    if(k==='charging')return bool(s,c.charging_on,c.charging_off);
    const type=k==='odometer'?'distance':k==='speed'?'speed':'soc';
    const v=convert(s,row?.attributes?.unit_of_measurement||row?.a?.unit_of_measurement||unit,type,k==='soc'?'%':c[k+'_unit']);
    return nonnegative(v)&&(k!=='soc'||v<=100)?v:null;
  }
  function choose(c,h){
    const registry=Object.entries(h.entities||{}).map(([id,e])=>({...e,id:e.entity_id||id})).filter(e=>!e.disabled_by);
    const compatible=e=>{
      const name=key(e.id.split('.')[1]);
      return /^(sensor|binary_sensor|switch)\./.test(e.id)&&(Object.values(TRANSLATION_KEYS).flat().includes(e.translation_key)||Object.values(ALIASES).some(list=>
        list.some(a=>key(e.translation_key)===a||name===a||name.endsWith('_'+a))));
    };
    const ids=[...new Set(registry.filter(e=>/car[_-]?linko/i.test(e.platform||'')&&e.device_id&&compatible(e)).map(e=>e.device_id))];
    const device=c.device||c.device_id||(ids.length===1?ids[0]:null);
    const pool=device?registry.filter(e=>e.device_id===device&&compatible(e)):[];
    const out={};
    for(const k of REQUIRED){
      if(Object.hasOwn(c.entities||{},k)){out[k]=c.entities[k];continue;}
      const exact=pool.find(e=>TRANSLATION_KEYS[k]?.includes(e.translation_key)&&e.id.startsWith('sensor.'));
      if(exact){out[k]=exact.id;continue;}
      for(const a of ALIASES[k]){
        const e=pool.find(e=>key(e.translation_key)===a)||pool.find(e=>key(e.id.split('.')[1])===a||key(e.id.split('.')[1]).endsWith('_'+a));
        if(e&&/^(sensor|binary_sensor|switch)\./.test(e.id)){out[k]=e.id;break;}
      }
    }
    return {out, device, multiple:!device && ids.length>1};
  }
  function findEntities(c,h){return choose(c,h).out;}
  // REST history returns an array of arrays. Keep original units and timestamps.
  function extractHistory(raw,ids){
    if(!Array.isArray(raw))throw Error('Unexpected history response');
    const result={};for(const id of ids)result[id]=[];
    for(const rows of raw){
      if(!Array.isArray(rows)||!rows.length)continue;
      let id=rows.find(r=>r.entity_id)?.entity_id;if(!Object.hasOwn(result,id))continue;
      let unit;
      for(const r of rows){unit=r.attributes?.unit_of_measurement??unit;const t=ts(r.last_changed??r.last_updated??r.lu);if(t===null)continue;
        result[id].push({t,state:r.state??r.s,attributes:{unit_of_measurement:unit}});}
    }return result;
  }
  function mergeHistory(old,fresh,cutoff){
    const out={};for(const id of new Set([...Object.keys(old),...Object.keys(fresh)])){
      const byTime=new Map();for(const r of [...(old[id]||[]),...(fresh[id]||[])])byTime.set(r.t,r);
      const rows=[...byTime.values()].sort((a,b)=>a.t-b.t);
      let before=null;const retained=[];for(const r of rows){if(r.t<cutoff)before=r;else retained.push(r);}
      if(before)retained.unshift(before);out[id]=retained;
    }return out;
  }
  function reconstruct(history,entities,c0,from,now){
    const c=cfg(c0),capacity=num(c.battery_kwh),ev=[],seen={},last={};
    for(const k of REQUIRED){
      const id=entities[k],rows=[...(history[id]||[])].sort((a,b)=>a.t-b.t);
      for(const r of rows){
        if(r.t>now)continue;
        const v=stateValue(k,r,c,r.attributes?.unit_of_measurement);
        if(last[k]===v)continue;last[k]=v;
        ev.push({t:Math.max(from,r.t),rawTime:r.t,k,v});
        if(v!==null&&seen[k]===undefined)seen[k]=Math.max(from,r.t);
      }
    }
    ev.sort((a,b)=>a.t-b.t||a.rawTime-b.rawTime);
    const coverageStart=REQUIRED.every(k=>seen[k]!==undefined)?Math.max(...Object.values(seen)):null;
    const state={odometer:null,speed:null,soc:null,ignition:null,charging:null};
    let trip=null,staged=null,preMove=null,lateCharge=null,prev=from,seenParked=false,skipped=0;
    const lateWindow=c.late_update_minutes*60000;
    // Individual HA entities from one vehicle update can be timestamped milliseconds apart.
    const sampleWindow=250;
    const trips=[];
    const snapshot=()=>({...state});
    // Use recorded speed as a consistency check, never as a replacement odometer.
    function trackSpeed(target,speed,elapsed,t){
      if(speed===null){target.movingKnown=false;return;}
      if(speed>1){
        if(t-target.lastSpeed>c.speed_gap_minutes*60000)target.movingKnown=false;
        else {target.moving+=elapsed/1000;target.speedDistance+=speed*elapsed/3600000;}
      }
    }
    function start(t,before,late=null){
      if(!(seenParked||late)||state.ignition!==true||state.charging!==false)return;
      // Speed can report before ignition. Accept only a short, continuously moving,
      // otherwise parked/noncharging lead-in with a known baseline.
      const lead=late?late.lead:preMove&&t-preMove.time<=120000&&state.speed>1?preMove:null;
      const baseline=lead?.baseline||before;
      const delayedStart=!!late?.lead||state.speed>1&&baseline.odometer!==null&&state.odometer!==null&&state.odometer>baseline.odometer;
      trip={start:lead?.time??t,odo0:baseline.odometer??state.odometer,soc0:lead?baseline.soc:(baseline.soc??state.soc),odo1:state.odometer,soc1:state.soc,moved:!!lead,moving:lead?.moving??0,movingKnown:lead?.movingKnown??true,speedDistance:lead?.speedDistance??0,maxSpeed:Math.max(lead?.maxSpeed??0,state.speed??0),delayedStart,uncertainEnd:false,distanceValid:true,energyValid:lead?lead.energyValid:true,lastSpeed:t,lastOdo:state.odometer};
      preMove=null;
    }
    function finish(t,endState,active=false){
      if(!trip)return null;
      const d=trip.odo0!==null&&endState.odometer!==null?endState.odometer-trip.odo0:null,duration=Math.max(0,(t-trip.start)/1000);
      if(!trip.moved||!trip.distanceValid||d===null||d<c.minimum_trip_km||duration<=0||(!trip.delayedStart&&d/(duration/3600)>250)){if(trip.moved&&!active)skipped++;return null;}
      const drop=trip.soc0!==null&&endState.soc!==null?trip.soc0-endState.soc:null;
      const energy=trip.energyValid&&capacity>0&&drop!==null&&drop>0?capacity*drop/100:null;
      const mismatch=trip.movingKnown&&Math.abs(trip.speedDistance-d)>Math.max(1,d*.25);
      const uncertainTime=trip.delayedStart||trip.uncertainEnd;
      const avg=d/(duration/3600),moving=trip.moving>0?d/(trip.moving/3600):null;
      // Quantised odometers and sparse state changes warrant tolerance. Never
      // interpret the comparison as proof of actual speed or departure time.
      const plausibleMax=trip.maxSpeed+Math.max(10,trip.maxSpeed*.15);
      const avgOK=avg<=250&&(!trip.maxSpeed||avg<=plausibleMax);
      const movingOK=trip.movingKnown&&moving!==null&&moving<=250&&trip.maxSpeed>1&&moving<=plausibleMax;
      const timingConfidence=uncertainTime?'reduced':'high';
      const speedConfidence=uncertainTime||mismatch||!trip.movingKnown?'reduced':'high';
      return {start:trip.start,end:t,active,distance:d,energy,consumption:energy===null?null:energy/d*100,duration,avg_speed:avgOK?avg:null,moving_speed:movingOK?moving:null,estimated:true,
        confidence:{duration:timingConfidence,avg_speed:avgOK?speedConfidence:'insufficient',moving_speed:movingOK?speedConfidence:'insufficient'},
        reliability:{delayedStart:trip.delayedStart,uncertainEnd:trip.uncertainEnd,speedDistance:trip.speedDistance,speedDistanceMismatch:mismatch,movingCoverage:trip.movingKnown,maxSpeed:trip.maxSpeed}};
    }
    function commitStaged(){
      if(!staged)return;
      const held=trip;trip=staged.trip;const x=finish(staged.time,staged.end);if(x)trips.push(x);trip=held;staged=null;
    }
    for(let i=0;i<ev.length;){
      const t=ev[i].t, before=snapshot(),delta=Math.max(0,t-prev);
      if(trip)trackSpeed(trip,before.speed,delta,t);
      else if(lateCharge?.lead)trackSpeed(lateCharge.lead,before.speed,delta,t);
      else if(preMove)trackSpeed(preMove,before.speed,delta,t);
      const changed=new Set();
      // Apply different fields from a near-simultaneous acquisition as one batch.
      // A second transition of the same entity is a separate acquisition unless
      // its timestamp is exactly identical (e.g. an initial history boundary).
      while(i<ev.length&&ev[i].t-t<=sampleWindow){
        if(ev[i].t!==t&&changed.has(ev[i].k))break;
        const e=ev[i++];state[e.k]=e.v;changed.add(e.k);
      }
      prev=t;
      // A following active charge is never counted as part of a drive.
      if(state.charging===true){
        if(trip){trip.uncertainEnd=true;const x=finish(t,before);if(x)trips.push(x);trip=null;}
        // Unplugging and ignition-on can arrive together, so keep a parked state seen while charging.
        // The charging status can lag behind ignition-on. Remember that start and
        // any movement, which a charging car cannot make, until the status changes.
        if(state.ignition!==true)lateCharge=null;
        else if(before.ignition===false&&seenParked)lateCharge={baseline:before,lead:null};
        if(lateCharge){
          const {baseline}=lateCharge,moving=state.speed>1;
          const travelled=baseline.odometer!==null&&state.odometer>baseline.odometer;
          if(!lateCharge.lead&&(moving||travelled))lateCharge.lead={time:t,baseline:{...baseline,soc:before.soc},energyValid:before.soc!==null&&state.soc!==null,moving:0,movingKnown:moving,speedDistance:0,maxSpeed:state.speed??0,lastSpeed:t};
          else if(lateCharge.lead&&changed.has('speed')){lateCharge.lead.lastSpeed=t;lateCharge.lead.maxSpeed=Math.max(lateCharge.lead.maxSpeed,state.speed??0);}
        }
        commitStaged();preMove=null;seenParked=state.ignition===false;continue;
      }
      if(state.charging===null){
        lateCharge=null;if(trip?.moved)skipped++;trip=null;commitStaged();preMove=null;seenParked=false;continue;
      }
      if(state.ignition===null){
        lateCharge=null;if(trip?.moved)skipped++;trip=null;commitStaged();preMove=null;seenParked=false;continue;
      }
      // Wait for a known parked state before accepting a new ignition session.
      if(state.ignition===false){
        lateCharge=null;
        if(trip){
          // Accept same-timestamp final readings, then allow a short late odometer/SOC update.
          if(state.odometer===null||state.odometer<trip.lastOdo)trip.distanceValid=false;
          if(state.soc===null)trip.energyValid=false;
          trip.uncertainEnd=state.speed===null||state.speed>1;
          const end={...state};if(state.speed>1||((end.odometer??-1)>(trip.odo0??Infinity)))trip.moved=true;
          staged={trip,end,time:t,initialOdo:end.odometer,lateOdoAt:null,lateSoc:null,lateBlocked:false};trip=null;preMove=null;
        }else{
          // A genuine new zero-to-moving speed transition is a possible next trip.
          // Do not assign its distance to the staged, ignition-off trip.
          const newMovement=changed.has('speed')&&before.speed!==null&&before.speed<=1&&state.speed>1;
          if(staged&&(t-staged.time>lateWindow||newMovement))commitStaged();
          if(newMovement&&seenParked&&before.odometer!==null){
            preMove={time:t,baseline:before,energyValid:before.soc!==null&&state.soc!==null,moving:0,movingKnown:true,speedDistance:0,maxSpeed:state.speed,lastSpeed:t};
          }else if(preMove&&(state.speed===null||state.speed<=1||t-preMove.time>120000||state.odometer===null||state.odometer<preMove.baseline.odometer))preMove=null;
          if(preMove&&state.soc===null)preMove.energyValid=false;
          if(preMove&&changed.has('speed')){preMove.lastSpeed=t;preMove.maxSpeed=Math.max(preMove.maxSpeed,state.speed??0);}
          if(staged&&lateWindow>0&&t-staged.time<=lateWindow){
            // Adaptive parked polling can deliver the final odometer several minutes late.
            // Limit the total correction, never cross ignition/charging/unknown boundaries.
            if(changed.has('odometer')){
              if(state.odometer===null||staged.initialOdo===null||state.odometer<staged.end.odometer||state.odometer-staged.initialOdo>5)staged.lateBlocked=true;
              if(!staged.lateBlocked&&staged.trip.moved&&state.odometer>staged.end.odometer){
                staged.end.odometer=state.odometer;staged.lateOdoAt=t;
              }
            }
            if(changed.has('soc')){
              // A standalone parked SOC decline is not driving consumption.
              staged.lateSoc=state.soc!==null&&staged.end.soc!==null&&state.soc<=staged.end.soc?{value:state.soc,time:t}:null;
            }
            if(!staged.lateBlocked&&staged.lateOdoAt!==null&&staged.lateSoc&&Math.abs(staged.lateOdoAt-staged.lateSoc.time)<=60000){
              staged.end.soc=staged.lateSoc.value;
            }
          }
        }
        seenParked=true;continue;
      }
      if(staged)commitStaged();
      if(!trip&&before.ignition===false)start(t,before);
      else if(!trip&&lateCharge)start(t,before,lateCharge);
      lateCharge=null;
      if(trip){
        if(changed.has('speed')){trip.lastSpeed=t;trip.maxSpeed=Math.max(trip.maxSpeed,state.speed??0);}
        if(state.speed>1||(state.odometer!==null&&trip.odo0!==null&&state.odometer>trip.odo0))trip.moved=true;
        if(changed.has('odometer')){
          if(state.odometer===null||(trip.lastOdo!==null&&state.odometer<trip.lastOdo))trip.distanceValid=false;
          if(state.odometer!==null)trip.lastOdo=state.odometer;
        }
        if(state.soc===null)trip.energyValid=false;
        trip.odo1=state.odometer;trip.soc1=state.soc;
      }
    }
    if(staged)commitStaged();
    let active=null;
    if(trip){
      trackSpeed(trip,state.speed,Math.max(0,now-prev),now);
      active=finish(now,state,true);
      if(!active&&trip.moved)active={start:trip.start,end:now,active:true,distance:trip.distanceValid&&trip.odo0!==null&&state.odometer!==null?Math.max(0,state.odometer-trip.odo0):null,energy:null,consumption:null,duration:(now-trip.start)/1000,avg_speed:null,moving_speed:null,estimated:true,confidence:{duration:trip.delayedStart?'reduced':'high',avg_speed:'insufficient',moving_speed:'insufficient'}};
    }
    trips.sort((a,b)=>a.end-b.end);
    return {trips,active,coverageStart,skipped};
  }
  function summaries(data,count=5){
    const rows=data.trips;
    return {trip:data.active||rows.at(-1)||{},recent:[...rows].reverse().slice(0,clamp(Math.floor(num(count)??5),1,30))};
  }
  function formatDate(t,zone){
    if(!Number.isFinite(t))return ['–',''];
    try{
      const date=new Date(t),opts=zone?{timeZone:zone}:{};
      return [new Intl.DateTimeFormat('en-GB',{...opts,day:'2-digit',month:'short',year:'2-digit'}).format(date),new Intl.DateTimeFormat('en-GB',{...opts,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date)];
    }catch{return [new Date(t).toISOString().slice(0,10),new Date(t).toISOString().slice(11,16)]}
  }
  function format(v,type,c){
    const imperial=c.units==='imperial';if(!nonnegative(v))return ['–',''];
    if(type==='duration')return [String(Math.round(v/60)),'min'];
    if(type==='distance')return [(imperial?v/MILE:v).toFixed(1),imperial?'mi':'km'];
    if(type==='speed')return [(imperial?v/MILE:v).toFixed(0),imperial?'mph':'km/h'];
    if(type==='energy')return [v.toFixed(1),'kWh'];
    if(type==='consumption')return [(imperial?v*MILE:v).toFixed(1),imperial?'kWh/100 mi':'kWh/100 km'];
    return [String(v),''];
  }
  const CSS=`
  :host{display:block}ha-card{display:block;background:var(--ha-card-background,var(--card-background-color,#1c1c1c));color:var(--primary-text-color,#eee);border-radius:20px;overflow:hidden;padding:17px;box-sizing:border-box;container-type:inline-size}
  .header{display:flex;align-items:center;justify-content:space-between;gap:8px}.title{font-size:clamp(16px,4.8cqw,22px);line-height:1.25;font-weight:700;text-align:left;overflow-wrap:anywhere;min-width:0}.header>div{min-width:0}.hero-top{flex-wrap:wrap}.section-title,h3{overflow-wrap:anywhere}.source{font-size:11px;color:var(--secondary-text-color,#aaa);margin-top:4px}
  button{font:inherit;color:var(--primary-text-color,#eee);border:1px solid var(--divider-color,#444);background:transparent;border-radius:12px;padding:8px;cursor:pointer}button:disabled{opacity:.5;cursor:default}button:focus-visible{outline:2px solid var(--primary-color,#4eb3ff)}
  .hero{margin-top:18px}.hero-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}.section-title{font-weight:700;font-size:15px}
  .chip{font-weight:600;padding:7px 10px;border-radius:99px;font-size:11px;white-space:nowrap;background:rgba(110,110,110,.16);color:var(--secondary-text-color,#aaa)}.chip.active{background:color-mix(in srgb,#3d94f2 20%,transparent);color:var(--primary-text-color,#eee)}
  .grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(3px,1.6cqw,8px)}
  .tile{background:var(--secondary-background-color,#80808020);border-radius:12px;min-height:78px;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8px 2px;gap:3px;box-sizing:border-box}
  .label{color:var(--secondary-text-color,#aaa);font-size:clamp(8.5px,2.7cqw,12px);line-height:1.15;display:flex;align-items:center;justify-content:center;max-width:100%;overflow-wrap:anywhere}
  .value{font-size:clamp(14px,4.5cqw,23px);font-weight:700;line-height:1.2;font-variant-numeric:tabular-nums;max-width:100%;overflow-wrap:anywhere}
  .unit{color:var(--secondary-text-color,#aaa);font-size:clamp(8px,2.3cqw,11px);line-height:1.15;display:flex;align-items:center;justify-content:center;max-width:100%;overflow-wrap:anywhere}
  .block{margin-top:18px}.block h3{margin:0 0 10px;font-size:15px;font-weight:700}.table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums}.table th{font-size:11px;color:var(--secondary-text-color,#aaa);font-weight:500;text-align:right}.table th:first-child,.table td:first-child{text-align:left;width:27%}.table th:nth-child(2),.table td:nth-child(2){width:20%}.table th:nth-child(3),.table td:nth-child(3){width:28%}.table th,.table td{overflow-wrap:anywhere}.table td small{white-space:normal}.table td{text-align:right;padding:9px 1px;border-bottom:1px solid var(--divider-color,#333)}.table tr:last-child td{border:0}.table td small{display:block;color:var(--secondary-text-color,#aaa);font-size:10px}.notice{font-size:12px;color:var(--secondary-text-color,#aaa);line-height:1.4;margin-top:10px}.warn{color:#e3a24f}.empty{padding:14px 0;color:var(--secondary-text-color,#aaa);font-size:13px}
  @container(max-width:310px){.tile{padding:7px 1px;border-radius:8px}.table{font-size:10px}.table th{font-size:9px}.table td small{font-size:9px}}
  `;
  const shown=(c,k)=>c.display?.[k]!==false;
  const label=(c,k,f)=>c.labels?.[k]||f;
  const hasValue=r=>r&&Object.keys(METRICS).some(k=>nonnegative(r[k]));
  function formatMetric(row,k,c){
    const [v,u]=format(row?.[k],METRICS[k][1],c);
    return [u&&row?.confidence?.[k]==='reduced'?'~'+v:v,u];
  }
  function confidenceTitle(row,k){
    const status=row?.confidence?.[k];
    return status==='reduced'?' title="Reduced timing or speed confidence"':status==='insufficient'?' title="Insufficient reliable data"':'';
  }
  function tile(c,k,row){
    const [title]=METRICS[k];const [v,u]=formatMetric(row,k,c);
    return '<div class="tile"><div class="label">'+esc(label(c,k,title))+'</div><div class="value"'+confidenceTitle(row,k)+'>'+esc(v)+'</div><div class="unit">'+esc(u)+'</div></div>';
  }
  function grid(c,keys,row){return '<div class="grid">'+keys.map(k=>tile(c,k,row)).join('')+'</div>';}
  function table(c,rows,zone){
    if(!rows.length)return '<div class="empty">No completed trips available.</div>';
    const cols=['distance','consumption','avg_speed'];
    return '<table class="table"><thead><tr><th>'+esc(label(c,'date','Date'))+'</th>'+cols.map(k=>'<th>'+esc(label(c,k,METRICS[k][0]))+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>{
      const [date,time]=formatDate(r.end??r.start,zone);
      return '<tr><td>'+esc(date)+(time?'<small>'+esc(time)+'</small>':'')+'</td>'+cols.map(k=>{const [v,u]=formatMetric(r,k,c);return '<td'+confidenceTitle(r,k)+'>'+esc(v)+(u?'<small>'+esc(u)+'</small>':'')+'</td>'}).join('')+'</tr>';
    }).join('')+'</tbody></table>';
  }
  class TripsCard extends HTMLElement{
    constructor(){super();this.attachShadow({mode:'open'});this._history={};this._generation=0;this._lastFetch=0;this._nextFetch=0;this._historyEnd=0;}
    static getStubConfig(){return {}}
    static getConfigElement(){return document.createElement('chery-trips-card-editor')}
    getCardSize(){return 7}getGridOptions(){return {columns:12,min_columns:6}}
    setConfig(input){
      if(!input||typeof input!=='object')throw Error('Invalid CarLinko Trips Card configuration');
      const c=cfg(input);
      // Cosmetic changes must not restart a multi-day history scan in the editor.
      const signature=x=>JSON.stringify(Object.fromEntries(Object.entries(x||{}).filter(([k])=>!['name','show_title','labels','display','units','recent_trip_count'].includes(k))));
      const changed=signature(c)!==signature(this._c);
      this._c=c;if(changed){this._generation++;this._history={};this._nextFetch=0;this._historyEnd=0;this._data=null;this._meta=null;this._error=null;this._loading=false;this._identity=null;}
      else if(this._meta)this._data=summaries(this._meta,c.recent_trip_count);
      if(this._hass)this.hass=this._hass;
    }
    connectedCallback(){
      if(!this._bound){this._bound=true;const act=ev=>{
        if(ev.target.closest('[data-action="refresh"]'))this.refresh(true);
      };this.shadowRoot.addEventListener('click',act);}
      clearInterval(this._timer);this._timer=setInterval(()=>{if(this._hass&&this._c)this.refresh()},30000);
      if(this._hass)this.hass=this._hass;
    }
    disconnectedCallback(){clearInterval(this._timer);this._generation++;this._loading=false;this._nextFetch=0;}
    set hass(h){
      this._hass=h;if(!this._c)return;
      this._e=findEntities(this._c,h);
      const identity=JSON.stringify(REQUIRED.map(k=>this._e[k]));
      if(this._identity!==identity){this._generation++;this._identity=identity;this._history={};this._historyEnd=0;this._nextFetch=0;this._data=null;this._meta=null;this._error=null;this._loading=false;}
      this.refresh();
    }
    missing(){return REQUIRED.filter(k=>!this._e?.[k]);}
    async refresh(force=false){
      if(!this._c||!this._hass)return;
      const missing=this.missing();if(missing.length){this.render();return;}
      if(this._loading||(!force&&Date.now()<this._nextFetch)){this.render();return;}
      const token=++this._generation,c=this._c,e={...this._e},h=this._hass,now=Date.now(),cutoff=now-c.history_days*DAY,ids=[...new Set(REQUIRED.map(k=>e[k]))];
      this._loading=true;this._error=null;this._nextFetch=now+c.refresh_minutes*60000;this.render();
      try{
        // Small bounded batches for first load, incremental requests thereafter.
        const from=Math.max(cutoff,this._historyEnd?this._historyEnd-120000:cutoff);
        let combined=this._history;
        for(let start=from;start<now;){
          const end=Math.min(start+3*DAY,now);
          const url='history/period/'+encodeURIComponent(new Date(start).toISOString())+'?filter_entity_id='+encodeURIComponent(ids.join(','))+'&end_time='+encodeURIComponent(new Date(end).toISOString())+'&significant_changes_only=0';
          const raw=await h.callApi('GET',url);
          if(token!==this._generation)return;
          combined=mergeHistory(combined,extractHistory(raw,ids),cutoff);start=end;
        }
        if(token!==this._generation)return;
        this._history=combined;this._historyEnd=now;this._lastFetch=now;
        const computed=reconstruct(combined,e,c,cutoff,now);
        this._data=summaries(computed,this._c.recent_trip_count);this._meta=computed;
        this._error=REQUIRED.filter(k=>!(combined[e[k]]||[]).length).length?'One or more required sensors have no Recorder history.':null;
      }catch(err){if(token===this._generation)this._error='Unable to read Recorder history. Check entity recording and access permissions. '+(err?.message||'');}
      finally{if(token===this._generation){this._loading=false;this.render();}}
    }
    render(){
      const c=this._c,d=this._data||{},missing=this.missing();
      let html='<style>'+CSS+'</style><ha-card><div class="header"><div>'+(c.show_title===false?'':'<div class="title" role="heading" aria-level="2">'+esc(c.name||'Vehicle Trips')+'</div>')+'<div class="source">Recorded History · Estimated</div></div>'+'<button data-action="refresh" '+(this._loading||missing.length?'disabled':'')+' aria-label="Refresh history"><ha-icon icon="mdi:refresh"></ha-icon></button></div>';
      if(missing.length)html+='<div class="notice warn">Select '+esc(missing.join(', '))+' in the card editor.</div>';
      if(this._error)html+='<div class="notice warn">'+esc(this._error)+'</div>';
      if(this._loading&&!d.trip)html+='<div class="notice">Loading Recorder history…</div>';
      if(shown(c,'current')&&(hasValue(d.trip)||!missing.length)){
        const row=d.trip||{};
        html+='<div class="hero"><div class="hero-top"><span class="section-title">'+esc(label(c,'current',row.active===true?'Current Trip':row.active===false?'Last Trip':TITLES.current))+'</span>'+(row.active===true?'<span class="chip active">In Progress</span>':row.active===false?'<span class="chip">Completed</span>':'')+'</div>'+grid(c,['distance','consumption','duration','avg_speed'],row)+'</div>';
      }
      if(shown(c,'recent'))html+='<div class="block"><h3>'+esc(label(c,'recent',TITLES.recent))+'</h3>'+table(c,d.recent||[],this._hass?.config?.time_zone)+'</div>';
      html+='</ha-card>';if(html!==this._html){this._html=html;this.shadowRoot.innerHTML=html;}
    }
  }
  const field=(name,label,selector)=>({name,label,selector});
  const select=(name,label,options)=>field(name,label,{select:{mode:'dropdown',options:options.map(([value,label])=>({value,label}))}});
  const text=(name,label)=>field(name,label,{text:{}});
  const number=(name,label,min,max,step)=>field(name,label,{number:{min,max,step,mode:'box'}});
  const entity=(name,label,domain)=>field('entity_'+name,label,{entity:domain?{filter:[{domain}]}:{}});
  const titleFields=[
    {name:'show_title',label:'Show Card Title',selector:{boolean:{}}},
    {name:'name',label:'Card Title',selector:{text:{}}}
  ];
  const schema={
    main:[...titleFields,select('units','Display Units',[['metric','Metric'],['imperial','Imperial']])],
    inputs:[field('device','Vehicle Device (Optional)',{device:{}}),...REQUIRED.map(k=>entity(k,({odometer:'Odometer',speed:'Vehicle speed',soc:'Battery SOC',ignition:'Ignition / HV Ready',charging:'Charging Status Sensor'})[k])),number('battery_kwh','Usable Battery Capacity (kWh)',1,1000,.1)],
    reconstruction:[number('history_days','History days (1–30)',1,30,1),number('minimum_trip_km','Minimum completed trip distance (km)',.1,50,.1),number('refresh_minutes','History refresh (minutes)',1,60,1),number('speed_gap_minutes','Maximum speed interval for moving-time estimate (minutes)',1,30,1),number('late_update_minutes','Late odometer update allowance (minutes; 0 disables)',0,10,1),select('odometer_unit','Odometer fallback unit (if missing)',[['km','km'],['mi','miles']]),select('speed_unit','Speed fallback unit (if missing)',[['km/h','km/h'],['mph','mph']]),text('ignition_on','Ignition active values (comma separated)'),text('ignition_off','Ignition inactive values'),text('charging_on','Actively charging values'),text('charging_off','Charging inactive values')],
    display:[...Object.entries(TITLES).map(([k,v])=>field('show_'+k,'Show '+v,{boolean:{}})),number('recent_trip_count','Number of recent trips',1,30,1)],
    labels:[...Object.entries(TITLES).map(([k,v])=>text('label_'+k,v+' heading')), ...Object.entries(METRICS).map(([k,v])=>text('label_'+k,v[0]+' label')),text('label_date','Date column label')]
  };
  const sections=[['inputs','Vehicle Sensors',true],['reconstruction','Reconstruction Settings'],['display','Display Options'],['labels','Label Overrides']];
  const absent=v=>v===undefined||v===null||v==='';
  const compare=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function formValue(c,k){const defaults=cfg(c);if(k.startsWith('entity_'))return c.entities?.[k.slice(7)];if(k==='show_title')return c.show_title??true;if(k.startsWith('show_'))return shown(c,k.slice(5));if(k.startsWith('label_'))return c.labels?.[k.slice(6)];return defaults[k];}
  function mergeForm(c,group,before,after){
    let next=cleanConfig(c);let changed=false;
    for(const {name:k} of schema[group]){
      const v=after[k];if(compare(before[k],v)||(absent(before[k])&&absent(v)))continue;changed=true;
      if(k==='device')delete next.device_id;
      const bucket=k.startsWith('entity_')?'entities':k!=='show_title'&&k.startsWith('show_')?'display':k.startsWith('label_')?'labels':null;
      if(bucket){const f=k.slice(k.indexOf('_')+1);next[bucket]={...next[bucket]};if(absent(v))delete next[bucket][f];else next[bucket][f]=v;if(!Object.keys(next[bucket]).length)delete next[bucket];}
      else if(absent(v))delete next[k];else next[k]=v;
    }
    if(changed){
      const allowed=new Set(REQUIRED);
      if(next.entities)next.entities=Object.fromEntries(Object.entries(next.entities).filter(([k])=>allowed.has(k)));
      if(next.display)next.display=Object.fromEntries(Object.entries(next.display).filter(([k])=>Object.hasOwn(TITLES,k)));
      if(next.labels)next.labels=Object.fromEntries(Object.entries(next.labels).filter(([k])=>Object.hasOwn(TITLES,k)||Object.hasOwn(METRICS,k)||k==='date'));
    }
    return changed?next:c;
  }
  class TripsEditor extends HTMLElement{
    constructor(){super();this.attachShadow({mode:'open'});}
    setConfig(c){this._c=c||{};this.render()}
    set hass(h){this._h=h;this.render()}
    fieldValue(key,c,resolved,read){
      if(key==='device')return resolved.device;
      if(key==='show_title')return c.show_title??true;
      if(key==='name')return c.name??'Vehicle Trips';
      if(key.startsWith('entity_'))return resolved.out[key.slice(7)];
      return read(c,key);
    }
    describeFields(fields,c,resolved){
      return fields.map(field=>{
        if(!field.name.startsWith('entity_'))return field;
        const key=field.name.slice(7), id=resolved.out[key];
        const manual=Object.hasOwn(c.entities||{},key);
        if(!id&&!manual)return field;
        const state=this._h.states?.[id]?.state;
        const unavailable=id&&(!state||state==='unavailable'||state==='unknown');
        const mode=manual?(id?'Manual':'Disabled'):'Auto';
        return {...field,label:field.label+' · '+mode+(unavailable?' · Unavailable':'')};
      });
    }
    updateDiscovery(c,resolved){
      const overrides=REQUIRED.filter(key=>Object.hasOwn(c.entities||{},key));
      const restore=this.shadowRoot.querySelector('[data-restore]');
      restore.hidden=this.shadowRoot.querySelector('[data-scope]').hidden=!overrides.length;
      restore.onclick=()=>{
        const next={...c,entities:{...c.entities}};
        for(const key of overrides)delete next.entities[key];
        if(!Object.keys(next.entities).length)delete next.entities;
        this.emitConfig(next);
      };
      const status=this.shadowRoot.querySelector('[data-discovery]');
      const missing=resolved.device&&!Object.values(this._h.entities||{}).some(e=>e.device_id===resolved.device&&!e.disabled_by);
      const notice=resolved.multiple?'Multiple vehicles available. Choose a device for discovery.':missing?'Selected device unavailable.':'';
      const manual=overrides.length?'Review manual mappings: '+overrides.join(', '):'';
      const message=[notice,manual].filter(Boolean).join(' ');
      if(status.textContent!==message)status.textContent=message;
      status.hidden=!status.textContent;
      // Wait for HA to attach its change listener. Never persist inferred entity IDs.
      if(this.isConnected && resolved.device && !c.device && !c.device_id){
        this._pendingDevice=resolved.device;
        queueMicrotask(()=>{
          if(this.isConnected && this._c===c && this._pendingDevice===resolved.device)
            this.emitConfig({...c,device:resolved.device});
        });
      }else this._pendingDevice=null;
    }
    connectedCallback(){this.render();}
    init(){
      this.shadowRoot.innerHTML='<style>:host{display:block}[data-restore]{font:inherit;color:var(--primary-color,#2675ac);cursor:pointer;background:none;border:1px solid var(--divider-color,#888);border-radius:10px;padding:9px}details{margin-top:10px;padding:12px;border:1px solid var(--divider-color,#8886);border-radius:12px}summary{font-weight:600;cursor:pointer;min-height:24px}details[open] summary{margin-bottom:10px}p{font-size:13px;line-height:1.4;color:var(--secondary-text-color,#aaa)}</style><p>Choose a vehicle to discover compatible CarLinko sensors, or select entities manually.</p><p data-discovery role="status"></p><button type="button" data-restore hidden>Restore Automatic Discovery</button><p data-scope hidden>Clears the listed sensor overrides on this card only.</p><ha-form data-section="main"></ha-form>'+sections.map(([k,title,open])=>'<details '+(open?'open':'')+'><summary>'+title+'</summary>'+(k==='inputs'?'<p>All five sensors and battery capacity are required. Select active charging status separately from cable connection.</p>':k==='reconstruction'?'<p>Recorder retention limits available data. Adjust active/inactive value lists if your integration uses different states.</p>':'')+'<ha-form data-section="'+k+'"></ha-form></details>').join('');
      this._forms={};
      for(const f of this.shadowRoot.querySelectorAll('ha-form')){
        const k=f.dataset.section;this._forms[k]=f;f.schema=schema[k];f.computeLabel=x=>x.label||x.name;
        f.addEventListener('value-changed',ev=>{ev.stopPropagation();if(!ev.detail?.value)return;const next=mergeForm(this._c,k,f._cardData||{},ev.detail.value);if(next!==this._c)this.emitConfig(next);});
      }
    }
    emitConfig(next){
      if(compare(next,this._c))return;
      this._c=next;
      this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:next},bubbles:true,composed:true}));
      this.render();
    }
    render(){
      if(!this._c||!this._h)return;if(!this._forms)this.init();
      const c=this._c, resolved=choose(c,this._h);
      this.updateDiscovery(c,resolved);
      for(const [key,form] of Object.entries(this._forms)){
        const fields=this.describeFields(schema[key],c,resolved);
        const data={};
        for(const field of fields){
          const v=this.fieldValue(field.name,c,resolved,formValue);
          if(!absent(v))data[field.name]=v;
        }
        form.hass=this._h;
        if(!compare(form.schema,fields))form.schema=fields;
        if(!compare(form._cardData,data)){form._cardData={...data};form.data=data;}
      }
    }
  }
  if(!customElements.get('chery-trips-card'))customElements.define('chery-trips-card',TripsCard);
  if(!customElements.get('chery-trips-card-editor'))customElements.define('chery-trips-card-editor',TripsEditor);
  if(!(window.customCards||[]).some(x=>x.type==='chery-trips-card'))(window.customCards=window.customCards||[]).push({type:'chery-trips-card',name:'CarLinko Trips Card',description:'Vehicle trip statistics from recorded sensor history',preview:true});
  // Test-only CommonJS export. The browser has no module global.
  if(typeof module!=='undefined'&&module.exports)module.exports={VERSION,cfg,findEntities,extractHistory,mergeHistory,reconstruct,summaries,convert,format,formatMetric,formatDate,mergeForm};
})();
