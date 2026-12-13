#!/usr/bin/env python3
"""Atualiza data/youtube.json e data/instagram.json (roda no GitHub Actions, só biblioteca padrão).

YouTube  : não precisa de chave. Descobre o ID do canal pelo @ e lê o feed RSS público.
Instagram: usa a API oficial da Meta (Graph API). Precisa dos segredos IG_USER_ID e IG_TOKEN.
           - post mais recente da própria conta  -> /{id}/media
           - último post das igrejas             -> business_discovery (só perfis comerciais/de criador)
As imagens são baixadas para assets/ig/ (os links da Meta expiram em poucos dias).
Se algo falhar, o dado anterior é mantido."""
import os, re, json, hashlib, sys, urllib.request, urllib.parse, urllib.error
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRAPH_FB = 'https://graph.facebook.com/v21.0'
GRAPH_IG = 'https://graph.instagram.com/v21.0'   # tokens gerados em "API do Instagram com login do Instagram" (começam com IG)
GRAPH = GRAPH_FB
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36', 'Accept-Language': 'pt-BR,pt;q=0.9', 'Cookie': 'CONSENT=YES+1; SOCS=CAI'}

def http_get(url, headers=None):
    req = urllib.request.Request(url, headers=headers or UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read()

def load(path, default):
    try:
        return json.load(open(os.path.join(ROOT, path), encoding='utf-8'))
    except Exception:
        return default

def save(path, data):
    with open(os.path.join(ROOT, path), 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1); f.write('\n')

def agora():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

# ---------------- YouTube ----------------
def youtube(cfg, midia):
    old = load('data/youtube.json', {'videos': []})
    try:
        cid = (midia.get('youtube_channel_id') or old.get('canal_id') or '').strip()
        if not re.fullmatch(r'UC[\w-]{22}', cid):
            html = http_get(cfg['youtube']).decode('utf-8', 'ignore')
            m = (re.search(r'"channelId":"(UC[\w-]{22})"', html) or re.search(r'"externalId":"(UC[\w-]{22})"', html)
                 or re.search(r'youtube\.com/channel/(UC[\w-]{22})', html) or re.search(r'channel_id=(UC[\w-]{22})', html))
            if not m:
                raise RuntimeError('ID do canal não encontrado na página')
            cid = m.group(1)
        xml = http_get('https://www.youtube.com/feeds/videos.xml?channel_id=' + cid)
        ns = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015'}
        vids = []
        for e in ET.fromstring(xml).findall('a:entry', ns)[:6]:
            vids.append({'id': e.findtext('yt:videoId', namespaces=ns), 'titulo': (e.findtext('a:title', namespaces=ns) or '').strip(),
                         'publicado': (e.findtext('a:published', namespaces=ns) or '')[:19]})
        if not vids:
            raise RuntimeError('feed sem vídeos')
        save('data/youtube.json', {'atualizado': agora(), 'canal_id': cid, 'videos': vids})
        print('YouTube OK:', vids[0]['titulo'])
    except Exception as e:
        print('YouTube: falhou, mantendo dados anteriores ->', e)

# ---------------- Instagram ----------------
def baixar_imagem(url, permalink):
    nome = hashlib.sha1(permalink.encode()).hexdigest()[:14] + '.jpg'
    destino = os.path.join(ROOT, 'assets', 'ig', nome)
    if not os.path.exists(destino):
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        with open(destino, 'wb') as f:
            f.write(http_get(url, {'User-Agent': UA['User-Agent']}))
    return 'assets/ig/' + nome

def post_from(m):
    url = m.get('thumbnail_url') if m.get('media_type') == 'VIDEO' else m.get('media_url')
    url = url or m.get('thumbnail_url') or m.get('media_url')
    if not url or not m.get('permalink'):
        return None
    return {'permalink': m['permalink'], 'imagem': baixar_imagem(url, m['permalink']),
            'legenda': (m.get('caption') or '').strip()[:600], 'data': (m.get('timestamp') or '')[:19]}

class GraphError(Exception):
    pass

def graph(path, params):
    try:
        return json.loads(http_get(GRAPH + path + '?' + urllib.parse.urlencode(params), {'User-Agent': 'ji-site'}))
    except urllib.error.HTTPError as e:
        try:
            err = json.loads(e.read().decode('utf-8', 'ignore')).get('error', {})
            msg = '%s (código %s, subcódigo %s)' % (err.get('message', ''), err.get('code'), err.get('error_subcode'))
        except Exception:
            msg = 'sem detalhes'
        raise GraphError('HTTP %s: %s' % (e.code, msg))

def instagram(cfg, igrejas):
    global GRAPH
    uid, token = os.environ.get('IG_USER_ID', '').strip(), os.environ.get('IG_TOKEN', '').strip()
    if token.startswith('IG'):
        GRAPH = GRAPH_IG          # token do login do Instagram: o ID é opcional, usamos "me"
        uid = uid or 'me'
        print('Instagram: usando graph.instagram.com (token do login do Instagram)')
    if not (uid and token):
        print('Instagram: segredos IG_USER_ID/IG_TOKEN ausentes, pulando.')
        return
    old = load('data/instagram.json', {'proprio': None, 'igrejas': []})
    campos = 'caption,media_type,media_url,thumbnail_url,permalink,timestamp'
    novo = {'atualizado': agora(), 'proprio': old.get('proprio'), 'igrejas': []}
    try:
        r = graph('/%s/media' % uid, {'fields': campos, 'limit': 1, 'access_token': token})
        p = post_from(r['data'][0]) if r.get('data') else None
        if p:
            p['usuario'] = cfg.get('instagram_usuario', '')
            novo['proprio'] = p
        print('Instagram próprio OK' if p else 'Instagram próprio: nenhuma mídia retornada')
    except Exception as e:
        print('Instagram próprio: FALHOU, mantendo anterior ->', e)
    antigos = {c['usuario'].lower(): c for c in old.get('igrejas', [])}
    for ch in igrejas.get('itens', []):
        u = ch.get('usuario', '')
        if not re.fullmatch(r'[\w.]{1,30}', u):
            continue
        entrada = {'usuario': u, 'nome': ch.get('nome', ''), 'status': 'ok', 'posts': []}
        try:
            campo = 'business_discovery.username(%s){username,name,media.limit(3){%s}}' % (u, campos)
            r = graph('/%s' % uid, {'fields': campo, 'access_token': token})
            midias = ((r.get('business_discovery') or {}).get('media') or {}).get('data', [])
            entrada['posts'] = [p for p in (post_from(m) for m in midias[:2]) if p]
            if not entrada['posts']:
                entrada['status'] = 'sem_posts'
            print('Igreja @%s: %d post(s)' % (u, len(entrada['posts'])))
        except GraphError as e:
            entrada['status'] = 'nao_acessivel'
            if u.lower() in antigos and antigos[u.lower()].get('posts'):
                entrada['posts'] = antigos[u.lower()]['posts']  # mantém o último post bom
            print('Igreja @%s: a Meta recusou ->' % u, e)
        except Exception as e:
            entrada['status'] = 'erro'
            if u.lower() in antigos:
                entrada['posts'] = antigos[u.lower()].get('posts', [])
            print('Igreja @%s: erro ->' % u, e)
        novo['igrejas'].append(entrada)
    save('data/instagram.json', novo)
    # remove imagens que não são mais usadas
    usadas = {os.path.basename(p['imagem']) for p in ([novo['proprio']] if novo['proprio'] else []) + [x for c in novo['igrejas'] for x in c['posts']]}
    pasta = os.path.join(ROOT, 'assets', 'ig')
    if os.path.isdir(pasta):
        for f in os.listdir(pasta):
            if f.endswith('.jpg') and f not in usadas:
                os.remove(os.path.join(pasta, f))

if __name__ == '__main__':
    cfg, midia, igrejas = load('data/config.json', {}), load('data/midia.json', {}), load('data/igrejas.json', {'itens': []})
    youtube(cfg, midia)
    instagram(cfg, igrejas)
