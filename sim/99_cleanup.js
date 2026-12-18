// 마지막 단계: 시험 제번 완전 삭제 (진행현황판의 삭제 기능 사용)
const S=require('./base.js');(async()=>{S.promptAns=S.JOBB;const {open,msg,done,wait}=await S.start();
const p=await open('job_progress_board.html',7000);
const jobs=await p.evaluate(B=>jobsOfBase(B),S.JOBB);console.log('삭제 대상 공정 제번:',JSON.stringify(jobs));
if(!jobs.length||!jobs.every(j=>j.startsWith(S.JOBB))){console.log('!! 대상이 시험 제번이 아님 — 중단');return done()}
await p.evaluate(B=>resetJob(B),S.JOBB);await wait(6000);console.log('삭제 결과:',await msg(p));
await done()})();
