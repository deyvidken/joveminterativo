# Jovem Interativo — site institucional

Site responsivo para GitHub Pages. A página destaca a última publicação do Instagram e o vídeo mais recente do YouTube, apresenta a história institucional e a composição da ASCJI.

## Publicar no GitHub Pages

1. Extraia o ZIP e envie **todo o conteúdo** (incluindo as pastas ocultas `.github`, `scripts`, `data` e `assets`) para a raiz do repositório.
2. No GitHub, abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, branch `main` e pasta `/ (root)`.
4. Faça a configuração dos Secrets abaixo para habilitar a atualização automática das redes.

## Integração automática das redes

O workflow `.github/workflows/atualizar-redes.yml` consulta as APIs a cada seis horas e atualiza `data/latest.json`. Também pode ser executado manualmente em **Actions → Atualizar últimas publicações → Run workflow**.

### YouTube

1. Crie um projeto no Google Cloud Console e habilite **YouTube Data API v3**.
2. Crie uma chave de API e restrinja-a à YouTube Data API v3.
3. No repositório GitHub, abra **Settings → Secrets and variables → Actions → New repository secret**.
4. Crie `YOUTUBE_API_KEY` com a chave. O script resolve o canal pelo handle `@TvJovemInterativo` e recupera o último vídeo enviado.

### Instagram

A Meta não permite ler o feed de qualquer perfil público apenas com a URL. A integração oficial exige que o perfil do Jovem Interativo seja profissional (Business ou Creator), esteja associado a um app Meta com a permissão `instagram_business_basic` e tenha um token autorizado para leitura de mídia. A consulta é feita pelo endpoint `graph.instagram.com`.

1. Configure um app no Meta for Developers e habilite Instagram Graph API para a conta profissional do Jovem Interativo.
2. Obtenha o ID da conta profissional e um token de acesso válido com a permissão de leitura de mídia (`instagram_business_basic`).
3. Cadastre no GitHub os Secrets `INSTAGRAM_USER_ID` e `INSTAGRAM_ACCESS_TOKEN`.
4. Opcionalmente, cadastre a variável `META_GRAPH_VERSION` com uma versão Graph API ativa na sua aplicação. Se não cadastrar, o script usa `v24.0`; ajuste se o painel Meta indicar outra versão suportada.

**Importante:** não coloque tokens nem chaves de API diretamente no HTML ou em arquivos públicos do repositório. Os Secrets do GitHub mantêm as credenciais fora do código publicado. O site continuará exibindo os links oficiais caso a API ainda não esteja configurada.

## Composição institucional

A diretoria, o conselho fiscal e a assessoria foram transcritos do arquivo `Diretoria_ASCJI.txt` fornecido para o projeto. Os CPFs foram omitidos. Mandato indicado no documento: 08/07/2024 a 08/07/2029.

## Redes e contato

- Instagram: https://instagram.com/joveminterativo
- YouTube: https://www.youtube.com/@TvJovemInterativo
- WhatsApp: (79) 99827-8948
- E-mail: joveminterativo@msn.com
