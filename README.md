# Portal Jovem Interativo

Site institucional estático (HTML + CSS + JS, sem build e sem servidor) da Associação Sócio-Cultural Jovem Interativo (ASCJI), Lagarto/SE.
Funciona direto no **GitHub Pages**.

## Publicar no GitHub Pages
1. Crie um repositório (ex.: `portal-joveminterativo`) ou use um existente e envie **todo o conteúdo desta pasta** para a raiz (branch `main`).
2. No GitHub: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**.
3. O site fica em `https://USUARIO.github.io/REPOSITORIO/`. Para usar domínio próprio (ex.: joveminterativo.com.br), configure em Settings → Pages → Custom domain.
4. Se usar domínio próprio, troque `SEU-DOMINIO` no `sitemap.xml`.

> Se o site ficar dentro de uma subpasta de um repositório que já tem outras coisas, copie a pasta inteira para lá, ative o Pages e use "Pasta do site" nas opções avançadas do painel.

## Painel de notícias e eventos
Acesse `/admin/` (ex.: `https://USUARIO.github.io/REPOSITORIO/admin/`). Entre com o repositório e um token do GitHub (passo a passo na aba **Ajuda** do painel). Tudo que você publica vira um commit no repositório e o site se atualiza em 1–2 minutos.

## Onde ficam os dados
| Arquivo | Conteúdo |
|---|---|
| `data/config.json` | CNPJ, endereço, e-mail, telefone/WhatsApp, links do Instagram e YouTube, presidente |
| `data/noticias.json` + `data/noticias/*.html` | Índice e texto de cada matéria |
| `data/eventos.json` | Agenda e eventos realizados (data futura = "próximo evento", automático) |
| `data/midia.json` | ID do canal do YouTube, vídeos e publicações do Instagram em destaque |

## Acervo migrado
`tools/migrar_wordpress.py` converteu o export do WordPress (2011) e o banco Access (`jovemsys.mdb`): 93 matérias de 2006–2010 (7 de política partidária ficam **ocultas**: veja `"publicado": false` em `data/noticias.json`) e 11 eventos datados. As fotos das matérias antigas não estavam no ZIP, por isso a maioria aparece sem imagem.

## Créditos
Fontes Barlow / Barlow Condensed (licença OFL), hospedadas em `assets/fonts`.

## Instagram, YouTube e igrejas (primeira seção da página inicial)
- **YouTube:** último vídeo do canal, automático (feed público, sem chave).
- **Instagram do grupo:** último post com legenda, automático. Exige a configuração única na Meta: segredos `IG_TOKEN` (e `IG_USER_ID`, se o token for do tipo `EAA…`) em Settings → Secrets and variables → Actions. O robô `.github/workflows/atualizar-redes.yml` roda a cada 6 horas e pode ser disparado em Actions → Run workflow.
- **Igrejas de Lagarto:** guia em carrossel. Cada cartão tem nome, mapa do Google, botão do Instagram e "Como chegar". Cadastre na aba **Igrejas** do painel: @ e nome (obrigatórios), endereço e foto/logo (opcionais, uma vez só). Não usa a API da Meta.
- A diretoria exibida na página inicial fica em `data/diretoria.json` (sem CPF, em respeito à LGPD).


## Acervo de 2011 (importado do banco WordPress)

- `tools/importar_dump_sql.py dump.sql` lê o dump (sem instalar MySQL) e gera, **sem alterar** `noticias.json`, `eventos.json`, `igrejas.json` etc.:
  `data/arquivo/` (índice leve + pacotes de ~140 KB abertos só quando alguém lê a matéria), `data/eventos-arquivo.json` e `data/versiculos.json`.
- Política partidária é descartada na importação; matérias com menos de 220 caracteres de texto também.
- A home mistura as 40 matérias mais novas do acervo com as do painel; a página Notícias busca em tudo.
- **Palavra para hoje** (ao lado dos próximos eventos): 189 versículos (Almeida Corrigida Fiel, do próprio banco), um por dia, igual para todos os visitantes.

## Painel /admin/ — usuário e senha

Há uma porta de entrada (`admin/gate.js` + `admin/acesso.json`, só o *hash* da senha, nunca a senha). Ela é uma **trava de cortesia**: num site estático o código é público. A proteção real é o token do GitHub, necessário para publicar. Para trocar a senha: `python3 tools/definir_senha_admin.py usuario` e enviar `admin/acesso.json`.
