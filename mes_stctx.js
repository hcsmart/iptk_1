/* mes_stctx.js — v347 (v347: [→ 다음] 이어 열 때 창 위치 유지) (v346: 처리 후 목록 재조회 → 알림 순서로, 필터·체크 유지)
 * v327
 * 원재료·구매품·외주가공 「발주/입고현황」 행 우클릭 처리 (입고 · 입고+확정 · 입고확정 · 입고취소 · 확정취소 · 발주취소)
 * v327: [✎ 수정] 열 — MESSTCTX.edit(ev, row) 발주 내용 수정창 (원재료·구매품)
 * 원재료·구매품은 발주 화면(mes_ordctx.js)과 같은 order_lines 컬럼을 쓰고,
 * 외주가공(osp:true)은 외주가공 발주 화면과 같이 fn_osp_receive / fn_osp_receive_cancel_all RPC 를 쓴다 (부분입고·회차).
 *   <script>MESSTCTX.init({category:'원재료'});</script>
 * init({category, rows:()=>view, chk:()=>CHK, st:ST}) — 화면의 let/const 전역은 window 에 없으므로 함수로 넘긴다.
 * 화면 쪽 function 전역: msg(), sel(), itemLoad(), loadVendorSel(), _filterNow()
 */
(function () {
if (window.MESSTCTX) return;
const $ = id => document.getElementById(id);
const T0 = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const _n = v => Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')) || 0;
const _won = v => (Math.round(Number(v) || 0)).toLocaleString('ko-KR');
/* v316: 0 이면 빈칸 — 기본값 0 대신 예시(placeholder)만 보인다 */
const _w0 = v => (_n(v) > 0 ? _won(v) : '');
const _esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _dt = v => v ? String(v).slice(0, 10) : '';
const _online = () => !!(window.MESDB && MESDB.online);
const say = t => { try { if (typeof window.msg === 'function') window.msg(t); } catch (e) {} };
const stOf = r => typeof CFG.st === 'function' ? CFG.st(r.st) : (r.st === '대기' ? '발주' : r.st === '확정' ? '입고확정' : (r.st || ''));
const VIEW = () => { try { return (typeof CFG.rows === 'function' ? CFG.rows() : window.view) || []; } catch (e) { return []; } };
const CHKS = () => { try { return typeof CFG.chk === 'function' ? CFG.chk() : window.CHK; } catch (e) { return null; } };
const buy = r => { const q = Number(r.got) || Number(r.qty) || 0, u = Number(r.price) || 0; return u > 0 && q > 0 ? Math.round(q * u) : (Number(r.ramt) || Number(r.quote) || 0); };
let CFG = { category: '' }, CTX = null;
const OSP = () => !!CFG.osp;
async function ospRpc(fn, body) {
  const auth = (() => { try { return window.parent.MES_AUTH || window.MES_AUTH || {}; } catch (e) { return window.MES_AUTH || {}; } })();
  const res = await fetch(MESDB.cfg.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: MESDB.cfg.key, Authorization: 'Bearer ' + (auth.token || MESDB.cfg.key), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const t = await res.text(); if (!res.ok) throw new Error(t.slice(0, 160)); try { return JSON.parse(t); } catch (e) { return null; }
}
const _noFn = e => /PGRST202|Could not find the function|does not exist|404/i.test(String(e && e.message || e));
async function ospRpcOr(fn, body, fallback) { try { return await ospRpc(fn, body); } catch (e) { if (fallback && _noFn(e)) return fallback(); throw e; } }
/* 외주가공 입고 1건 — {closed} 반환 (전량 입고 여부) */
async function ospRecv(r, q, d, short) {
  const res = await ospRpc('fn_osp_receive', { p_line_id: Number(r.no), p_qty: q, p_date: d, p_short: short || 0, p_source: '현황화면', p_remark: null });
  const o = Array.isArray(res) ? res[0] : res;
  return (o && typeof o.closed === 'boolean') ? o.closed : ((Number(r.ord) || 1) - (Number(r.got) || 0) - q - (short || 0) <= 0);
}
/* 외주가공 입고취소 — RPC 가 없으면 outsourcing_moves 삭제 + order_lines 되돌리기 */
async function ospCancelAll(lineId) {
  return ospRpcOr('fn_osp_receive_cancel_all', { p_line_id: Number(lineId) }, async () => {
    for (const io of ['입고', '사내입고']) { try { await MESDB.table('outsourcing_moves').delete({ line_id: Number(lineId), io }); } catch (e) {} }
    await MESDB.table('order_lines').upsert([{ line_id: Number(lineId), status: '발주', receipt_qty: null, receipt_date: null, confirm_date: null, confirm_price: null, nego_rate: null, updated_at: new Date().toISOString() }], 'line_id');
  });
}

/* ── 팝업 UI ─────────────────────────────────────────────── */
const CSS = `
#sxMask{position:fixed;inset:0;z-index:9000;display:none}#sxMask.on{display:block}
#sxPop{position:fixed;z-index:9001;width:440px;max-width:96vw;max-height:92vh;overflow:auto;background:#fff;border:1px solid #6f8090;
 box-shadow:0 8px 26px rgba(0,0,0,.28);display:none;font:12px/1.5 "Malgun Gothic","맑은 고딕",Arial,sans-serif;color:#22303a}
#sxPop.on{display:block}
#sxPop .ch{display:flex;align-items:center;gap:8px;padding:0 8px 0 11px;height:31px;color:#fff;font-weight:700;background:linear-gradient(#5f7f9f,#3f5f7d);user-select:none;cursor:move;touch-action:none}
#sxPop .ch.k-in{background:linear-gradient(#e08a2b,#b8681a)}#sxPop .ch.k-cfm{background:linear-gradient(#3f7fc4,#2a5d95)}#sxPop .ch.k-done{background:linear-gradient(#5a9a72,#3f7a56)}
#sxPop .ch .x{margin-left:auto;border:0;background:transparent;color:#fff;cursor:pointer;font:inherit;font-size:14px}
#sxPop .cb{padding:9px 11px 6px}
#sxPop .sub{color:#4d5c69;margin-bottom:7px;line-height:1.5}#sxPop .sub b{color:#20456b}
#sxPop .g{display:grid;grid-template-columns:78px minmax(0,1fr) 78px minmax(0,1fr);gap:5px 7px;align-items:center}
#sxPop .g label{font-weight:700;text-align:right;color:#4d5c69;white-space:nowrap}
#sxPop .g input{width:100%;min-width:0;height:25px;border:1px solid #b9c3cb;padding:0 5px;font:inherit;box-sizing:border-box;color:#22303a;background:#fff}
#sxPop .g input.r{text-align:right}#sxPop .g input[readonly]{background:#f3f6f8}
#sxPop .note{font-size:11px;color:#6d7b88;margin-top:6px;line-height:1.45}
#sxPop .batch{margin-top:7px;padding:5px 8px;background:#fff8e1;border:1px solid #e6d28a;border-radius:3px;color:#6b5a12}
#sxPop .info{display:grid;grid-template-columns:78px 1fr;gap:3px 8px}#sxPop .info b{color:#4d5c69;text-align:right}
#sxPop .cf{display:flex;gap:6px;justify-content:flex-end;padding:8px 11px 10px;border-top:1px solid #e3e9ed;background:#f7f9fa;flex-wrap:wrap}
#sxPop .cf .btn{height:27px;min-width:72px;border:1px solid #9ca9b5;background:linear-gradient(#fff,#dfe6eb);font:inherit;cursor:pointer}
#sxPop .cf .btn.go{font-weight:700;color:#fff;border-color:#2a5d95;background:linear-gradient(#4a8ad0,#2f6fb0)}
#sxPop .cf .btn.warn{color:#a13a3a;border-color:#c08a8a;background:linear-gradient(#fff,#f7e2e2)}
#sxPop .cf .btn:disabled{opacity:.6;cursor:default}
.sxhint{margin-left:10px;color:#4a6b88;background:#eaf3fb;border:1px solid #c3daed;border-radius:12px;padding:3px 10px;white-space:nowrap;font-weight:400}
.sxhint b{color:#1d5da3}
@media(max-width:600px){#sxPop .g{grid-template-columns:70px minmax(0,1fr)}}`;

function ensureUI() {
  if ($('sxPop')) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const mask = document.createElement('div'); mask.id = 'sxMask'; mask.onclick = close;
  const pop = document.createElement('div'); pop.id = 'sxPop';
  pop.innerHTML = `<div class="ch" id="sxHead"><span id="sxTitle"></span><button type="button" class="x" title="닫기">✕</button></div>
    <div class="cb" id="sxBody"></div><div class="cf" id="sxFoot"></div>`;
  pop.querySelector('.x').onclick = close;
  document.body.appendChild(mask); document.body.appendChild(pop);
  /* v315: 머리글을 잡고 끌어서 창 옮기기 (발주 화면 팝업과 같은 방식) */
  const head = pop.querySelector('#sxHead');
  if (head && !head.__mesDrag) {
    head.__mesDrag = 1;
    let d = null;
    head.addEventListener('pointerdown', e => {
      if (e.button != null && e.button !== 0) return;
      if (e.target.closest('button,.x')) return;
      const r = pop.getBoundingClientRect();
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, l: r.left, t: r.top, w: r.width, h: r.height };
      try { head.setPointerCapture(e.pointerId); } catch (x) {}
      e.preventDefault();
    });
    head.addEventListener('pointermove', e => {
      if (!d || (e.pointerId != null && e.pointerId !== d.id)) return;
      const nx = Math.max(4, Math.min(window.innerWidth  - d.w - 4, d.l + e.clientX - d.x));
      const ny = Math.max(4, Math.min(window.innerHeight - d.h - 4, d.t + e.clientY - d.y));
      pop.style.right = 'auto'; pop.style.bottom = 'auto';
      pop.style.left = nx + 'px'; pop.style.top = ny + 'px';
      e.preventDefault();
    });
    const stop = e => { if (!d || (e.pointerId != null && e.pointerId !== d.id)) return; try { head.releasePointerCapture(d.id); } catch (x) {} d = null; };
    head.addEventListener('pointerup', stop); head.addEventListener('pointercancel', stop);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
/* v347: [→ 다음] 으로 이어 열 때는 창을 지금 있던 자리(끌어 옮긴 자리 포함)에 그대로 둔다 */
let LASTPOS = null;
function close() { const m = $('sxMask'), p = $('sxPop');
  if (p && p.classList.contains('on')) LASTPOS = { x: p.offsetLeft, y: p.offsetTop };
  if (m) m.classList.remove('on'); if (p) p.classList.remove('on'); CTX = null; }
function open(ev, title, kind, bodyHtml, btns) {
  ensureUI();
  const p = $('sxPop');
  $('sxTitle').textContent = title; $('sxHead').className = 'ch ' + (kind || '');
  $('sxBody').innerHTML = bodyHtml;
  const f = $('sxFoot'); f.innerHTML = '';
  (btns || [{ t: '닫기', fn: close }]).forEach(b => {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'btn ' + (b.cls || ''); el.textContent = b.t;
    if (b.id) el.id = b.id; if (b.title) el.title = b.title; el.onclick = b.fn; f.appendChild(el);
  });
  $('sxMask').classList.add('on'); p.classList.add('on');
  p.style.left = '0px'; p.style.top = '0px';
  const W = p.offsetWidth || 440, H = p.offsetHeight || 260;
  let x = (ev && ev.clientX != null ? ev.clientX : 40) + 6, y = (ev && ev.clientY != null ? ev.clientY : 40) + 6;
  if (ev && ev.keep && LASTPOS) { x = LASTPOS.x; y = LASTPOS.y; }   /* v347: 이어서 열기 — 자리 유지 */
  if (x + W > window.innerWidth - 8) x = Math.max(8, window.innerWidth - W - 8);
  if (y + H > window.innerHeight - 8) y = Math.max(8, window.innerHeight - H - 8);
  p.style.left = x + 'px'; p.style.top = y + 'px';
  const first = p.querySelector('#sxBody input:not([readonly])'); if (first) setTimeout(() => first.focus(), 30);
  return false;
}

/* ── 공통 ────────────────────────────────────────────────── */
function headHtml(r) {
  if (OSP()) return `<div class="sub"><b>${_esc(r.job || '')}</b> · ${_esc(r.part || '')} ${_esc(r.partName || '')} · 공정 ${_esc(r.mp || r.procName || '')}
   &nbsp;|&nbsp; ${_esc(r.vendor || '')} &nbsp;|&nbsp; 발주 ${Number(r.ord) || 1}개 · 입고 ${Number(r.got) || 0}개 · 견적가 ${_won(r.quote)}원 (${_esc(_dt(r.odate))})</div>`;
  return `<div class="sub"><b>${_esc(r.job || '')}</b> · ${_esc(r.part || '')} ${_esc(r.partName || '')}
   &nbsp;|&nbsp; ${_esc(r.vendor || '')} &nbsp;|&nbsp; 발주 ${Number(r.qty) || 0}개 · 단가 ${_won(r.price)}원 (${_esc(_dt(r.odate))})</div>`;
}
/* 체크한 행 중 같은 상태의 다른 행 — 함께 처리 */
function batchRows(r) {
  const chk = CHKS(), view = VIEW();
  if (!chk || !chk.size) return [];
  const st = stOf(r);
  return view.filter(x => !sameRow(x, r) && chk.has(Number(x.no)) && stOf(x) === st);
}
function batchNote(list, what) {
  if (!list.length) return '';
  const names = [...new Set(list.map(x => `${x.job} ${x.part || ''}`))].slice(0, 6).join(', ');
  return `<div class="batch"><label><input type="checkbox" id="sxBatch" checked> 체크한 같은 상태 <b>${list.length}건</b>도 함께 ${what}</label>
    <div style="font-size:11px;margin-top:2px">${_esc(names)}${list.length > 6 ? ' …' : ''}</div></div>`;
}
const useBatch = () => { const c = $('sxBatch'); return !!(c && c.checked); };
/* v313: 체크한 행을 위에서 아래로 한 건씩 — [→ 다음].
   함께 처리(같은 값 일괄)와 달리, 이 건만 입력한 값으로 처리한 뒤 아래쪽 다음 체크 행의 창을 바로 연다. */
const posOf = ev => ({ clientX: ev && ev.clientX != null ? ev.clientX : 40, clientY: ev && ev.clientY != null ? ev.clientY : 40, preventDefault() {}, stopPropagation() {} });
/* v346: 목록이 다시 읽히면 행 객체가 새로 만들어지므로 '같은 행'은 발주번호(no)로 비교한다 (종전 === 비교는 두 번째부터 못 찾았다) */
const sameRow = (a, b) => !!a && !!b && Number(a.no) === Number(b.no);
function nextChecked(r) {
  const chk = CHKS(), view = VIEW(); if (!chk || !chk.size) return null;
  const i = view.findIndex(x => sameRow(x, r));
  const ok = x => !sameRow(x, r) && chk.has(Number(x.no));
  return view.slice(i + 1).find(ok) || view.find(ok) || null;
}
const seqCount = r => { const chk = CHKS(); return chk ? VIEW().filter(x => !sameRow(x, r) && chk.has(Number(x.no))).length : 0; };
async function thenNext(fn) {
  const r = CTX && CTX.r; if (!r) return;
  const nx = nextChecked(r);
  const c = $('sxBatch'); if (c) c.checked = false;          /* 이 건만 처리 */
  CTX.seqNext = nx ? Number(nx.no) : null;
  try { await fn(); } finally { if (CTX) CTX.seqNext = null; }
}
function skipNext() {
  const r = CTX && CTX.r; if (!r) return;
  const nx = nextChecked(r), pos = CTX.pos; if (!nx) return say('다음 체크 행이 없습니다.');
  close(); openRow(Object.assign(posOf(pos), { keep: true }), nx);
}
const seqBtns = (r, list) => seqCount(r) ? [...list, { t: '다음 ▶', title: '이 건은 그대로 두고 아래 체크한 다음 행으로', fn: skipNext }] : [];
async function after(text, popTitle) {
  const nx = CTX && CTX.seqNext ? Number(CTX.seqNext) : null, pos = CTX && CTX.pos;   /* v313: [→ 다음] 이면 처리 후 다음 체크 행 */
  try { MESDB.dropCache && MESDB.dropCache('order_lines'); } catch (e) {}
  try { OSP() && window.MESMOVE && MESMOVE.invalidate(); } catch (e) {}
  close();
  /* v346: 목록을 먼저 다시 읽고 나서 다른 화면에 알린다.
     (종전: notify 가 먼저 나가 이 화면도 즉시 다시 읽기 시작 → 바로 뒤의 reloadLines 는 '읽는 중' 이라 건너뜀 →
      옛 목록 위에 다음 창이 열리고, 잠시 뒤 첫 읽기가 끝나며 필터 없는 전체 목록으로 표가 바뀌어 체크·건수가 어긋났다) */
  try { if (MESDB.reloadLines) await MESDB.reloadLines(); } catch (e) {}
  try { typeof window.itemLoad === 'function' && window.itemLoad(); } catch (e) {}
  try { typeof window.loadVendorSel === 'function' && window.loadVendorSel(); } catch (e) {}
  try { typeof window._filterNow === 'function' ? window._filterNow() : (typeof window.search === 'function' && window.search()); } catch (e) {}
  try { typeof window.syncChkAll === 'function' && window.syncChkAll(); typeof window.updCount === 'function' && window.updCount(); } catch (e) {}
  try { MESDB.notify && MESDB.notify(OSP() ? ['order_lines', 'outsourcing_moves'] : ['order_lines']); } catch (e) {}
  say(text);
  try { (window.MESPOP || window.parent?.MESPOP)?.ok(text, popTitle || '처리 완료'); } catch (e) {}
  if (nx != null) {
    const row = VIEW().find(x => Number(x.no) === nx);
    if (row) setTimeout(() => { try { openRow(Object.assign(posOf(pos), { keep: true }), row); } catch (e) {} }, 60);
    else say(text + ' · 다음 체크 행이 목록에 없어 멈췄습니다 (조회 조건을 확인하세요).');
  }
}
function busy(id, on, label) { const b = $(id); if (!b) return; b.disabled = !!on; if (on) { b.dataset.t = b.textContent; b.textContent = '처리 중…'; } else b.textContent = label || b.dataset.t || b.textContent; }

/* ── ① 발주 → 입고 / 입고+확정 / 발주취소 ─────────────────── */
function formReceive(ev, r) {
  if (OSP()) return formReceiveOsp(ev, r);
  CTX = { r, pos: posOf(ev) };
  const bt = batchRows(r);
  open(ev, `${r.part || ''} — 입고 처리`, 'k-in', headHtml(r) + `
   <div class="g">
    <label>입고일</label><input id="sxDate" type="date" value="${T0()}">
    <label>입고수량</label><input id="sxQty" class="r" value="${Number(r.qty) || 0}" inputmode="numeric">
    <label>단가</label><input id="sxPrice" class="r" value="${_w0(r.price)}" placeholder="예: 45,000" inputmode="numeric">
    <label>매입가</label><input id="sxAmt" class="r" value="${_w0(buy(r))}" placeholder="수량 × 단가" readonly title="입고수량 × 단가">
    <label>네고율(%)</label><input id="sxRate" class="r" placeholder="예: 5" inputmode="decimal" title="입고+확정 때만 적용">
    <label>확정가</label><input id="sxFix" class="r" value="${_w0(buy(r))}" placeholder="예: 42,750" inputmode="numeric" title="입고+확정 때만 적용">
   </div>
   ${batchNote(bt, '입고 (수량은 각 발주수량, 단가는 각 발주단가) — 한 건씩 따로 넣으려면 아래 [→ 다음] 버튼')}
   <div class="note">[입고]는 입고 상태까지, [입고+확정]은 네고율·확정가까지 한 번에 처리해 제조원가에 반영합니다.</div>`,
   [{ t: '▣ 입고', cls: 'go', id: 'sxGo', fn: () => doReceive(false) },
    { t: '▣ 입고+확정', cls: 'go', id: 'sxGo2', fn: () => doReceive(true) },
    ...seqBtns(r, [
      { t: '▣ 입고 → 다음', cls: 'go', title: '이 건만 입고 처리하고 아래 체크한 다음 행의 창을 엽니다', fn: () => thenNext(() => doReceive(false)) },
      { t: '▣ 입고+확정 → 다음', cls: 'go', title: '이 건만 입고+확정하고 아래 체크한 다음 행의 창을 엽니다', fn: () => thenNext(() => doReceive(true)) }]),
    { t: '✖ 발주취소', cls: 'warn', title: '발주 라인을 삭제합니다', fn: doOrderCancel },
    { t: '닫기', fn: close }]);
  CTX.batch = bt;
  const f = () => { const a = Math.round(_n($('sxQty').value) * _n($('sxPrice').value)); $('sxAmt').value = _w0(a); $('sxPrice').value = _w0($('sxPrice').value); $('sxFix').value = _w0(Math.round(a * (1 - _n($('sxRate').value) / 100))); };
  $('sxQty').onchange = f; $('sxPrice').onchange = f;
  $('sxRate').onchange = () => { $('sxFix').value = _w0(Math.round(_n($('sxAmt').value) * (1 - _n($('sxRate').value) / 100))); };
  $('sxFix').onchange = () => { const a = _n($('sxAmt').value); $('sxFix').value = _w0($('sxFix').value); const rt = a ? (1 - _n($('sxFix').value) / a) * 100 : 0; $('sxRate').value = rt ? rt.toFixed(1) : ''; };
  return false;
}
async function doReceive(withConfirm) {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 입고 처리를 할 수 없습니다.');
  const q = _n($('sxQty').value); if (!(q > 0)) return say('입고수량을 입력하세요.');
  const ord = Number(r.qty) || 0;
  if (ord && q > ord && !confirm(`발주수량 ${ord} 보다 많습니다. 그래도 입고 처리할까요?`)) return;
  const price = _n($('sxPrice').value), amt = Math.round(q * price), date = $('sxDate').value || T0(), ts = new Date().toISOString();
  const rate = withConfirm ? _n($('sxRate').value) : 0;
  const fix = withConfirm ? (_n($('sxFix').value) || Math.round((amt || _n(r.quote)) * (1 - rate / 100))) : 0;
  const bs = useBatch() ? (CTX.batch || []) : [];
  if (window.MESCHK && !MESCHK.ask([{ name: r.part, o: r.odate, r: date, ...(withConfirm ? { fix } : {}) },
    ...bs.map(x => ({ name: x.part, o: x.odate, r: date, ...(withConfirm ? { fix: Math.round((Math.round((Number(x.qty) || 1) * (Number(x.price) || 0)) || _n(x.quote)) * (1 - rate / 100)) } : {}) }))], withConfirm ? '입고+확정' : '입고')) return say('저장하지 않았습니다. 날짜·금액을 확인하세요.');
  const id = withConfirm ? 'sxGo2' : 'sxGo'; busy(id, true);
  try {
    const row = { line_id: Number(r.no), status: '입고', receipt_qty: q, receipt_date: date, receipt_weight: null,
      unit_price: price || null, receipt_amount: amt || null, updated_at: ts };
    if (withConfirm) { row.status = '입고확정'; row.confirm_date = date; row.confirm_price = fix || null; row.nego_rate = rate; }
    const rows = [row], done = [];
    if (useBatch()) for (const x of (CTX.batch || [])) {
      const eq = Number(x.qty) || 1, ep = Number(x.price) || 0, ea = Math.round(eq * ep) || _n(x.quote) || 0;
      const r2 = { line_id: Number(x.no), status: '입고', receipt_qty: eq, receipt_date: date, receipt_weight: null,
        unit_price: ep || null, receipt_amount: ea || null, updated_at: ts };
      if (withConfirm) { r2.status = '입고확정'; r2.confirm_date = date; r2.confirm_price = Math.round(ea * (1 - rate / 100)) || null; r2.nego_rate = rate; }
      rows.push(r2); done.push(`${x.part || ''} ${eq}개`);
    }
    await MESDB.table('order_lines').upsert(rows, 'line_id');
    for (const x of rows) { try { const c = CHKS(); c && c.delete(Number(x.line_id)); } catch (e) {} }
    const more = done.length ? ` · 함께 ${done.length}건: ${done.join(', ')}` : '';
    await after(withConfirm
      ? `${r.part || ''} ${r.vendor || ''} 입고 ${q}개 + 입고확정 (확정가 ${_won(fix)}원, 네고 ${rate}%)` + more
      : `${r.part || ''} ${r.vendor || ''} 입고 ${q}개 처리 — 입고확정은 다시 우클릭하세요.` + more, withConfirm ? '입고+확정 완료' : '입고 완료');
  } catch (e) { say('입고 실패: ' + String(e.message || e).slice(0, 120)); busy(id, false); }
}
/* 외주가공: 잔량 입고 (fn_osp_receive) — 부분입고면 발주 상태로 남고, 전량이면 입고 상태 */
function formReceiveOsp(ev, r) {
  CTX = { r };
  const bt = batchRows(r);
  const ord = Number(r.ord) || 1, got = Number(r.got) || 0, rem = Math.max(ord - got, 0), quote = Number(r.quote) || 0;
  open(ev, `${r.part || ''} — 외주가공 입고`, 'k-in', headHtml(r) + `
   <div class="g">
    <label>입고일</label><input id="sxDate" type="date" value="${T0()}">
    <label>입고수량</label><input id="sxQty" class="r" value="${rem}" inputmode="numeric" title="미입고 잔량 ${rem}">
    <label>견적가</label><input id="sxAmt" class="r" value="${_won(quote)}" readonly>
    <label></label><label style="text-align:left;font-weight:400"><input type="checkbox" id="sxShort" style="width:auto;height:auto"> 잔량은 입고하지 않음(마감)</label>
    <label>네고율(%)</label><input id="sxRate" class="r" value="${Number(r.rate) || 0}" inputmode="decimal" title="입고+확정 때만 적용">
    <label>확정가</label><input id="sxFix" class="r" value="${_won(Number(r.fix) || quote)}" inputmode="numeric" title="입고+확정 때만 적용">
   </div>
   ${batchNote(bt, '입고 (각 잔량 전부)')}
   <div class="note">[입고]는 입고 상태까지, [입고+확정]은 전량 입고(잔량 0 또는 마감)일 때 네고율·확정가까지 처리해 제조원가(외주가공비)에 반영합니다. 부분입고하면 발주 상태로 남아 다시 우클릭해 계속 입고할 수 있습니다.</div>`,
   [{ t: '▣ 입고', cls: 'go', id: 'sxGo', fn: () => doReceiveOsp(false) },
    { t: '▣ 입고+확정', cls: 'go', id: 'sxGo2', fn: () => doReceiveOsp(true) },
    { t: '✖ 발주취소', cls: 'warn', title: '발주 라인을 삭제합니다', fn: doOrderCancel },
    { t: '닫기', fn: close }]);
  CTX.batch = bt;
  $('sxRate').onchange = () => { $('sxFix').value = _won(Math.round(quote * (1 - _n($('sxRate').value) / 100))); };
  $('sxFix').onchange = () => { $('sxFix').value = _won(_n($('sxFix').value)); $('sxRate').value = quote ? ((1 - _n($('sxFix').value) / quote) * 100).toFixed(1) : '0'; };
  return false;
}
async function doReceiveOsp(withConfirm) {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 입고 처리를 할 수 없습니다.');
  const ord = Number(r.ord) || 1, got = Number(r.got) || 0, rem = Math.max(ord - got, 0), q = _n($('sxQty').value);
  if (!(q > 0)) return say('입고수량을 입력하세요.');
  if (q > rem) return say(`잔량 ${rem}을 초과했습니다.`);
  const rest = Math.max(rem - q, 0), short = ($('sxShort').checked && rest > 0) ? rest : 0;
  const d = $('sxDate').value || T0(), ts = new Date().toISOString(), quote = Number(r.quote) || 0;
  const fixIn = _n($('sxFix').value) || quote, rate = withConfirm ? (quote ? Number(((1 - fixIn / quote) * 100).toFixed(2)) : 0) : 0;
  if (window.MESCHK && !MESCHK.ask([{ name: r.part, o: r.odate, r: d, ...(withConfirm ? { fix: fixIn } : {}) },
    ...(useBatch() ? (CTX.batch || []) : []).map(x => ({ name: x.part, o: x.odate, r: d, ...(withConfirm ? { fix: Math.round((Number(x.quote) || 0) * (1 - rate / 100)) } : {}) }))], withConfirm ? '입고+확정' : '입고')) return say('저장하지 않았습니다. 날짜·금액을 확인하세요.');
  const id = withConfirm ? 'sxGo2' : 'sxGo'; busy(id, true);
  const fixRows = [], done = [], fails = [];
  try {
    const closed = await ospRecv(r, q, d, short);
    if (withConfirm && closed) fixRows.push({ line_id: Number(r.no), status: '입고확정', confirm_date: d, confirm_price: fixIn || null, nego_rate: rate, updated_at: ts });
    if (useBatch()) for (const x of (CTX.batch || [])) {
      const xq = Math.max((Number(x.ord) || 1) - (Number(x.got) || 0), 0); if (!(xq > 0)) continue;
      try { const xc = await ospRecv(x, xq, d, 0);
        const xqt = Number(x.quote) || 0;
        if (withConfirm && xc) fixRows.push({ line_id: Number(x.no), status: '입고확정', confirm_date: d, confirm_price: xqt ? Math.round(xqt * (1 - rate / 100)) : null, nego_rate: rate, updated_at: ts });
        done.push(`${x.part || ''} ${xq}개`); }
      catch (e) { fails.push(`${x.part || ''}: ${String(e.message || e).slice(0, 60)}`); }
    }
    if (fixRows.length) await MESDB.table('order_lines').upsert(fixRows, 'line_id');
    for (const x of [r, ...(useBatch() ? (CTX.batch || []) : [])]) { try { const c = CHKS(); c && c.delete(Number(x.no)); } catch (e) {} }
    const more = (done.length ? ` · 함께 입고 ${done.length}건: ${done.join(', ')}` : '') + (fails.length ? ` · 실패 ${fails.length}건: ${fails.join(' / ')}` : '');
    if (withConfirm && closed) await after(`${r.part || ''} ${r.vendor || ''} 입고 ${q}개 + 입고확정 (확정가 ${_won(fixIn)}원, 네고 ${rate}%) — 제조원가에 반영됩니다.` + more, '입고+확정 완료');
    else await after(`${r.part || ''} ${r.vendor || ''} 입고 ${q}개${rest && !short ? ` (잔량 ${rest} 대기)` : ''}` + more
      + (withConfirm ? ' — 잔량이 남아 입고만 처리했습니다. 잔량을 입고하거나 「잔량은 입고하지 않음」을 체크하면 확정됩니다.' : ' — 입고확정은 다시 우클릭하세요.'), '입고 완료');
  } catch (e) { say('입고 실패: ' + String(e.message || e).slice(0, 120)); busy(id, false); }
}

async function doOrderCancel() {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 발주취소를 할 수 없습니다.');
  const bt = useBatch() ? (CTX.batch || []) : [];
  const all = [r, ...bt];
  if (OSP()) { const pr = all.find(x => (Number(x.got) || 0) > 0); if (pr) return say(`${pr.part || ''} 은(는) 이미 ${Number(pr.got)}개가 부분입고됐습니다. [입고취소]를 먼저 하세요.`); }
  if (!confirm(`${CFG.category} 발주 ${all.length}건을 취소(삭제)합니다.\n\n · ${all.slice(0, 8).map(x => `${x.job} · ${x.vendor || ''} · ${x.part || ''} ${Number(x.qty) || 0}개`).join('\n · ')}${all.length > 8 ? '\n … 외 ' + (all.length - 8) + '건' : ''}\n\n되돌릴 수 없습니다. 계속할까요?`)) return;
  try {
    await MESDB.delLines(all.map(x => Number(x.no)));
    for (const x of all) { try { const c = CHKS(); c && c.delete(Number(x.no)); } catch (e) {} }
    await after(`발주 ${all.length}건을 취소(삭제)했습니다. ${CFG.category} 발주 화면에서 다시 발주할 수 있습니다.`, '발주취소');
  } catch (e) {
    const s = String(e.message || e);
    say('발주취소 실패: ' + (/foreign key|무결성|23503/i.test(s) ? '이 발주를 참조하는 입고 자료가 있습니다.' : s.slice(0, 120)));
  }
}

/* ── ② 입고 → 입고확정 / 입고취소 ─────────────────────────── */
function formConfirm(ev, r) {
  CTX = { r, pos: posOf(ev) };
  const bt = batchRows(r);
  const quote = OSP() ? (Number(r.quote) || 0) : buy(r), fix = _n(r.fix) || quote;
  const mid = OSP() ? `
    <label>입고수량</label><input class="r" value="${Number(r.got) || Number(r.ord) || 1}" readonly>
    <label>견적가</label><input id="sxAmt" class="r" value="${_w0(quote)}" placeholder="견적가 없음" readonly>` : `
    <label>입고수량</label><input id="sxQty" class="r" value="${Number(r.got) || Number(r.qty) || 0}" inputmode="numeric">
    <label>단가</label><input id="sxPrice" class="r" value="${_w0(r.price)}" placeholder="예: 45,000" inputmode="numeric">
    <label>매입가</label><input id="sxAmt" class="r" value="${_w0(quote)}" placeholder="수량 × 단가" readonly title="입고수량 × 단가">
    <label></label><span></span>`;
  open(ev, `${r.part || ''} — 입고확정`, 'k-cfm', headHtml(r) + `
   <div class="g">
    <label>입고일</label><input value="${_esc(_dt(r.idate))}" readonly>
    <label>확정일</label><input id="sxCdate" type="date" value="${T0()}">${mid}
    <label>네고율(%)</label><input id="sxRate" class="r" value="${quote && fix && fix !== quote ? ((1 - fix / quote) * 100).toFixed(1) : ''}" placeholder="예: 5" inputmode="decimal">
    <label>확정가</label><input id="sxFix" class="r" value="${_w0(fix)}" placeholder="예: 42,750" inputmode="numeric">
   </div>
   ${batchNote(bt, '입고확정 (이 창의 확정일·네고율을 각 매입가에 적용) — 확정가를 한 건씩 따로 넣으려면 아래 [→ 다음] 버튼')}
   <div class="note">확정가가 제조원가(${_esc(CFG.category)}비)에 반영됩니다. 네고율을 넣으면 확정가가, 확정가를 고치면 네고율이 맞춰집니다.</div>`,
   [{ t: '▣ 입고확정', cls: 'go', id: 'sxGo', fn: doConfirm },
    ...seqBtns(r, [{ t: '▣ 입고확정 → 다음', cls: 'go', title: '이 건만 확정하고 아래 체크한 다음 행의 창을 엽니다', fn: () => thenNext(doConfirm) }]),
    { t: '✖ 입고취소', cls: 'warn', title: '입고를 취소하고 발주 상태로 되돌립니다', fn: doReceiveCancel },
    { t: '닫기', fn: close }]);
  CTX.batch = bt;
  const f = () => { const a = Math.round(_n($('sxQty').value) * _n($('sxPrice').value)); $('sxAmt').value = _w0(a); $('sxPrice').value = _w0($('sxPrice').value); $('sxFix').value = _w0(Math.round(a * (1 - _n($('sxRate').value) / 100))); };
  if ($('sxQty')) { $('sxQty').onchange = f; $('sxPrice').onchange = f; }
  $('sxRate').onchange = () => { $('sxFix').value = _w0(Math.round(_n($('sxAmt').value) * (1 - _n($('sxRate').value) / 100))); };
  $('sxFix').onchange = () => { const a = _n($('sxAmt').value); $('sxFix').value = _w0($('sxFix').value); const rt = a ? (1 - _n($('sxFix').value) / a) * 100 : 0; $('sxRate').value = rt ? rt.toFixed(1) : ''; };
  return false;
}
async function doConfirm() {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 입고확정을 할 수 없습니다.');
  if (OSP()) return doConfirmOsp(r);
  const q = _n($('sxQty').value), price = _n($('sxPrice').value), quote = Math.round(q * price) || _n($('sxAmt').value), fix = _n($('sxFix').value);
  const rate = quote ? Number(((1 - fix / quote) * 100).toFixed(2)) : 0, cd = $('sxCdate').value || T0(), ts = new Date().toISOString();
  if (window.MESCHK && !MESCHK.ask([{ name: r.part, r: r.idate, c: cd, fix },
    ...(useBatch() ? (CTX.batch || []) : []).map(x => ({ name: x.part, r: x.idate, c: cd, fix: Math.round(buy(x) * (1 - rate / 100)) }))], '입고확정')) return say('확정하지 않았습니다. 날짜·확정가를 확인하세요.');
  busy('sxGo', true);
  try {
    const rows = [{ line_id: Number(r.no), status: '입고확정', confirm_date: cd, receipt_qty: q || null, unit_price: price || null,
      receipt_amount: quote || null, confirm_price: fix || null, nego_rate: quote ? rate : null, updated_at: ts }];
    const done = [];
    if (useBatch()) for (const x of (CTX.batch || [])) {
      const eqt = buy(x), efix = Math.round(eqt * (1 - rate / 100));
      rows.push({ line_id: Number(x.no), status: '입고확정', confirm_date: cd, receipt_qty: Number(x.got) || Number(x.qty) || null, receipt_amount: eqt || null, confirm_price: efix || null, nego_rate: eqt ? rate : null, updated_at: ts });
      done.push(`${x.part || ''} ${_won(efix)}원`);
    }
    await MESDB.table('order_lines').upsert(rows, 'line_id');
    for (const x of rows) { try { const c = CHKS(); c && c.delete(Number(x.line_id)); } catch (e) {} }
    await after(`${r.part || ''} ${r.vendor || ''} 입고확정 (확정가 ${_won(fix)}원, 네고 ${rate}%) — 제조원가에 반영됩니다.`
      + (done.length ? ` · 함께 확정 ${done.length}건: ${done.join(', ')}` : ''), '입고확정 완료');
  } catch (e) { say('입고확정 실패: ' + String(e.message || e).slice(0, 120)); busy('sxGo', false, '▣ 입고확정'); }
}
async function doConfirmOsp(r) {
  const quote = Number(r.quote) || 0, fix = _n($('sxFix').value);
  const rate = quote ? Number(((1 - fix / quote) * 100).toFixed(2)) : null, cd = $('sxCdate').value || T0(), ts = new Date().toISOString();
  if (window.MESCHK && !MESCHK.ask([{ name: r.part, r: r.idate, c: cd, fix },
    ...(useBatch() ? (CTX.batch || []) : []).map(x => ({ name: x.part, r: x.idate, c: cd, fix: Math.round((Number(x.quote) || 0) * (1 - (rate || 0) / 100)) }))], '입고확정')) return say('확정하지 않았습니다. 날짜·확정가를 확인하세요.');
  busy('sxGo', true);
  try {
    const rows = [{ line_id: Number(r.no), status: '입고확정', confirm_date: cd, confirm_price: fix || null, nego_rate: rate, updated_at: ts }], done = [];
    if (useBatch()) for (const x of (CTX.batch || [])) {
      const xq = Number(x.quote) || 0, xf = Math.round(xq * (1 - (rate || 0) / 100));
      rows.push({ line_id: Number(x.no), status: '입고확정', confirm_date: cd, confirm_price: xf || null, nego_rate: xq ? rate : null, updated_at: ts });
      done.push(`${x.part || ''} ${_won(xf)}원`);
    }
    await MESDB.table('order_lines').upsert(rows, 'line_id');
    for (const x of rows) { try { const c = CHKS(); c && c.delete(Number(x.line_id)); } catch (e) {} }
    await after(`${r.part || ''} ${r.vendor || ''} 입고확정 (확정가 ${_won(fix)}원, 네고 ${rate || 0}%) — 제조원가(외주가공비)에 반영됩니다.`
      + (done.length ? ` · 함께 확정 ${done.length}건: ${done.join(', ')}` : ''), '입고확정 완료');
  } catch (e) { say('입고확정 실패: ' + String(e.message || e).slice(0, 120)); busy('sxGo', false, '▣ 입고확정'); }
}
async function doReceiveCancel() {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 입고취소를 할 수 없습니다.');
  const all = [r, ...(useBatch() ? (CTX.batch || []) : [])];
  if (OSP()) {
    const fixed = all.filter(x => stOf(x) === '입고확정').length;
    if (!confirm(`외주가공 입고 ${all.length}건을 취소합니다. (입고 회차 기록도 지워집니다)\n발주(출고) 상태로 돌아가며 입고수량·입고일이 지워집니다.${fixed ? `\n입고확정된 ${fixed}건은 확정일·확정가도 지워집니다.` : ''}\n계속할까요?`)) return;
    let ok = 0; const ng = [];
    for (const x of all) { try { await ospCancelAll(x.no); ok++; try { const c = CHKS(); c && c.delete(Number(x.no)); } catch (e) {} } catch (e) { ng.push(`${x.part || ''}: ${String(e.message || e).slice(0, 60)}`); } }
    await after(`입고 ${ok}건을 취소했습니다. (발주 상태로 복귀 — 다시 입고 처리할 수 있습니다)` + (ng.length ? ` · 실패 ${ng.length}건: ${ng.join(' / ')}` : ''), '입고취소');
    return;
  }
  if (!confirm(`입고 ${all.length}건을 취소합니다.\n발주 상태로 돌아가며 입고수량·입고일이 지워집니다. 계속할까요?`)) return;
  try {
    const ts = new Date().toISOString();
    await MESDB.table('order_lines').upsert(all.map(x => ({ line_id: Number(x.no), status: '발주',
      receipt_qty: 0, receipt_date: null, receipt_amount: null, receipt_weight: null, updated_at: ts })), 'line_id');
    for (const x of all) { try { const c = CHKS(); c && c.delete(Number(x.no)); } catch (e) {} }
    await after(`입고 ${all.length}건을 취소했습니다. (발주 상태로 복귀)`, '입고취소');
  } catch (e) { say('입고취소 실패: ' + String(e.message || e).slice(0, 120)); }
}

/* ── ③ 입고확정 → 내역 / 확정취소 ─────────────────────────── */
function formDone(ev, r) {
  CTX = { r };
  const bt = batchRows(r);
  open(ev, `${r.part || ''} — 입고확정 완료`, 'k-done', headHtml(r) + `
   <div class="info">
    <b>입고일</b><span>${_esc(_dt(r.idate))}</span>
    <b>확정일</b><span>${_esc(_dt(r.cdate))}</span>
    <b>입고수량</b><span>${Number(r.got) || Number(r.qty) || Number(r.ord) || 0}</span>
    <b>${OSP() ? '견적가' : '매입가'}</b><span>${_won(OSP() ? r.quote : buy(r))}원</span>
    <b>네고율</b><span>${Number(r.rate) || 0}%</span>
    <b>확정가</b><span>${_won(r.fix)}원</span></div>
   ${batchNote(bt, '확정취소')}
   <div class="note">확정취소를 하면 「입고」 상태로 돌아가 확정가를 다시 잡을 수 있습니다.</div>`,
   [{ t: '✖ 확정취소', cls: 'warn', fn: doConfirmCancel },
    ...(OSP() ? [{ t: '✖ 입고취소', cls: 'warn', title: '입고(확정 포함)를 취소하고 발주 상태로 되돌립니다', fn: doReceiveCancel }] : []),
    { t: '닫기', fn: close }]);
  CTX.batch = bt;
  return false;
}
async function doConfirmCancel() {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 확정취소를 할 수 없습니다.');
  const all = [r, ...(useBatch() ? (CTX.batch || []) : [])];
  if (!confirm(`입고확정 ${all.length}건을 취소합니다.\n확정일·확정가가 지워지고 「입고」 상태로 돌아갑니다. 계속할까요?`)) return;
  try {
    const ts = new Date().toISOString();
    await MESDB.table('order_lines').upsert(all.map(x => ({ line_id: Number(x.no), status: '입고',
      confirm_date: null, confirm_price: null, nego_rate: null, updated_at: ts })), 'line_id');
    for (const x of all) { try { const c = CHKS(); c && c.delete(Number(x.no)); } catch (e) {} }
    await after(`입고확정 ${all.length}건을 취소했습니다. (입고 상태로 복귀)`, '확정취소');
  } catch (e) { say('확정취소 실패: ' + String(e.message || e).slice(0, 120)); }
}

/* ── ④ v327: [✎ 수정] — 발주 내용 고치기 (원재료·구매품) ─────────────────
 * 업체·재질·치수·수량·단가·일자·매입가·확정가·네고율을 한 창에서 고친다.
 *  · 매입가 = 수량 × 단가. 매입가를 직접 고치면 단가가 맞춰진다 (현황 표의 매입가 계산과 같게)
 *  · 네고율·확정가는 입고확정된 건만 고칠 수 있다 (제조원가 반영값)
 *  · 발주 전(입고 안 됨)이면 [✖ 발주취소] 버튼이 함께 나온다 */
const VKIND = () => CFG.vendorKind || (CFG.category === '원재료' ? 'vendor_material' : 'vendor_purchase');
async function fillVendorDL() {
  const dl = $('sxVendDL'); if (!dl) return;
  let names = [];
  try { if (window.MESLOOK) names = (await MESLOOK.rows(VKIND())).map(v => v.vendor_name).filter(Boolean); } catch (e) {}
  if (!names.length) names = [...new Set(VIEW().map(x => x.vendor).filter(Boolean))];
  dl.innerHTML = names.sort((a, b) => String(a).localeCompare(b, 'ko')).map(n => `<option value="${_esc(n)}"></option>`).join('');
}
function formEdit(ev, r) {
  if (OSP()) return say('외주가공은 발주 화면에서 고치세요.');
  if (!r) return false;
  if (ev && ev.preventDefault) { ev.preventDefault(); ev.stopPropagation(); }
  CTX = { r, pos: posOf(ev), batch: [] };
  const st = stOf(r), fixed = st === '입고확정' || !!r.cdate, recv = fixed || st === '입고' || !!r.idate;
  const dim = CFG.category === '원재료' ? '발주치수' : '스펙';
  const amt = buy(r), fix = _n(r.fix);
  const rate = r.rate != null && r.rate !== '' ? Number(r.rate) : (amt && fix ? (1 - fix / amt) * 100 : 0);
  open(ev, `${r.part || ''} — 발주 내용 수정`, 'k-cfm', headHtml(r) + `
   <div class="g">
    <label>협력업체</label><input id="sxVend" list="sxVendDL" value="${_esc(r.vendor || '')}" placeholder="업체명" autocomplete="off"><datalist id="sxVendDL"></datalist>
    <label>재질</label><input id="sxMat" value="${_esc(r.mat || '')}" placeholder="예: STD11">
    <label>${dim}</label><input id="sxSpec" value="${_esc(r.spec || '')}" placeholder="${CFG.category === '원재료' ? '예: 10*120*250' : '예: SGPH 25-120'}">
    <label>수량</label><input id="sxQty" class="r" value="${Number(r.qty) || ''}" inputmode="numeric">
    <label>단가</label><input id="sxPrice" class="r" value="${_w0(r.price)}" placeholder="예: 45,000" inputmode="numeric">
    <label>매입가</label><input id="sxAmt" class="r" value="${_w0(amt)}" placeholder="수량 × 단가" inputmode="numeric" title="직접 고치면 단가가 맞춰집니다">
    <label>발주일</label><input id="sxOdate" type="date" value="${_esc(_dt(r.odate))}">
    <label>입고요구일</label><input id="sxRdate" type="date" value="${_esc(_dt(r.rdate))}">
    ${recv ? `<label>입고일</label><input id="sxIdate" type="date" value="${_esc(_dt(r.idate))}">` : ''}
    ${fixed ? `<label>확정일</label><input id="sxCdate" type="date" value="${_esc(_dt(r.cdate))}">` : (recv ? '<label></label><span></span>' : '')}
    <label>네고율(%)</label><input id="sxRate" class="r" value="${fixed && rate ? Number(rate).toFixed(1) : ''}" placeholder="${fixed ? '예: 5' : '입고확정 후'}" inputmode="decimal" ${fixed ? '' : 'readonly'}>
    <label>확정가</label><input id="sxFix" class="r" value="${fixed ? _w0(fix) : ''}" placeholder="${fixed ? '예: 42,750' : '입고확정 후'}" inputmode="numeric" ${fixed ? '' : 'readonly'}>
   </div>
   <div class="note">상태(${_esc(st)})는 바뀌지 않습니다. 매입가는 수량 × 단가이며, 매입가를 직접 고치면 단가가 맞춰집니다.${fixed ? ' 네고율을 넣으면 확정가가, 확정가를 고치면 네고율이 맞춰집니다 (제조원가 반영).' : ' 네고율·확정가는 입고확정한 뒤 고칠 수 있습니다.'}</div>`,
   [{ t: '▣ 저장', cls: 'go', id: 'sxGo', fn: doEdit },
    ...(!recv ? [{ t: '✖ 발주취소', cls: 'warn', title: '발주 라인을 삭제합니다 (입고 전만 가능)', fn: doOrderCancel }] : []),
    { t: '닫기', fn: close }]);
  fillVendorDL();
  const calcFix = () => { if (!fixed) return; $('sxFix').value = _w0(Math.round(_n($('sxAmt').value) * (1 - _n($('sxRate').value) / 100))); };
  const f = () => { const a = Math.round(_n($('sxQty').value) * _n($('sxPrice').value)); $('sxPrice').value = _w0($('sxPrice').value); $('sxAmt').value = _w0(a); calcFix(); };
  $('sxQty').onchange = f; $('sxPrice').onchange = f;
  $('sxAmt').onchange = () => { const a = _n($('sxAmt').value), q = _n($('sxQty').value); $('sxAmt').value = _w0(a); if (q > 0 && a > 0) $('sxPrice').value = _w0(Math.round(a / q)); calcFix(); };
  if (fixed) {
    $('sxRate').onchange = calcFix;
    $('sxFix').onchange = () => { const a = _n($('sxAmt').value); $('sxFix').value = _w0($('sxFix').value); const rt = a ? (1 - _n($('sxFix').value) / a) * 100 : 0; $('sxRate').value = rt ? rt.toFixed(1) : ''; };
  }
  return false;
}
async function doEdit() {
  const r = CTX && CTX.r; if (!r) return;
  if (!_online()) return say('DB 미연결 - 수정할 수 없습니다.');
  const st = stOf(r), fixed = st === '입고확정' || !!r.cdate, recv = fixed || st === '입고' || !!r.idate;
  const vend = $('sxVend').value.trim(), q = _n($('sxQty').value), price = _n($('sxPrice').value), amt = _n($('sxAmt').value);
  if (!vend) return say('협력업체를 입력하세요.');
  if (!(q > 0)) return say('수량을 입력하세요.');
  const row = { line_id: Number(r.no), vendor_name: vend, material: $('sxMat').value.trim() || null, spec: $('sxSpec').value.trim() || null,
    order_qty: q, unit_price: price || null, quote_price: amt || null,
    order_date: $('sxOdate').value || null, required_date: $('sxRdate').value || null, updated_at: new Date().toISOString() };
  if (recv) { row.receipt_date = ($('sxIdate') && $('sxIdate').value) || null; row.receipt_qty = Number(r.got) || q; row.receipt_amount = amt || null; }
  if (fixed) {
    const fix = _n($('sxFix').value), rate = amt ? Number(((1 - fix / amt) * 100).toFixed(2)) : _n($('sxRate').value);
    row.confirm_date = ($('sxCdate') && $('sxCdate').value) || null; row.confirm_price = fix || null; row.nego_rate = amt ? rate : null;
  }
  if (window.MESCHK && !MESCHK.ask([{ name: r.part, o: row.order_date, r: row.receipt_date, c: row.confirm_date, ...(fixed ? { fix: row.confirm_price } : {}) }], '수정')) return say('저장하지 않았습니다. 날짜·금액을 확인하세요.');
  busy('sxGo', true);
  try {
    await MESDB.table('order_lines').upsert([row], 'line_id');
    await after(`${r.part || ''} ${vend} 발주 내용을 수정했습니다. (${q}개 · 단가 ${_won(price)}원 · 매입가 ${_won(amt)}원${fixed ? ' · 확정가 ' + _won(row.confirm_price) + '원' : ''})`, '수정 완료');
  } catch (e) { say('수정 실패: ' + String(e.message || e).slice(0, 120)); busy('sxGo', false, '▣ 저장'); }
}

/* ── 진입점: 행 우클릭 / 길게 누르기 ───────────────────────── */
function openRow(ev, r) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  if (!r) return false;
  const st = stOf(r);
  if (st === '입고확정' || r.cdate) return formDone(ev, r);
  if (st === '입고' || r.idate) return formConfirm(ev, r);
  return formReceive(ev, r);
}
function rowOf(el) {
  const tr = el && el.closest ? el.closest('#body tr') : null; if (!tr) return null;
  const i = Array.prototype.indexOf.call(tr.parentNode.children, tr);
  return { tr, r: VIEW()[i] };
}
function init(opt) {
  CFG = Object.assign({ category: '' }, opt || {});
  const body = $('body'); if (!body) return;
  body.addEventListener('contextmenu', ev => { const o = rowOf(ev.target); if (!o || !o.r) return; try { window.sel && window.sel(o.tr, Array.prototype.indexOf.call(o.tr.parentNode.children, o.tr)); } catch (e) {} openRow(ev, o.r); });
  /* 모바일: 길게 누르기 */
  let tm = null;
  body.addEventListener('touchstart', ev => { const o = rowOf(ev.target); if (!o || !o.r) return; const t = ev.touches[0];
    tm = setTimeout(() => { tm = null; openRow({ clientX: t.clientX, clientY: t.clientY, preventDefault() {}, stopPropagation() {} }, o.r); }, 600); }, { passive: true });
  ['touchend', 'touchmove', 'touchcancel'].forEach(k => body.addEventListener(k, () => { if (tm) { clearTimeout(tm); tm = null; } }, { passive: true }));
  /* 안내 문구 */
  const bar = document.querySelector('.filters .frow:last-child');
  if (bar && !bar.querySelector('.sxhint')) {
    const s = document.createElement('span'); s.className = 'sxhint';
    s.innerHTML = '행 <b>우클릭</b> → 입고 · 입고확정 · 취소 (체크한 행은 함께 처리)' + (OSP() ? '' : ' · 맨 오른쪽 <b>[✎ 수정]</b> → 발주 내용 고치기');
    bar.appendChild(s);
  }
}
window.MESSTCTX = { init, open: openRow, edit: formEdit, close };
})();
