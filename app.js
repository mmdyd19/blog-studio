'use strict';
// 리뷰 글공방 — 외부 라이브러리 없음.
// 메모 + 사진 → 서버 함수(blog-write, Gemini) → 네이버 블로그 초안. 로그인 없음.
// 링크의 #k=비밀코드 를 이 기기에 기억해 두고 서버 함수에 보낸다. 보관함은 이 기기(localStorage)에만 저장.
// 보안 원칙: 입력한 내용과 AI 결과는 절대 HTML 로 해석하지 않는다 (textContent 만 사용). 사진은 저장하지 않는다.

(function () {
  const CFG = window.BLOG_CONFIG || {};
  const API = (CFG.SUPABASE_URL || '').replace(/\/+$/, '');
  const KEY = CFG.SUPABASE_KEY || '';
  const PASS_KEY = 'blog-studio-pass';
  const POSTS_KEY = 'blog-studio-posts';
  const MAX_POSTS = 60;
  const MEMO_KEY = 'blog-studio-memo';
  const CAT_KEY = 'blog-studio-cat';
  const MAX_PHOTOS = 10;
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

  const CATS = {
    food: { name: '음식점', sub: '맛집·카페', color: 'var(--food)', hint: '먹은 메뉴와 느낀 점만 적어도 충분해요. 가격은 꼭!',
      fields: [
        ['가게 이름', '', '예) 대아호프'], ['위치 / 가까운 역', '', '예) 삼동역'],
        ['방문 시기 · 인원', '', '예) 평일 저녁, 둘이'], ['주문한 메뉴 · 가격', 'area', '예) 후라이드 2만원, 골뱅이 2만5천원, 둘이서 총 4만5천원'],
        ['맛 · 좋았던 점', 'area', '예) 옛날치킨 바삭함, 간장청양소스 계속 리필'], ['아쉬운 점', 'area', '예) 주차 자리 별로 없음'],
        ['꿀팁 (웨이팅·주차·예약)', '', '예) 맞은편 식자재마트 주차'], ['별점 · 재방문', '', '예) 4.5 / 재방문 O'],
      ] },
    cos: { name: '화장품', sub: '스킨케어·메이크업', color: 'var(--cos)', hint: '내 피부 타입을 적으면 추천 대상이 정확해져요.',
      fields: [
        ['제품명 · 브랜드', '', '예) OO 수분크림'], ['용량 · 가격 · 구매처', '', '예) 50ml 28,000원, 올리브영'],
        ['내 피부 타입', '', '예) 수부지'], ['사용 기간', '', '예) 3주'],
        ['제형 · 향 · 사용감', 'area', '예) 젤 크림, 무향, 흡수 빠름'], ['효과 · 좋았던 점', 'area', '예) 아침까지 속당김 없음'],
        ['아쉬운 점', 'area', '예) 겨울엔 보습이 조금 부족'], ['별점 · 재구매', '', '예) 4 / 재구매 O'],
      ] },
    tech: { name: '전자기기', sub: '키보드·데스크템', color: 'var(--tech)', hint: '장점과 단점을 같이 적으면 믿을 만한 리뷰가 돼요.',
      fields: [
        ['제품명 · 모델', '', '예) Soulcat 고양이 키캡 169키'], ['가격 · 구매처', '', '예) 47,900원, 스마트스토어'],
        ['사용 기간 · 용도', '', '예) 한 달, 회사 책상'], ['주요 스펙 (아는 만큼)', 'area', '예) PBT, 염료승화'],
        ['장점', 'area', '예) 타건감이 좋아짐'], ['단점', 'area', '예) 꽉 맞아서 빼기 힘듦'],
        ['비교한 제품 (선택)', '', '예) 기존 키캡'], ['별점 · 추천 여부', '', '예) 5 / 추천'],
      ] },
    beauty: { name: '뷰티(미용)', sub: '시술·헤어·네일', color: 'var(--beauty)', hint: '시술 전 고민과 결과를 같이 적으면 공감되는 글이 돼요.',
      fields: [
        ['샵 이름 · 위치', '', '예) 한미인의원 강남본점'], ['시술 종류', '', '예) 브라질리언 레이저 4회차'],
        ['담당 (선택)', '', '예) 여원장님'], ['가격 · 소요 시간', '', '예) 10만원, 30분'],
        ['시술 전 고민', 'area', '예) 왁싱이 너무 아팠음'], ['결과 · 만족한 점', 'area', '예) 당일 예약 변경 가능'],
        ['아쉬운 점', 'area', '예) 공장형 느낌'], ['별점 · 재방문', '', '예) 4 / 재방문 O'],
      ] },
  };
  for (const c of Object.values(CATS)) c.fields.push(['기억에 남는 순간 · 내 말투 그대로', 'area full', '예) 아부지가 사다주던 그 치킨맛임ㅋㅋ']);

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const readJSON = (k, f) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : f; } catch (e) { return f; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };

  // 링크로 처음 열 때 #k=코드 를 기억하고, 주소창에서는 지운다 (화면 공유·기록에 남지 않게)
  let pass = readJSON(PASS_KEY, '') || '';
  (function takePass() {
    const m = location.hash.match(/^#k=([A-Za-z0-9_-]{12,128})$/);
    if (!m) return;
    pass = m[1]; writeJSON(PASS_KEY, pass);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
  })();
  let cat = CATS[readJSON(CAT_KEY, 'food')] ? readJSON(CAT_KEY, 'food') : 'food';
  let memos = readJSON(MEMO_KEY, {}) || {};
  const opts = { len: 'normal', info: 'mix', tone: 'ppo' };
  let photos = []; // { url, b64, file }
  let post = null; // { id, category, memo, options, draft, status, photoCount }
  let busy = false;

  // ---------- 알림 ----------
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  function setStatus(msg, err) { const s = $('status'); s.textContent = msg || ''; s.classList.toggle('err', !!err); }

  // ---------- 보관함 (이 기기 안) ----------
  const readPosts = () => { const p = readJSON(POSTS_KEY, []); return Array.isArray(p) ? p : []; };
  function writePosts(list) {
    let l = list.slice(0, MAX_POSTS);
    // 저장 공간이 부족하면 오래된 글부터 줄인다
    while (l.length) { try { localStorage.setItem(POSTS_KEY, JSON.stringify(l)); return true; } catch (e) { l = l.slice(0, -1); } }
    return false;
  }

  // ---------- 화면 전환 ----------
  function show(v) {
    $('noPass').hidden = Boolean(pass);
    $('writeView').hidden = v !== 'write';
    $('boxView').hidden = v !== 'box';
    $('vWrite').setAttribute('aria-pressed', String(v === 'write'));
    $('vBox').setAttribute('aria-pressed', String(v === 'box'));
    if (v === 'box') loadBox();
  }
  $('vWrite').addEventListener('click', () => show('write'));
  $('vBox').addEventListener('click', () => show('box'));

  // ---------- 카테고리 · 메모 ----------
  function renderTabs() {
    const nav = $('tabs'); nav.textContent = '';
    for (const [k, c] of Object.entries(CATS)) {
      const b = el('button', 'tab'); b.type = 'button'; b.setAttribute('role', 'tab');
      b.style.setProperty('--c', c.color); b.setAttribute('aria-selected', String(k === cat));
      b.append(el('span', 'dot'), el('span', null, c.name), el('small', null, c.sub));
      b.addEventListener('click', () => { if (k === cat) return; saveMemo(); cat = k; writeJSON(CAT_KEY, k); renderTabs(); renderForm(); });
      nav.append(b);
    }
  }
  function renderForm() {
    const c = CATS[cat], box = $('fields'); box.textContent = '';
    $('formHint').textContent = c.hint;
    $('outPanel').style.setProperty('--c', c.color);
    const m = memos[cat] || {};
    c.fields.forEach(([label, type, ph], i) => {
      const w = el('div', 'f' + (type.includes('area') ? ' full' : ''));
      const id = `f-${cat}-${i}`;
      const l = el('label', null, label); l.htmlFor = id;
      const inp = document.createElement(type.includes('area') ? 'textarea' : 'input');
      if (inp.tagName === 'INPUT') inp.type = 'text';
      inp.id = id; inp.dataset.label = label; inp.placeholder = ph; inp.maxLength = 2000; inp.value = m[label] || '';
      inp.addEventListener('input', saveMemo);
      w.append(l, inp); box.append(w);
    });
  }
  function memoValues() {
    const o = {};
    for (const inp of $('fields').querySelectorAll('input,textarea')) { const v = inp.value.trim(); if (v) o[inp.dataset.label] = v; }
    return o;
  }
  function saveMemo() { if (!$('fields').children.length) return; memos[cat] = memoValues(); writeJSON(MEMO_KEY, memos); }

  for (const id of ['len', 'info', 'tone', 'thumbStyle']) {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      for (const x of $(id).children) x.setAttribute('aria-pressed', String(x === b));
      if (id === 'thumbStyle') drawThumb(); else opts[id] = b.dataset.v;
    });
  }
  function setSeg(id, v) { for (const x of $(id).children) x.setAttribute('aria-pressed', String(x.dataset.v === v)); }

  // ---------- 사진 (고른 것만, 서버에 저장하지 않음) ----------
  async function shrink(file) {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
    cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close && bmp.close();
    let q = 0.75, data = cv.toDataURL('image/jpeg', q);
    while (data.length > 390000 && q > 0.35) { q -= 0.1; data = cv.toDataURL('image/jpeg', q); }
    return data.split(',')[1];
  }
  $('photoInput').addEventListener('change', async (e) => {
    const files = [...e.target.files].filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) toast(`사진은 ${MAX_PHOTOS}장까지예요. 앞의 ${room}장만 넣었어요.`);
    for (const f of files.slice(0, room)) {
      try { photos.push({ file: f, url: URL.createObjectURL(f), b64: await shrink(f) }); }
      catch (err) { toast('읽을 수 없는 사진이 있어서 건너뛰었어요.'); }
      renderPhotos();
    }
  });
  function renderPhotos() {
    const ol = $('thumbs'); ol.textContent = '';
    photos.forEach((p, i) => {
      const li = el('li'); const img = el('img'); img.src = p.url; img.alt = `사진${i + 1}`;
      const x = el('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', `사진${i + 1} 빼기`);
      x.addEventListener('click', () => { URL.revokeObjectURL(p.url); photos.splice(i, 1); renderPhotos(); });
      li.append(img, el('span', 'num', String(i + 1)), x); ol.append(li);
    });
    $('photoCount').textContent = `${photos.length} / ${MAX_PHOTOS}`;
    fillThumbPhotos();
  }

  // ---------- 초안 쓰기 ----------
  const ERR = {
    pass: '글쓰기 코드가 없거나 맞지 않아요. 처음 받은 #k= 링크로 다시 열어 주세요.', limit: '오늘 쓸 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요.',
    quota: 'Gemini 무료 한도가 잠깐 찼어요. 1분 뒤에 다시 눌러 주세요.', ai: 'AI가 답을 못 했어요. 다시 눌러 주세요.',
    not_configured: '서버에 Gemini 키가 아직 없어요.', empty: '메모를 하나 이상 적어 주세요.', server: '서버에 문제가 생겼어요. 다시 눌러 주세요.',
  };
  async function callWrite(payload) {
    if (!pass) throw new Error('pass');
    const res = await fetch(`${API}/functions/v1/blog-write`, { method: 'POST', headers: { apikey: KEY, 'x-blog-pass': pass, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || 'server');
    return data;
  }
  function setBusy(on, msg) {
    busy = on;
    for (const id of ['go', 'reviseGo', 'finalize']) $(id).disabled = on;
    for (const b of $('chips').children) b.disabled = on;
    if (msg != null) setStatus(msg);
  }
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy) return; saveMemo();
    const memo = memoValues();
    if (!Object.keys(memo).length) return setStatus(ERR.empty, true);
    setBusy(true, `초안 쓰는 중이에요… 사진 ${photos.length}장 (보통 20~40초)`);
    try {
      const r = await callWrite({ category: cat, memo, options: opts, photos: photos.map((p) => p.b64) });
      post = { id: post && post.status === 'draft' && post.category === cat ? post.id : crypto.randomUUID(), category: cat, memo, options: { ...opts, sponsored: $('sponsored').checked, photoCount: photos.length }, draft: r.draft, status: 'draft' };
      renderResult(); await savePost();
      setStatus(`완료! 오늘 ${r.used}/${r.limit}번 썼어요. 거슬리는 곳은 아래에서 고쳐 달라고 해요.`);
    } catch (err) { setStatus(ERR[err.message] || ERR.server, true); }
    finally { setBusy(false); }
  });
  async function revise(text) {
    if (busy || !post || !post.draft) return;
    text = (text || '').trim(); if (!text) return;
    setBusy(true, '고치는 중이에요…');
    try {
      const r = await callWrite({ category: post.category, memo: post.memo, options: post.options, photos: [], photoCount: post.options.photoCount || 0, revise: text, previous: post.draft });
      post.draft = r.draft; post.status = 'draft';
      renderResult(); await savePost(); $('reviseInput').value = '';
      setStatus(`고쳤어요. (오늘 ${r.used}/${r.limit}번)`);
    } catch (err) { setStatus(ERR[err.message] || ERR.server, true); }
    finally { setBusy(false); }
  }
  $('chips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) revise(b.textContent); });
  $('reviseGo').addEventListener('click', () => revise($('reviseInput').value));
  $('reviseInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); revise($('reviseInput').value); } });
  $('finalize').addEventListener('click', async () => {
    if (!post) return;
    post.status = 'final'; renderResult();
    try { await savePost(); toast('확정했어요. 복사 버튼으로 네이버에 붙여넣어요.'); } catch (e) { toast('저장하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    $('thumbPanel').hidden = false; $('thumbPanel').scrollIntoView({ behavior: 'smooth' });
  });
  $('newPost').addEventListener('click', () => {
    if (post && post.status === 'draft' && !confirm('지금 초안은 보관함에 남아 있어요. 새 글을 시작할까요?')) return;
    post = null; memos[cat] = {}; writeJSON(MEMO_KEY, memos);
    for (const p of photos) URL.revokeObjectURL(p.url);
    photos = []; $('sponsored').checked = false;
    renderForm(); renderPhotos(); renderResult(); setStatus('');
  });
  async function savePost() {
    if (!post) return;
    const row = { id: post.id, category: post.category, memo: post.memo, options: post.options, draft: post.draft, status: post.status, updated_at: new Date().toISOString() };
    if (!writePosts([row, ...readPosts().filter((p) => p && p.id !== post.id)])) throw new Error('storage');
  }

  // ---------- 결과 ----------
  const NOTICE = '업체로부터 제공받아 작성한 후기입니다.';
  function bodyText(d, sponsored) {
    const parts = [];
    if (sponsored) parts.push(NOTICE);
    if (d.intro) parts.push(d.intro);
    if (d.info.length) parts.push('📌 한눈에 보는 정보\n' + d.info.join('\n'));
    for (const s of d.sections) parts.push(`${s.heading}\n${s.text}`.trim());
    if (sponsored) parts.push(NOTICE);
    return parts.join('\n\n');
  }
  async function copyText(txt, btn) {
    const done = (m) => { const o = btn.textContent; btn.textContent = m; setTimeout(() => { btn.textContent = o; }, 1400); };
    try { await navigator.clipboard.writeText(txt); done('복사됨'); }
    catch (e) {
      const ta = el('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.append(ta); ta.select();
      try { document.execCommand('copy'); done('복사됨'); } catch (e2) { done('복사 실패'); }
      ta.remove();
    }
  }
  function block(title, copyTxt) {
    const b = el('div', 'block'), h = el('div', 'block-h');
    h.append(el('h3', null, title));
    if (copyTxt != null) { const c = el('button', 'copy', '복사'); c.type = 'button'; c.addEventListener('click', () => copyText(copyTxt, c)); h.append(c); }
    b.append(h); return b;
  }
  function renderResult() {
    const out = $('out'); out.textContent = '';
    const has = Boolean(post && post.draft);
    $('revise').hidden = !has;
    $('outState').textContent = !post ? '' : post.status === 'final' ? '확정' : post.status === 'posted' ? '올림' : '초안';
    if (!has) {
      const e = el('div', 'empty'); e.append('왼쪽 메모를 채우고 ', el('b', null, '초안 쓰기'), '를 누르면 여기에 나와요.');
      const ol = el('ol'); for (const t of ['제목 후보 3개', '본문 (📌 정보 박스 + 소제목 + [사진] 자리)', '해시태그 · 썸네일']) ol.append(el('li', null, t));
      e.append(ol); out.append(e); $('thumbPanel').hidden = true; return;
    }
    const d = post.draft, sp = Boolean(post.options && post.options.sponsored);
    if (d.titles.length) {
      const b = block('제목 후보', null); const ul = el('ul', 'titles');
      for (const t of d.titles) { const li = el('li'); const c = el('button', 'copy', '복사'); c.type = 'button'; c.addEventListener('click', () => copyText(t, c)); li.append(el('span', null, t), c); ul.append(li); }
      b.append(ul); out.append(b);
    }
    const b2 = block('본문', bodyText(d, sp)); const pst = el('div', 'post');
    if (sp) pst.append(el('span', 'notice', NOTICE));
    if (d.intro) pst.append(document.createTextNode(d.intro + '\n'));
    if (d.info.length) { const ib = el('div', 'infobox'); ib.append(el('b', null, '📌 한눈에 보는 정보')); for (const x of d.info) ib.append(el('div', null, x)); pst.append(ib); }
    for (const s of d.sections) {
      pst.append(el('h4', null, s.heading));
      for (const line of s.text.split('\n')) {
        const m = line.match(/^\s*\[사진\s*(\d*)\s*[:：]?\s*(.*?)\]\s*$/);
        if (m) {
          const n = Number(m[1]); const info = d.photos.find((p) => p.n === n);
          pst.append(el('span', 'ph', `📷 [사진${m[1]}]${info && info.what ? ' · ' + info.what : m[2] ? ' · ' + m[2] : ''}`));
        } else pst.append(document.createTextNode(line + '\n'));
      }
    }
    if (sp) pst.append(el('span', 'notice', NOTICE));
    b2.append(pst); out.append(b2);
    if (d.hashtags.length) {
      const tags = d.hashtags.map((t) => '#' + t);
      const b = block('해시태그', tags.join(' ')); const w = el('div', 'tags'); for (const t of tags) w.append(el('span', null, t)); b.append(w); out.append(b);
    }
    if (d.summary) { const b = block('한 줄 요약', d.summary); b.append(el('p', null, d.summary)); out.append(b); }
    $('thumbMain').value = d.thumb.main || ''; $('thumbSub').value = d.thumb.sub || '';
    $('thumbPanel').hidden = false; drawThumb();
  }

  // ---------- 썸네일 ----------
  function fillThumbPhotos() {
    const s = $('thumbPhoto'); const keep = s.value; s.textContent = '';
    if (!photos.length) { const o = el('option', null, '사진을 고르면 만들 수 있어요'); o.value = ''; s.append(o); }
    photos.forEach((p, i) => { const o = el('option', null, `사진${i + 1}`); o.value = String(i); s.append(o); });
    if (keep && Number(keep) < photos.length) s.value = keep;
    drawThumb();
  }
  let thumbBmp = null, thumbIdx = -1;
  async function drawThumb() {
    const cv = $('thumbCanvas'), g = cv.getContext('2d'), W = cv.width;
    const idx = $('thumbPhoto').value === '' ? -1 : Number($('thumbPhoto').value);
    if (idx !== thumbIdx) { thumbIdx = idx; thumbBmp = idx >= 0 && photos[idx] ? await createImageBitmap(photos[idx].file).catch(() => null) : null; }
    try { await document.fonts.load('80px Jua'); } catch (e) { /* 기본 글꼴로 */ }
    g.clearRect(0, 0, W, W);
    if (thumbBmp) {
      const s = Math.max(W / thumbBmp.width, W / thumbBmp.height);
      const w = thumbBmp.width * s, h = thumbBmp.height * s;
      g.drawImage(thumbBmp, (W - w) / 2, (W - h) / 2, w, h);
    } else { g.fillStyle = '#fde8ee'; g.fillRect(0, 0, W, W); }
    const main = $('thumbMain').value.trim(), sub = $('thumbSub').value.trim();
    if (!main && !sub) return;
    const style = [...$('thumbStyle').children].find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.v || 'pill';
    const font = '"Jua","Noto Sans KR",sans-serif';
    let mSize = 104; g.font = `${mSize}px ${font}`;
    while (g.measureText(main).width > W * 0.72 && mSize > 48) { mSize -= 4; g.font = `${mSize}px ${font}`; }
    const mW = g.measureText(main).width; g.font = `46px ${font}`; const sW = sub ? g.measureText(sub).width : 0;
    const boxW = Math.max(mW, sW) + 120, boxH = mSize + (sub ? 70 : 0) + 90;
    const x = (W - boxW) / 2, y = (W - boxH) / 2, r = style === 'pill' ? boxH / 2.6 : 28;
    g.save(); g.beginPath(); g.roundRect(x, y, boxW, boxH, r);
    if (style === 'pill') { g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill(); }
    else if (style === 'dark') { g.fillStyle = 'rgba(30,20,25,0.62)'; g.fill(); }
    else { g.lineWidth = 8; g.strokeStyle = '#ffffff'; g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.stroke(); }
    g.restore();
    const ink = style === 'pill' ? '#d95f83' : '#ffffff', subInk = style === 'pill' ? '#8c7a81' : 'rgba(255,255,255,.9)';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (style === 'line') { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 14; }
    g.fillStyle = ink; g.font = `${mSize}px ${font}`; g.fillText(main, W / 2, y + 45 + mSize / 2);
    if (sub) { g.fillStyle = subInk; g.font = `46px ${font}`; g.fillText(sub, W / 2, y + 45 + mSize + 40); }
    g.shadowBlur = 0;
  }
  for (const id of ['thumbMain', 'thumbSub']) $(id).addEventListener('input', drawThumb);
  $('thumbPhoto').addEventListener('change', drawThumb);
  $('thumbSave').addEventListener('click', () => {
    if (thumbIdx < 0) return toast('먼저 사진을 골라 주세요.');
    $('thumbCanvas').toBlob(async (blob) => {
      if (!blob) return toast('이미지를 만들지 못했어요.');
      const name = `thumb-${($('thumbMain').value.trim() || 'blog').replace(/[\\/:*?"<>|\s]+/g, '_')}.jpg`;
      const file = new File([blob], name, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }, 'image/jpeg', 0.92);
  });

  // ---------- 보관함 ----------
  const ST = { draft: '초안', final: '확정', posted: '올림' };
  function setPostStatus(id, status) {
    writePosts(readPosts().map((p) => (p && p.id === id ? { ...p, status, updated_at: new Date().toISOString() } : p)));
  }
  function loadBox() {
    const ul = $('boxList'); ul.textContent = '';
    const rows = readPosts();
    if (!rows.length) { ul.append(el('li', null, '아직 쓴 글이 없어요.')); return; }
    for (const r of rows) {
      if (!r || !UUID_RE.test(r.id) || !CATS[r.category]) continue;
      const li = el('li'), meta = el('div', 'meta');
      const title = (r.draft && Array.isArray(r.draft.titles) && r.draft.titles[0]) || Object.values(r.memo || {})[0] || '(제목 없음)';
      meta.append(el('b', null, String(title)), el('small', null, `${CATS[r.category].name} · ${new Date(r.updated_at).toLocaleDateString('ko-KR')}`));
      meta.addEventListener('click', () => openPost(r));
      const st = el('button', `st ${r.status}`, ST[r.status] || r.status); st.type = 'button';
      st.title = r.status === 'final' ? '눌러서 "올림"으로 표시' : r.status === 'posted' ? '눌러서 "확정"으로 되돌리기' : '';
      st.addEventListener('click', async () => {
        if (r.status === 'draft') return;
        const next = r.status === 'final' ? 'posted' : 'final';
        setPostStatus(r.id, next); r.status = next; st.className = `st ${next}`; st.textContent = ST[next];
        if (post && post.id === r.id) post.status = next;
      });
      const del = el('button', 'del', '삭제'); del.type = 'button';
      del.addEventListener('click', () => {
        if (!confirm('이 글을 보관함에서 지울까요?')) return;
        writePosts(readPosts().filter((p) => p && p.id !== r.id)); li.remove();
        if (post && post.id === r.id) { post = null; renderResult(); }
      });
      li.append(meta, st, del); ul.append(li);
    }
  }
  function openPost(r) {
    const d = r.draft || null;
    const safe = (v) => (typeof v === 'string' ? v : '');
    post = {
      id: r.id, category: r.category, memo: r.memo || {}, options: r.options || {}, status: r.status,
      draft: d ? {
        titles: (d.titles || []).map(safe), intro: safe(d.intro), info: (d.info || []).map(safe),
        sections: (d.sections || []).map((s) => ({ heading: safe(s && s.heading), text: safe(s && s.text) })),
        summary: safe(d.summary), hashtags: (d.hashtags || []).map(safe), thumb: { main: safe(d.thumb && d.thumb.main), sub: safe(d.thumb && d.thumb.sub) },
        photos: (d.photos || []).map((p) => ({ n: Number(p && p.n) || 0, what: safe(p && p.what) })),
      } : null,
    };
    cat = r.category; memos[cat] = { ...post.memo }; writeJSON(MEMO_KEY, memos);
    for (const k of ['len', 'info', 'tone']) if (post.options[k]) { opts[k] = post.options[k]; setSeg(k, opts[k]); }
    $('sponsored').checked = Boolean(post.options.sponsored);
    renderTabs(); renderForm(); renderResult(); setStatus(photos.length ? '' : '사진은 저장하지 않아서, 썸네일을 만들려면 사진을 다시 골라 주세요.');
    show('write');
  }

  // ---------- 시작 ----------
  renderTabs(); renderForm(); renderPhotos(); renderResult();
  show('write');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
})();
