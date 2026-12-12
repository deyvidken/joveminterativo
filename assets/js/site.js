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

  /* ---------- páginas ---------- */
  const pages = {
    async home(cfg) {
      const [nj, ej, mj] = await Promise.all([getJSON('data/noticias.json', { itens: [] }), getJSON('data/eventos.json', { itens: [] }), getJSON('data/midia.json', {})]);
      // notícias
      const all = nj.itens.filter((n) => n.publicado !== false).sort((a, b) => b.data.localeCompare(a.data));
      const box = $('#home-news');
      if (box && all.length) {
        const fresh = (Date.now() - new Date(all[0].data).getTime()) < 400 * 864e5;
        $('#home-news-title').textContent = fresh ? 'Últimas notícias' : 'Do acervo do portal';
        $('#home-news-sub').textContent = fresh ? 'O que está acontecendo no Jovem Interativo.' : 'O portal registra a vida dos jovens cristãos de Sergipe desde 2006. Leia o que já publicamos.';
        const first = all.find((n) => n.destaque) || all[0];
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
      // mídia
      const sc = $('#home-social'); if (sc) sc.innerHTML = socialCards(cfg);
      const vids = (mj.videos || []).slice(0, 3);
      const vb = $('#home-videos');
      if (vb && vids.length) { vb.innerHTML = videoTiles(vids); armVideos(vb); }
    },

    async noticias() {
      const nj = await getJSON('data/noticias.json', { itens: [] });
      const all = nj.itens.filter((n) => n.publicado !== false).sort((a, b) => b.data.localeCompare(a.data));
      const cats = [...new Set(all.map((n) => n.categoria))].sort((a, b) => a.localeCompare(b, 'pt'));
      const years = [...new Set(all.map((n) => n.data.slice(0, 4)))].sort().reverse();
      const f = $('#filters'), list = $('#news-list'), more = $('#more');
      let cat = '', year = '', q = '', shown = 12;
      f.innerHTML = `<button type="button" data-c="" aria-pressed="true">Todas</button>${cats.map((c) => `<button type="button" data-c="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}
        <select aria-label="Ano" id="year"><option value="">Todos os anos</option>${years.map((y) => `<option>${y}</option>`).join('')}</select>
        <input type="search" id="q" placeholder="Buscar matéria" aria-label="Buscar matéria">`;
      const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      function draw() {
        const res = all.filter((n) => (!cat || n.categoria === cat) && (!year || n.data.startsWith(year)) && (!q || norm(n.titulo + ' ' + n.resumo).includes(norm(q))));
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
      const n = nj.itens.find((x) => x.id === id && x.publicado !== false);
      if (!id || !n) { root.innerHTML = '<div class="container"><h1>Matéria não encontrada</h1><p>O endereço pode estar incorreto ou a matéria foi removida.</p><a class="btn" href="noticias.html">Ver todas as notícias</a></div>'; document.title = 'Matéria não encontrada — Jovem Interativo'; return; }
      let body = '';
      try { const r = await fetch('data/noticias/' + encodeURIComponent(n.id) + '.html', { cache: 'no-cache' }); body = r.ok ? await r.text() : ''; } catch (e) { /* mantém vazio */ }
      document.title = n.titulo + ' — Jovem Interativo';
      const setMeta = (sel, val) => { const m = $(sel); if (m) m.setAttribute('content', val); };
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
      const ej = await getJSON('data/eventos.json', { itens: [] });
      const ev = splitEvents(ej.itens);
      $('#ev-next').innerHTML = ev.next.length ? `<div class="ev-list">${ev.next.map(eventRow).join('')}</div>`
        : `<div class="empty-state"><p><strong>Nenhum evento agendado no momento.</strong> As novidades saem primeiro no Instagram do grupo.</p><a class="btn btn--sm" href="${esc(cfg.instagram)}" target="_blank" rel="noopener">Seguir ${esc(cfg.instagram_usuario)}</a></div>`;
      const byYear = {};
      ev.past.forEach((e) => { (byYear[e.data.slice(0, 4)] = byYear[e.data.slice(0, 4)] || []).push(e); });
      $('#ev-past').innerHTML = Object.keys(byYear).sort().reverse().map((y) => `<h3 class="year-h">${y}</h3><div class="ev-list">${byYear[y].map(eventRow).join('')}</div>`).join('') || '<p>Ainda não há eventos registrados.</p>';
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
    document.querySelectorAll('[data-link]').forEach((el) => { if (cfg[el.dataset.link]) el.href = cfg[el.dataset.link]; });
    const run = pages[document.body.dataset.page];
    if (run) { try { await run(cfg); } catch (e) { console.error(e); } }
  })();
})();
