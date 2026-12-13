/* Painel do Portal Jovem Interativo — grava direto no repositório via API do GitHub */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugify = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'item';
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const fmt = (iso) => { const [y, m, d] = iso.split('-'); return d + '/' + m + '/' + y; };

  let S = null; // { repo, branch, base, token }
  const store = { news: [], events: [], media: {}, igrejas: [], igStatus: {}, cur: null };
  const pending = new Map(); // caminho -> base64 (imagens aguardando publicação)
  const previews = new Map(); // caminho -> data URL, para mostrar a miniatura antes de o site publicar

  /* ---------- toast / mensagens ---------- */
  let tt;
  function toast(msg, kind) { const t = $('#toast'); t.textContent = msg; t.className = 'toast ' + (kind || ''); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), 5500); }
  function setMsg(el, msg, kind) { el.textContent = msg || ''; el.className = 'msg ' + (kind || ''); }

  /* ---------- API do GitHub ---------- */
  const P = (p) => (S.base ? S.base.replace(/^\/+|\/+$/g, '') + '/' : '') + p;
  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  function friendly(status, m) {
    if (status === 401) return 'Token inválido ou expirado. Gere um novo e entre de novo.';
    if (status === 403) return 'Sem permissão. O token precisa de “Contents: Read and write” neste repositório.';
    if (status === 404) return 'Repositório não encontrado. Confira o nome e se o token tem acesso a ele.';
    if (status === 409 || status === 422) return 'Outra alteração foi publicada ao mesmo tempo. Tente de novo. (' + m + ')';
    return 'Erro do GitHub (' + status + '): ' + m;
  }
  async function gh(path, opt) {
    opt = opt || {};
    const r = await fetch('https://api.github.com' + path, {
      method: opt.method || 'GET',
      headers: Object.assign({ Authorization: 'Bearer ' + S.token, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, opt.body ? { 'Content-Type': 'application/json' } : {}),
      body: opt.body ? JSON.stringify(opt.body) : undefined
    });
    if (r.status === 404 && opt.allow404) return null;
    if (!r.ok) { let m = ''; try { m = (await r.json()).message; } catch (e) { /* sem corpo */ } const err = new Error(friendly(r.status, m)); err.status = r.status; throw err; }
    return opt.raw ? r.text() : r.json();
  }
  async function readFile(path) {
    const t = await gh('/repos/' + S.repo + '/contents/' + enc(P(path)) + '?ref=' + encodeURIComponent(S.branch) + '&t=' + Date.now(), { raw: true, allow404: true });
    return t;
  }
  async function readJSON(path, fallback) { const t = await readFile(path); if (t == null) return fallback; try { return JSON.parse(t); } catch (e) { return fallback; } }
  async function commit(message, files, attempt) {
    attempt = attempt || 0;
    try {
      const ref = await gh('/repos/' + S.repo + '/git/ref/heads/' + encodeURIComponent(S.branch));
      const parentSha = ref.object.sha;
      const parent = await gh('/repos/' + S.repo + '/git/commits/' + parentSha);
      const entries = [];
      for (const f of files) {
        if (f.del) { entries.push({ path: P(f.path), mode: '100644', type: 'blob', sha: null }); continue; }
        const blob = await gh('/repos/' + S.repo + '/git/blobs', { method: 'POST', body: { content: f.b64 || f.text, encoding: f.b64 ? 'base64' : 'utf-8' } });
        entries.push({ path: P(f.path), mode: '100644', type: 'blob', sha: blob.sha });
      }
      const tree = await gh('/repos/' + S.repo + '/git/trees', { method: 'POST', body: { base_tree: parent.tree.sha, tree: entries } });
      const c = await gh('/repos/' + S.repo + '/git/commits', { method: 'POST', body: { message, tree: tree.sha, parents: [parentSha] } });
      await gh('/repos/' + S.repo + '/git/refs/heads/' + encodeURIComponent(S.branch), { method: 'PATCH', body: { sha: c.sha } });
    } catch (e) {
      if ((e.status === 409 || e.status === 422) && attempt < 2) return commit(message, files, attempt + 1);
      throw e;
    }
  }

  /* ---------- imagens ---------- */
  function toJpeg(file, max) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, (max || 1600) / Math.max(img.width, img.height));
        const w = Math.round(img.width * k), h = Math.round(img.height * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => rej(new Error('Não foi possível ler essa imagem.'));
      img.src = url;
    });
  }
  const rand = () => Math.random().toString(36).slice(2, 7);
  function newImagePath(slug) { const d = new Date(); return 'assets/uploads/' + d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + slug + '-' + rand() + '.jpg'; }
  async function stageImage(file, slug, max) { const dataUrl = await toJpeg(file, max); const path = newImagePath(slug); pending.set(path, dataUrl.split(',')[1]); previews.set(path, dataUrl); return { path, dataUrl }; }

  /* ---------- limpeza do HTML do editor ---------- */
  const OK = new Set(['P', 'BR', 'STRONG', 'EM', 'U', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'IMG', 'IFRAME']);
  function cleanBody(root) {
    const doc = new DOMParser().parseFromString('<body>' + root.innerHTML + '</body>', 'text/html');
    const used = [];
    (function walk(n) {
      Array.from(n.children).forEach((el) => {
        let tag = el.tagName;
        if (tag === 'B') tag = 'STRONG'; if (tag === 'I') tag = 'EM';
        if (tag === 'DIV') tag = 'P';
        if (tag !== el.tagName) { const r = doc.createElement(tag.toLowerCase()); r.innerHTML = el.innerHTML; el.replaceWith(r); el = r; }
        if (!OK.has(tag)) { el.replaceWith(...Array.from(el.childNodes)); return; }
        const keep = {};
        if (tag === 'A') { const h = el.getAttribute('href') || ''; if (/^(https?:|mailto:)/i.test(h)) keep.href = h; }
        if (tag === 'IMG') {
          let s = el.getAttribute('data-path') || el.getAttribute('src') || '';
          if (s.startsWith('../')) s = s.slice(3);
          if (!s || s.startsWith('data:') || s.startsWith('blob:')) { el.remove(); return; }
          keep.src = s; keep.alt = el.getAttribute('alt') || ''; used.push(s);
        }
        if (tag === 'IFRAME') { const s = el.getAttribute('src') || ''; if (/^https:\/\/www\.youtube(-nocookie)?\.com\/embed\//.test(s)) keep.src = s; else { el.remove(); return; } }
        Array.from(el.attributes).forEach((a) => el.removeAttribute(a.name));
        Object.keys(keep).forEach((k) => el.setAttribute(k, keep[k]));
        walk(el);
      });
    })(doc.body);
    // texto solto no topo vira parágrafo
    const out = [];
    Array.from(doc.body.childNodes).forEach((n) => {
      if (n.nodeType === 3) { if (n.textContent.trim()) out.push('<p>' + esc(n.textContent.trim()) + '</p>'); }
      else if (n.nodeType === 1) { if (n.tagName === 'P' && !n.textContent.trim() && !n.querySelector('img,iframe')) return; out.push(n.outerHTML); }
    });
    return { html: out.join('\n'), used };
  }
  const plain = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); };

  /* ---------- login ---------- */
  function detectRepo() {
    const h = location.hostname;
    if (h.endsWith('.github.io')) { const owner = h.split('.')[0]; const seg = location.pathname.split('/').filter(Boolean)[0]; return owner + '/' + (seg && seg !== 'admin' ? seg : owner + '.github.io'); }
    return '';
  }
  function loadSaved() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem('ji_admin') || sessionStorage.getItem('ji_admin') || 'null'); } catch (e) { /* ignora */ }
    return s;
  }
  async function enter(cfg, remember) {
    S = cfg;
    const info = await gh('/repos/' + S.repo);
    if (info.permissions && info.permissions.push === false) throw new Error('Esse token só consegue ler o repositório. Gere um com “Contents: Read and write”.');
    try { localStorage.setItem('ji_admin_repo', JSON.stringify({ repo: S.repo, branch: S.branch, base: S.base })); } catch (e) { /* ignora */ }
    const keep = JSON.stringify(S);
    try { localStorage.removeItem('ji_admin'); sessionStorage.removeItem('ji_admin'); (remember ? localStorage : sessionStorage).setItem('ji_admin', keep); } catch (e) { /* ignora */ }
    $('#login').hidden = true; $('#app').hidden = false; $('#who').hidden = false; $('#repo-label').textContent = S.repo;
    await loadAll();
  }
  async function loadAll() {
    const [n, e, m, ch, ig] = await Promise.all([readJSON('data/noticias.json', { itens: [] }), readJSON('data/eventos.json', { itens: [] }), readJSON('data/midia.json', {}), readJSON('data/igrejas.json', { itens: [] }), readJSON('data/instagram.json', {})]);
    store.news = n.itens || []; store.events = e.itens || []; store.media = m || {}; store.igrejas = ch.itens || [];
    renderNews(); renderEvents(); fillMedia(); renderIgrejas();
  }

  /* ---------- abas ---------- */
  function showTab(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === name));
    document.querySelectorAll('.pane').forEach((p) => (p.hidden = p.id !== 'pane-' + name));
  }

  /* ---------- NOTÍCIAS ---------- */
  function renderNews() {
    const q = $('#news-q').value.trim().toLowerCase();
    const list = store.news.filter((n) => !q || (n.titulo + ' ' + n.categoria).toLowerCase().includes(q)).sort((a, b) => b.data.localeCompare(a.data));
    $('#news-rows').innerHTML = list.slice(0, 80).map((n) => `<button type="button" class="row" data-id="${esc(n.id)}"><span class="t">${esc(n.titulo)}<small>${fmt(n.data)} — ${esc(n.categoria)}</small></span>${n.publicado === false ? '<span class="badge off">Oculta</span>' : ''}${n.destaque ? '<span class="badge new">Destaque</span>' : ''}</button>`).join('') || '<p style="padding:1.2rem">Nenhuma notícia.</p>';
    $('#cats').innerHTML = [...new Set(store.news.map((n) => n.categoria))].sort().map((c) => `<option value="${esc(c)}">`).join('');
  }
  const body = () => $('#n-body');
  async function openNews(id) {
    const n = id ? store.news.find((x) => x.id === id) : null;
    store.cur = n ? JSON.parse(JSON.stringify(n)) : { id: '', data: today(), categoria: 'Notícias', publicado: true, destaque: false, imagem: '' };
    store.curCover = null; store.curCoverRemoved = false;
    $('#news-form-title').textContent = n ? 'Editar notícia' : 'Nova notícia';
    $('#n-titulo').value = store.cur.titulo || ''; $('#n-data').value = store.cur.data; $('#n-cat').value = store.cur.categoria;
    $('#n-resumo').value = store.cur.resumo || ''; $('#n-pub').checked = store.cur.publicado !== false; $('#n-dest').checked = !!store.cur.destaque;
    $('#n-del').hidden = !n; $('#n-save').textContent = n ? 'Salvar alterações' : 'Publicar'; setMsg($('#n-msg'), '');
    setCover(store.cur.imagem ? '../' + store.cur.imagem : '');
    body().innerHTML = '<p><br></p>';
    $('#news-list-view').hidden = true; $('#news-form').hidden = false; window.scrollTo(0, 0);
    if (n) {
      const html = await readFile('data/noticias/' + n.id + '.html');
      body().innerHTML = (html || '').replace(/src="assets\//g, 'src="../assets/') || '<p><br></p>';
    }
  }
  function setCover(src) { const im = $('#n-cover-img'); im.hidden = !src; if (src) im.src = src; $('#n-cover-rm').hidden = !src; }
  function closeNews() { $('#news-form').hidden = true; $('#news-list-view').hidden = false; renderNews(); }

  async function saveNews(ev) {
    ev.preventDefault();
    const btn = $('#n-save'), msg = $('#n-msg');
    const titulo = $('#n-titulo').value.trim();
    const { html, used } = cleanBody(body());
    if (!plain(html) && !used.length) { setMsg(msg, 'Escreva o texto da notícia.', 'err'); return; }
    btn.disabled = true; setMsg(msg, 'Publicando…');
    try {
      const idx = await readJSON('data/noticias.json', { itens: [] });
      const itens = idx.itens || [];
      let id = store.cur.id;
      if (!id) { const base = slugify(titulo); id = base; let k = 2; while (itens.some((x) => x.id === id)) id = base + '-' + k++; }
      const files = [];
      let imagem = store.cur.imagem || '';
      if (store.curCover) { imagem = store.curCover.path; }
      if (store.curCoverRemoved) imagem = '';
      if (imagem && pending.has(imagem)) files.push({ path: imagem, b64: pending.get(imagem) });
      used.forEach((p) => { if (pending.has(p)) files.push({ path: p, b64: pending.get(p) }); });
      const resumo = $('#n-resumo').value.trim() || (plain(html).slice(0, 190).replace(/\s+\S*$/, '') + '…');
      const item = { id, titulo, data: $('#n-data').value, categoria: $('#n-cat').value.trim() || 'Notícias', resumo, imagem, destaque: $('#n-dest').checked, publicado: $('#n-pub').checked, acervo: !!store.cur.acervo };
      const i = itens.findIndex((x) => x.id === id);
      if (i >= 0) itens[i] = item; else itens.push(item);
      if (item.destaque) itens.forEach((x) => { if (x.id !== id) x.destaque = false; });
      itens.sort((a, b) => b.data.localeCompare(a.data));
      files.push({ path: 'data/noticias.json', text: JSON.stringify({ itens }, null, 1) + '\n' });
      files.push({ path: 'data/noticias/' + id + '.html', text: html + '\n' });
      await commit((i >= 0 ? 'Editar notícia: ' : 'Nova notícia: ') + titulo, files);
      store.news = itens; [...pending.keys()].forEach((k) => { if (files.some((f) => f.path === k)) pending.delete(k); });
      toast('Publicado! O site atualiza em 1 a 2 minutos.', 'ok'); closeNews();
    } catch (e) { setMsg(msg, e.message, 'err'); } finally { btn.disabled = false; }
  }
  async function delNews() {
    if (!confirm('Excluir esta notícia de vez? (O histórico do GitHub guarda uma cópia.)')) return;
    const msg = $('#n-msg'); setMsg(msg, 'Excluindo…');
    try {
      const idx = await readJSON('data/noticias.json', { itens: [] });
      const itens = (idx.itens || []).filter((x) => x.id !== store.cur.id);
      await commit('Excluir notícia: ' + (store.cur.titulo || store.cur.id), [{ path: 'data/noticias.json', text: JSON.stringify({ itens }, null, 1) + '\n' }, { path: 'data/noticias/' + store.cur.id + '.html', del: true }]);
      store.news = itens; toast('Notícia excluída.', 'ok'); closeNews();
    } catch (e) { setMsg(msg, e.message, 'err'); }
  }

  /* editor rico */
  let lastRange = null;
  document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && body().contains(s.anchorNode)) lastRange = s.getRangeAt(0).cloneRange(); });
  function restore() { body().focus(); if (lastRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(lastRange); } }
  function ytEmbed(u) { const m = String(u).match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/)([\w-]{11})/); return m ? 'https://www.youtube.com/embed/' + m[1] : null; }
  async function tool(cmd) {
    restore();
    const ex = (c, v) => document.execCommand(c, false, v);
    if (cmd === 'bold' || cmd === 'italic') ex(cmd);
    else if (cmd === 'h2' || cmd === 'h3') ex('formatBlock', cmd);
    else if (cmd === 'quote') ex('formatBlock', 'blockquote');
    else if (cmd === 'ul') ex('insertUnorderedList'); else if (cmd === 'ol') ex('insertOrderedList');
    else if (cmd === 'clear') { ex('removeFormat'); ex('formatBlock', 'p'); }
    else if (cmd === 'link') { const u = prompt('Endereço do link (começa com https://):'); if (u) ex('createLink', u.trim()); }
    else if (cmd === 'video') { const u = prompt('Cole o link do vídeo do YouTube:'); const e = u && ytEmbed(u); if (u && !e) toast('Link do YouTube não reconhecido.', 'err'); if (e) ex('insertHTML', '<iframe src="' + e + '"></iframe><p><br></p>'); }
    else if (cmd === 'image') $('#n-img-file').click();
  }

  /* ---------- EVENTOS ---------- */
  function renderEvents() {
    const t = today();
    const list = store.events.slice().sort((a, b) => b.data.localeCompare(a.data));
    $('#ev-rows').innerHTML = list.map((e) => `<button type="button" class="row" data-id="${esc(e.id)}"><span class="t">${esc(e.titulo)}<small>${fmt(e.data)}${e.local ? ' — ' + esc(e.local) : ''}</small></span>${(e.fim || e.data) >= t ? '<span class="badge new">Próximo</span>' : ''}${e.publicado === false ? '<span class="badge off">Oculto</span>' : ''}</button>`).join('') || '<p style="padding:1.2rem">Nenhum evento.</p>';
  }
  function openEvent(id) {
    const e = id ? store.events.find((x) => x.id === id) : null;
    store.curEv = e ? Object.assign({}, e) : { id: '', imagem: '' }; store.evImg = null; store.evImgRemoved = false;
    $('#ev-form-title').textContent = e ? 'Editar evento' : 'Novo evento';
    $('#e-titulo').value = store.curEv.titulo || ''; $('#e-data').value = store.curEv.data || today(); $('#e-fim').value = store.curEv.fim || '';
    $('#e-hora').value = store.curEv.hora || ''; $('#e-local').value = store.curEv.local || ''; $('#e-desc').value = store.curEv.descricao || ''; $('#e-link').value = store.curEv.link || '';
    $('#e-pub').checked = store.curEv.publicado !== false; $('#e-del').hidden = !e; $('#e-save').textContent = e ? 'Salvar alterações' : 'Publicar'; setMsg($('#e-msg'), '');
    setEvImg(store.curEv.imagem ? '../' + store.curEv.imagem : '');
    $('#ev-list-view').hidden = true; $('#ev-form').hidden = false; window.scrollTo(0, 0);
  }
  function setEvImg(src) { const im = $('#e-img-prev'); im.hidden = !src; if (src) im.src = src; $('#e-img-rm').hidden = !src; }
  function closeEvent() { $('#ev-form').hidden = true; $('#ev-list-view').hidden = false; renderEvents(); }
  async function saveEvent(ev) {
    ev.preventDefault();
    const btn = $('#e-save'), msg = $('#e-msg'); btn.disabled = true; setMsg(msg, 'Publicando…');
    try {
      const idx = await readJSON('data/eventos.json', { itens: [] }); const itens = idx.itens || [];
      const titulo = $('#e-titulo').value.trim(), data = $('#e-data').value; const fim = $('#e-fim').value;
      if (fim && fim < data) throw new Error('A data final precisa ser depois da data de início.');
      let id = store.curEv.id; if (!id) { const sl = slugify(titulo); const b = sl.includes(data.slice(0, 4)) ? sl : sl + '-' + data.slice(0, 4); id = b; let k = 2; while (itens.some((x) => x.id === id)) id = b + '-' + k++; }
      let imagem = store.curEv.imagem || ''; const files = [];
      if (store.evImg) imagem = store.evImg.path; if (store.evImgRemoved) imagem = '';
      if (imagem && pending.has(imagem)) files.push({ path: imagem, b64: pending.get(imagem) });
      const item = Object.assign({}, store.curEv, { id, titulo, data, fim: fim || undefined, hora: $('#e-hora').value.trim(), local: $('#e-local').value.trim(), descricao: $('#e-desc').value.trim(), link: $('#e-link').value.trim(), imagem, publicado: $('#e-pub').checked });
      const i = itens.findIndex((x) => x.id === id); if (i >= 0) itens[i] = item; else itens.push(item);
      itens.sort((a, b) => b.data.localeCompare(a.data));
      files.push({ path: 'data/eventos.json', text: JSON.stringify({ itens }, null, 1) + '\n' });
      await commit((i >= 0 ? 'Editar evento: ' : 'Novo evento: ') + titulo, files);
      store.events = itens; toast('Publicado! O site atualiza em 1 a 2 minutos.', 'ok'); closeEvent();
    } catch (e) { setMsg(msg, e.message, 'err'); } finally { btn.disabled = false; }
  }
  async function delEvent() {
    if (!confirm('Excluir este evento?')) return;
    try {
      const idx = await readJSON('data/eventos.json', { itens: [] }); const itens = (idx.itens || []).filter((x) => x.id !== store.curEv.id);
      await commit('Excluir evento: ' + store.curEv.titulo, [{ path: 'data/eventos.json', text: JSON.stringify({ itens }, null, 1) + '\n' }]);
      store.events = itens; toast('Evento excluído.', 'ok'); closeEvent();
    } catch (e) { setMsg($('#e-msg'), e.message, 'err'); }
  }

  /* ---------- IGREJAS ---------- */
  let igEdit = -1, igFoto = null, igFotoRemoved = false;
  function renderIgrejas() {
    $('#ig-rows').innerHTML = store.igrejas.map((c, i) => `<div class="ig-row">${c.foto ? `<img class="ig-av" src="${esc(previews.get(c.foto) || '../' + c.foto)}" alt="" data-ini="${esc((c.nome || c.usuario).charAt(0).toUpperCase())}">` : `<span class="ig-av">${esc((c.nome || c.usuario).charAt(0).toUpperCase())}</span>`}<span class="t">${esc(c.nome || '@' + c.usuario)}<small>@${esc(c.usuario)}${c.endereco ? ' — ' + esc(c.endereco) : ''}</small></span><button type="button" class="ed" data-ed="${i}">Editar</button><button type="button" data-i="${i}" aria-label="Remover ${esc(c.nome || c.usuario)}">Remover</button></div>`).join('') || '<p style="padding:1.2rem">Nenhuma igreja cadastrada ainda.</p>';
  }
  function setIgFoto(src) { const im = $('#ig-foto-prev'); im.hidden = !src; if (src) im.src = src; $('#ig-foto-rm').hidden = !src; }
  function resetIgForm() { igEdit = -1; igFoto = null; igFotoRemoved = false; ['#ig-user', '#ig-nome', '#ig-end'].forEach((x) => ($(x).value = '')); $('#ig-foto').value = ''; setIgFoto(''); $('#ig-add').textContent = 'Adicionar'; $('#ig-cancel').hidden = true; }
  function addIgreja() {
    const raw = $('#ig-user').value.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@/, '');
    const msg = $('#ig-msg');
    if (!/^[A-Za-z0-9._]{1,30}$/.test(raw)) { setMsg(msg, 'Digite um @ válido, por exemplo @igrejaexemplo.', 'err'); return; }
    if (store.igrejas.some((c, i) => i !== igEdit && c.usuario.toLowerCase() === raw.toLowerCase())) { setMsg(msg, '@' + raw + ' já está na lista.', 'err'); return; }
    const nome = $('#ig-nome').value.trim(); if (!nome) { setMsg(msg, 'Digite o nome da igreja.', 'err'); return; }
    const old = igEdit >= 0 ? store.igrejas[igEdit] : {};
    let foto = old.foto || ''; if (igFoto) foto = igFoto.path; if (igFotoRemoved) foto = '';
    const item = { usuario: raw, nome, endereco: $('#ig-end').value.trim(), foto };
    if (igEdit >= 0) store.igrejas[igEdit] = item; else store.igrejas.push(item);
    resetIgForm(); setMsg(msg, 'Pronto. Clique em “Salvar e publicar” para valer no site.'); renderIgrejas();
  }
  async function saveIgrejas(ev) {
    ev.preventDefault();
    const msg = $('#ig-msg'), btn = $('#ig-save'); btn.disabled = true; setMsg(msg, 'Publicando…');
    try {
      const files = [];
      store.igrejas.forEach((c) => { if (c.foto && pending.has(c.foto)) files.push({ path: c.foto, b64: pending.get(c.foto) }); });
      files.push({ path: 'data/igrejas.json', text: JSON.stringify({ itens: store.igrejas }, null, 1) + '\n' });
      await commit('Atualizar igrejas do carrossel', files);
      files.forEach((f) => pending.delete(f.path));
      setMsg(msg, 'Publicado! O site atualiza em 1 a 2 minutos.', 'ok'); toast('Publicado!', 'ok');
    } catch (e) { setMsg(msg, e.message, 'err'); } finally { btn.disabled = false; }
  }

  /* ---------- MÍDIA ---------- */
  function fillMedia() {
    const m = store.media;
    $('#m-chan').value = m.youtube_channel_id || '';
    $('#m-vids').value = (m.videos || []).map((v) => v.url + (v.titulo ? ' | ' + v.titulo : '')).join('\n');
    $('#m-ig').value = (m.instagram || []).join('\n');
  }
  async function saveMedia(ev) {
    ev.preventDefault();
    const msg = $('#m-msg'), btn = $('#m-save'); btn.disabled = true; setMsg(msg, 'Publicando…');
    try {
      const chan = $('#m-chan').value.trim();
      if (chan && !/^UC[\w-]{20,}$/.test(chan)) throw new Error('O ID do canal começa com “UC” e tem cerca de 24 caracteres.');
      const lines = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
      const videos = lines($('#m-vids').value).map((l) => { const [url, ...t] = l.split('|'); return { url: url.trim(), titulo: t.join('|').trim() }; });
      const bad = videos.find((v) => !/(youtu\.be\/|youtube\.com\/)/.test(v.url)); if (bad) throw new Error('Link do YouTube inválido: ' + bad.url);
      const instagram = lines($('#m-ig').value); const badIg = instagram.find((u) => !/instagram\.com\/(p|reel|tv)\//.test(u)); if (badIg) throw new Error('Link do Instagram precisa ser de uma publicação ou reel (instagram.com/p/…): ' + badIg);
      const data = { youtube_channel_id: chan, videos, instagram };
      await commit('Atualizar vídeos e Instagram', [{ path: 'data/midia.json', text: JSON.stringify(data, null, 1) + '\n' }]);
      store.media = data; setMsg(msg, 'Publicado! O site atualiza em 1 a 2 minutos.', 'ok'); toast('Publicado!', 'ok');
    } catch (e) { setMsg(msg, e.message, 'err'); } finally { btn.disabled = false; }
  }

  /* ---------- ligações ---------- */
  document.addEventListener('error', (e) => { const im = e.target; if (im && im.tagName === 'IMG' && im.classList.contains('ig-av')) { const sp = document.createElement('span'); sp.className = 'ig-av'; sp.textContent = im.dataset.ini || '?'; im.replaceWith(sp); } }, true);
  function init() {
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const saved = loadSaved(); let last = {}; try { last = JSON.parse(localStorage.getItem('ji_admin_repo') || '{}'); } catch (e) { /* ignora */ }
    $('#f-repo').value = (saved && saved.repo) || last.repo || detectRepo(); $('#f-branch').value = (saved && saved.branch) || last.branch || 'main'; $('#f-base').value = (saved && saved.base) || last.base || '';

    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault(); const m = $('#login-msg'); setMsg(m, 'Verificando…');
      try { await enter({ repo: $('#f-repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''), branch: $('#f-branch').value.trim() || 'main', base: $('#f-base').value.trim(), token: $('#f-token').value.trim() }, $('#f-remember').checked); }
      catch (err) { setMsg(m, err.message, 'err'); S = null; }
    });
    $('#open-help').addEventListener('click', (e) => { e.preventDefault(); $('#login').hidden = true; $('#app').hidden = false; $('#who').hidden = false; $('#repo-label').textContent = ''; showTab('help'); $('#who').hidden = false; });
    $('#logout').addEventListener('click', () => { try { localStorage.removeItem('ji_admin'); sessionStorage.removeItem('ji_admin'); } catch (e) { /* ignora */ } location.reload(); });
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

    $('#news-new').addEventListener('click', () => openNews(null));
    $('#news-rows').addEventListener('click', (e) => { const r = e.target.closest('.row'); if (r) openNews(r.dataset.id); });
    $('#news-q').addEventListener('input', renderNews);
    $('#news-form').addEventListener('submit', saveNews); $('#n-cancel').addEventListener('click', closeNews); $('#n-del').addEventListener('click', delNews);
    $('#tb').addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    $('#tb').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) tool(b.dataset.cmd); });
    body().addEventListener('paste', (e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertHTML', false, t.split(/\n{2,}|\r\n\r\n/).map((p) => '<p>' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>').join('')); });
    $('#n-img-file').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { const { path, dataUrl } = await stageImage(f, slugify($('#n-titulo').value) || 'foto'); restore(); document.execCommand('insertHTML', false, '<img src="' + dataUrl + '" data-path="' + path + '" alt=""><p><br></p>'); } catch (err) { toast(err.message, 'err'); }
    });
    $('#n-cover').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { store.curCover = await stageImage(f, (slugify($('#n-titulo').value) || 'capa') + '-capa'); store.curCoverRemoved = false; setCover(store.curCover.dataUrl); } catch (err) { toast(err.message, 'err'); } });
    $('#n-cover-rm').addEventListener('click', () => { store.curCover = null; store.curCoverRemoved = true; $('#n-cover').value = ''; setCover(''); });

    $('#ev-new').addEventListener('click', () => openEvent(null));
    $('#ev-rows').addEventListener('click', (e) => { const r = e.target.closest('.row'); if (r) openEvent(r.dataset.id); });
    $('#ev-form').addEventListener('submit', saveEvent); $('#e-cancel').addEventListener('click', closeEvent); $('#e-del').addEventListener('click', delEvent);
    $('#e-img').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { store.evImg = await stageImage(f, slugify($('#e-titulo').value) || 'evento'); store.evImgRemoved = false; setEvImg(store.evImg.dataUrl); } catch (err) { toast(err.message, 'err'); } });
    $('#e-img-rm').addEventListener('click', () => { store.evImg = null; store.evImgRemoved = true; $('#e-img').value = ''; setEvImg(''); });
    $('#media-form').addEventListener('submit', saveMedia);
    $('#ig-add').addEventListener('click', addIgreja);
    $('#ig-cancel').addEventListener('click', resetIgForm);
    $('#ig-user').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addIgreja(); } });
    $('#ig-foto').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { igFoto = await stageImage(f, slugify($('#ig-nome').value || $('#ig-user').value) || 'igreja', 600); igFotoRemoved = false; setIgFoto(igFoto.dataUrl); } catch (err) { toast(err.message, 'err'); } });
    $('#ig-foto-rm').addEventListener('click', () => { igFoto = null; igFotoRemoved = true; $('#ig-foto').value = ''; setIgFoto(''); });
    $('#ig-rows').addEventListener('click', (e) => {
      const ed = e.target.closest('button[data-ed]'), rm = e.target.closest('button[data-i]');
      if (ed) { const c = store.igrejas[+ed.dataset.ed]; igEdit = +ed.dataset.ed; igFoto = null; igFotoRemoved = false; $('#ig-user').value = '@' + c.usuario; $('#ig-nome').value = c.nome || ''; $('#ig-end').value = c.endereco || ''; setIgFoto(c.foto ? (previews.get(c.foto) || '../' + c.foto) : ''); $('#ig-add').textContent = 'Atualizar'; $('#ig-cancel').hidden = false; $('#ig-user').scrollIntoView({ block: 'center' }); }
      if (rm) { store.igrejas.splice(+rm.dataset.i, 1); renderIgrejas(); setMsg($('#ig-msg'), 'Removida. Clique em “Salvar e publicar” para valer no site.'); }
    });
    $('#ig-form').addEventListener('submit', saveIgrejas);

    if (saved && saved.token) { $('#login').hidden = false; enter(saved, !!localStorage.getItem('ji_admin')).catch((err) => { $('#login').hidden = false; $('#app').hidden = true; setMsg($('#login-msg'), err.message, 'err'); }); }
    else $('#login').hidden = false;
  }
  init();
})();
