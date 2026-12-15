/* Portal Jovem Interativo — script único do site (sem dependências) */
(function () {
  'use strict';

  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESES_LONGOS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const parts = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return { y, m, d }; };
  const fmtDate = (iso) => { const p = parts(iso); return p.d + ' de ' + MESES_LONGOS[p.m - 1] + ' de ' + p.y; };
  const fmtShort = (iso) => { const p = parts(iso); return p.d + ' ' + MESES[p.m - 1] + ' ' + p.y; };

  async function getJSON(path, fallback) {
    try {
      const r = await fetch(path, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (e) { return fallback; }
  }

  /* ---------- acervo (importado do site de 2011) ---------- */
  let _arq;
  function arquivo() {
    // índice leve: [id, data, categoria, título, pacote]; os textos ficam em pacotes carregados só quando abrem a matéria
    if (!_arq) _arq = getJSON('data/arquivo/indice.json', null).then((j) => {
      if (!j || !j.itens) return { pacotes: [], itens: [] };
      return { pacotes: j.pacotes, itens: j.itens.map((r) => ({ id: r[0], data: r[1], categoria: j.categorias[r[2]], titulo: r[3], resumo: '', pacote: r[4], arquivo: true, acervo: true })) };
    });
    return _arq;
  }
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* ---------- sanitização do HTML das matérias ---------- */
  const OK_TAGS = new Set(['P', 'BR', 'STRONG', 'EM', 'U', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'IMG', 'FIGURE', 'FIGCAPTION', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'IFRAME']);
  function sanitize(html) {
    const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html');
    (function walk(node) {
      Array.from(node.children).forEach((el) => {
        if (!OK_TAGS.has(el.tagName)) { el.replaceWith(...Array.from(el.childNodes)); return; }
        const keep = {};
        if (el.tagName === 'A') { const h = el.getAttribute('href') || ''; if (/^(https?:|mailto:|\/|#)/i.test(h)) { keep.href = h; keep.rel = 'noopener'; keep.target = '_blank'; } }
        if (el.tagName === 'IMG') { const s = el.getAttribute('src') || ''; if (/^(https?:|assets\/|\/)/i.test(s)) { keep.src = s; keep.alt = el.getAttribute('alt') || ''; keep.loading = 'lazy'; } else { el.remove(); return; } }
        if (el.tagName === 'IFRAME') { const s = el.getAttribute('src') || ''; if (/^https:\/\/(www\.youtube(-nocookie)?\.com\/embed\/|player\.vimeo\.com\/video\/)/.test(s)) { keep.src = s; keep.allowfullscreen = ''; keep.loading = 'lazy'; keep.title = 'Vídeo'; } else { el.remove(); return; } }
        Array.from(el.attributes).forEach((a) => el.removeAttribute(a.name));
        Object.keys(keep).forEach((k) => el.setAttribute(k, keep[k]));
        walk(el);
      });
    })(doc.body);
    return doc.body.innerHTML;
  }

  /* ---------- cabeçalho e rodapé ---------- */
  const NAV = [['index.html', 'Início', 'home'], ['sobre.html', 'Sobre', 'sobre'], ['projetos.html', 'Projetos', 'projetos'], ['noticias.html', 'Notícias', 'noticias'], ['eventos.html', 'Eventos', 'eventos'], ['midia.html', 'Mídia', 'midia']];
  const ICON = {
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4zM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4zM7.5 2h9A5.5 5.5 0 0 1 22 7.5v9a5.5 5.5 0 0 1-5.5 5.5h-9A5.5 5.5 0 0 1 2 16.5v-9A5.5 5.5 0 0 1 7.5 2zm0 1.8A3.7 3.7 0 0 0 3.8 7.5v9a3.7 3.7 0 0 0 3.7 3.7h9a3.7 3.7 0 0 0 3.7-3.7v-9a3.7 3.7 0 0 0-3.7-3.7z"/></svg>',
    yt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8zM10 15V9l5.2 3z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.200zm4.5-6.1c-.2-.1-1.500-.7-1.700-.8s-.4-.1-.6.100-.6.8-.8 1-.3.2-.5.1a6.700 6.700 0 0 1-3.300-2.900c-.2-.4.200-.4.700-1.300a.5.500 0 0 0 0-.5l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.200 5.200 5.200 0 0 0 1.100 2.800 11.900 11.900 0 0 0 4.600 4c1.700.7 2.400.8 3.200.7a2.700 2.700 0 0 0 1.800-1.300 2.200 2.200 0 0 0 .2-1.300c-.1-.1-.3-.2-.6-.3z"/></svg>'
  };
  const waLink = (cfg, text) => 'https://wa.me/' + String(cfg.whatsapp || '').replace(/\D/g, '') + (text ? '?text=' + encodeURIComponent(text) : '');

  function buildChrome(cfg) {
    const page = document.body.dataset.page || '';
    const nav = NAV.map(([href, label, key]) => `<a href="${href}"${key === page ? ' aria-current="page"' : ''}>${label}</a>`).join('');
    const h = $('#site-header');
    if (h) {
      h.className = 'site-header';
      h.innerHTML = `<div class="container">
        <a class="brand" href="index.html" aria-label="Jovem Interativo — página inicial"><img src="assets/img/logo-ji.svg" alt="" width="44" height="44"><span class="wm">jovem<b>interativo</b><i>.com.br</i></span></a>
        <button class="menu-btn" aria-expanded="false" aria-controls="nav">Menu</button>
        <nav class="nav" id="nav" aria-label="Principal">${nav}<a class="btn btn--sm" href="contato.html"${page === 'contato' ? ' aria-current="page"' : ''}>Fale conosco</a></nav></div>`;
      const btn = $('.menu-btn', h), n = $('#nav', h);
      btn.addEventListener('click', () => { const o = n.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
    }
    const f = $('#site-footer');
    if (f) {
      f.className = 'site-footer';
      f.innerHTML = `<div class="container">
        <div class="foot">
          <div><a class="brand" href="index.html"><img src="assets/img/logo-ji.svg" alt="" width="44" height="44"><span class="wm">jovem<b>interativo</b><i>.com.br</i></span></a>
            <p>${esc(cfg.frase)}</p></div>
          <div><h4>Conheça</h4><ul>${NAV.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}<li><a href="contato.html">Contato</a></li></ul></div>
          <div><h4>Acompanhe</h4><ul>
            <li><a href="${esc(cfg.instagram)}" target="_blank" rel="noopener">Instagram</a></li>
            <li><a href="${esc(cfg.youtube)}" target="_blank" rel="noopener">YouTube</a></li>
            <li><a href="${esc(waLink(cfg))}" target="_blank" rel="noopener">WhatsApp</a></li></ul></div>
          <div><h4>Onde estamos</h4><address style="font-style:normal">${esc(cfg.endereco)}<br>${esc(cfg.cidade)} — CEP ${esc(cfg.cep)}<br><a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a><br>${esc(cfg.telefone)}</address></div>
        </div>
        <div class="legal"><span>${esc(cfg.nome)} — CNPJ ${esc(cfg.cnpj)}</span><span>Associação civil sem fins lucrativos</span></div></div>`;
    }
  }

  /* ---------- peças reutilizáveis ---------- */
  const catAttr = (c) => `data-cat="${esc(c)}"`;
  function card(n, big) {
    const thumb = n.imagem
      ? `<div class="thumb"><img src="${esc(n.imagem)}" alt="" loading="lazy"></div>`
      : `<div class="thumb empty">${esc(n.categoria)}</div>`;
    return `<a class="card ${big ? 'card--big' : ''}" ${catAttr(n.categoria)} href="noticia.html?id=${encodeURIComponent(n.id)}">
      ${thumb}<span class="cat">${esc(n.categoria)}</span><h3>${esc(n.titulo)}</h3>
      ${n.resumo ? `<p>${esc(n.resumo)}</p>` : ''}<time datetime="${esc(n.data)}">${fmtDate(n.data)}</time></a>`;
  }
  function eventRow(e) {
    const p = parts(e.data);
    const sub = [e.hora, e.local].filter(Boolean).join(' — ');
    return `<article class="ev"><div class="d" aria-label="${fmtDate(e.data)}"><b>${p.d}</b><span>${MESES[p.m - 1]} ${p.y}</span></div>
      <div><h3>${esc(e.titulo)}</h3>${e.descricao ? `<p>${esc(e.descricao)}</p>` : ''}${sub ? `<p class="where">${esc(sub)}</p>` : ''}</div>
      ${e.link ? `<a class="btn btn--sm btn--ghost" href="${esc(e.link)}" target="_blank" rel="noopener">Saiba mais</a>` : ''}</article>`;
  }
  function splitEvents(list) {
    const t = todayISO();
    const ok = list.filter((e) => e.publicado !== false);
    return {
      next: ok.filter((e) => (e.fim || e.data) >= t).sort((a, b) => a.data.localeCompare(b.data)),
      past: ok.filter((e) => (e.fim || e.data) < t).sort((a, b) => b.data.localeCompare(a.data))
    };
  }
  const ytId = (u) => { const m = String(u).match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/); return m ? m[1] : null; };
  const igCode = (u) => { const m = String(u).match(/instagram\.com\/(p|reel|tv)\/([\w-]+)/); return m ? { kind: m[1], code: m[2] } : null; };

  function videoTiles(list) {
    return list.map((v) => {
      const id = ytId(v.url); if (!id) return '';
      return `<div><div class="vid" data-yt="${id}"><button type="button" aria-label="Assistir: ${esc(v.titulo || 'vídeo')}" style="background-image:url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)"></button></div>${v.titulo ? `<p class="vid-cap">${esc(v.titulo)}</p>` : ''}</div>`;
    }).join('');
  }
  function armVideos(root) {
    root.querySelectorAll('.vid[data-yt]').forEach((box) => {
      box.querySelector('button').addEventListener('click', () => {
        box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${box.dataset.yt}?autoplay=1&rel=0" title="Vídeo do YouTube" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
      });
    });
  }
  function instaTiles(list) {
    return list.map((u) => { const c = igCode(u); return c ? `<iframe src="https://www.instagram.com/${c.kind}/${esc(c.code)}/embed" loading="lazy" title="Publicação do Instagram" scrolling="no"></iframe>` : ''; }).join('');
  }
  function socialCards(cfg) {
    return `<a class="s-card s-ig" href="${esc(cfg.instagram)}" target="_blank" rel="noopener">${ICON.ig}<h3>Instagram</h3><p>${esc(cfg.instagram_usuario)} — bastidores, eventos e convites.</p></a>
      <a class="s-card s-yt" href="${esc(cfg.youtube)}" target="_blank" rel="noopener">${ICON.yt}<h3>TV Jovem Interativo</h3><p>Vídeos, coberturas e ministrações no YouTube.</p></a>
      <a class="s-card s-wa" href="${esc(waLink(cfg, 'Olá! Vim pelo site do Jovem Interativo.'))}" target="_blank" rel="noopener">${ICON.wa}<h3>WhatsApp</h3><p>${esc(cfg.telefone)} — fale com a equipe.</p></a>`;
  }

  /* ---------- seção de redes (Instagram, YouTube, igrejas) ---------- */
  const okIg = (u) => /^https:\/\/(www\.)?instagram\.com\//.test(String(u || ''));
  const okImg = (u) => /^assets\//.test(String(u || ''));
  const dayOf = (iso) => String(iso || '').slice(0, 10);
  const user = (u) => (/^[\w.]{1,30}$/.test(String(u || '')) ? u : '');

  function igCard(cfg, mj, igj) {
    const p = igj.proprio;
    if (p && okImg(p.imagem) && okIg(p.permalink)) {
      return `<article class="rd-card"><a class="rd-img" href="${esc(p.permalink)}" target="_blank" rel="noopener"><img src="${esc(p.imagem)}" alt="Último post do Instagram ${esc(cfg.instagram_usuario)}" loading="lazy"></a>
        <div class="rd-body"><p class="rd-cap">${esc(p.legenda || '')}</p>${p.data ? `<p class="rd-date">${fmtDate(dayOf(p.data))}</p>` : ''}<a class="btn btn--sm" href="${esc(p.permalink)}" target="_blank" rel="noopener">Ver no Instagram</a></div></article>`;
    }
    const code = (mj.instagram || []).map(igCode).find(Boolean);
    if (code) return `<div class="rd-card"><iframe class="rd-embed" src="https://www.instagram.com/${code.kind}/${esc(code.code)}/embed" loading="lazy" title="Publicação do Instagram" scrolling="no"></iframe></div>`;
    return `<div class="rd-card"><div class="rd-body"><h3>Siga ${esc(cfg.instagram_usuario)}</h3><p>Fotos, bastidores e convites dos nossos eventos.</p><a class="btn btn--sm" href="${esc(cfg.instagram)}" target="_blank" rel="noopener">Abrir o Instagram</a></div></div>`;
  }
  function ytCard(cfg, mj, ytj) {
    const v = (ytj.videos || [])[0] || (mj.videos || []).map((x) => ({ id: ytId(x.url), titulo: x.titulo }))[0];
    if (v && /^[\w-]{11}$/.test(v.id || '')) {
      return `<article class="rd-card"><div class="vid" data-yt="${v.id}"><button type="button" aria-label="Assistir: ${esc(v.titulo || 'último vídeo')}" style="background-image:url(https://i.ytimg.com/vi/${v.id}/hqdefault.jpg)"></button></div>
        <div class="rd-body"><h3>${esc(v.titulo || 'Último vídeo')}</h3>${v.publicado ? `<p class="rd-date">${fmtDate(dayOf(v.publicado))}</p>` : ''}<a class="btn btn--sm" href="${esc(cfg.youtube)}" target="_blank" rel="noopener">Ver o canal</a></div></article>`;
    }
    if (mj.youtube_channel_id && /^UC[\w-]{20,}$/.test(mj.youtube_channel_id)) {
      return `<div class="rd-card"><div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/videoseries?list=UU${mj.youtube_channel_id.slice(2)}" title="Vídeos recentes da TV Jovem Interativo" allowfullscreen loading="lazy"></iframe></div><div class="rd-body"><a class="btn btn--sm" href="${esc(cfg.youtube)}" target="_blank" rel="noopener">Ver o canal</a></div></div>`;
    }
    return `<div class="rd-card"><div class="rd-body"><h3>TV Jovem Interativo</h3><p>Vídeos, coberturas e ministrações no YouTube.</p><a class="btn btn--sm" href="${esc(cfg.youtube)}" target="_blank" rel="noopener">Abrir o canal</a></div></div>`;
  }
  const STOP = new Set(['igreja', 'de', 'da', 'do', 'dos', 'das', 'e', 'em', 'a', 'o']);
  const initials = (nome) => { const w = String(nome).replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter((x) => x && !STOP.has(x.toLowerCase())); return ((w[0] || nome).charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase(); };
  function churchList(chj) {
    return (chj.itens || []).filter((c) => user(c.usuario)).map((c) => ({ usuario: c.usuario, nome: c.nome || '@' + c.usuario, endereco: c.endereco || '', foto: okImg(c.foto) ? c.foto : '' }));
  }
  function churchCarousel(root, list) {
    let i = 0, timer = null;
    const cols = ['var(--pink)', 'var(--green)', 'var(--blue)'];
    const slide = (c, k) => {
      const q = encodeURIComponent([c.nome, c.endereco, 'Lagarto SE'].filter(Boolean).join(' '));
      const ini = esc(initials(c.nome));
      const av = c.foto ? `<span class="ch-av" style="--c:${cols[k % 3]}"><img src="${esc(c.foto)}" alt="" onerror="var p=this.parentNode;p.className='ch-av ch-ini';p.textContent='${ini}'"></span>` : `<span class="ch-av ch-ini" style="--c:${cols[k % 3]}" aria-hidden="true">${ini}</span>`;
      return `<div class="slide">
        <div class="ch-head">${av}<div><h3>${esc(c.nome)}</h3><p class="ch-end">${esc(c.endereco || 'Lagarto/SE')}</p></div></div>
        <div class="ch-map"><iframe src="https://maps.google.com/maps?q=${q}&hl=pt-BR&z=16&output=embed" title="Mapa: ${esc(c.nome)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
        <div class="rd-body ch-btns"><a class="btn btn--sm" href="https://instagram.com/${esc(c.usuario)}" target="_blank" rel="noopener">Instagram</a><a class="btn btn--sm btn--ghost" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Como chegar</a></div></div>`;
    };
    root.innerHTML = `<div class="rd-card carousel" role="group" aria-roledescription="carrossel" aria-label="Igrejas de Lagarto"><div class="car-stage"></div>
      <div class="car-ctl"><button type="button" data-d="-1" aria-label="Anterior">‹</button><span class="car-n" aria-live="off"></span><button type="button" data-d="1" aria-label="Próxima">›</button></div></div>`;
    const stage = $('.car-stage', root), n = $('.car-n', root);
    const draw = () => { stage.innerHTML = slide(list[i], i); n.textContent = (i + 1) + ' / ' + list.length; };
    const go = (d) => { i = (i + d + list.length) % list.length; draw(); };
    const stop = () => { clearInterval(timer); timer = null; };
    const start = () => { stop(); if (list.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => { if (!document.hidden) go(1); }, 5000); };
    root.querySelectorAll('.car-ctl button').forEach((b) => b.addEventListener('click', () => { go(+b.dataset.d); start(); }));
    const box = $('.carousel', root);
    ['mouseenter', 'focusin'].forEach((e) => box.addEventListener(e, stop)); ['mouseleave', 'focusout'].forEach((e) => box.addEventListener(e, start));
    draw(); start();
  }
  function renderRedes(cfg, mj, igj, ytj, chj) {
    const a = $('#rd-ig'), y = $('#rd-yt'), c = $('#rd-ch');
    if (a) a.innerHTML = igCard(cfg, mj, igj);
    if (y) { y.innerHTML = ytCard(cfg, mj, ytj); armVideos(y); }
    if (c) {
      const list = churchList(chj);
      if (list.length) churchCarousel(c, list);
      else c.innerHTML = `<div class="rd-card"><div class="rd-body"><h3>Igrejas de Lagarto</h3><p>Em breve, aqui vai aparecer o guia das igrejas da nossa cidade.</p></div></div>`;
      c.insertAdjacentHTML('beforeend', `<p class="rede-note">Quer que a sua igreja apareça aqui? <a href="contato.html">Fale conosco</a>.</p>`);
    }
  }

  /* ---------- versículo do dia ---------- */
  function versiculo(root, lista) {
    if (!root) return;
    if (!lista.length) { root.closest('.verse-col') && (root.closest('.verse-col').hidden = true); return; }
    const hoje = new Date();
    const dia = Math.floor(Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()) / 864e5);
    // ordem embaralhada mas igual para todo mundo (semente fixa): cada dia um versículo, sem repetir até acabar a lista
    const ordem = lista.map((_, i) => i); let x = 2011;
    for (let i = ordem.length - 1; i > 0; i--) { x = (x * 1103515245 + 12345) & 0x7fffffff; const j = x % (i + 1); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
    let pos = dia % lista.length, extra = false;
    const quando = hoje.getDate() + ' de ' + MESES_LONGOS[hoje.getMonth()];
    function draw() {
      const v = lista[ordem[pos]];
      root.innerHTML = `<p class="vs-tag">${extra ? 'Outro versículo' : 'Versículo do dia · ' + quando}</p>
        <blockquote class="vs-text">“${esc(v.texto)}”</blockquote><p class="vs-ref">${esc(v.ref)}</p>
        <div class="vs-btns"><button type="button" class="btn btn--sm" data-a="ctx" aria-expanded="false">Ler no contexto</button>
        <a class="btn btn--sm btn--ghost" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('“' + v.texto + '” — ' + v.ref + '\nhttps://' + location.host)}">Enviar no WhatsApp</a>
        <button type="button" class="btn btn--sm btn--ghost" data-a="cp">Copiar</button>
        <button type="button" class="btn btn--sm btn--ghost" data-a="next">Sortear outro</button></div>
        <div class="vs-ctx" hidden>${(v.ctx || []).map((c) => `<p><sup>${c[0]}</sup> ${esc(c[1])}</p>`).join('')}<p class="vs-ver">Bíblia Almeida Corrigida Fiel</p></div>`;
    }
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]'); if (!b) return; const a = b.dataset.a;
      if (a === 'ctx') { const c = $('.vs-ctx', root); c.hidden = !c.hidden; b.setAttribute('aria-expanded', !c.hidden); b.textContent = c.hidden ? 'Ler no contexto' : 'Ocultar contexto'; }
      if (a === 'next') { pos = (pos + 1 + Math.floor(Math.random() * (lista.length - 1))) % lista.length; extra = true; draw(); }
      if (a === 'cp') { const v = lista[ordem[pos]]; const t = '“' + v.texto + '” — ' + v.ref; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = 'Copiado!'; }, () => { b.textContent = 'Selecione e copie'; }); setTimeout(() => { b.textContent = 'Copiar'; }, 1800); }
    });
    draw();
  }

  /* ---------- páginas ---------- */
  const pages = {
    async home(cfg) {
      const [nj, ej, mj, igj, ytj, chj, dj, rj, vj] = await Promise.all([
        getJSON('data/noticias.json', { itens: [] }), getJSON('data/eventos.json', { itens: [] }), getJSON('data/midia.json', {}),
        getJSON('data/instagram.json', {}), getJSON('data/youtube.json', {}), getJSON('data/igrejas.json', { itens: [] }), getJSON('data/diretoria.json', {}),
        getJSON('data/arquivo/recentes.json', { itens: [] }), getJSON('data/versiculos.json', { itens: [] })]);
      // redes sociais (primeira seção)
      renderRedes(cfg, mj, igj, ytj, chj);
      // notícias
      const all = nj.itens.concat(rj.itens || []).filter((n) => n.publicado !== false).sort((a, b) => b.data.localeCompare(a.data));
      const box = $('#home-news');
      if (box && all.length) {
        // o destaque marcado no painel só vale se for recente (dentro de 1 ano da matéria mais nova)
        const lim = String(+all[0].data.slice(0, 4) - 1) + all[0].data.slice(4);
        const first = all.find((n) => n.destaque && n.data >= lim) || all[0];
        const rest = all.filter((n) => n !== first).slice(0, 3);
        box.innerHTML = card(first, true) + `<div class="news-side">${rest.map((n) => card(Object.assign({}, n, { imagem: '' }))).join('')}</div>`;
        box.querySelectorAll('.news-side .thumb').forEach((t) => t.remove());
      }
      // eventos
      const ev = splitEvents(ej.itens);
      const eb = $('#home-events');
      if (eb) {
        eb.innerHTML = ev.next.length
          ? `<div class="ev-list">${ev.next.slice(0, 3).map(eventRow).join('')}</div>`
          : `<div class="empty-state"><p><strong>Nenhum evento agendado no momento.</strong> As datas novas saem primeiro no nosso Instagram. Enquanto isso, veja o que já realizamos.</p><a class="btn btn--sm" href="${esc(cfg.instagram)}" target="_blank" rel="noopener">Seguir no Instagram</a> <a class="btn btn--sm btn--ghost" href="eventos.html">Eventos realizados</a></div>`;
      }
      // versículo do dia
      versiculo($('#home-verse'), vj.itens || []);
      // diretoria
      const ob = $('#home-org');
      if (ob && dj.grupos) {
        ob.innerHTML = dj.grupos.map((g) => `<div class="org-g"><h3>${esc(g.titulo)}</h3><dl>${g.pessoas.map((p) => `<div><dt>${esc(p.cargo)}</dt><dd>${esc(p.nome)}</dd></div>`).join('')}</dl></div>`).join('') + (dj.mandato ? `<p class="org-note">Mandato: ${esc(dj.mandato)}.</p>` : '');
      }
      // barras do herói animam quando aparecem na tela
      const bars = $('.bars');
      if (bars) { if ('IntersectionObserver' in window) { const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { bars.classList.add('in'); io.disconnect(); } }, { threshold: 0.2 }); io.observe(bars); } else bars.classList.add('in'); }
    },

    async noticias() {
      const [nj, aq] = await Promise.all([getJSON('data/noticias.json', { itens: [] }), arquivo()]);
      const all = nj.itens.concat(aq.itens).filter((n) => n.publicado !== false).sort((a, b) => b.data.localeCompare(a.data));
      const cats = [...new Set(all.map((n) => n.categoria))].sort((a, b) => a.localeCompare(b, 'pt'));
      const years = [...new Set(all.map((n) => n.data.slice(0, 4)))].sort().reverse();
      const f = $('#filters'), list = $('#news-list'), more = $('#more');
      let cat = '', year = '', q = '', shown = 12;
      f.innerHTML = `<button type="button" data-c="" aria-pressed="true">Todas</button>${cats.map((c) => `<button type="button" data-c="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}
        <select aria-label="Ano" id="year"><option value="">Todos os anos</option>${years.map((y) => `<option>${y}</option>`).join('')}</select>
        <input type="search" id="q" placeholder="Buscar matéria" aria-label="Buscar matéria">`;
      function draw() {
        const res = all.filter((n) => (!cat || n.categoria === cat) && (!year || n.data.startsWith(year)) && (!q || norm(n.titulo + ' ' + (n.resumo || '')).includes(norm(q))));
        $('#count').textContent = res.length + (res.length === 1 ? ' matéria' : ' matérias');
        list.innerHTML = res.slice(0, shown).map((n) => card(n)).join('') || '<p class="empty-state">Nenhuma matéria encontrada com esses filtros.</p>';
        more.hidden = res.length <= shown;
      }
      f.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; shown = 12; f.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); });
      $('#year').addEventListener('change', (e) => { year = e.target.value; shown = 12; draw(); });
      let t; $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { q = e.target.value.trim(); shown = 12; draw(); }, 200); });
      more.addEventListener('click', () => { shown += 12; draw(); });
      draw();
    },

    async noticia() {
      const id = new URLSearchParams(location.search).get('id');
      const root = $('#article');
      const nj = await getJSON('data/noticias.json', { itens: [] });
      let n = nj.itens.find((x) => x.id === id && x.publicado !== false), pacote = null;
      if (id && !n) { const aq = await arquivo(); n = aq.itens.find((x) => x.id === id); if (n) pacote = aq.pacotes[n.pacote]; }
      if (!id || !n) { root.innerHTML = '<div class="container"><h1>Matéria não encontrada</h1><p>O endereço pode estar incorreto ou a matéria foi removida.</p><a class="btn" href="noticias.html">Ver todas as notícias</a></div>'; document.title = 'Matéria não encontrada — Jovem Interativo'; return; }
      let body = '';
      try {
        if (pacote) { const pj = await getJSON('data/arquivo/' + pacote + '.json', {}); body = pj[n.id] || ''; }
        else { const r = await fetch('data/noticias/' + encodeURIComponent(n.id) + '.html', { cache: 'no-cache' }); body = r.ok ? await r.text() : ''; }
      } catch (e) { /* mantém vazio */ }
      document.title = n.titulo + ' — Jovem Interativo';
      const setMeta = (sel, val) => { const m = $(sel); if (m) m.setAttribute('content', val); };
      if (!n.resumo && body) n.resumo = (new DOMParser().parseFromString('<body>' + body, 'text/html').body.textContent || '').trim().slice(0, 160);
      setMeta('meta[name="description"]', n.resumo || n.titulo); setMeta('meta[property="og:title"]', n.titulo); setMeta('meta[property="og:description"]', n.resumo || '');
      const url = location.href;
      root.innerHTML = `<div class="container"><article ${catAttr(n.categoria)}>
        <header><p class="cat" style="font-weight:700;color:var(--c-ink,var(--pink-ink));margin:0 0 .6rem">${esc(n.categoria)}</p><h1>${esc(n.titulo)}</h1>
        <p class="meta"><time datetime="${esc(n.data)}">${fmtDate(n.data)}</time></p></header>
        ${n.imagem && !body.includes(n.imagem) ? `<img class="cover" src="${esc(n.imagem)}" alt="">` : ''}
        <div class="prose">${sanitize(body) || '<p>Esta matéria não tem texto.</p>'}</div>
        ${n.acervo ? `<p class="note">Matéria do acervo, publicada originalmente no portal Jovem Interativo em ${fmtDate(n.data)}. As informações refletem aquela data.</p>` : ''}
        <div class="share"><a class="btn btn--sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(n.titulo + ' ' + url)}">Compartilhar no WhatsApp</a><a class="btn btn--sm btn--ghost" href="noticias.html">Todas as notícias</a></div></article></div>`;
    },

    async eventos(cfg) {
      const [ej, ea] = await Promise.all([getJSON('data/eventos.json', { itens: [] }), getJSON('data/eventos-arquivo.json', { itens: [] })]);
      const ev = splitEvents(ej.itens.concat(ea.itens));
      $('#ev-next').innerHTML = ev.next.length ? `<div class="ev-list">${ev.next.map(eventRow).join('')}</div>`
        : `<div class="empty-state"><p><strong>Nenhum evento agendado no momento.</strong> As novidades saem primeiro no Instagram do grupo.</p><a class="btn btn--sm" href="${esc(cfg.instagram)}" target="_blank" rel="noopener">Seguir ${esc(cfg.instagram_usuario)}</a></div>`;
      const byYear = {};
      ev.past.forEach((e) => { (byYear[e.data.slice(0, 4)] = byYear[e.data.slice(0, 4)] || []).push(e); });
      $('#ev-past').innerHTML = Object.keys(byYear).sort().reverse().map((y, i) => `<details class="year-d"${i < 2 ? ' open' : ''}><summary><h3 class="year-h">${y} <small>${byYear[y].length} ${byYear[y].length === 1 ? 'evento' : 'eventos'}</small></h3></summary><div class="ev-list">${byYear[y].map(eventRow).join('')}</div></details>`).join('') || '<p>Ainda não há eventos registrados.</p>';
    },

    async midia(cfg) {
      const mj = await getJSON('data/midia.json', {});
      $('#social').innerHTML = socialCards(cfg);
      const yt = $('#yt');
      if (mj.youtube_channel_id && /^UC[\w-]{20,}$/.test(mj.youtube_channel_id)) {
        yt.innerHTML = `<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/videoseries?list=UU${mj.youtube_channel_id.slice(2)}" title="Vídeos recentes da TV Jovem Interativo" allowfullscreen loading="lazy"></iframe></div>`;
      } else if ((mj.videos || []).length) {
        yt.innerHTML = `<div class="videos">${videoTiles(mj.videos)}</div>`; armVideos(yt);
      } else {
        yt.innerHTML = `<div class="empty-state"><p>Todos os vídeos ficam no canal do YouTube.</p><a class="btn btn--sm" href="${esc(cfg.youtube)}" target="_blank" rel="noopener">Abrir o canal</a></div>`;
      }
      const ig = $('#ig');
      const posts = instaTiles(mj.instagram || []);
      ig.innerHTML = posts ? `<div class="ig-posts">${posts}</div>` : `<div class="empty-state"><p>As publicações mais recentes estão no perfil ${esc(cfg.instagram_usuario)}.</p><a class="btn btn--sm" href="${esc(cfg.instagram)}" target="_blank" rel="noopener">Abrir o Instagram</a></div>`;
    },

    contato(cfg) {
      const form = $('#form'); if (!form) return;
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const d = new FormData(form);
        const msg = `Olá! Sou ${d.get('nome')}.\n${d.get('mensagem')}\n\nRetorno: ${d.get('contato')}`;
        window.open(waLink(cfg, msg), '_blank', 'noopener');
      });
      const mail = $('#mailto'); if (mail) mail.addEventListener('click', () => {
        const d = new FormData(form);
        location.href = `mailto:${cfg.email}?subject=${encodeURIComponent('Contato pelo site — ' + (d.get('nome') || ''))}&body=${encodeURIComponent((d.get('mensagem') || '') + '\n\nRetorno: ' + (d.get('contato') || ''))}`;
      });
    }
  };

  window.JI = { esc, sanitize, fmtDate, getJSON };

  (async function init() {
    const cfg = await getJSON('data/config.json', {});
    buildChrome(cfg);
    document.querySelectorAll('[data-cfg]').forEach((el) => { const v = cfg[el.dataset.cfg]; if (v) { el.textContent = v; if (el.tagName === 'A') el.href = (el.dataset.scheme || '') + v; } });
    document.querySelectorAll('[data-wa]').forEach((el) => { el.href = waLink(cfg); if (cfg.telefone) el.textContent = cfg.telefone; });
    document.querySelectorAll('[data-link]').forEach((el) => { if (cfg[el.dataset.link]) el.href = cfg[el.dataset.link]; });
    const run = pages[document.body.dataset.page];
    if (run) { try { await run(cfg); } catch (e) { console.error(e); } }
  })();
})();
