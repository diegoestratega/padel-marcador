import {compute as C, phrase} from '../engine.js'; import {Holder} from '../signs.js'; import A from 'assert';
const c={first:0,deuce:'uno',third:'full'}; const G=(t,n=1)=>Array(4*n).fill(t); const N=['Nosotros','Ellos'];
const D=[0,0,0,1,1,1];
let s=C(D,c);A.deepEqual(s.label,['40','40']);A(!s.golden);
s=C([...D,0],c);A.deepEqual(s.label,['AD','40']);
s=C([...D,0,0],c);A.deepEqual(s.games,[1,0]);
s=C([...D,0,1],c);A(s.golden);A.deepEqual(s.label,['40','40']);A.equal(s.side,'elige');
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
s=C([...G(0,6),...G(1,6),...G(1,6)],c);A.equal(s.winner,1);console.log(phrase(s,N));
A(C(G(0),c).change);A(!C(G(0,2),c).change);A(C(G(0,3),c).change);
// random invariants
for(let k=0;k<20000;k++){const l=[];const cf={first:k%2,deuce:['uno','oro','star','clasico'][k%4],third:k%3?'full':'super'};let st;do{l.push(+(Math.random()<.5));st=C(l.slice(),cf)}while(st.winner===null&&l.length<600&&k<300);if(k<300){A(st.winner!==null);A.equal(st.won[st.winner],2);for(const x of st.sets){const h=Math.max(...x.g),m=Math.min(...x.g);A((h===6&&m<=4)||(h===7&&m>=5)||(h>=10&&h-m>=2),JSON.stringify(x))}}else break}
for(const l of [[],[0],[0,1],D,[...D,1],[...D,0,1],[...G(0,6),...G(1,2),0],[...t,0,0,1]])console.log(phrase(C(l,c),N));
// holder
const run=(seq)=>{const h=new Holder();let n=1000,f=[];for(const[x,ms]of seq)for(let e=n+ms;n<e;n+=100){const r=h.update(x,n);if(r.fire)f.push(r.fire)}return f.join()};
A.equal(run([['one',500],[null,1000]]),'');A.equal(run([['one',5000]]),'one');A.equal(run([['one',600],[null,100],['one',600]]),'one');
A.equal(run([['one',1200],['five',9000]]),'one');A.equal(run([['one',1200],[null,600],['one',1500]]),'one');
A.equal(run([['one',1200],[null,5000],['five',1200]]),'one,five');A.equal(run([['one',1200],[null,600],['down',1800]]),'one,down');A.equal(run([['two',1200],[null,600],['one',1200]]),'two,one');
console.log('ALL OK');
