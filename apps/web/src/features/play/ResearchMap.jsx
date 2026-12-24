import React,{useEffect,useRef} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import landRaw from '../../../../api/core/data/reference/med_land_lowres.geojson?raw';

const land=JSON.parse(landRaw);
const extent=L.latLngBounds([25,-10],[50,48]);
const labels=[['SPAIN',40,-3],['FRANCE',46,3],['ITALY',43,12.5],['GREECE',39,22],['TÜRKIYE',39,31],['ALGERIA',32,3],['TUNISIA',34,10],['LIBYA',30,18],['EGYPT',30,28],['MEDITERRANEAN SEA',35.3,18.5],['BLACK SEA',43,35],['ADRIATIC SEA',43.8,15.4]];
const sea=new Set(['MEDITERRANEAN SEA','BLACK SEA','ADRIATIC SEA']);
function grid(map){
 for(let lon=-10;lon<=48;lon+=5)L.polyline([[25,lon],[50,lon]],{weight:1,color:'#90b0aa',opacity:.25,interactive:false}).addTo(map);
 for(let lat=25;lat<=50;lat+=5)L.polyline([[lat,-10],[lat,48]],{weight:1,color:'#90b0aa',opacity:.25,interactive:false}).addTo(map);
}
export function AtlasMap({groups,activeGroup,onSelect}){
 const host=useRef(null),mapRef=useRef(null),layerRef=useRef(null),callback=useRef(onSelect);
 useEffect(()=>{callback.current=onSelect;},[onSelect]);
 useEffect(()=>{
  if(!host.current)return;
  const map=L.map(host.current,{zoomControl:false,attributionControl:true,maxBounds:extent.pad(.25),maxBoundsViscosity:.7,minZoom:3,maxZoom:8,scrollWheelZoom:true});
  mapRef.current=map;
  L.control.zoom({position:'topright'}).addTo(map);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('Natural Earth · low-resolution coastline');
  grid(map);
  L.geoJSON(land,{style:{weight:.9,color:'#718b81',fillColor:'#d9ddd0',fillOpacity:1},interactive:false}).addTo(map);
  // Add place labels on top of the land polygons.
  for(const [text,lat,lon] of labels)L.marker([lat,lon],{interactive:false,keyboard:false,icon:L.divIcon({className:sea.has(text)?'atlas-sea-label':'atlas-land-label',html:text,iconSize:[145,20],iconAnchor:[72,10]})}).addTo(map);
  layerRef.current=L.layerGroup().addTo(map);
  map.fitBounds([[30,-4],[47,34]],{padding:[24,24]});
  const ro=new ResizeObserver(()=>map.invalidateSize());ro.observe(host.current);
  return()=>{ro.disconnect();map.remove();mapRef.current=null;layerRef.current=null;};
 },[]);
 useEffect(()=>{
  const layer=layerRef.current;if(!layer)return;layer.clearLayers();
  for(const g of groups){
   const isContext=g.kind==='context',selected=activeGroup===g.id;
   if(!isContext)L.rectangle([[g.lat-.5,g.lon-.5],[g.lat+.5,g.lon+.5]],{color:selected?'#193a34':'#34776b',weight:selected?2:1,fillColor:'#3c8b7b',fillOpacity:selected ? .25 : .14,interactive:true}).on('click',()=>callback.current(g)).addTo(layer);
   const desc=isContext?g.cases[0].area:g.cases.length+' archival case'+(g.cases.length===1?'':'s')+' in a coarse cell';
   const marker=L.marker([g.lat,g.lon],{
    icon:L.divIcon({className:'atlas-marker-wrap',html:'<span class="atlas-marker '+(isContext?'context':'cell')+(selected?' selected':'')+'">'+(isContext?'●':g.cases.length)+'</span>',iconSize:[34,34],iconAnchor:[17,17]}),
    title:desc,keyboard:true,alt:desc,riseOnHover:true,zIndexOffset:isContext?500:100
   });
   marker.on('click',()=>callback.current(g));
   if(isContext)marker.bindTooltip(g.cases[0].area,{permanent:true,direction:'right',offset:[15,0],className:'atlas-context-tooltip'});
   else marker.bindTooltip(desc,{direction:'top',offset:[0,-15]});
   marker.addTo(layer);
  }
  const active=groups.find(g=>g.id===activeGroup);
  if(active)mapRef.current?.panTo([active.lat,active.lon],{animate:false});
 },[groups,activeGroup]);
 return <div ref={host} className="atlas-map" aria-label="Interactive retrospective Mediterranean map"/>;
}
function polygonPath(geometry,project){
 const polys=geometry.type==='MultiPolygon'?geometry.coordinates:[geometry.coordinates];
 return polys.map(p=>p.map(r=>r.map(([x,y],i)=>{const [a,b]=project(x,y);return (i?'L':'M')+a.toFixed(1)+' '+b.toFixed(1);}).join(' ')+'Z').join(' ')).join(' ');
}
export function CartographicThumb({location,large=false}){
 const w=large?820:420,h=large?420:190;
 const bounds=large?[-3,30,31,47]:location?[location.lon-10,location.lat-5,location.lon+10,location.lat+5]:[-4,30,34,47];
 const project=(x,y)=>[(x-bounds[0])/(bounds[2]-bounds[0])*w,(bounds[3]-y)/(bounds[3]-bounds[1])*h];
 const [cx,cy]=location?project(location.lon,location.lat):[0,0];
 return <svg className="atlas-thumb-map" viewBox={'0 0 '+w+' '+h} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Cartographic context, Natural Earth coastline">
  <rect width={w} height={h} fill="#becfc9"/>
  {Array.from({length:8},(_,i)=><line key={'v'+i} x1={w*i/7} y1="0" x2={w*i/7} y2={h} stroke="#8ba9a0" strokeWidth=".6" opacity=".55"/>)}
  {Array.from({length:6},(_,i)=><line key={'h'+i} x1="0" y1={h*i/5} x2={w} y2={h*i/5} stroke="#8ba9a0" strokeWidth=".6" opacity=".55"/>)}
  {land.features.map((f,i)=><path key={i} d={polygonPath(f.geometry,project)} fill="#e1dfd0" stroke="#71877a" strokeWidth=".8" fillRule="evenodd"/>)}
  {location&&<>{location.precision==='1_degree_cell'?<rect x={cx-w/(bounds[2]-bounds[0])/2} y={cy-h/(bounds[3]-bounds[1])/2} width={w/(bounds[2]-bounds[0])} height={h/(bounds[3]-bounds[1])} fill="#24816c" fillOpacity=".4" stroke="#1e6657"/>:<><circle cx={cx} cy={cy} r="19" fill="none" stroke="#b94b35" strokeWidth="1.5"/><circle cx={cx} cy={cy} r="6" fill="#b94b35"/></>}<path d={'M '+(cx-24)+' '+cy+'h 48 M '+cx+' '+(cy-24)+'v 48'} stroke="#1b433e" strokeWidth="1" opacity=".7"/></>}
 </svg>;
}
