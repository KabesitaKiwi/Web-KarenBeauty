export const treatments = [
  {id:'lifting-basico', name:'Lifting de pestañas básico', price:30, minutes:60, image:'pestanas.jpg', category:'Pestañas'},
  {id:'lifting-premium', name:'Lifting de pestañas premium', price:35, minutes:90, image:'pestanas.jpg', category:'Pestañas'},
  {id:'depilacion', name:'Depilación de cejas y labio', price:15, minutes:30, image:'cejas.jpg', category:'Cejas'},
  {id:'laminado', name:'Laminado de cejas', price:35, minutes:90, image:'cejas.jpg', category:'Cejas'},
  {id:'laminado-tinte', name:'Laminado de cejas con tinte', price:40, minutes:100, image:'cejas.jpg', category:'Cejas'},
  {id:'full-laminado', name:'Full laminado', price:70, minutes:120, image:'full-laminado.jpg', category:'Pack completo'},
  {id:'extra-tinte', name:'Tinte de cejas · prueba', price:8, minutes:15, image:'cejas.jpg', category:'Extra'},
  {id:'extra-hidratacion', name:'Hidratación de pestañas · prueba', price:5, minutes:10, image:'pestanas.jpg', category:'Extra'},
  {id:'extra-labio', name:'Depilación de labio · prueba', price:5, minutes:10, image:'cejas.jpg', category:'Extra'},
];
export function extraAvailable(id:string,ids:string[]){
  if(id==='extra-tinte' && (ids.includes('laminado-tinte')||ids.includes('full-laminado')))return false;
  if(id==='extra-hidratacion' && (ids.includes('lifting-premium')||ids.includes('full-laminado')))return false;
  if(id==='extra-labio' && (ids.includes('depilacion')||ids.includes('full-laminado')))return false;
  return true;
}
export function compatible(ids:string[]) {
  if(ids.some(id=>id.startsWith('extra-')&&!extraAvailable(id,ids)))return false;
  const base=ids.filter(id=>!id.startsWith('extra-'));
  if (base.includes('full-laminado') && base.length>1) return false;
  return ids.filter(id=>id.startsWith('lifting-')).length<=1 && ids.filter(id=>id.startsWith('laminado')).length<=1;
}
export const money=(value:number)=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(value);
export const duration=(value:number)=>`${Math.floor(value/60)?`${Math.floor(value/60)} h`:''}${value%60?` ${value%60} min`:''}`.trim();



export function toggleTreatment(ids:string[],id:string){
  if(ids.includes(id))return ids.filter(current=>current!==id);
  // The most recently chosen treatment replaces incompatible alternatives.
  const retained=id.startsWith('extra-')?ids:ids.filter(current=>current.startsWith('extra-')||compatible([current,id]));
  const proposed=[...retained,id];
  return proposed.filter(current=>!current.startsWith('extra-')||extraAvailable(current,proposed));
}
