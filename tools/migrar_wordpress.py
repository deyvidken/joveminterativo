#!/usr/bin/env python3
"""Migra o acervo do WordPress (XML de 2011) para os arquivos JSON/HTML do novo portal.
Uso: python3 tools/migrar_wordpress.py caminho/do/export.xml pasta_com_imagens_antigas
(Já foi executado uma vez; guardado aqui apenas como registro.)"""
import re, os, sys, json, shutil, unicodedata, html
from lxml import etree
from bs4 import BeautifulSoup, Comment

XML = sys.argv[1]; OLD = sys.argv[2]; OUT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ns = {'wp': 'http://wordpress.org/export/1.1/', 'content': 'http://purl.org/rss/1.0/modules/content/',
      'excerpt': 'http://wordpress.org/export/1.1/excerpt/'}

def slugify(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:70] or 'materia'

local = {}
for r, _, fs in os.walk(OLD):
    for f in fs:
        if f.lower().endswith(('.jpg', '.jpeg', '.png', '.gif')) and 'img_aviso' not in r:
            local.setdefault(f.lower(), os.path.join(r, f))

ALLOWED = {'p','br','strong','em','u','h2','h3','h4','ul','ol','li','blockquote','a','img','figure','figcaption','table','thead','tbody','tr','td','th','iframe'}

def clean(raw, used_imgs):
    raw = re.sub(r'<!--\[if.*?<!\[endif\]-->', '', raw or '', flags=re.S)
    raw = re.sub(r'<!--.*?-->', '', raw, flags=re.S)
    raw = re.sub(r'\[/?(caption|gallery|nggallery|album)[^\]]*\]', '', raw)
    raw = re.sub(r'\[if [^\]]*\]|\[endif\]', '', raw)
    if '<p' not in raw.lower():
        paras = [p.strip() for p in re.split(r'\n\s*\n', raw) if p.strip()]
        raw = ''.join('<p>%s</p>' % p.replace('\n', '<br>') for p in paras)
    soup = BeautifulSoup(raw, 'lxml')
    for c in soup.find_all(string=lambda t: isinstance(t, Comment)): c.extract()
    for t in soup.find_all(['style', 'script', 'object', 'embed', 'meta', 'link', 'xml', 'o:p']): t.decompose()
    for t in list(soup.find_all(True)):
        if t.name in ('html', 'body'): t.unwrap(); continue
        if t.name == 'b': t.name = 'strong'
        if t.name == 'i': t.name = 'em'
        if t.name in ('h1', 'h5', 'h6'): t.name = 'h3'
        if t.name == 'iframe':
            src = t.get('src', '')
            if 'youtube.com/embed' in src or 'player.vimeo.com' in src:
                t.attrs = {'src': src, 'allowfullscreen': '', 'loading': 'lazy'}; continue
            t.decompose(); continue
        if t.name == 'img':
            src = (t.get('src') or '').split('?')[0]
            b = os.path.basename(src).lower()
            if b in local:
                dest = 'assets/img/acervo/' + b
                if not os.path.exists(os.path.join(OUT, dest)):
                    shutil.copy(local[b], os.path.join(OUT, dest))
                used_imgs.append(dest)
                t.attrs = {'src': dest, 'alt': t.get('alt', ''), 'loading': 'lazy'}
            else:
                t.decompose()
            continue
        if t.name not in ALLOWED:
            t.unwrap(); continue
        keep = {}
        if t.name == 'a' and t.get('href', '').strip().lower().startswith(('http', 'mailto:', '/', '#')):
            keep = {'href': t['href'].strip(), 'rel': 'noopener', 'target': '_blank'}
        t.attrs = keep
    for t in soup.find_all(['p', 'li', 'h2', 'h3', 'h4', 'strong', 'em', 'u', 'a', 'blockquote']):
        if not t.get_text(strip=True) and not t.find(['img', 'iframe']): t.decompose()
    root = soup.body if soup.body else soup
    # agrupa texto/inline solto no topo em parágrafos
    INLINE = {'strong', 'em', 'u', 'a', 'br'}
    run, new = [], []
    def flush():
        txt = ''.join(str(x) for x in run).strip()
        if BeautifulSoup(txt, 'lxml').get_text(strip=True):
            for para in re.split(r'\n\s*\n', txt):
                if para.strip(): new.append('<p>%s</p>' % para.strip().replace('\n', ' '))
        run.clear()
    for c in list(root.contents):
        if isinstance(c, str) or c.name in INLINE: run.append(c)
        else: flush(); new.append(str(c))
    flush()
    out = ''.join(new)
    out = re.sub(r'(&nbsp;|\xa0)+', ' ', out)
    out = re.sub(r'\n{2,}', '\n', out).strip()
    return out

tree = etree.parse(XML, etree.XMLParser(recover=True, huge_tree=True))
posts = [i for i in tree.xpath('//item')
         if i.findtext('wp:post_type', namespaces=ns) == 'post' and i.findtext('wp:status', namespaces=ns) == 'publish']

