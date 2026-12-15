#!/usr/bin/env python3
"""Importa o acervo do WordPress 2011 (dump .sql) para o site estático.

Uso:  python3 tools/importar_dump_sql.py caminho/do/dump.sql

Gera (sem tocar em noticias.json, eventos.json, igrejas.json, config.json...):
  data/arquivo/indice.json      lista leve de todas as matérias do acervo
  data/arquivo/recentes.json    as matérias mais recentes, com resumo (home)
  data/arquivo/aNNN.json        pacotes de textos (até ~140 KB cada)
  data/eventos-arquivo.json     eventos antigos (agenda e galerias)
  data/versiculos.json          versículos do dia (Bíblia do próprio dump)
Só biblioteca padrão do Python. Política partidária é descartada (LGPD/neutralidade).
"""
import sys, os, re, json, html, unicodedata, datetime
from html.parser import HTMLParser
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sqldump import rows

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(RAIZ, 'data')
LIM_PACOTE = 140_000
MIN_TEXTO = 220

def norm(s):
    s = unicodedata.normalize('NFD', s or '')
    return re.sub(r'[^a-z0-9]+', ' ', ''.join(c for c in s if not unicodedata.combining(c)).lower()).strip()

def slug(s):
    return re.sub(r'\s+', '-', norm(s))[:80].strip('-') or 'materia'

def fix(s):
    return (s or '').replace("\\'", "'").replace('\\"', '"')

# ---------- limpeza do HTML ----------
PERMITE = {'p','br','strong','em','u','h2','h3','h4','ul','ol','li','blockquote','a','table','thead','tbody','tr','td','th'}
RENOME = {'b':'strong','i':'em','h1':'h2','h5':'h4','h6':'h4','th':'td'}
IGNORA = {'script','style','noscript','object','embed','form','select','textarea','button','head','title'}
YT = re.compile(r'^(?:https?:)?//(?:www\.)?youtube(?:-nocookie)?\.com/embed/([\w-]{11})')

