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

## Instagram e YouTube automáticos (primeira seção da página inicial)
A seção do topo mostra o último post do Instagram (com legenda), o último vídeo do YouTube e um carrossel com o último post das igrejas cadastradas. Como o site é estático, quem busca esses dados é o GitHub Actions (`.github/workflows/atualizar-redes.yml`), a cada 6 horas e sempre que você salva a lista de igrejas no painel. O resultado vai para `data/youtube.json` e `data/instagram.json`.

**YouTube** funciona sem configurar nada (usa o feed público do canal).

**Instagram** exige uma configuração única na Meta, porque o Instagram não libera posts sem a API oficial:
1. O Instagram `@joveminterativo` precisa ser conta **Profissional** (comercial ou criador) e estar ligado a uma Página do Facebook.
2. Em developers.facebook.com, crie um app (tipo Empresa), adicione o produto *Instagram Graph API* e gere um **token de longa duração** com as permissões `instagram_basic`, `pages_show_list` e `pages_read_engagement`. Anote também o **ID da conta do Instagram**.
3. No GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Crie `IG_USER_ID` (o ID) e `IG_TOKEN` (o token).
4. Em **Actions → Atualizar Instagram e YouTube → Run workflow**, rode uma vez para testar.

Limites que a Meta impõe: o último post das igrejas só pode ser lido de perfis **comerciais ou de criador**; perfis pessoais aparecem no carrossel como cartão com link para o perfil. Enquanto o token não existir, o Instagram do topo mostra o primeiro link colado na aba *Vídeos e Instagram* do painel (ou um botão para o perfil).

As igrejas são cadastradas na aba **Igrejas** do painel (`data/igrejas.json`). A diretoria exibida na página inicial fica em `data/diretoria.json` (sem CPF, em respeito à LGPD).
