// Original illustrated basemap for Leaflet. Geographic data: OpenStreetMap Shortbread v1.
// Each 512px Leaflet tile spans one source tile one zoom level lower. Beyond
// source level 14 we share the decoded geometry and redraw it at screen scale.
(() => {
    const attribution = '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>';
    window.classicTiles = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution, maxZoom: 19
    });
    const ink = '#292734', paper = '#f6f1ec';
    const landColors = {
        forest:'#d4e8bf', wood:'#d4e8bf', park:'#ddefc9', garden:'#e4efcb', recreation_ground:'#e4efcb',
        grass:'#e5f0d5', meadow:'#e5f0d5', grassland:'#eef1da', orchard:'#e4efcb', playground:'#d8ebcb',
        pitch:'#cfe5c7', industrial:'#e8e2e4', railway:'#e8e2e4', hospital:'#ffe3e7', school:'#f8e9d5',
        commercial:'#f3e7e3', retail:'#f5e4e1', parking:'#e3e3ed', sports_centre:'#dae7dd', residential:'#f8f3ef'
    };
    const levels = {motorway:6, trunk:6, primary:5, secondary:4, tertiary:3, unclassified:2,
        residential:2, living_street:2, road:2, pedestrian:1, service:1, cycleway:1, busway:1, runway:3, taxiway:2};
    const roadLevel = kind => levels[kind?.replace(/_link$/, '')] || 0;
    const symbols = {
        station:'metro', bus_station:'bus', fuel:'pump', park:'tree', theme_park:'tree',
        hospital:'health', clinic:'health', pharmacy:'health', cafe:'cup',
        supermarket:'bag', mall:'bag', department_store:'bag', cinema:'camera', museum:'camera',
        restaurant:'burger', fast_food:'burger', bank:'bank', hotel:'hotel', sports_centre:'ball'
    };
    // Miniature hand-drawn badges; no remote sprites or icon fonts needed.
    const art = {
        tree: [['#af693d','M13 18h6l1 11h-8z'], ['#89cf24','M10 24C0 25 0 13 7 12C6 2 22 0 24 11C33 13 30 26 21 24Q16 27 10 24Z'], ['#fff799','M8 14Q10 7 16 7L12 10Z',0], [null,'M16 28V19M16 23L12 20M16 23L20 20',1.8]],
        metro: [['#fffdf3','M2 26L7 6H13L16 16L20 6H25L30 26H23L21 17L18 26H14L11 17L9 26Z']],
        pump: [[null,'M18 18Q23 16 23 22C23 26 29 26 28 21L27 11L24 7',3],['#f94340','M5 27V7Q5 4 8 4H18Q21 4 21 7V27Z'],['#d1f8ff','M8 8H18V15H8Z',1.8],['#fff','M3 25H23V29H3Z',2]],
        health: [['#fff','M10 3H22V10H29V22H22V29H10V22H3V10H10Z'],['#f84659','M13 6H19V13H26V19H19V26H13V19H6V13H13Z',0]],
        cup: [['#fff','M21 12H29Q32 22 21 22ZM5 12H23L21 23Q15 30 8 23Z'],['#ff9e25','M6 14H22L21 21H8Z',0],[null,'M4 27H25M11 8Q8 6 11 3M17 8Q14 6 17 3']],
        bag: [['#fc66ac','M6 11H26L29 28H3Z'],[null,'M11 14V8A5 5 0 0 1 21 8V14'],['#fff','M14 16H18L19 23H13Z',0]],
        burger: [['#ffaf26','M3 14C2 1 29 1 29 14ZM3 22H29Q29 28 23 28H9Q3 28 3 22Z'],['#9aca34','M4 15H28Q32 20 28 21H4Q0 20 4 15Z'],[null,'M7 18H25',2]],
        bank: [['#ffcf32','M5 10Q16 -1 27 10Q34 21 22 28Q9 32 4 21Q1 15 5 10Z'], [null,'M20 12Q12 9 12 14Q13 16 19 17Q23 23 12 21M16 9V24',2.2]],
        camera: [['#56c2fa','M3 10H9L11 6H21L23 10H29V26H3Z'],['#fff','M10 18A6 6 0 1 0 22 18A6 6 0 1 0 10 18Z'],['#39497d','M13 18A3 3 0 1 0 19 18A3 3 0 1 0 13 18Z',0]],
        bus: [['#ffbc20','M5 25V9Q5 4 10 4H22Q27 4 27 9V25ZM8 26V29M24 26V29'],['#c0eeff','M8 9H24V17H8Z',1.8],[null,'M9 21H11M21 21H23']],
        hotel: [['#638cff','M5 4H27V28H5Z'],[null,'M11 9V23M21 9V23M11 16H21',3,'#fff']],
        ball: [['#fafafa','M3 16A13 13 0 1 0 29 16A13 13 0 1 0 3 16Z'],[ink,'M11 15L16 11L21 15L19 20H13Z'],[null,'M16 12V4M11 15L4 12M21 15L28 12M13 20L9 26M19 20L23 26',2]]
    };
    for (const parts of Object.values(art)) for (const part of parts) part[1] = new Path2D(part[1]);
    function badge(c, key, x, y, size) {
        c.save(); c.translate(x-size/2, y-size/2); c.scale(size/32, size/32);
        for (const [fill, path, width=2.6, color=ink] of art[key]) {
            if (fill) { c.fillStyle = fill; c.fill(path); }
            if (width) { c.lineWidth = width; c.strokeStyle = color; c.stroke(path); }
        }
        c.restore();
    }
    function trace(path, points, closed) {
        if (!points.length) return;
        path.moveTo(points[0].x, points[0].y);
        for (let i=1; i<points.length; i++) path.lineTo(points[i].x, points[i].y);
        if (closed) path.closePath();
    }
    function parseScene(data, z, span) {
        const layers = window.readMapTile(new Uint8Array(data));
        const fills = [], roads = new Map(), labels = [];
        const each = (id, callback) => {
            const layer = layers[id];
            if (!layer) return;
            for (let i=0; i<layer.length; i++) {
                const f=layer.feature(i);
                callback(f, f.properties);
            }
        };
        const extent = Object.values(layers)[0]?.extent || 4096;
        const s = span/extent;
        const add = (x,y,priority,tag) => {
            if (x>=0 && x<extent && y>=0 && y<extent) labels.push({x:x*s,y:y*s,priority,...tag});
        };
        for (const id of ['land','sites','ocean','water_polygons','street_polygons','buildings']) {
            if (id==='buildings' && z<16) continue;
            each(id, (feature,p) => {
                const color = id==='land' || id==='sites' ? landColors[p.kind] :
                    id==='buildings' ? '#e6dfdc' : id==='street_polygons' ? '#ddd7d4' : '#91d5ef';
                if (!color) return;
                const path = new Path2D();
                for (const ring of feature.loadGeometry()) {
                    trace(path,ring,true);
                    if (id==='land' && ['forest','garden','park'].includes(p.kind)) {
                        let x0=extent,y0=extent,x1=0,y1=0;
                        for (const a of ring) {
                            x0=Math.min(x0,a.x); x1=Math.max(x1,a.x); y0=Math.min(y0,a.y); y1=Math.max(y1,a.y);
                        }
                        if ((x1-x0)*(y1-y0)*s*s > 950 && (x1-x0+y1-y0)*s>72)
                            add((x0+x1)/2,(y0+y1)/2,82,{icon:'tree'});
                    }
                }
                fills.push({path,color});
            });
        }
        function road(feature,level,link=false,deck=0) {
            const key=deck*100 + level*2 + (link?0:1);
            if (!roads.has(key)) roads.set(key,{key,level,link,deck,path:new Path2D()});
            const path=roads.get(key).path;
            for (const line of feature.loadGeometry()) trace(path,line,false);
        }
        each('water_lines', f=>road(f,-2));
        each('streets',(f,p)=>{
            const level = p.rail ? -1 : roadLevel(p.kind);
            if ((level===0 && z<16) || (level===1 && z<14) || (level===2 && z<12) || (level===3 && z<11)) return;
            road(f,level,p.link,p.tunnel?-1:p.bridge?1:0);
        });
        each('place_labels',(f,p)=>{
            const text=p.name_fa || p.name;
            const city=['capital','city','town'].includes(p.kind);
            if (!text || (city && z>13) || (!city && z<11)) return;
            const pt=f.loadGeometry()[0][0];
            add(pt.x,pt.y,city?105:90,{text,size:city?19:15});
        });
        for (const id of ['public_transport','pois']) each(id,(f,p)=>{
            const icon=symbols[p.amenity || p.leisure || p.tourism || p.shop || p.kind];
            if (!icon) return;
            const main=['tree','metro','pump','bus','camera'].includes(icon) || p.amenity==='hospital';
            if (!main && z<15) return;
            const pt=f.loadGeometry()[0][0];
            add(pt.x,pt.y,main?85:50,{icon});
        });
        each('street_labels',(f,p)=>{
            const text=p.name_fa || p.name, level=roadLevel(p.kind);
            if (!text || !level || level<Math.max(1,18-z) || p.kind.endsWith('_link')) return;
            for (const line of f.loadGeometry()) {
                // Locate runs straight enough for one shaped RTL label; never reverse individual letters.
                let start=line[0];
                for (let i=1; i<line.length; i++) {
                    const b=line[i], dx=b.x-start.x, dy=b.y-start.y;
                    const length=Math.hypot(dx,dy)*s;
                    if (i!==line.length-1 && length<155) continue;
                    if (length>=Math.max(26,Math.min(text.length*4,75))) {
                        const angle = Math.atan2(dy,dx);
                        add(start.x+dx/2,start.y+dy/2,55+level*4,{
                            text, size:level>=4?12:11, street:true,
                            angle:angle>Math.PI/2?angle-Math.PI:angle< -Math.PI/2?angle+Math.PI:angle
                        });
                    }
                    start=b;
                }
            }
        });
        return {fills,roads:[...roads.values()].sort((a,b)=>a.key-b.key),labels,s};
    }
    function canvasSize(el,w,h) {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        el.width=Math.round(w*ratio); el.height=Math.round(h*ratio);
        el.style.width=w+'px'; el.style.height=h+'px';
        const ctx=el.getContext('2d'); ctx.scale(ratio,ratio);
        ctx.lineCap='round'; ctx.lineJoin='round';
        return ctx;
    }
    function paint(el,scene,z,dx,dy) {
        const c=canvasSize(el,512,512), scale=scene.s;
        c.fillStyle=paper; c.fillRect(0,0,512,512); c.translate(-dx,-dy); c.scale(scale,scale);
        for (const {path,color} of scene.fills) { c.fillStyle=color; c.fill(path,'evenodd'); }
        const unit=Math.max(.24, Math.pow(1.32,z-15));
        for (const {path,level,link,deck} of scene.roads) {
            const stroke=(color,width,dash)=>{
                c.strokeStyle=color; c.lineWidth=width/scale;
                c.setLineDash(dash ? dash.map(d=>d/scale) : []); c.stroke(path);
            };
            if (level===-2) { stroke('#82c6e8',Math.max(1,unit*2)); continue; }
            if (level===-1) { stroke('#918694',1.4,[3,5]); continue; }
            if (level===0) { stroke('#b3a5a8',1,[2,3]); continue; }
            const w = [.5,1,1.55,2.8,4.1,5.2,7.6][level]*unit*(link?.65:1);
            const color=['','','#fffaf6','#fff6de','#ffb23c','#ef6740','#25ae62'][level];
            if (deck===-1) { stroke('#8e8790',Math.max(1,w*.64),[4,4]); continue; }
            if (level<3 && w<2.3) {
                stroke(level===1?'#93888a':z<=13?'#847978':'#514951', Math.max(.6,w*.77)); continue;
            }
            if (deck===1) stroke(paper,w+4.5);
            stroke(ink,Math.max(1.1,w+Math.min(2.6,unit*1.5+.6)));
            if (w>1.1) stroke(color || '#fff9f4',w*.85);
            if (w>6.8 && level>=3) stroke('#fffae4',1,[4,5]);
        }
    }
    // Separate annotation plane keeps labels whole across tile edges. Reflow only
    // on new tiles / end of pan, and keep it under the live route and mission pins.
    function annotate(layer) {
        const map=layer._map;
        if (!map || layer.zooming) return;
        const z=map.getZoom(), size=map.getSize(), origin=map.getPixelBounds().min;
        const canvas=layer.annotations;
        L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0,0]));
        const c=canvasSize(canvas,size.x,size.y);
        c.direction='rtl'; c.textAlign='center'; c.textBaseline='middle';
        const list=[], drawn=new Set(), occupied=[];
        for (const entry of layer.visible.values()) {
            if (entry.z!==z || drawn.has(entry)) continue;
            drawn.add(entry);
            for (const label of entry.scene.labels) {
                const x=label.x+entry.x-origin.x, y=label.y+entry.y-origin.y;
                if (x>=-40 && y>=-20 && x<size.x+40 && y<size.y+20) list.push({...label,x,y});
            }
        }
        list.sort((a,b)=>b.priority-a.priority || a.y-b.y || a.x-b.x);
        for (const {icon,text,x,y,size:font,street,angle=0} of list) {
            const diameter=z>15?31:27;
            let w=diameter,h=diameter;
            if (!icon) {
                c.font=`800 ${font}px Vazirmatn, Tahoma, Arial, sans-serif`;
                const width=c.measureText(text).width;
                if (width>190) continue;
                w=Math.abs(Math.cos(angle))*width + font;
                h=Math.abs(Math.sin(angle))*width + font+4;
            }
            const close=occupied.some(b=>{
                const dx=Math.abs(b.x-x), dy=Math.abs(b.y-y);
                if (dx<(w+b.w)/2+6 && dy<(h+b.h)/2+6) return true;
                if (icon && b.icon) return dx*dx+dy*dy < (icon===b.icon?130:88)**2;
                return text && text===b.text && dx*dx+dy*dy<235**2;
            });
            if (close) continue;
            occupied.push({icon,text,x,y,w,h});
            if (icon) { badge(c,icon,x,y,diameter); continue; }
            c.save(); c.translate(x,y); c.rotate(angle);
            c.strokeStyle='#fffaf4'; c.lineWidth=street?3:4.5;
            c.fillStyle=street?'#514757':ink;
            c.strokeText(text,0,0); c.fillText(text,0,0); c.restore();
        }
    }
    const CityLayer = L.GridLayer.extend({
        options:{tileSize:512, minZoom:1, maxZoom:19, keepBuffer:1, updateWhenZooming:false,
            updateWhenIdle:true, attribution, className:'city-tiles'},
        onAdd(map) {
            this.scenes=new Map(); this.visible=new Map(); this.zooming=false;
            this.annotations=L.DomUtil.create('canvas','city-annotations leaflet-zoom-hide',map.getPane('tilePane'));
            this.on('tileunload',this.release,this);
            map.on('zoomstart',this.hideLabels,this);
            map.on('zoomend moveend resize',this.refresh,this);
            L.GridLayer.prototype.onAdd.call(this,map);
        },
        onRemove(map) {
            cancelAnimationFrame(this.frame);
            map.off('zoomstart',this.hideLabels,this);
            map.off('zoomend moveend resize',this.refresh,this);
            L.GridLayer.prototype.onRemove.call(this,map);
            this.off('tileunload',this.release,this);
            this.annotations.remove();
            for (const entry of this.scenes.values()) entry.controller.abort();
            this.scenes.clear(); this.visible.clear();
        },
        hideLabels() { this.zooming=true; this.annotations.style.visibility='hidden'; },
        refresh() {
            this.zooming=false; this.annotations.style.visibility=''; this.schedule();
        },
        schedule() {
            cancelAnimationFrame(this.frame);
            this.frame=requestAnimationFrame(()=>annotate(this));
        },
        release({tile}) {
            this.visible.delete(tile);
            const entry=tile.entry;
            tile.entry=null;
            if (entry && --entry.refs===0) {
                entry.controller.abort(); this.scenes.delete(entry.key);
            }
        },
        createTile({x,y,z},done) {
            const tile=document.createElement('canvas');
            const sourceZ=Math.min(z-1,14), count=2**(z-1-sourceZ);
            const sx=Math.floor(x/count), sy=Math.floor(y/count);
            const key=`${z}/${sx}/${sy}`, span=512*count;
            let entry=this.scenes.get(key);
            if (!entry) {
                const controller=new AbortController();
                entry={z,key,controller,x:sx*span,y:sy*span,refs:0};
                this.scenes.set(key,entry);
                const timeout=setTimeout(()=>controller.abort(),13000);
                entry.promise=fetch(`https://vector.openstreetmap.org/shortbread_v1/${sourceZ}/${sx}/${sy}.mvt`, {signal:controller.signal})
                    .then(res=>{ if (!res.ok) throw Error('Map tile '+res.status); return res.arrayBuffer(); })
                    .then(data=>{ if (entry.refs) entry.scene=parseScene(data,z,span); })
                    .finally(()=>clearTimeout(timeout));
            }
            tile.entry=entry; entry.refs++;
            entry.promise.then(()=>{
                if (!tile.entry) return;
                paint(tile,entry.scene,z,x*512-entry.x,y*512-entry.y);
                this.visible.set(tile,entry); this.schedule(); done(null,tile);
            }).catch(error=>{ if (tile.entry) done(error,tile); });
            return tile;
        }
    });
    window.installMapStyle = map => {
        const cityBtn=document.getElementById('mapStyle'), classicBtn=document.getElementById('classicStyle');
        const notice=document.getElementById('mapNotice');
        const normal=window.classicTiles(), city=new CityLayer();
        let active, timer;
        const showNotice = text => {
            clearTimeout(timer);
            notice.textContent=text;
            notice.hidden=false;
            timer=setTimeout(()=>notice.hidden=true,5500);
        };
        function setStyle(game) {
            if (active) active.remove();
            active = game ? city : normal;
            notice.hidden=true;
            map.getContainer().classList.toggle('city-style',game);
            cityBtn.setAttribute('aria-pressed',String(game));
            classicBtn.setAttribute('aria-pressed',String(!game));
            active.addTo(map);
        }
        city.on('tileerror',({tile,coords})=>{
            // A pending tile may belong to the previous zoom level or a removed grid.
            setTimeout(()=>{
                if (active!==city || !tile.entry || coords.z!==map.getZoom()) return;
                setStyle(false);
                showNotice('نقشه کارتونی بارگذاری نشد. برای تلاش دوباره روی «کارتونی» بزن.');
            },0);
        });
        normal.on('tileerror',()=>{
            if (active===normal) showNotice('نقشه بارگذاری نشد. اتصال اینترنت را بررسی کن و دوباره روی سبک نقشه بزن.');
        });
        for (const button of [cityBtn,classicBtn]) button.onclick=()=>{
            const game=button===cityBtn;
            localStorage.setItem('gameAM-map',game?'city':'classic');
            if (active===(game?city:normal) && notice.hidden) return;
            setStyle(game);
        };
        cityBtn.parentElement.hidden=false;
        setStyle(localStorage.getItem('gameAM-map')!=='classic');
    };
})();
