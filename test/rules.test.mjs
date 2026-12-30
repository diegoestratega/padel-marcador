import {compute as C} from '../engine.js'; import {Holder} from '../signs.js'; import A from 'assert';
const c={first:0,deuce:'uno',third:'full',sides:'regla'}; const G=(t,n=1)=>Array(4*n).fill(t);
const D=[0,0,0,1,1,1];
let s=C(D,c);A.deepEqual(s.label,['40','40']);A(!s.golden);
s=C([...D,0],c);A.deepEqual(s.label,['AD','40']);
s=C([...D,0,0],c);A.deepEqual(s.games,[1,0]);
s=C([...D,0,1],c);A(s.golden);A.deepEqual(s.label,['40','40']);
s=C([...D,0,1,1],c);A.deepEqual(s.games,[0,1]);
s=C([...D,1,0,1],c);A.deepEqual(s.games,[0,1]);
A(C(D,{...c,deuce:'oro'}).golden);A.deepEqual(C([...D,1],{...c,deuce:'oro'}).games,[0,1]);
A(!C([...D,0,1],{...c,deuce:'star'}).golden);A(C([...D,0,1,1,0],{...c,deuce:'star'}).golden);
A(!C([...D,0,1,0,1,0,1,0,1],{...c,deuce:'clasico'}).golden);
// 5-5, 7-5
let a=[];for(let i=0;i<5;i++)a.push(...G(0),...G(1));
s=C([...a,...G(0)],c);A.deepEqual(s.games,[6,5]);A.equal(s.sets.length,0);
s=C([...a,...G(0),...G(0)],c);A.deepEqual(s.sets[0].g,[7,5]);
let t=[...a,...G(0),...G(1)];s=C(t,c);A(s.tb);A.equal(s.server,0);
// servers in tiebreak A BB AA BB
let sv=[];for(let i=0;i<8;i++)sv.push(C([...t,...Array.from({length:i},(_,k)=>k%2)],c).server);A.deepEqual(sv,[0,1,1,0,0,1,1,0]);
s=C([...t,...Array(6).fill(0),...Array(6).fill(1),0],c);A(s.tb);A.deepEqual(s.label,['7','6']);
s=C([...t,...Array(6).fill(0),...Array(6).fill(1),0,0],c);A.deepEqual(s.sets[0],{g:[7,6],tb:[8,6]});A.equal(s.server,1);A(s.change);
s=C([...G(0,6),...G(1,6)],{...c,third:'super'});A(s.sup);
s=C([...G(0,6),...G(1,6),...Array(10).fill(0)],{...c,third:'super'});A.equal(s.winner,0);A.deepEqual(s.sets[2].g,[10,0]);
s=C([...G(0,6),...G(1,6),...G(1,6)],c);A.equal(s.winner,1);
A(C(G(0),c).change);A(!C(G(0,2),c).change);A(C(G(0,3),c).change);
// saque por jugador
const pl=(l,x={})=>C(l,{...c,...x}).player;
const seq=(f,k=9)=>Array.from({length:k},(_,i)=>pl(Array.from({length:i},(_,j)=>G(j%2)).flat(),{first:f}));
A.deepEqual(seq(0),[1,2,3,4,1,2,3,4,1]);A.deepEqual(seq(1),[2,1,4,3,2,1,4,3,2]);A.deepEqual(seq(2,4),[3,4,1,2]);
const sq=(f,k)=>Array.from({length:k},(_,i)=>C([f,...Array.from({length:i},(_,j)=>G(j%3?0:1)).flat()],{...c,first:0}).player);
A.deepEqual(sq(6,9),[1,2,3,4,1,2,3,4,1]);A.deepEqual(sq(7,9),[2,1,4,3,2,1,4,3,2]);
A.deepEqual([12,13,14].map(k=>C([7,...G(0,k-6),...G(1,0)],c).player),[4,3,2]);
A(C([],c).waiting);A(!C([6],c).waiting);A(!C([7],c).waiting);A(!C([0],c).waiting);A.deepEqual(C([7],c).label,['0','0']);A.equal(C([7],c).server,1);
{const k=[];for(let i=0;i<9;i++)k.push(C([7,...t,...Array.from({length:i},(_,j)=>j%2)],c).player);A.deepEqual(k,[2,1,1,4,4,3,3,2,2]);A.equal(C([7,...t,...Array(7).fill(0)],c).player,1);}
A.equal(pl([2]),3);A.equal(pl([2,2]),1);A.equal(pl([2,...G(0)]),2);A.equal(pl([2,...G(0,2)]),1);A.equal(pl([3]),1);A.equal(pl([3,...G(0)]),4);
{const p=[];for(let i=0;i<9;i++)p.push(C([...t,...Array.from({length:i},(_,k)=>k%2)],c).player);A.deepEqual(p,[1,2,2,3,3,4,4,1,1]);}
A.equal(pl([...t,...Array(7).fill(0)]),2);
A.deepEqual(C([0,2,0],c).label,['30','0']);
// fin por tiempo
const e=(l,x={})=>{const q=C([...l,4],{...c,...x});A(q.over);A(q.ended);return [q.lead,q.partial]};
A.deepEqual(e([0]),[null,null]);A.deepEqual(e([...G(0,2),...G(1),1,1,1]),[0,[2,1]]);A.deepEqual(e([...G(0),...G(1)]),[null,[1,1]]);
A.deepEqual(e([...G(0,6),...G(1,3)]),[0,[0,3]]);A.deepEqual(e([...G(0,6),...G(1,6),...G(1)]),[1,[0,1]]);A.deepEqual(e(G(1,6)),[1,null]);
A.deepEqual(e([...t,1,1,0]),[1,[6,6]]);A.deepEqual(e([...G(0,6),...G(1,6),0,0,1],{third:'super'}),[0,[2,1]]);
A.deepEqual(C([...G(0,2),4,1,1,1,1],c).games,[2,0]);A.equal(C([...G(0,12),4],c).ended,false);A.equal(C(G(0,12),c).lead,0);A(!C([0],c).over);
// aviso de fin de set
{const a=C(G(0,6),c);A(a.setEnd);A.equal(a.setWinner,0);A(!a.change);A(!C([...G(0,6),5],c).setEnd);A(!C([...G(0,6),1],c).setEnd);A.deepEqual(C([...G(0,6),1],c).label,['0','15']);
A.deepEqual(C([...G(0,6),5,1],c).label,['0','15']);A(C([...G(0,6),2],c).setEnd);A(!C(G(0,5),c).setEnd);A(!C(G(0,12),c).setEnd);A(!C([...G(0,6),4],c).setEnd);
const b=C([...G(1),...G(0,6)],c);A(b.setEnd&&b.change);const d=C([...t,...Array(7).fill(1)],c);A(d.setEnd&&d.change);A.equal(d.setWinner,1);}
// cambio de lado solo al terminar el set, o en los dos momentos
{const q={...c,sides:'set'},a2={...c,sides:'ambos'},ch=(l,x)=>C(l,x).change;
for(const n of [1,2,3,4,5])A(!ch(G(0,n),q));A(ch(G(0,6),q));A(ch([...G(1),...G(0,6)],q));A(!ch([...G(0,6),1],q));A(!ch([...t,0,1,0,1,0,1],q));A(ch([...t,...Array(7).fill(1)],q));
A(!ch(G(0,12),q));A(ch(G(0,6),{first:0,deuce:'uno',third:'full'}));A(!ch(G(0,1),{first:0,deuce:'uno',third:'full'}));
A(ch(G(0,1),a2));A(!ch(G(0,2),a2));A(ch(G(0,6),a2));A(ch([...t,0,1,0,1,0,1],a2));A(ch([...t,0,1,0,1,0,1],c));}
// random invariants
for(let k=0;k<20000;k++){const l=[];const cf={first:k%2,deuce:['uno','oro','star','clasico'][k%4],third:k%3?'full':'super'};let st;do{l.push(+(Math.random()<.5));st=C(l.slice(),cf)}while(st.winner===null&&l.length<600&&k<300);if(k<300){A(st.winner!==null);A.equal(st.won[st.winner],2);for(const x of st.sets){const h=Math.max(...x.g),m=Math.min(...x.g);A((h===6&&m<=4)||(h===7&&m>=5)||(h>=10&&h-m>=2),JSON.stringify(x))}}else break}
// tiempos de las señas: [seña, ms, mano a la vista]
const run=(seq,dt=66)=>{const h=new Holder();let n=1000;const f=[];for(const[x,ms,near]of seq)for(const e=n+ms;n<e;n+=dt){const r=h.update(x,n,near);if(r.fire)f.push(r.fire)}return f.join()};
for(const dt of [40,66,100,150]){
  A.equal(run([['one',300],[null,1000]],dt),'');A.equal(run([['one',700]],dt),'one');A.equal(run([['one',8000]],dt),'one');
  A.equal(run([['one',650],[null,500],['one',650],[null,500],['two',650]],dt),'one,one,two'); // seguidos, sin espera
  A.equal(run([['two',650],[null,500],['five',950]],dt),'two,five');A.equal(run([['one',650],['five',3000]],dt),'one'); // sin bajar la mano no borra
  A.equal(run([['one',650],['two',3000]],dt),'one');A.equal(run([['five',500],[null,900]],dt),'');A.equal(run([['down',950]],dt),'down');
  A.equal(run([['one',150],['two',700]],dt),'two'); // al levantar dos dedos se ve uno un momento
}
A.equal(run([['one',600],[null,200],['one',3000]]),'one'); // la cámara pierde la mano un instante: no duplica
A.equal(run([['one',600],[null,430,true],['one',3000]]),'one');A.equal(run([['one',600],[null,700,true],['one',700]]),'one,one');
A.equal(run([['one',3000]],300),'one');A.equal(run([['one',1500],[null,300],['one',3000]],300),'one');
// cambio de sacador al empezar el game
{const o=[],l=[6];for(let g=0;g<9;g++){if(g===2)l.push(2);o.push(C(l,c).player);l.push(...G(g%2))}A.deepEqual(o,[1,2,1,4,3,2,1,4,3]);}
// 8 = terminado a distancia
{const q=C([6,...G(0),0,8,0,1,2],c);A(q.over&&q.ended&&q.locked);A.deepEqual([q.games,q.pts,q.server],[[1,0],[1,0],1]);A(!C([6,0,4],c).locked);const w=C([6,...G(0,12),8],c);A(w.locked&&!w.ended&&w.winner===0);A(C([8],c).over)}
console.log('ALL OK');