class Limpa(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.o, self.skip, self.pilha = [], 0, []
    def handle_starttag(self, t, a):
        if t in IGNORA: self.skip += 1; return
        if self.skip: return
        a = dict(a)
        if t == 'iframe':
            m = YT.match(a.get('src') or '')
            if m: self.o.append('<iframe src="https://www.youtube-nocookie.com/embed/%s"></iframe>' % m.group(1))
            return
        t = RENOME.get(t, t)
        if t not in PERMITE: return
        if t == 'a':
            h = (a.get('href') or '').strip()
            if re.match(r'^https?://', h, re.I) and 'joveminterativo.com.br' not in h:
                self.o.append('<a href="%s">' % html.escape(h, quote=True)); self.pilha.append('a')
            else:
                self.pilha.append(None)
            return
        self.o.append('<%s>' % t if t != 'br' else '<br>'); self.pilha.append(t if t != 'br' else None)
        if t == 'br': self.pilha.pop()
    def handle_endtag(self, t):
        if t in IGNORA: self.skip = max(0, self.skip - 1); return
        if self.skip: return
        t = RENOME.get(t, t)
        if t == 'a':
            if self.pilha:
                x = self.pilha.pop()
                if x == 'a': self.o.append('</a>')
            return
        if t in PERMITE and t != 'br':
            while self.pilha:
                x = self.pilha.pop()
                if x == t: self.o.append('</%s>' % t); break
    def handle_data(self, d):
        if not self.skip: self.o.append(html.escape(d, quote=False))

def autop(s):
    if re.search(r'<p[\s>]', s, re.I): return s
    partes = [p.strip() for p in re.split(r'\n\s*\n', s.replace('\r', '')) if p.strip()]
    return ''.join('<p>%s</p>' % p.replace('\n', '<br>') for p in partes)

def limpa(raw):
    raw = fix(raw)
    raw = re.sub(r'<!--.*?-->', '', raw, flags=re.S)
    raw = re.sub(r'\[/?(?:caption|gallery|nggallery|embed|youtube|audio|video|playlist|wpaudio|smartslider\d*)[^\]]*\]', '', raw, flags=re.I)
    raw = autop(raw)
    p = Limpa(); p.feed(raw); p.close()
    out = ''.join(p.o)
    for _ in range(3):
        out = re.sub(r'<(p|strong|em|u|li|h[234]|blockquote)>(?:[\s\xa0]|<br>|&nbsp;)*+</\1>', '', out)
        out = re.sub(r'<a href="[^"]*">(?:[\s\xa0]|<br>|&nbsp;)*+</a>', '', out)
    out = re.sub(r'(?:<br>\s*+){3,}', '<br><br>', out)
    return out.strip()

def texto(h):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', h))).strip()

def resumo(h, n=170):
    t = texto(re.sub(r'<iframe.*?</iframe>', '', h))
    if len(t) <= n: return t
    return t[:n].rsplit(' ', 1)[0].rstrip(',;:.- ') + '…'

POL = re.compile(r'\b(pt|psdb|pmdb|mdb|psol|dem|pp|psb|pdt|prb|pl|pcdobr|dilma|lula|bolsonaro|temer|aécio|aecio|serra|marina silva|eleiç|eleic|candidat|prefeit|governador|senador|deputad|vereador|presidenci|campanha eleitoral|partido|petista|propina|mensal[aã]o|lava jato|impeachment)\b', re.I)

# ---------- principal ----------
def main(dump):
    existentes = json.load(open(os.path.join(DATA, 'noticias.json'), encoding='utf-8'))['itens']
    vistos_titulo = {norm(n['titulo']) for n in existentes}
    ids_usados = {n['id'] for n in existentes}

    tax = {r[0]: r[1] for r in rows(dump, 'wp_term_taxonomy') if r[2] == 'category'}
    termos = {r[0]: r[1] for r in rows(dump, 'wp_terms')}
    cats = {}
    for obj, tt, *_ in rows(dump, 'wp_term_relationships'):
        if tt in tax: cats.setdefault(obj, []).append(html.unescape(termos.get(tax[tt], '')))

    ORDEM = ['Entrevistas','Eventos','Música','Estudos','Missões','Esporte','Entretenimento','Curiosidades','Mundo','Sociedade','Notícias']
    MAPA = {'Entrevista': 'Entrevistas', 'Multimídia': 'Entretenimento', 'Brasil': 'Notícias', 'Religião': 'Notícias',
            'Direito e Justiça Social': 'Sociedade', 'A BÍBLIA RESPONDE': 'Estudos', 'CASAMENTO E VIDA A DOIS': 'Estudos',
            'A EDUCAÇÃO NA CONTEMPORANEIDADE E SUAS DIFERENTES ÁREAS': 'Estudos'}
    def categoria(l):
        l = [MAPA.get(c, c) for c in l]
        for c in ORDEM:
            if c in l: return c
        # o que sobrar são colunas de autores/séries (ex.: nome do colunista)
        return 'Colunas' if any(c and c.lower() not in ('uncategorized', 'sem categoria') for c in l) else 'Notícias'

    itens, desc = [], dict(politica=0, curto=0, repetido=0, rascunho=0)
    dup = set()
    for r in rows(dump, 'wp_posts'):
        if r[7] != 'publish' or r[20] != 'post' or r[10]: continue
        titulo = html.unescape(fix(r[5])).strip()
        if not titulo: continue
        lc = cats.get(r[0], [])
        if 'Política' in lc or POL.search(titulo):
            desc['politica'] += 1; continue
        k = norm(titulo)
        if k in vistos_titulo or k in dup:
            desc['repetido'] += 1; continue
        corpo = limpa(r[4])
        if len(texto(corpo)) < MIN_TEXTO and '<iframe' not in corpo:
            desc['curto'] += 1; continue
        dup.add(k)
        data = r[2][:10]
        i = slug(titulo)
        if i in ids_usados: i = i + '-' + data[:4]
        while i in ids_usados: i += '-x'
        ids_usados.add(i)
        itens.append(dict(id=i, titulo=titulo, data=data, categoria=categoria(lc), resumo=resumo(corpo), corpo=corpo))
    itens.sort(key=lambda n: (n['data'], n['id']), reverse=True)

    # pacotes de ~140 KB, em ordem cronológica
    os.makedirs(os.path.join(DATA, 'arquivo'), exist_ok=True)
    for f in os.listdir(os.path.join(DATA, 'arquivo')): os.remove(os.path.join(DATA, 'arquivo', f))
    pacotes, atual, tam, nome_pac = [], {}, 0, []
    def fecha():
        nonlocal atual, tam
        if not atual: return
        nome = 'a%03d' % (len(pacotes) + 1)
        with open(os.path.join(DATA, 'arquivo', nome + '.json'), 'w', encoding='utf-8') as f:
            json.dump(atual, f, ensure_ascii=False, separators=(',', ':'))
        pacotes.append(nome); atual, tam = {}, 0
    for n in itens:
        if tam + len(n['corpo']) > LIM_PACOTE: fecha()
        atual[n['id']] = n['corpo']; tam += len(n['corpo']) + 40; n['p'] = len(pacotes)
    fecha()
    cl = sorted({n['categoria'] for n in itens})
    indice = dict(gerado=datetime.date.today().isoformat(), pacotes=pacotes, categorias=cl,
                  itens=[[n['id'], n['data'], cl.index(n['categoria']), n['titulo'], n['p']] for n in itens])
    json.dump(indice, open(os.path.join(DATA, 'arquivo', 'indice.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    rec = [dict(id=n['id'], titulo=n['titulo'], data=n['data'], categoria=n['categoria'], resumo=n['resumo'], arquivo=True) for n in itens[:40]]
    json.dump(dict(itens=rec), open(os.path.join(DATA, 'arquivo', 'recentes.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

    eventos(dump)
    versiculos(dump)
    tot = sum(os.path.getsize(os.path.join(DATA, 'arquivo', f)) for f in os.listdir(os.path.join(DATA, 'arquivo')))
    print('matérias importadas:', len(itens), '| descartadas:', desc, '| pacotes:', len(pacotes), '| arquivo/: %.1f MB' % (tot / 1e6))

# ---------- eventos antigos ----------
MES = {m: i + 1 for i, m in enumerate(['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'])}
def data_texto(t):
    t = norm(t) if False else (t or '').lower()
    m = re.search(r'(\d{1,2})\s*(?:de\s*)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?[\s/,-]*(?:de\s*)?(20\d\d)', t)
    if m: return '%s-%02d-%02d' % (m.group(3), MES[m.group(2)], int(m.group(1)))
    m = re.search(r'(\d{1,2})[/.](\d{1,2})[/.](20\d\d|\d\d)\b', t)
    if m:
        y = int(m.group(3)); y += 2000 if y < 100 else 0
        if 1 <= int(m.group(2)) <= 12 and 1 <= int(m.group(1)) <= 31: return '%d-%02d-%02d' % (y, int(m.group(2)), int(m.group(1)))
    m = re.search(r'(\d{1,2})[-/]?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*[-/ ]+(20\d\d)', t)
    if m: return '%s-%02d-%02d' % (m.group(3), MES[m.group(2)], int(m.group(1)))
    return ''

def eventos(dump):
    live = json.load(open(os.path.join(DATA, 'eventos.json'), encoding='utf-8'))['itens']
    chaves = {(norm(e['titulo']), e['data']) for e in live}
    out, vistos = [], set(chaves)
    def add(titulo, data, local='', descr='', link=''):
        titulo = html.unescape(fix(titulo)).strip(); k = (norm(titulo), data)
        if not titulo or not data or k in vistos or not ('2006' <= data[:4] <= '2018'): return
        vistos.add(k)
        out.append(dict(id='arq-' + slug(titulo)[:40] + '-' + data, titulo=titulo, data=data, hora='', local=local.strip(), descricao=descr.strip()[:240], link='', publicado=True, acervo=True))
    for r in rows(dump, 'wp_aec_event'):
        local = ', '.join(x for x in [fix(r[12] or ''), fix(r[14] or '')] if x)
        add(r[2], r[3][:10], local, fix(r[10] or ''))
    for r in rows(dump, 'wp_simple_events'):
        add(r[3], datetime.datetime.fromtimestamp(r[1], datetime.timezone.utc).strftime('%Y-%m-%d'), fix(r[6] or ''), fix(r[4] or ''))
    for r in rows(dump, 'wp_ngg_gallery'):
        dd = data_texto(r[5] or '') or data_texto(r[4] or '')
        if not dd: continue
        loc = re.match(r'\s*([A-Za-zÀ-ú .\']+?)\s*[/-]\s*([A-Z]{2})\b', r[5] or '')
        add(r[4], dd, (loc.group(1).strip().title() + '/' + loc.group(2)) if loc else '')
    out.sort(key=lambda e: e['data'], reverse=True)
    json.dump(dict(itens=out), open(os.path.join(DATA, 'eventos-arquivo.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('eventos antigos:', len(out))

# ---------- versículos ----------
LIVROS = ['Gênesis','Êxodo','Levítico','Números','Deuteronômio','Josué','Juízes','Rute','1 Samuel','2 Samuel','1 Reis','2 Reis','1 Crônicas','2 Crônicas','Esdras','Neemias','Ester','Jó','Salmos','Provérbios','Eclesiastes','Cantares','Isaías','Jeremias','Lamentações','Ezequiel','Daniel','Oseias','Joel','Amós','Obadias','Jonas','Miqueias','Naum','Habacuque','Sofonias','Ageu','Zacarias','Malaquias','Mateus','Marcos','Lucas','João','Atos','Romanos','1 Coríntios','2 Coríntios','Gálatas','Efésios','Filipenses','Colossenses','1 Tessalonicenses','2 Tessalonicenses','1 Timóteo','2 Timóteo','Tito','Filemom','Hebreus','Tiago','1 Pedro','2 Pedro','1 João','2 João','3 João','Judas','Apocalipse']
AB = {'Gn':1,'Êx':2,'Ex':2,'Dt':5,'Js':6,'1Sm':9,'2Cr':14,'Ne':16,'Jó':18,'Sl':19,'Pv':20,'Ec':21,'Is':23,'Jr':24,'Lm':25,'Ez':26,'Dn':27,'Jl':29,'Mq':33,'Na':34,'Hc':35,'Sf':36,'Ml':39,'Mt':40,'Mc':41,'Lc':42,'Jo':43,'At':44,'Rm':45,'1Co':46,'2Co':47,'Gl':48,'Ef':49,'Fp':50,'Cl':51,'1Ts':52,'2Tm':55,'Hb':58,'Tg':59,'1Pe':60,'1Jo':62,'Ap':66,'Nm':4,'Lv':3,'Rt':8,'1Rs':11,'1Tm':54,'2Pe':61,'Jd':65,'Tt':56,'2Ts':53}
REFS = """Gn 1:1|Gn 28:15|Js 1:9|Dt 31:6|Dt 6:5|Ex 14:14|1Sm 16:7|2Cr 7:14|Ne 8:10|Jó 19:25|Sl 1:1-3|Sl 16:11|Sl 23:1-4|Sl 27:1|Sl 34:8|Sl 37:4-5|Sl 46:1|Sl 51:10|Sl 55:22|Sl 91:1-2|Sl 100:4|Sl 118:24|Sl 119:105|Sl 121:1-2|Sl 127:1|Sl 133:1|Sl 139:23-24|Sl 150:6|Pv 3:5-6|Pv 4:23|Pv 11:25|Pv 16:3|Pv 17:17|Pv 18:10|Pv 22:6|Pv 27:17|Ec 3:1|Is 26:3|Is 40:29-31|Is 41:10|Is 43:2|Is 53:5|Is 55:8-9|Jr 29:11|Jr 33:3|Lm 3:22-23|Dn 3:17-18|Jl 2:28|Mq 6:8|Na 1:7|Hc 3:17-18|Sf 3:17|Mt 5:14-16|Mt 5:9|Mt 6:33|Mt 7:7-8|Mt 11:28-30|Mt 18:20|Mt 19:26|Mt 22:37-39|Mt 28:19-20|Mc 9:23|Mc 10:27|Mc 16:15|Lc 1:37|Lc 6:31|Lc 11:9|Lc 12:34|Lc 18:27|Jo 1:12|Jo 3:16|Jo 8:12|Jo 8:32|Jo 10:10|Jo 11:25|Jo 13:34-35|Jo 14:6|Jo 14:27|Jo 15:5|Jo 15:13|Jo 16:33|At 1:8|At 2:38|At 4:12|At 16:31|Rm 1:16|Rm 5:8|Rm 8:1|Rm 8:28|Rm 8:31|Rm 8:38-39|Rm 10:9|Rm 12:1-2|Rm 12:12|Rm 12:21|Rm 15:13|1Co 10:13|1Co 13:4-7|1Co 13:13|1Co 15:58|1Co 16:13-14|2Co 4:16-18|2Co 5:7|2Co 5:17|2Co 9:7|2Co 12:9|Gl 2:20|Gl 5:22-23|Gl 6:9|Ef 2:8-9|Ef 3:20|Ef 4:32|Ef 6:10-11|Fp 1:6|Fp 3:13-14|Fp 4:4-7|Fp 4:8|Fp 4:13|Cl 3:23|Cl 3:12-14|1Ts 5:16-18|2Tm 1:7|2Tm 3:16-17|2Tm 4:7|Hb 4:12|Hb 11:1|Hb 11:6|Hb 12:1-2|Hb 13:5-6|Hb 13:8|Tg 1:2-4|Tg 1:5|Tg 4:7-8|1Pe 4:8|1Pe 5:7|1Jo 1:9|1Jo 4:8|1Jo 4:18|1Jo 4:19|Ap 3:20|Ap 21:4|Jo 21:17|Sl 8:3-4|Sl 19:1|Sl 25:4-5|Sl 30:5|Sl 32:8|Sl 40:1-3|Sl 62:1-2|Sl 73:26|Sl 84:10|Sl 90:12|Sl 103:1-5|Sl 107:1|Sl 113:3|Sl 126:5-6|Sl 145:18|Pv 15:1|Pv 19:21|Pv 21:2|Pv 31:25|Is 6:8|Is 9:6|Is 12:2|Is 54:17|Jr 17:7-8|Ez 36:26|Os 6:3|Am 5:24|Zc 4:6|Mt 4:4|Mt 6:25-26|Mt 9:37-38|Lc 9:23|Lc 15:7|Jo 4:24|Jo 6:35|Jo 17:3|1Co 2:9|1Co 6:19-20|2Co 3:17|Ef 1:3|Ef 5:1-2|Fp 2:3-4|Cl 1:16|2Tm 2:15|Tt 2:11-12|1Pe 2:9|Jd 1:24-25"""

def versiculos(dump):
    bib = {}
    for r in rows(dump, 'wp_arc'): bib[(r[1], r[2], r[3])] = r[4].strip()
    saida = []
    for ref in REFS.split('|'):
        m = re.match(r'(\d?[A-Za-zÀ-ú]+)\s+(\d+):(\d+)(?:-(\d+))?$', ref.replace(' ', ' ', 1).strip())
        ab, cap, v1, v2 = m.group(1), int(m.group(2)), int(m.group(3)), int(m.group(4) or m.group(3))
        if ab == 'Os': ab = 'Os'; livro = 28
        elif ab == 'Am': livro = 30
        elif ab == 'Zc': livro = 38
        else:
            if ab not in AB: ab2 = ab; raise SystemExit('abreviação desconhecida: ' + ab)
            livro = AB[ab]
        txt = ' '.join(bib[(livro, cap, v)] for v in range(v1, v2 + 1) if (livro, cap, v) in bib)
        if not txt: print('sem texto:', ref); continue
        ctx = [[v, bib[(livro, cap, v)]] for v in range(max(1, v1 - 3), v2 + 4) if (livro, cap, v) in bib and not (v1 <= v <= v2)]
        saida.append(dict(ref='%s %d:%d%s' % (LIVROS[livro - 1], cap, v1, '-%d' % v2 if v2 != v1 else ''), texto=txt, ctx=ctx))
    json.dump(dict(versao='Almeida Corrigida Fiel', itens=saida), open(os.path.join(DATA, 'versiculos.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('versículos:', len(saida))

if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    main(sys.argv[1])
