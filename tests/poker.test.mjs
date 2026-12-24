import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMoney,sessionSchema,validateSession,withinSession,stats,result,balance,csv,exportRows} from '../lib/poker.ts';
const id=()=>crypto.randomUUID();
function game(){return {id:id(),revision:0,title:'Test game',mode:'personal',venue:'Home',game:'Holdem',stakes:'10/20',notes:'',currency:'USD',start:'2026-01-01T23:00:00.000Z',end:'2026-01-02T01:00:00.000Z',status:'completed',players:[{id:id(),name:'Me',isSelf:true,cashout:550000,entries:[{id:id(),kind:'buyin',amount:200000,at:'2026-01-01T23:00:00.000Z'},{id:id(),kind:'rebuy',amount:100000,at:'2026-01-01T23:30:00.000Z'},{id:id(),kind:'rebuy',amount:100000,at:'2026-01-02T00:30:00.000Z'}]}]};}
test('decimal money uses exact minor units; rejects negatives and excess precision',()=>{assert.equal(parseMoney('0.29'),29);assert.equal(parseMoney('2000.10'),200010);for(const n of ['','-1','1.001','1e3','NaN'])assert.throws(()=>parseMoney(n));});
test('buy-in plus multiple rebuys and an overnight session',()=>{const s=validateSession(sessionSchema.parse(game()));assert.equal(result(s.players[0]),150000);assert.deepEqual(stats([s]),{profit:150000,invested:400000,count:1,hours:2,hourly:75000});});
test('missing cash-out differs from zero; break-even is supported',()=>{const s=game();s.players[0].cashout=null;assert.throws(()=>validateSession(s),/cash-out/);assert.equal(result(s.players[0]),null);s.players[0].cashout=0;assert.equal(result(s.players[0]),-400000);validateSession(s);s.players[0].cashout=400000;assert.equal(result(s.players[0]),0);});
test('active sessions excluded, including recorded partial cash-out',()=>{const s=game();s.status='active';s.end=null;assert.deepEqual(stats([s]),{profit:0,invested:0,count:0,hours:0,hourly:null});});
test('group guest wins are excluded from personal totals',()=>{const s=game();s.mode='group';s.players.push({id:id(),name:'Guest',isSelf:false,cashout:50000,entries:[{id:id(),kind:'buyin',amount:200000,at:s.start}]});assert.equal(balance(s),0);validateSession(s);assert.equal(stats([s]).profit,150000);});
test('balance discrepancy needs explicit acknowledgment',()=>{const s=game();s.mode='group';assert.throws(()=>validateSession(s),/balance/);validateSession(s,true);});
test('entry corrections recalculate totals',()=>{const s=game();s.players[0].entries.pop();assert.equal(stats([s]).profit,250000);});
test('invalid session and entry chronology rejected',()=>{const s=game();s.end=s.start;assert.throws(()=>validateSession(s),/End time/);s.end='2026-01-02T01:00:00.000Z';s.players[0].entries[0].at='2026-01-01T22:00:00.000Z';assert.throws(()=>validateSession(s),/Entry times/);});
test('exactly one self player and unique identifiers',()=>{const s=game();s.players[0].isSelf=false;assert.throws(()=>validateSession(s),/exactly one/);s.players[0].isSelf=true;s.players[0].entries[1].id=s.players[0].entries[0].id;assert.throws(()=>validateSession(s),/unique/);});
test('exports include guests and protect spreadsheet formula cells',()=>{const s=game();s.title='=1+1';const rows=exportRows([s]);assert.equal(rows[1][12],4000);assert.equal(rows[1][14],1500);assert.equal(exportRows([s],true).length,4);assert.ok(csv(rows).includes("\"'=1+1\""));assert.ok(csv([["a,b",'a"b']]).includes('"a,b","a""b"'));});

test('date-only completed sessions preserve profit without inventing hours',()=>{const timed=game(),untimed=game();untimed.id=id();untimed.start='2026-01-02';untimed.end=null;validateSession(sessionSchema.parse(untimed));const total=stats([timed,untimed]);assert.equal(total.profit,300000);assert.equal(total.count,2);assert.equal(total.hours,2);assert.equal(total.hourly,75000);assert.throws(()=>sessionSchema.parse({...untimed,start:'2026-02-30'}));});
test('pending players are allowed only in active sessions',()=>{const s=game();s.status='active';s.end=null;s.players[0].entries=[];validateSession(s);s.status='completed';assert.throws(()=>validateSession(s),/initial buy-in/);});
test('entries recorded after a past game are moved inside its times',()=>{
 const start='2026-01-01T20:00',end='2026-01-01T23:00',now='2026-01-05T10:00';
 assert.equal(withinSession(now,start,end),end);
 assert.equal(withinSession('2026-01-01T21:00',start,end),'2026-01-01T21:00');
 assert.equal(withinSession('2026-01-01T19:00',start,end),start);
 assert.equal(withinSession(now,start,''),now);
 assert.equal(withinSession(now,'2026-01-01',end),end);
 const s=game(),iso=v=>new Date(v).toISOString();s.start=iso(start);s.end=iso(end);for(const e of s.players[0].entries)e.at=iso(now);
 assert.throws(()=>validateSession(s),/Entry times/);
 for(const e of s.players[0].entries)e.at=iso(withinSession(now,start,end));
 validateSession(s);
});
