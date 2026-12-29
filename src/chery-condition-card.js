/* CarLinko Vehicle Condition Card v1.0.4 — standalone Home Assistant Lovelace card */
(() => {
  const norm=v=>String(v??'').trim().toLowerCase();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bad=v=>['','unknown','unavailable','none','null'].includes(norm(v));
  const num=v=>bad(v)||!Number.isFinite(Number(v))?null:Number(v);
  const own=(o,k)=>Object.hasOwn(o||{},k);
  const POS=['front_left','front_right','rear_left','rear_right'];
  const NAMES=['Front Left','Front Right','Rear Left','Rear Right'];
  const SHORT=['fl','fr','rl','rr'];
  const paintHex=c=>vehiclePacks.colour(c,'condition');
  function clearPaint(c){
    const next={...c,vehicle_colour:vehiclePacks.preset(c,'condition',c.colour_preset ?? '')[0]};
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

  const aliases={
    lock:['lock','door_lock','central_lock','vehicle_lock','lock_status'],
    boot:['liftgate','boot','trunk','tailgate','boot_open','trunk_open'],
    climate:['climate','ac','air_con','air_conditioning','ac_compressor'],
    voltage:['volt12','12v_battery','battery_12v_voltage','12v_battery_voltage','auxiliary_battery_voltage','battery_voltage','12v_voltage','aux_battery_voltage','low_voltage_battery','low_voltage_battery_voltage','battery_12v'],
    location:['at_home','ble_at_home','home_away','location'],
    last_reading:['last_reading','last_update','last_updated'],
    doors:['door','doors','door_open','doors_open'],windows:['windows','window','windows_open','window_open']
  };
  POS.forEach((p,i)=>{
    const q=SHORT[i],rev=p.split('_').reverse().join('_');
    aliases['pressure_'+p]=['tyre_pressure_'+p,'tire_pressure_'+p,p+'_tyre_pressure',p+'_tire_pressure','pressure_'+p,'tyre_'+p+'_pressure','tire_'+p+'_pressure','tyre_pressure_'+q,'tire_pressure_'+q,'tpms_'+p+'_pressure','tyre_pressure_'+rev,'tire_pressure_'+rev,p+'_pressure'];
    aliases['temperature_'+p]=['tyre_temperature_'+p,'tire_temperature_'+p,'tyre_temp_'+p,'tire_temp_'+p,p+'_tyre_temperature',p+'_tire_temperature','temperature_'+p,'tyre_'+p+'_temperature','tire_'+p+'_temperature','tyre_temperature_'+q,'tire_temperature_'+q,'tpms_'+p+'_temperature','tyre_temperature_'+rev,'tire_temperature_'+rev,p+'_temperature'];
    aliases['tyre_state_'+p]=['tyre_'+p+'_state','tire_'+p+'_state','tyre_'+p+'_status','tire_'+p+'_status'];
    aliases['door_'+p]=['door_'+p,p+'_door','door_'+q,'door_'+rev,p+'_door_open',...(i===0?['door_driver_left']:i===1?['door_driver_right']:[])];
    aliases['window_'+p]=['window_'+p,p+'_window','window_'+q,'window_'+rev,p+'_window_open'];
  });
  const domainFor=k=>k==='lock'?['lock','binary_sensor','sensor']:k==='climate'?['climate','binary_sensor','switch','sensor']:k==='location'?['binary_sensor','device_tracker','sensor']:k.startsWith('door')||k.startsWith('window')||k==='boot'?['binary_sensor','cover','sensor']:['sensor'];
  const keyname=s=>norm(s).replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
  const choose=(cfg,h)=>{
    const es=Object.entries(h.entities||{}).map(([id,e])=>({...e,entity_id:e.entity_id||id})).filter(e=>!e.disabled_by);
    const platform=e=>/car[_-]?linko/i.test(e.platform||'');
    const compatible=e=>Object.entries(aliases).some(([k,keys])=>{
      const [domain,id]=e.entity_id.split('.');
      const name=keyname(id);
      return domainFor(k).includes(domain)&&keys.some(a=>keyname(e.translation_key)===a||name===a||name.endsWith('_'+a));
    });
    const ids=[...new Set(es.filter(e=>platform(e)&&e.device_id&&compatible(e)).map(e=>e.device_id))];
    const explicit=cfg.device||cfg.device_id;
    const dev=explicit||(ids.length===1?ids[0]:null);
    const pool=dev?es.filter(e=>e.device_id===dev):[];
    const out={};
    for(const [k,keys] of Object.entries(aliases)){
      if(own(cfg.entities,k)){out[k]=cfg.entities[k];continue;}
      const domains=domainFor(k);
      const choices=pool.filter(e=>domains.includes(e.entity_id.split('.')[0]));
      let match;
      for(const a of keys){
        match=choices.find(e=>keyname(e.translation_key)===a)
          ||choices.find(e=>{let n=keyname(e.entity_id.split('.')[1]);return n===a||n.endsWith('_'+a);});
        if(match)break;
      }
      out[k]=match?.entity_id;
    }
    return {out,device:dev,multiple:!explicit&&ids.length>1};
  };
  const openState=s=>{const v=norm(s);return ['on','open','opening','closing','ajar','unlocked'].includes(v)?true:['off','closed','locked'].includes(v)?false:null};
  const lockState=s=>{const v=norm(s);return ['on','unlocked','unlocking'].includes(v)?true:['off','locked','locking'].includes(v)?false:null};
  const climateState=st=>{if(!st||bad(st.state))return null;const v=norm(st.state),a=norm(st.attributes?.hvac_action);return ['off','idle','on_hold'].includes(v)||['idle','off'].includes(a)?false:true;};
  const aggregate=(values,overall)=>values.includes(true)||overall===true?true:values.length&&values.every(v=>v===false)?false:overall===false?false:null;
  const mode=(c,k,def='always')=>c.display?.[k]||def;
  const show=(m,isWarning)=>m!=='hidden'&&(m!=='warnings'||isWarning);
  const pressure=(v,u)=>{if(v===null||v<0)return null;const f={bar:1,kpa:.01,psi:.0689475729,mpa:10,pa:.00001,hpa:.001};return own(f,norm(u))?v*f[norm(u)]:null;};
  const tempC=(v,u)=>{if(v===null)return null;u=norm(u).replace(/[°\s]/g,'');return ['c','celsius'].includes(u)?v:['f','fahrenheit'].includes(u)?(v-32)*5/9:u==='k'?v-273.15:null;};
  const volts=(v,u)=>v===null?null:norm(u)==='v'?v:norm(u)==='mv'?v/1000:null;
  function severity(v,low,criticalLow,high,criticalHigh){
    if(v===null)return 'unknown';
    if((num(criticalLow)!==null&&v<=num(criticalLow))||(num(criticalHigh)!==null&&v>=num(criticalHigh)))return 'critical';
    if((num(low)!==null&&v<=num(low))||(num(high)!==null&&v>=num(high)))return 'warning';
    return 'normal';
  }
  // Cars with indirect monitoring report a status per wheel instead of a pressure.
  const TYRE_STATES={normal:['Normal','normal'],insufficient:['Insufficient','warning'],incompatible:['Incompatible','warning'],under_inflated:['Under-inflated','critical']};
  const tyreState=s=>own(TYRE_STATES,norm(s))?TYRE_STATES[norm(s)]:['Unknown','unknown'];
  const warn=s=>s==='critical'||s==='warning';
  const CSS=`
  :host{display:block}ha-card{background:var(--ha-card-background,var(--card-background-color,#1c1c1c));color:var(--primary-text-color,#eee);border-radius:20px;overflow:hidden;box-sizing:border-box;padding:0;position:relative;container-type:inline-size}
  .scene{position:relative;isolation:isolate;color:#eee;background:#1c1c1c;padding:16px 16px 12px;min-height:98cqw;box-sizing:border-box;display:flex;flex-direction:column}
  .scene::before{content:"";position:absolute;inset:0;z-index:-2;background-image:var(--driveway);background-size:cover;background-position:center;opacity:.93}
  .scene::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,#1c1c1c 0%,transparent 18%,transparent 82%,var(--ha-card-background,var(--card-background-color,#1c1c1c)) 100%)}
  .scene.studio::before{background:radial-gradient(ellipse at 50% 46%,#424243 0%,#29292b 30%,#1c1c1c 75%)}
  .head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-height:28px;position:relative;z-index:4}.title{font-size:clamp(16px,4.8cqw,22px);line-height:1.25;font-weight:700;text-align:left;overflow-wrap:anywhere;min-width:0}.locks{margin-left:auto;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px}.head{flex-wrap:wrap}.head .title{flex:1 1 48%}
  .field{position:relative;flex:1;min-height:74cqw;margin-top:8px}.car{position:absolute;width:var(--vehicle-width,31%);height:var(--vehicle-height,90%);left:50%;top:50%;transform:translate(-50%,-50%);object-fit:contain;filter:drop-shadow(4px 8px 8px #0009);pointer-events:none}
  /* The wall light is above and left of the parked vehicle. Cast the shadow down-right. */
  .scene.night .car{filter:var(--vehicle-night-light,) drop-shadow(1px 2px 2px #0007) drop-shadow(2.8cqw 1.8cqw 1.35cqw rgba(0,0,0,.58))}
  .tyre{position:absolute;width:29%;text-align:center;display:flex;flex-direction:column;align-items:center;gap:3px;line-height:1.15;text-shadow:0 1px 5px #000;box-sizing:border-box}.tyre .label{font-size:clamp(10px,3.1cqw,15px);color:#d2d2d2}.value{font-size:clamp(17px,6cqw,30px);font-weight:700;white-space:nowrap}.value.status{font-size:clamp(11px,3.6cqw,18px)}.unit{font-size:clamp(9px,2.7cqw,13px);font-weight:400;color:#ddd;margin-left:3px}.temperature{font-size:clamp(11px,3.4cqw,17px)}.tyre hr{width:78%;margin:2px 0;border:0;border-bottom:1px solid #ffffff30}.tl,.bl{left:0}.tr,.br{right:0}.tl,.tr{top:var(--front-tyres,12%)}.bl,.br{bottom:var(--rear-tyres,12%)}
  .unknown{color:#a7a7a7}.warning{color:#ffab40}.critical{color:#ff6565}.normal{color:#f0f0f0}.ok{color:#45ca70}
  .chips{display:flex;justify-content:center;flex-wrap:wrap;gap:6px;padding:0 12px 8px}.chip{display:inline-flex;align-items:center;gap:5px;font-size:clamp(10px,3.05cqw,14px);line-height:1.15;font-weight:600;padding:7px 10px;border-radius:100px;background:#292929;white-space:nowrap;border:0;font-family:inherit}.chip.warning{background:#533b20}.chip.critical{background:#572c2c}.chip.ok{background:#24332a}.dot{width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}.chip ha-icon{--mdc-icon-size:16px}.chip.unknown{background:#292929}.chips .chip{background:color-mix(in srgb,currentColor 14%,transparent);color:var(--primary-text-color,#eee)}.chips .ok{background:color-mix(in srgb,#22b455 18%,transparent)}.chips .ok .dot{color:#22b455}.chips .warning{background:color-mix(in srgb,#ffab40 20%,transparent)}.chips .warning :is(.dot,ha-icon){color:#ffab40}.chips .critical{background:#ac2323;color:white}
  .marker{position:absolute;z-index:3;display:flex;align-items:center;gap:2px;max-width:32%;transform:translateY(-50%);color:#ffad38;font-size:clamp(8px,2.45cqw,12px);font-weight:700;text-shadow:0 1px 4px black}.marker.left{right:var(--marker-edge,64%);flex-direction:row-reverse}.marker.right{left:var(--marker-edge,64%)}.marker i{width:clamp(8px,3cqw,20px);height:1px;background:currentColor;flex-shrink:1}.marker button{border:1px solid #ff9b32;background:#49301ce8;color:inherit;border-radius:8px;padding:4px;display:grid;place-items:center;flex:none}.marker ha-icon{--mdc-icon-size:clamp(14px,4.1cqw,21px)}.marker .words{line-height:1.05}.boot-marker{position:absolute;z-index:4;left:50%;bottom:var(--boot-bottom,1%);transform:translateX(-50%);max-width:100%}
  .diag{font-size:12px;color:var(--secondary-text-color,#aaa);padding:4px 16px 14px}.diag.warning{color:var(--primary-text-color,#eee);background:color-mix(in srgb,#ffab40 20%,transparent)}.empty{padding:14px;font-size:13px;color:var(--secondary-text-color,#aaa)}[data-e]{cursor:pointer} [data-e]:focus-visible{outline:2px solid #4eb3ff;outline-offset:2px;border-radius:4px} button{cursor:pointer}
  @container (max-width:290px){.scene{padding:12px 8px 8px;min-height:104cqw}.marker .words{display:none}.chip{padding:6px 7px}.chips{gap:4px}}
  @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  `;
  const icon=(i)=>'<ha-icon icon="mdi:'+i+'"></ha-icon>';
  const tap=id=>id?' data-e="'+esc(id)+'" tabindex="0" role="button"':'';
  const chip=(text,cls,id,i)=>'<span class="chip '+cls+'"'+tap(id)+'>'+ (i?icon(i):'<span class="dot"></span>')+esc(text)+'</span>';
  class ConditionCard extends HTMLElement{
    constructor(){super();this.attachShadow({mode:'open'});}
    static getStubConfig(){return {}}
    static getConfigElement(){return document.createElement('chery-condition-card-editor')}
    getCardSize(){return 7}
    getGridOptions(){return {columns:12,min_columns:6}}
    setConfig(c){this._c={...c};this._sig=null;if(this._hass)this.hass=this._hass;}
    connectedCallback(){
      clearInterval(this._timer);this._timer=setInterval(()=>{if(this._hass)this.hass=this._hass},1000);
      if(this._bound)return;this._bound=true;
      const act=e=>{const id=e.target.closest('[data-e]')?.dataset.e;if(id)this.dispatchEvent(new CustomEvent('hass-more-info',{detail:{entityId:id},bubbles:true,composed:true}));};
      this.shadowRoot.addEventListener('click',act);
      this.shadowRoot.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('[data-e]:not(button)')){e.preventDefault();act(e)}});
    }
    disconnectedCallback(){clearInterval(this._timer)}
    set hass(h){this._hass=h;if(!this._c)return;if(this._registry!==h.entities||!this._e||!this._sig){this._registry=h.entities;const r=choose(this._c,h);this._e=r.out;this._multiple=r.multiple;}
      const ids=Object.values(this._e).filter(Boolean).concat('sun.sun');
      const stamp=JSON.stringify([this._e,ids.map(id=>{const s=h.states[id];return [s?.state,s?.attributes?.unit_of_measurement,s?.attributes?.hvac_action]}),Math.floor(Date.now()/1000)]);
      if(stamp===this._sig)return;this._sig=stamp;this.draw();
    }
    draw(){
      const c=this._c,E=this._e,h=this._hass,st=k=>h.states[E[k]],s=k=>st(k)?.state,n=k=>num(s(k)),u=k=>st(k)?.attributes?.unit_of_measurement,open=k=>openState(s(k)),t=c.thresholds||{};
      const bg=c.background||'auto',night=bg==='night'||(bg==='auto'&&h.states['sun.sun']?.state==='below_horizon'),studio=bg==='studio';
      const pack=vehiclePacks.get(c,'condition');
      const image=night?pack.night:pack.day;
      const paint=paintHex(c),background=studio?'none':'url("'+(night?conditionArtwork.night:conditionArtwork.day)+'")';
      const layout=pack.layout?';'+pack.layout:'';
      const lighting=night&&pack.nightFilter?' style="--vehicle-night-light:'+pack.nightFilter+'"':'';
      const dm=mode(c,'doors'),wm=mode(c,'windows'),bm=mode(c,'boot'),lm=mode(c,'lock'),cm=mode(c,'climate','warnings'),vm=mode(c,'voltage');
      const dr=POS.map(p=>E['door_'+p]?open('door_'+p):null),wr=POS.map(p=>E['window_'+p]?open('window_'+p):null),ds=aggregate(dr,open('doors')),ws=aggregate(wr,open('windows')),bs=open('boot'),ls=lockState(s('lock')),cs=climateState(st('climate'));
      const dCount=dr.filter(Boolean).length,wCount=wr.filter(Boolean).length;
      const summary=(kind,state,count,id,m)=>show(m,state===true)&&id?chip(state===true?(count===0?kind+' Open':count+' '+kind+(count===1?'':'s')+' Open'):state===false?kind+(kind==='Boot'?'':'s')+' Closed':kind+(kind==='Boot'?'':'s')+' Unknown',state===true?'warning':state===false?'ok':'unknown',id):'';
      const ids=(base,arr)=>E[base+'s']||E[base+'_'+POS[arr.findIndex(Boolean)]]||POS.map(p=>E[base+'_'+p]).find(Boolean);
      let lock=E.lock&&show(lm,ls===true)?chip(ls===true?'Unlocked':ls===false?'Locked':'Lock Unknown',ls===true?'warning':ls===false?'ok':'unknown',E.lock,ls===true?'lock-open-variant':'lock'):'';
      const loc=norm(s('location'));
      if(c.show_location===true&&E.location)lock+=chip(loc==='home'||loc==='on'?'Home':bad(loc)?'Location Unknown':'Away','normal',E.location);
      const tyreParts=POS.map((p,i)=>{
        const pk='pressure_'+p,tk='temperature_'+p,pv=pressure(n(pk),u(pk)),tv=tempC(n(tk),u(tk));
        const ps=severity(pv,t.pressure_low,t.pressure_critical_low,t.pressure_high,t.pressure_critical_high),ts=severity(tv,null,null,t.temperature_high,t.temperature_critical_high);
        const pm=mode(c,'pressure'),tm=mode(c,'temperature'),pvshow=show(pm,warn(ps))&&!!E[pk],tvshow=show(tm,warn(ts))&&!!E[tk];
        const sk='tyre_state_'+p,[label,ss]=tyreState(s(sk)),svshow=!E[pk]&&!!E[sk]&&show(pm,warn(ss));
        if(!pvshow&&!tvshow&&!svshow)return '';
        const pu=c.pressure_unit==='psi'?'psi':c.pressure_unit==='kPa'?'kPa':'bar',val=pv===null?'–':(pv*(pu==='psi'?14.5037738:pu==='kPa'?100:1)).toFixed(pu==='bar'?1:0);
        const tu=c.temperature_unit==='°F'?'°F':'°C',temp=tv===null?'–':Math.round(tu==='°F'?tv*9/5+32:tv)+tu;
        return '<div class="tyre '+['tl','tr','bl','br'][i]+'"><span class="label">'+NAMES[i]+'</span>'+(pvshow?'<span class="value '+ps+'"'+tap(E[pk])+'>'+val+'<span class="unit">'+(pv===null?'':pu)+'</span></span>':'')+(svshow?'<span class="value status '+ss+'"'+tap(E[sk])+'>'+label+'</span>':'')+(tvshow?'<span class="temperature '+ts+'"'+tap(E[tk])+'>'+temp+'</span>':'')+'<hr></div>';
      }).join('');
      let markers='';
      POS.forEach((p,i)=>{
        const d=dm!=='hidden'&&dr[i]===true,w=wm!=='hidden'&&wr[i]===true;if(!d&&!w)return;
        const mk=(kind,key,ico)=>'<button type="button" data-e="'+esc(E[key])+'" title="'+NAMES[i]+' '+kind+' Open" aria-label="'+NAMES[i]+' '+kind+' Open">'+icon(ico)+'</button>';
        markers+='<div class="marker '+(i%2?'right':'left')+'" style="top:'+pack.markerRows[i<2?0:1]+'%">'+(d?mk('Door','door_'+p,'car-door'): '')+(w?mk('Window','window_'+p,'car-door-lock'): '')+'<i></i><span class="words">'+(d&&w?'Door / Window':d?'Door Open':'Window Open')+'</span></div>';
      });
      if(bs===true&&bm!=='hidden')markers+='<div class="boot-marker">'+chip('Boot Open','warning',E.boot,'car-back')+'</div>';
      const v=volts(n('voltage'),u('voltage')),vs=severity(v,t.voltage_low,t.voltage_critical_low,t.voltage_high,t.voltage_critical_high);
      let chips=summary('Door',ds,dCount,ids('door',dr),dm)+summary('Window',ws,wCount,ids('window',wr),wm)+summary('Boot',bs,0,E.boot,bm);
      if(E.voltage&&show(vm,warn(vs)))chips+=chip(v===null?'12 V Unknown':v.toFixed(1)+' V',vs,E.voltage);
      if(E.climate&&show(cm,cs===true))chips+=chip(cs===true?'Climate On':cs===false?'Climate Off':'Climate Unknown',cs===true?'warning':cs===false?'ok':'unknown',E.climate,'fan');
      const date=Date.parse(s('last_reading')),age=Number.isFinite(date)?Math.max(0,(Date.now()-date)/1000):null,stale=num(c.stale_after_minutes)>0&&age!==null&&age>num(c.stale_after_minutes)*60;
      const diagMode=mode(c,'diagnostics','always'),diagText=(stale?'Data May Be Stale · ':'')+(age===null?'Last Reading Unknown':'Last Reading '+(age<60?Math.floor(age)+' s':Math.floor(age/60)+' min')+' Ago'),diag=text=>show(diagMode,stale)&& (E.last_reading||stale)?'<div class="diag '+(stale?'warning':'')+'"'+tap(E.last_reading)+'>'+text+'</div>':'';
      const painted=paint&&this.paintedImage(paint,night,image);
      const empty=!Object.values(E).some(Boolean)?'<div class="empty">'+(this._multiple?'Multiple cars found. Select a vehicle device.':'Select a CarLinko vehicle or manually select sensors.')+'</div>':'';
      const html=text=>'<style>'+CSS+'</style><ha-card><div class="scene '+(studio?'studio':night?'night':'')+'" style=\'--driveway:'+background+layout+'\'>'+(c.show_title!==false||lock?'<header class="head">'+(c.show_title===false?'':'<span class="title" role="heading" aria-level="2">'+esc(c.name||'Vehicle Condition')+'</span>')+'<div class="locks">'+lock+'</div></header>':'')+'<div class="field"><img class="car" alt="Vehicle top view" src="'+(painted||image.src)+'"'+lighting+' data-paint="'+esc(paint||'')+'">'+tyreParts+markers+'</div></div>'+ (chips?'<div class="chips">'+chips+'</div>':'')+empty+diag(text)+'</ha-card>';
      // The reading age changes every second. Update its text alone, without rebuilding the images.
      const frame=html('');
      if(frame===this._frame){
        const node=this.shadowRoot.querySelector('.diag');
        if(node&&node.textContent!==diagText)node.textContent=diagText;
        return;
      }
      this._frame=frame;this.shadowRoot.innerHTML=html(diagText);
      if(!painted)this.applyPaint(paint,night,image);
    }
    paintedImage(hex,night,image){
      if(image.mask){
        const cached=this._packPaint;
        return cached?.image===image&&cached.hex===hex&&cached.night===night?cached.url:null;
      }
      const cached=this._paintCache?.[night?'night':'day'];
      return cached?.hex===hex&&cached.image===image?cached.url:null;
    }
    applyPaint(hex,night,image){
      if(!hex)return;
      const img=this.shadowRoot.querySelector('.car');if(!img)return;
      if(image.mask){
        const apply=()=>{
          if(!img.naturalWidth||img.getRootNode()!==this.shadowRoot)return;
          try{
            const cached=this._packPaint;
            if(cached?.image!==image||cached.hex!==hex||cached.night!==night){
              this._packPaint={image,hex,night,url:vehiclePacks.paint(img,image.mask,hex,night).toDataURL()};
            }
            img.src=this._packPaint.url;
          }catch(error){console.warn('Vehicle colour unavailable',error);}
        };
        if(img.complete)apply();else img.addEventListener('load',apply,{once:true});
        return;
      }
      // Cache one painted image per lighting variant so switching scenes cannot reuse the wrong image.
      const scene=night?'night':'day',cache=this._paintCache||(this._paintCache={});
      const apply=async()=>{if(img.getRootNode()!==this.shadowRoot)return;try{
        if(cache[scene]?.hex!==hex||cache[scene].image!==image){
          let reference=null;
          if(night){
            // The matching daytime image identifies the paint even in shadow or warm reflections.
            if(!this._dayPaintReference){
              const day=new Image();day.src=conditionArtwork.car;
              this._dayPaintReference=day.decode().then(()=>day).catch(error=>{this._dayPaintReference=null;throw error});
            }
            reference=await this._dayPaintReference;
            if(img.getRootNode()!==this.shadowRoot)return;
          }
          const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
          const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);const im=ctx.getImageData(0,0,canvas.width,canvas.height),d=im.data;
          let paintMaskSource=d;
          if(reference){ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(reference,0,0,canvas.width,canvas.height);paintMaskSource=ctx.getImageData(0,0,canvas.width,canvas.height).data;}
          const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
          const clamp=v=>Math.max(0,Math.min(1,v));
          // The pearl artwork contains real panel shading and reflected highlights.
          // Protect the glazing and lighting units while blending paint on neutral bodywork.
          const maskCanvas=document.createElement('canvas');maskCanvas.width=canvas.width;maskCanvas.height=canvas.height;
          const m=maskCanvas.getContext('2d');
          m.fillStyle='#fff';m.fillRect(0,0,canvas.width,canvas.height);
          m.globalCompositeOperation='destination-out';
          const protectedPath=vehiclePacks.get(this._c,'condition').protectedPath;
          let axis=0;const scaledPath=protectedPath.replace(/\d+/g,n=>Number(n)*(axis++%2?canvas.height/1774:canvas.width/887));
          m.fill(new Path2D(scaledPath));
          const mask=m.getImageData(0,0,canvas.width,canvas.height).data;
          for(let i=0;i<d.length;i+=4){
            if(!d[i+3]||!mask[i+3])continue;
            const r=d[i],g=d[i+1],b=d[i+2],y=.299*r+.587*g+.114*b;
            const mr=paintMaskSource[i],mg=paintMaskSource[i+1],mb=paintMaskSource[i+2],my=.299*mr+.587*mg+.114*mb,spread=Math.max(mr,mg,mb)-Math.min(mr,mg,mb);
            const a=mask[i+3]/255*clamp((my-95)/43)*clamp((55-spread)/25);
            if(!a)continue;
            const light=y/210,gloss=night ? .55*Math.pow(clamp((y-110)/140),2):.65*Math.pow(clamp((y-207)/48),2);
            for(let j=0;j<3;j++){
              const ambient=(d[i+j]-y)*(night ? .55 : .35);
              const body=rgb[j]*Math.pow(light,night?1:1.35)+ambient;
              // In the night scene highlights inherit the actual warm/cool light colour.
              const reflected=body+((night?d[i+j]:255)-body)*gloss;
              d[i+j]=Math.round(d[i+j]+a*(reflected-d[i+j]));
            }
          }ctx.putImageData(im,0,0);cache[scene]={hex,image,url:canvas.toDataURL()};
        }
        img.src=cache[scene].url;
      }catch(e){console.warn('Condition card recolouring unavailable',e)}};
      if(img.complete&&img.naturalWidth)apply();else img.addEventListener('load',apply,{once:true});
    }
  }
  const defs={background:'auto',vehicle_colour:'white',pressure_unit:'bar',temperature_unit:'°C',show_location:false,stale_after_minutes:0};
  const modes=[['always','Always'],['warnings','Warnings Only'],['hidden','Hidden']];
  const select=(name,label,options)=>({name,label,selector:{select:{options:options.map(([value,label])=>({value,label})),mode:'dropdown'}}});
  const entity=(key,label)=>({name:'entity_'+key,label,selector:{entity:{}}});
  const number=(key,label,min,max,step)=>({name:'threshold_'+key,label,selector:{number:{min,max,step,mode:'box'}}});
  const display=(key,label)=>select('display_'+key,label,modes);
  const titleFields=[
    {name:'show_title',label:'Show Card Title',selector:{boolean:{}}},
    {name:'name',label:'Card Title',selector:{text:{}}}
  ];
  const schemas={
    vehicle:[...titleFields,{name:'device',label:'Vehicle Device (Optional)',selector:{device:{}}}],
    appearanceOptions:[select('background','Background',[['auto','Automatic Driveway'],['day','Daytime Driveway'],['night','Nighttime Driveway'],['studio','Studio']])],
    model:[select('vehicle_model','Vehicle Model',vehiclePacks.modelOptions)],
    appearance:[],
    tyres:[select('pressure_unit','Pressure units',[['bar','bar'],['psi','psi'],['kPa','kPa']]),select('temperature_unit','Temperature units',[['°C','°C'],['°F','°F']]),...POS.flatMap((p,i)=>[entity('pressure_'+p,NAMES[i]+' Tyre Pressure'),entity('temperature_'+p,NAMES[i]+' Tyre Temperature'),entity('tyre_state_'+p,NAMES[i]+' Tyre Status')])],
    doors:[entity('doors','All doors (optional)'),...POS.map((p,i)=>entity('door_'+p,NAMES[i]+' Door'))],
    windows:[entity('windows','All windows (optional)'),...POS.map((p,i)=>entity('window_'+p,NAMES[i]+' Window'))],
    security:[entity('lock','Lock status'),entity('boot','Boot status'),entity('climate','Climate status'),entity('location','Home / away')],
    battery:[entity('voltage','12 V battery voltage')],
    thresholds:[number('pressure_low','Low pressure warning (bar)',0,15,.1),number('pressure_critical_low','Low pressure critical (bar)',0,15,.1),number('pressure_high','High pressure warning (bar)',0,15,.1),number('pressure_critical_high','High pressure critical (bar)',0,15,.1),number('temperature_high','High tyre temperature warning (°C)',-50,200,1),number('temperature_critical_high','High tyre temperature critical (°C)',-50,200,1),number('voltage_low','Low battery voltage warning (V)',0,32,.1),number('voltage_critical_low','Low battery voltage critical (V)',0,32,.1),number('voltage_high','High battery voltage warning (V)',0,32,.1),number('voltage_critical_high','High battery voltage critical (V)',0,32,.1)],
    display:[...['pressure','temperature','doors','windows','lock','boot','climate','voltage','diagnostics'].map(k=>display(k,k[0].toUpperCase()+k.slice(1))),{name:'show_location',label:'Show Home / Away',selector:{boolean:{}}}],
    diagnostics:[entity('last_reading','Last Reading Timestamp'),{name:'stale_after_minutes',label:'Stale Warning Threshold (Minutes)',selector:{number:{min:0,max:1440,step:1,mode:'box'}}}]
  };
  const value=(c,k)=>{
    if(k==='vehicle_model')return vehiclePacks.model(c);
    if(k==='vehicle_colour')return c.vehicle_colour==='custom'?'custom':vehiclePacks.preset(c,'condition')[0];
    return k.startsWith('entity_')?c.entities?.[k.slice(7)]:k.startsWith('threshold_')?c.thresholds?.[k.slice(10)]:k.startsWith('display_')?mode(c,k.slice(8),k==='display_climate'?'warnings':'always'):c[k]??defs[k];
  };
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const cleared=v=>v===undefined||v===null||v==='';
  function update(c,schema,prev,after){
    const next={...c};let changed=false;
    for(const {name:k} of schema){const v=after[k];if(same(prev[k],v)||(cleared(prev[k])&&cleared(v)))continue;changed=true;
      if(k==='device')delete next.device_id;
      if(k==='vehicle_model')return vehiclePacks.editModel(c,'condition',v);
      if(k==='vehicle_colour')return vehiclePacks.editColour(c,'condition',v);
      const group=k.startsWith('entity_')?'entities':k.startsWith('threshold_')?'thresholds':k.startsWith('display_')?'display':null;
      if(group){const key=k.slice(k.indexOf('_')+1);next[group]={...next[group]};if(cleared(v))delete next[group][key];else next[group][key]=v;if(!Object.keys(next[group]).length)delete next[group];}
      else if(cleared(v))delete next[k];else next[k]=v;
    }
    return changed?next:c;
  }
  class ConditionEditor extends HTMLElement{
    constructor(){super();this.attachShadow({mode:'open'});}
    setConfig(c){this._config=c||{};this.render();}
    set hass(h){this._hass=h;this.render();}
    fieldValue(key,c,resolved,read){
      if(key==='device')return resolved.device;
      if(key==='show_title')return c.show_title??true;
      if(key==='name')return c.name??'Vehicle Condition';
      if(key.startsWith('entity_'))return resolved.out[key.slice(7)];
      return read(c,key);
    }
    describeFields(fields,c,resolved){
      return fields.map(field=>{
        if(!field.name.startsWith('entity_'))return field;
        const key=field.name.slice(7), id=resolved.out[key];
        const manual=Object.hasOwn(c.entities||{},key);
        if(!id&&!manual)return field;
        const state=this._hass.states?.[id]?.state;
        const unavailable=id&&(!state||state==='unavailable'||state==='unknown');
        const mode=manual?(id?'Manual':'Disabled'):'Auto';
        return {...field,label:field.label+' · '+mode+(unavailable?' · Unavailable':'')};
      });
    }
    updateDiscovery(c,resolved){
      const overrides=Object.keys(aliases).filter(key=>Object.hasOwn(c.entities||{},key));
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
      const notice=resolved.multiple?'Multiple vehicles available. Choose a device for discovery.':missing?'Selected device unavailable.':'';
      const manual=overrides.length?'Review manual mappings: '+overrides.join(', '):'';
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
      const sections=[['appearance','Vehicle Appearance'],['tyres','Tyre Sensors'],['doors','Door Sensors'],['windows','Window Sensors'],['security','Lock, Boot & Climate'],['battery','12 V Battery'],['thresholds','Warning Thresholds'],['display','Display Options'],['diagnostics','Diagnostics']];
      this.shadowRoot.innerHTML='<style>:host{display:block}[data-restore]{font:inherit;color:var(--primary-color,#2675ac);cursor:pointer;background:none;border:1px solid var(--divider-color,#888);border-radius:10px;padding:9px}details{margin-top:10px;padding:12px;border:1px solid var(--divider-color,#8886);border-radius:12px}summary{cursor:pointer;font-weight:600;min-height:24px}details[open] summary{margin-bottom:10px}p{font-size:13px;color:var(--secondary-text-color,#aaa);line-height:1.4}[data-wheel] ha-hs-color-picker{display:block;width:min(100%,255px);aspect-ratio:1;margin:14px auto}[data-brightness]{width:100%;accent-color:var(--primary-color)}.paint-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px}.paint-actions span{width:26px;height:26px;border:1px solid var(--divider-color,#8886);border-radius:50%}.paint-actions button{margin-left:auto;font:inherit;background:none;border:1px solid var(--divider-color,#8886);color:var(--primary-color);padding:10px;border-radius:10px;cursor:pointer}</style><p>Choose a vehicle to discover compatible CarLinko sensors, or select entities manually.</p><p data-discovery role="status"></p><button type="button" data-restore hidden>Restore Automatic Discovery</button><p data-scope hidden>Clears the listed sensor overrides on this card only.</p><ha-form data-section="vehicle"></ha-form>'+sections.map(([key,label])=>'<details '+(key==='appearance'?'open':'')+'><summary>'+label+'</summary>'+(key==='appearance'?'<ha-form data-section="model"></ha-form>':'')+(key==='thresholds'?'<p>Optional thresholds in bar, °C and volts regardless of display units. Leave blank to disable a limit; use your vehicle specifications.</p>':'')+'<ha-form data-section="'+key+'"></ha-form>'+(key==='appearance'?'<div data-paint-picker hidden><div data-wheel></div><p role="status" data-loading></p><label>Brightness <input data-brightness type="range" min="0" max="255" step="1"></label><div class="paint-actions"><span></span><code></code><button type="button">Clear Custom Colour</button></div></div><ha-form data-section="appearanceOptions"></ha-form>':'')+'</details>').join('');
      this._picker=this.shadowRoot.querySelector('[data-paint-picker]');this._brightness=this._picker.querySelector('[data-brightness]');
      this._picker.querySelector('button').addEventListener('click',()=>this.emitConfig(clearPaint(this._config)));
      this._brightness.addEventListener('input',()=>{if(!this._hsv)return;this._hsv[2]=Number(this._brightness.value);if(this._wheel)this._wheel.colorBrightness=this._hsv[2];this.paintPreview(this._hsv);});
      this._brightness.addEventListener('change',()=>this.commitPaint());
      this._forms={};
      for(const f of this.shadowRoot.querySelectorAll('ha-form')){
        const key=f.dataset.section;this._forms[key]=f;f.computeLabel=s=>s.label||s.name;f.schema=schemas[key];
        f.addEventListener('value-changed',e=>{e.stopPropagation();if(!e.detail?.value)return;const next=update(this._config,f.schema,f._cardData||{},e.detail.value);if(next!==this._config)this.emitConfig(next);});
      }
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
      if(this._loadingWheel||this._wheel)return;
      this._loadingWheel=true;
      const name='ha-hs-color-picker',msg=this._picker.querySelector('[data-loading]');
      msg.textContent='Loading Home Assistant colour wheel…';
      const timer=setTimeout(()=>{msg.textContent='Colour wheel unavailable. Try opening an RGB light in Home Assistant, or select a preset.';},6000);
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
        msg.textContent='Unable to load the Home Assistant colour wheel. You can still select a preset.';
      }finally{clearTimeout(timer);this._loadingWheel=false;}
    }
    syncWheel(){
      if(!this._wheel||!this._hsv)return;
      this._wheel.value=this._hsv.slice(0,2);
      this._wheel.colorBrightness=this._hsv[2];
    }

    render(){
      if(!this._hass||!this._config)return;
      if(!this._forms)this.init();
      const c=this._config;this._picker.hidden=c.vehicle_colour!=='custom';
      if(!this._picker.hidden){const hex=paintHex(c);if(this._paintValue!==hex){this._paintValue=hex;this._hsv=paintHSV(hex);this._brightness.value=String(this._hsv[2]);this.paintPreview(this._hsv);this.syncWheel();}this.loadWheel();}
      else {this._paintValue=null;this._hsv=null;}
      const resolved=choose(c,this._hass);
      this.updateDiscovery(c,resolved);
      for(const [key,form] of Object.entries(this._forms)){
        const schema=key==='appearance'?[select('vehicle_colour','Vehicle Colour',vehiclePacks.colourOptions(c,'condition'))]:schemas[key];
        const fields=this.describeFields(schema,c,resolved);
        const data={};
        for(const field of fields){
          const v=this.fieldValue(field.name,c,resolved,value);
          if(!cleared(v))data[field.name]=v;
        }
        form.hass=this._hass;
        if(!same(form.schema,fields))form.schema=fields;
        if(!same(form._cardData,data)){form._cardData={...data};form.data=data;}
      }
    }
    emitConfig(c){if(same(this._config,c))return;this._config=c;this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:c},bubbles:true,composed:true}));this.render();}
  }
  if(!customElements.get('chery-condition-card-editor'))customElements.define('chery-condition-card-editor',ConditionEditor);
  if(!customElements.get('chery-condition-card'))customElements.define('chery-condition-card',ConditionCard);
  if(!(window.customCards||[]).some(x=>x.type==='chery-condition-card'))(window.customCards=window.customCards||[]).push({type:'chery-condition-card',name:'CarLinko Vehicle Condition Card',description:'Top-down tyre and vehicle condition monitoring'});
})();