CAT_NAME = {'Técnologia': 'Tecnologia', 'Entrevista': 'Entrevistas'}
PRIORITY = ['Entrevista', 'Missões', 'Eventos', 'Esporte', 'Estudos', 'Namoro', 'Entretenimento', 'Sociedade', 'Política', 'Técnologia', 'Multimídia', 'Galeria de Fotos', 'Notícias']

itens, seen, eventos = [], set(), []
for p in posts:
    titulo = html.unescape((p.findtext('title') or '').strip())
    data = (p.findtext('wp:post_date', namespaces=ns) or '')[:10]
    cats = [c.text for c in p.findall('category') if c.get('domain') == 'category']
    cat = next((c for c in PRIORITY if c in cats), 'Notícias')
    imgs = []
    raw_c = p.findtext('content:encoded', namespaces=ns) or ''
    m = re.search(r'([A-Za-zÀ-ú ]+/[A-Z]{2})\s*\.\.\s*(\d\d)/(\d\d)/(\d\d)', raw_c)
    if m and 'nggallery' in raw_c:   # registro de evento (galeria de fotos, sem fotos migradas)
        eventos.append({'id': slugify(titulo), 'titulo': titulo, 'data': '20%s-%s-%s' % (m.group(4), m.group(3), m.group(2)),
                        'hora': '', 'local': m.group(1).strip(), 'descricao': '', 'imagem': '', 'link': '', 'publicado': True, 'acervo': True})
        continue
    corpo = clean(p.findtext('content:encoded', namespaces=ns), imgs)
    resumo = re.sub(r'\s+', ' ', BeautifulSoup(p.findtext('excerpt:encoded', namespaces=ns) or '', 'lxml').get_text(' ')).strip()
    if not BeautifulSoup(corpo, 'lxml').get_text(strip=True) and not imgs:
        continue   # sem conteúdo aproveitável
    if not resumo:
        resumo = re.sub(r'\s+', ' ', BeautifulSoup(corpo, 'lxml').get_text(' ')).strip()
    resumo = (resumo[:197].rsplit(' ', 1)[0] + '…') if len(resumo) > 200 else resumo
    slug = slugify(titulo) or 'materia'
    base, n = slug, 2
    while slug in seen: slug = f'{base}-{n}'; n += 1
    seen.add(slug)
    open(os.path.join(OUT, 'data/noticias', slug + '.html'), 'w', encoding='utf-8').write(corpo)
    itens.append({'id': slug, 'titulo': titulo, 'data': data, 'categoria': CAT_NAME.get(cat, cat),
                  'resumo': resumo, 'imagem': imgs[0] if imgs else '', 'destaque': False, 'publicado': cat != 'Política', 'acervo': True})

slug = 'novo-site-jovem-interativo'
open(os.path.join(OUT, 'data/noticias', slug + '.html'), 'w', encoding='utf-8').write('<p>O novo site está no ar para toda a comunidade cristã.</p>')
itens.append({'id': slug, 'titulo': 'Novo site Jovem Interativo', 'data': '2008-04-27', 'categoria': 'Notícias',
              'resumo': 'O novo site está no ar para toda a comunidade cristã.', 'imagem': '', 'destaque': False, 'publicado': True, 'acervo': True})

itens.sort(key=lambda x: x['data'], reverse=True)
json.dump({'itens': itens}, open(os.path.join(OUT, 'data/noticias.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(itens), 'matérias;', sum(1 for i in itens if i['imagem']), 'com imagem')

# eventos documentados nos materiais institucionais (apresentação ASCJI 2024 e Ministério da Justiça)
eventos += [
 {'id':'canta-lagarto-2012','titulo':'1ª edição do Canta Lagarto','data':'2012-12-08','hora':'','local':'Praça de Eventos Tanque Grande, Lagarto/SE','descricao':'Marcha da Praça da Caixa d\'Água até o Tanque Grande, com louvor do Ministério Filhos da Verdade e adoração com o Ministério Adoração Sem Limites (Maceió/AL).','imagem':'assets/img/fotos/canta-lagarto-multidao.jpg','link':'','publicado':True,'acervo':True},
 {'id':'blitz-a-favor-da-vida-lagarto-2011','titulo':'Blitz a Favor da Vida em Lagarto','data':'2011-12-19','hora':'','local':'Praça Filomeno Hora, Lagarto/SE','descricao':'Caminhada até a praça de eventos Tanque Grande, apresentações teatrais, musicais e palestras contra o crack, com estudantes de escolas municipais e estaduais.','imagem':'assets/img/fotos/blitz-lagarto-marcha.jpg','link':'','publicado':True,'acervo':True},
]
for e in eventos:   # corrige ano quando o título traz outro ano (ex.: 'Celebrai 2008' registrado como 2020)
    ym = re.search(r'(20\d\d)', e['titulo'])
    if ym and ym.group(1) != e['data'][:4] and not e.get('imagem'): e['data'] = ym.group(1) + e['data'][4:]
eventos.sort(key=lambda e: e['data'], reverse=True)
json.dump({'itens': eventos}, open(os.path.join(OUT, 'data/eventos.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(eventos), 'eventos no acervo')
