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
