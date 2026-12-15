/* Porta de entrada do painel (usuário e senha).
   Aviso honesto: em site estático isto é só uma trava de cortesia — o código fica visível
   para quem abrir o endereço. A proteção real é o token do GitHub, exigido para publicar. */
(function () {
  'use strict';
  var KEY = 'ji_gate';
  try { if (sessionStorage.getItem(KEY) === '1') return; } catch (e) { /* segue com a trava */ }
  var st = document.createElement('style');
  st.textContent = 'html.gl body > *:not(#gate){display:none!important}#gate{position:fixed;inset:0;display:grid;place-items:center;background:#1e1a19;font-family:Barlow,system-ui,sans-serif;padding:1rem}#gate form{background:#fff;max-width:380px;width:100%;padding:2rem;border-top:6px solid #dd1479}#gate h1{margin:0 0 .3rem;font-size:1.6rem}#gate p{margin:.2rem 0 1rem;color:#4b4442;font-size:.95rem}#gate label{display:block;font-weight:600;margin:.8rem 0 .25rem}#gate input{width:100%;padding:.65rem;font-size:1rem;border:1px solid #aaa}#gate button{margin-top:1.2rem;width:100%;padding:.8rem;font-size:1rem;font-weight:700;background:#dd1479;color:#fff;border:0;cursor:pointer}#gate .e{color:#b30d62;min-height:1.3em;margin:.8rem 0 0;font-weight:600}#gate small{display:block;margin-top:1rem;color:#6f6866}';
  document.head.appendChild(st);
  document.documentElement.classList.add('gl');
  function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function unhex(s) { var a = new Uint8Array(s.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(s.substr(i * 2, 2), 16); return a; }
  document.addEventListener('DOMContentLoaded', function () {
    var g = document.createElement('div'); g.id = 'gate';
    g.innerHTML = '<form autocomplete="off"><h1>Painel do Jovem Interativo</h1><p>Entre com o usuário e a senha da equipe.</p><label for="gu">Usuário</label><input id="gu" autocomplete="username" required><label for="gp">Senha</label><input id="gp" type="password" autocomplete="current-password" required><button type="submit">Entrar</button><p class="e" role="alert"></p><small>Esqueceu a senha? Quem administra o repositório redefine com <code>tools/definir_senha_admin.py</code>.</small></form>';
    document.body.appendChild(g);
    var f = g.querySelector('form'), e = g.querySelector('.e');
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); e.textContent = 'Verificando…';
      fetch('acesso.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (a) {
        var u = g.querySelector('#gu').value.trim(), p = g.querySelector('#gp').value;
        return crypto.subtle.importKey('raw', new TextEncoder().encode(u.toLowerCase() + '\n' + p), 'PBKDF2', false, ['deriveBits'])
          .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(a.sal), iterations: a.iteracoes }, k, 256); })
          .then(function (b) { return hex(b) === a.hash && u.toLowerCase() === String(a.usuario).toLowerCase(); });
      }).then(function (ok) {
        if (!ok) { e.textContent = 'Usuário ou senha incorretos.'; return; }
        try { sessionStorage.setItem(KEY, '1'); } catch (x) { /* ignora */ }
        document.documentElement.classList.remove('gl'); g.remove();
      }).catch(function () { e.textContent = 'Não foi possível verificar agora. Tente de novo.'; });
    });
    g.querySelector('#gu').focus();
  });
})();
