/** Independent scene for testing placement and projection before integration. */
const node = (id,label,kind='service',details=[],rows=[]) =>
  ({id,label,kind,subtitle:kind==='worker'?'Agent':'',rows,outside:false,inside:0,status:details.length>0,details})
const edge = (from,to,label='') => ({from,to,label,heavy:false})
/** Ordered fan-out with a long row and three distinct ports. */
export const board = {title:'Build',summary:'',story:{steps:[]},nodes:[
  node('a','Client','client',['Supervising']),node('b','Dispatcher','service',['Held'],['c','d','e']),
  node('c','Alpha','worker',['Compile']),node('d','Beta processing team','worker',['Needs an answer']),
  node('e','Gamma','worker',['Continue'])], edges:[edge('a','b'),edge('b','c'),edge('b','d'),edge('b','e')]}
/** Simple labeled link with a drill-in target. */
export const pair = {title:'Order',summary:'',story:null,nodes:[node('a','Orders'),{...node('b','Payments'),inside:2}],edges:[edge('a','b','Charge')]}
