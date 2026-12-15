#!/usr/bin/env python3
"""Define (ou troca) o usuário e a senha da porta de entrada do painel /admin/.

Uso:  python3 tools/definir_senha_admin.py joveminter
      (a senha é pedida no terminal e NÃO é gravada: só o "hash" vai para admin/acesso.json)

IMPORTANTE: num site estático (GitHub Pages) isso é só uma trava de cortesia,
que esconde o painel de quem entra por engano. A proteção de verdade é o token
do GitHub, necessário para publicar qualquer coisa. Veja o README.
"""
import sys, os, json, hashlib, secrets, getpass

def main():
    usuario = (sys.argv[1] if len(sys.argv) > 1 else input('Usuário: ')).strip()
    senha = os.environ.get('SENHA_ADMIN') or getpass.getpass('Nova senha: ')
    if len(senha) < 10:
        sys.exit('Use pelo menos 10 caracteres.')
    sal = secrets.token_hex(16); it = 310_000
    h = hashlib.pbkdf2_hmac('sha256', (usuario.lower() + '\n' + senha).encode(), bytes.fromhex(sal), it).hex()
    dest = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'admin', 'acesso.json')
    json.dump(dict(usuario=usuario, sal=sal, iteracoes=it, hash=h), open(dest, 'w'), indent=1)
    print('Gravado em', dest, '— envie este arquivo ao repositório.')

if __name__ == '__main__':
    main()
