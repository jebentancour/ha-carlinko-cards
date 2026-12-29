// Artwork comes from assets/. The build maps each name to a file beside the bundle.
// Original Chery Q artwork and shared Condition Card backgrounds. See docs/attribution.md.
const cheryScenes = ['car-day', 'car-night', 'plug-day', 'plug-night', 'fast-day', 'fast-night', 'road-day', 'road-night', 'town-day', 'town-night'];
const driveway = { day: artwork('backgrounds/driveway-day'), night: artwork('backgrounds/driveway-night') };

const vehiclePacks = (() => {
  const cream = ['cream', 'Cream / Beige (Original)', '#e3d6b9'];
  const white = ['white', 'White (Original)', '#f8f9fa'];
  const cheryColours = [
    ['purple', 'Purple (Lavender)', '#99839f'],
    ['silver', 'Silver', '#b4bdc6'],
    ['white', 'White', '#f8f9fa'],
    ['grey', 'Grey', '#676f78'],
    ['black', 'Black', '#242830'],
    ['blue', 'Blue', '#427cb6'],
    ['green', 'Green', '#679889']
  ];
  const j5Colours = [
    ['original', 'Original Artwork', '#d3d0c9'],
    ['white', 'White', '#fafafa'],
    ['silver', 'Silver', '#b4bdc6'],
    ['black', 'Black', '#191c21']
  ];

  // Trace the painted silhouette around the arches, lamps and lower trim.
  // The two home frames share panel geometry but have different A-pillars.
  const sideMask = paint => ({ width:630, height:354, paint });
  const homeBody = `
    M39 194 L43 185 L48 185 L49 189 L80 186 L97 181 L106 173 L45 179
    Q55 162 157 155 L173 157 L195 158 L476 151 L572 149 L583 159
    L549 160 L558 176 L586 176 L586 211 L589 219 L589 230 L582 232
    L576 238 L550 242 C537 171 433 180 429 254 L226 256 L209 258 L198 258
    C190 170 80 173 75 259 L55 258 L60 252 L59 208 L56 206 L57 244 L39 243 Z
    M208 149 Q210 134 230 133 Q238 133 239 143 L217 145 L217 148 Z
    M248 100 Q263 88 310 89 Q435 87 502 91 L519 87 L518 92 Q552 95 559 100
    L532 105 L518 100 Q405 95 269 98 Z`;
  const j5Masks = {
    'car-day':sideMask(homeBody+' M171 157 Q212 122 250 99 L262 98 L179 158 Z'),
    'car-night':sideMask(homeBody+' M171 157 Q208 125 249 100 L254 100 L175 158 Z'),
    'town-day':sideMask(`
      M47 197 L52 187 L55 187 L57 191 L88 188 L104 183 L113 176 L52 182
      Q67 163 159 158 L176 160 Q214 128 255 102 Q268 93 300 93 Q396 90 494 94
      L511 90 L510 95 L549 101 L550 104 L526 109 L509 104 Q402 100 268 102
      L182 161 L199 161 L565 153 L576 163 L541 163 L551 180 L579 180 L580 215
      L582 233 L574 235 L567 241 L544 245 C530 176 430 179 425 257
      L233 258 L202 260 C194 174 86 176 83 261 L62 260 L68 253 L67 210
      L64 208 L65 247 L47 246 Z
      M211 153 Q213 139 233 137 Q242 137 242 147 L220 149 L220 152 Z`),
    'town-night':sideMask(`
      M46 197 L50 189 L54 189 L56 193 L87 190 L103 185 L112 178 L51 184
      Q65 166 158 160 L175 162 Q217 127 260 102 Q273 95 309 95 Q407 93 497 96
      L515 92 L514 97 L557 104 L557 106 L535 110 L518 106 Q400 102 264 105
      L180 163 L198 164 L569 155 L582 166 L546 166 L555 182 L585 182 L585 213
      L588 223 L587 234 L579 236 L573 242 L547 246 C533 176 434 182 429 257
      L224 258 L200 260 C192 174 84 177 81 261 L61 260 L66 253 L65 212
      L63 210 L64 247 L46 246 Z
      M210 155 Q212 141 232 139 Q241 139 240 149 L219 151 L219 154 Z`),
    // Transparency clips the outer contour. Cut the glass and trim out of
    // continuous bodywork so narrow painted strips survive downscaling.
    top:{
      width:425, height:850,
      paint:`M37 83 Q48 29 104 13 Q146 3 212 5 Q280 3 321 13 Q377 29 388 83
        L400 271 L400 750 L380 808 L351 825 Q327 829 303 830 L313 834
        L376 824 Q359 851 212 851 Q66 851 49 824 L112 834 L122 830 Q98 829 74 825
        L45 808 L25 750 L25 271 Z
        M4 320 Q6 296 19 291 L45 278 Q52 278 46 302 L12 315 Z
        M421 320 L413 315 L379 302 Q373 278 380 278 L406 291 Q419 296 421 320 Z`,
      exclude:`
        M47 82 Q52 48 119 25 L111 41 Q55 58 47 82 Z
        M378 82 Q373 48 306 25 L314 41 Q370 58 378 82 Z
        M53 235 Q58 206 84 200 Q129 185 212 185 Q296 185 341 200 Q367 206 372 235
        L372 276 L378 278 L378 306 L373 322 L373 645 Q370 779 354 801
        Q348 817 212 817 Q77 817 71 801 Q55 779 52 645 L52 322 L47 306 L47 278 L53 276 Z`,
      // Painted roof inside the continuous window surround.
      roof:`M91 387 Q91 371 97 371 Q212 354 328 371 Q334 371 334 387
        L334 724 L337 743 Q336 773 325 777 Q315 786 212 786 Q110 786 100 777
        Q89 773 88 743 L91 724 Z`,
      roofTrim:`M117 413 Q117 396 133 396 L292 396 Q308 396 308 413 L308 682
        Q308 698 292 698 L133 698 Q117 698 117 682 Z
        M98 402 H103 L105 729 H99 Z M322 402 H327 L326 729 H320 Z`
    }
  };
  const j5Scenes = Object.fromEntries(Object.entries(j5Masks).filter(([key])=>key!=='top').map(([key, mask]) =>
    [key, { src: artwork('jaecoo-j5-ev/'+key), mask }]
  ));

  const j5Top={src:artwork('jaecoo-j5-ev/top'),mask:j5Masks.top};

  // Original Chery Q trace and lighting treatment.
  function paintBody(image,pic,hex){
    const canvas=document.createElement('canvas'),w=canvas.width=1280,h=canvas.height=708;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const fast=pic.startsWith('fast-'),road=pic.startsWith('road-'),offset=road?-1:0;
    ctx.save();
    ctx.scale(w/800,h/443);
    ctx.translate(offset,0);
    if(fast){ctx.translate(.6,0);ctx.scale(.986,1);}
    ctx.fillStyle='#fff';
    ctx.fill(new Path2D('M52 245 Q52 201 196 193 Q207 203 243 199 L264 199 Q385 190 611 186 L714 185 Q741 198 744 216 L751 252 L756 275 Q747 275 735 288 Q728 296 709 296 C690 211 568 217 556 307 L539 307 Q527 301 495 302 L287 306 Q262 306 254 312 L237 312 C231 211 96 214 87 313 L61 313 Q61 295 52 288 L53 269 Z M230 200 Q292 151 337 127 L328 126 Q367 99 593 113 Q612 103 626 105 L625 117 L692 126 L698 131 L653 135 L688 176 L642 175 C632 175 600 129 578 127 Q476 119 388 126 Q335 127 245 199 Z M278 169 Q297 157 293 192 L268 189 L269 179 Z M287 316 L322 316 L322 322 L287 322 Z'));
    ctx.globalCompositeOperation='destination-out';
    ctx.fill(new Path2D('M52 249 Q53 221 95 218 Q108 218 94 239 Q84 256 56 254 Z M201 225 Q201 218 224 219 Q231 219 230 229 L227 232 L202 232 Z M718 193 Q750 195 748 228 L731 228 Q719 224 718 193 Z'));
    if(fast||pic.startsWith('plug-')){
      ctx.fill(new Path2D('M635 210 C641 196 673 200 669 232 L660 234 L637 230 Z'));
      ctx.strokeStyle='#fff';ctx.lineWidth=1.8;
      ctx.stroke(new Path2D(fast?'M664 222 C676 314 773 288 746 184':'M663 221 C680 292 729 275 678 121'));
    }
    ctx.restore();
    const mask=ctx.getImageData(0,0,w,h).data;
    ctx.drawImage(image,0,0,w,h);
    const pixels=ctx.getImageData(0,0,w,h),d=pixels.data;
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const clamp=x=>Math.max(0,Math.min(1,x));
    // Retain local luminance, specular reflections and some scene lighting.
    for(let i=0;i<d.length;i+=4){
      if(!mask[i+3])continue;
      const y=.299*d[i]+.587*d[i+1]+.114*d[i+2];
      const a=mask[i+3]/255*clamp((y-48)/42);
      const light=y/210,gloss=.82*Math.pow(clamp((y-193)/62),2);
      for(let j=0;j<3;j++){
        const ambient=(d[i+j]-y-[8,0,-15][j]*light)*.44;
        const body=rgb[j]*light*(.5+.5*light)+ambient+Math.max(0,light-.73)*38*(1-rgb[j]/255);
        d[i+j]+=a*(body+(255-body)*gloss-d[i+j]);
      }
    }
    ctx.putImageData(pixels,0,0);
    return canvas;
  }

  const packs = {
    chery_q_ev:{
      label:'Chery Q EV',
      side:{
        images:Object.fromEntries(cheryScenes.map(key => [key, { src:artwork('chery-q-ev/'+key) }])),
        paint:paintBody,
        defaultColour:cream[0],
        colours:[cream, ...cheryColours]
      },
      condition:{
        day:{ src:artwork('chery-q-ev/top-day') },
        night:{ src:artwork('chery-q-ev/top-night') },
        defaultColour:white[0],
        colours:[white, ['cream', 'Cream / Beige', '#d5cdb9'], ...cheryColours.filter(([key])=>key!=='white')],
        markerRows:[40, 64],
        protectedPath:'M104 233 Q103 154 153 108 Q203 66 246 57 Q236 111 193 161 Q149 210 104 233 Z M783 233 Q784 154 734 108 Q684 66 641 57 Q651 111 694 161 Q738 210 783 233 Z M136 520 Q172 455 445 425 Q713 451 751 520 L709 805 Q444 749 178 805 Z'
      }
    },
    jaecoo_j5_ev:{
      label:'Jaecoo J5 EV',
      side:{
        images:j5Scenes,
        defaultColour:'original',
        colours:j5Colours,
        fallback({ driving, location, lighting }){
          const scene=driving||location==='away'?'town':location==='home'?'car':null;
          return scene ? scene+'-'+lighting : null;
        }
      },
      condition:{
        day:j5Top,
        night:j5Top,
        defaultColour:'original',
        colours:j5Colours,
        layout:'--vehicle-width:35%;--vehicle-height:91%;--front-tyres:14%;--rear-tyres:12%;--marker-edge:67%;--boot-bottom:0%',
        markerRows:[40, 58],
        nightFilter:'brightness(.81) saturate(.90)'
      }
    }
  };

  function get(config, view){
    return packs[model(config)][view];
  }

  function model(config){
    return Object.hasOwn(packs,config.vehicle_model)?config.vehicle_model:'chery_q_ev';
  }

  function preset(config, view, value = config.vehicle_colour){
    const pack=get(config,view);
    const key=pack.colours.some(([name])=>name===value)?value:pack.defaultColour;
    return pack.colours.find(([name])=>name===key);
  }

  function colour(config, view){
    if(config.vehicle_colour==='custom')return /^#[0-9a-f]{6}$/i.test(config.custom_colour)?config.custom_colour:'#427cb6';
    const [key,,hex]=preset(config,view);
    return key===get(config,view).defaultColour?null:hex;
  }

  function editColour(config, view, value){
    const next={...config};
    if(value==='custom'){
      const [key,,hex]=preset(config,view);
      next.vehicle_colour='custom';
      next.colour_preset=key;
      next.custom_colour=config.custom_colour||hex;
    }else{
      next.vehicle_colour=preset(config,view,value ?? '')[0];
      delete next.custom_colour;
      delete next.colour_preset;
    }
    return next;
  }

  function editModel(config, view, value){
    const next={...config,vehicle_model:Object.hasOwn(packs,value)?value:'chery_q_ev'};
    if(config.vehicle_colour==='custom'){
      if(config.colour_preset)next.colour_preset=preset(next,view,config.colour_preset)[0];
    }else if(config.vehicle_colour){
      next.vehicle_colour=preset(next,view,config.vehicle_colour)[0];
    }
    return next;
  }

  function sideImage(pack, scene, { driving, location, lighting }){
    const key=scene && scene+'-'+lighting;
    return pack.images[key] || pack.images[pack.fallback?.({ driving, location, lighting })] || null;
  }

  function paint(image, mask, hex, night = false){
    const canvas=document.createElement('canvas');
    canvas.width=image.naturalWidth;
    canvas.height=image.naturalHeight;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const {width,height}=canvas;
    ctx.save();
    ctx.scale(width/mask.width,height/mask.height);
    ctx.fillStyle='#fff';
    for(const [paint,cutout] of [[mask.paint,mask.exclude],[mask.roof,mask.roofTrim]]){
      if(!paint)continue;
      ctx.globalCompositeOperation='source-over';
      ctx.fill(new Path2D(paint));
      if(cutout){
        ctx.globalCompositeOperation='destination-out';
        ctx.fill(new Path2D(cutout));
      }
    }
    ctx.restore();
    const coverage=ctx.getImageData(0,0,width,height).data;
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,width,height);
    const data=pixels.data;
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
    const clamp=(x)=>Math.max(0,Math.min(1,x));
    for(let i=0;i<data.length;i+=4){
      if(!coverage[i+3]||!data[i+3])continue;
      const luminance=.299*data[i]+.587*data[i+1]+.114*data[i+2];
      const strength=coverage[i+3]/255*clamp((luminance-32)/58);
      // Keep the diffuse white body colour out of the specular layer.
      // A gentle shoulder preserves detail on lighter paint.
      const shade=luminance/222;
      const highlight=.55*clamp((luminance-201)/54)**2;
      for(let channel=0;channel<3;channel++){
        const ambient=(data[i+channel]-luminance)*(night ? .08 : .24);
        const base=rgb[channel];
        const target=base*shade-Math.max(0,shade-1)*Math.max(0,base-180)*2.5;
        const painted=target+(luminance-target)*highlight+ambient;
        data[i+channel]+=strength*(painted-data[i+channel]);
      }
    }
    ctx.putImageData(pixels,0,0);
    return canvas;
  }

  return {
    get, model, preset, colour, editColour, editModel, sideImage, paint,
    modelOptions:Object.entries(packs).map(([key,pack])=>[key,pack.label]),
    colourOptions:(config,view)=>[...get(config,view).colours.map(([key,label])=>[key,label]),['custom','Custom']]
  };
})();
