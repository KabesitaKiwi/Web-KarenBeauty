export const treatments = [
  {id:'lifting-coreano', name:'Lifting de pestañas coreano', price:40, minutes:90, image:'pestanas.jpg', category:'Pestañas', description:'Un tratamiento más completo que incluye hidratación profunda, bótox y keratina, además de tinte, para lograr un resultado más intenso, saludable y duradero.'},
  {id:'lifting-premium', name:'Lifting de pestañas premium', price:35, minutes:75, image:'pestanas.jpg', category:'Pestañas', description:'Eleva y curva la pestaña natural desde la raíz, logrando una mirada más abierta y definida.'},
  {id:'correccion-lifting', name:'Corrección y renovación del lifting', price:55, minutes:90, image:'pestanas.jpg', category:'Pestañas', description:'Tratamiento personalizado para corregir una curvatura excesiva, irregular o un resultado no deseado de un lifting anterior. Incluye valoración del estado de las pestañas y, cuando sea seguro, un nuevo lifting adaptado a su estructura natural.'},
  {id:'depilacion', name:'Depilación de cejas y labio', price:20, minutes:30, image:'cejas.jpg', category:'Cejas', description:'Eliminación precisa del vello para definir la expresión del rostro de forma limpia y armoniosa.'},
  {id:'diseno-tinte-depilacion', name:'Diseño, tinte y depilación', price:25, minutes:60, image:'cejas.jpg', category:'Cejas', description:'Diseño personalizado según tus facciones, combinado con depilación y tinte para aportar definición, equilibrio e intensidad a la mirada.'},
  {id:'laminado', name:'Laminado de cejas', price:40, minutes:60, image:'cejas.jpg', category:'Cejas', description:'Fija y define el vello de las cejas, aportando mayor volumen y una forma más ordenada y natural.'},
  {id:'laminado-tinte', name:'Laminado de cejas con tinte', price:45, minutes:90, image:'cejas.jpg', category:'Cejas', description:'Incluye la aplicación de tinte para intensificar el color y conseguir unas cejas más definidas y uniformes.'},
  {id:'ritual-essential', name:'Essential Look', price:60, minutes:90, image:'full-laminado.jpg', category:'Rituales', description:'Lifting de pestañas coreano + depilación de cejas y diseño con visajismo.'},
  {id:'ritual-natural', name:'Natural Glow', price:70, minutes:100, image:'full-laminado.jpg', category:'Rituales', description:'Lifting de pestañas coreano con tinte + diseño de cejas con visajismo, depilación y tinte.'},
  {id:'ritual-total', name:'Total Harmony', price:85, minutes:120, image:'full-laminado.jpg', category:'Rituales', description:'Tratamiento completo que combina lifting de pestañas coreano, laminado de cejas, diseño, depilación y tinte para una mirada equilibrada y cuidada.'},
  // Se conservan los identificadores antiguos para mostrar correctamente las reservas históricas.
  {id:'lifting-basico', name:'Lifting de pestañas básico', price:30, minutes:60, image:'pestanas.jpg', category:'Anterior'},
  {id:'full-laminado', name:'Full laminado', price:70, minutes:120, image:'full-laminado.jpg', category:'Anterior'},
  {id:'extra-tinte', name:'Tinte de cejas · prueba', price:8, minutes:15, image:'cejas.jpg', category:'Anterior'},
  {id:'extra-hidratacion', name:'Hidratación de pestañas · prueba', price:5, minutes:10, image:'pestanas.jpg', category:'Anterior'},
  {id:'extra-labio', name:'Depilación de labio · prueba', price:5, minutes:10, image:'cejas.jpg', category:'Anterior'},
  {id:'extra-depilacion-cejas', name:'Depilación de cejas', price:8, minutes:10, image:'cejas.jpg', category:'Extra'},
  {id:'extra-depilacion-labio', name:'Depilación de labio', price:8, minutes:10, image:'cejas.jpg', category:'Extra'},
];
export function extraAvailable(id:string,ids:string[]){
  const hasLashTreatment = treatments.some(treatment => treatment.category === 'Pestañas' && ids.includes(treatment.id));
  if (!hasLashTreatment || ids.includes('depilacion')) return false;
  if (id === 'extra-depilacion-cejas') return !ids.includes('diseno-tinte-depilacion');
  return id === 'extra-depilacion-labio';
}
export function compatible(ids:string[]) {
  if(ids.some(id=>id.startsWith('extra-')&&!extraAvailable(id,ids)))return false;
  const base=ids.filter(id=>!id.startsWith('extra-'));
  const rows=base.map(id=>treatments.find(t=>t.id===id)).filter(Boolean);
  if(rows.some(t=>!t||t.category==='Anterior'))return false;
  if(rows.some(t=>t?.category==='Rituales')&&base.length>1)return false;
  return rows.filter(t=>t?.category==='Pestañas').length<=1 && rows.filter(t=>t?.category==='Cejas').length<=1;
}
export const money=(value:number)=>new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR'}).format(value);
export const duration=(value:number)=>`${Math.floor(value/60)?`${Math.floor(value/60)} h`:''}${value%60?` ${value%60} min`:''}`.trim();
export function toggleTreatment(ids:string[],id:string){
  if(ids.includes(id)){
    const remaining=ids.filter(current=>current!==id);
    return remaining.filter(current=>!current.startsWith('extra-')||extraAvailable(current,remaining));
  }
  const retained=id.startsWith('extra-')?ids:ids.filter(current=>current.startsWith('extra-')||compatible([current,id]));
  const proposed=[...retained,id];
  return proposed.filter(current=>!current.startsWith('extra-')||extraAvailable(current,proposed));
}
