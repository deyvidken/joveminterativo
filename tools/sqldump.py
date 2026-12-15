"""Leitor mínimo de INSERTs de um dump MySQL (sem precisar instalar MySQL)."""
import re

TOK = re.compile(r"'((?:[^'\\]|\\.|'')*)'|(-?\d+(?:\.\d+)?)|(NULL)|([(),;])", re.S)
ESC = {'n': '\n', 'r': '\r', 't': '\t', '0': '\0', 'Z': '\x1a', '\\': '\\', "'": "'", '"': '"'}
UNESC = re.compile(r"\\(.)|''", re.S)


def _un(s):
    if '\\' not in s and "''" not in s:
        return s
    return UNESC.sub(lambda m: ESC.get(m.group(1), m.group(1)) if m.group(1) else "'", s)


def rows(path, table):
    """Gera cada linha (lista de valores) dos INSERTs da tabela."""
    head = 'INSERT INTO `%s` VALUES ' % table
    with open(path, encoding='utf-8', errors='replace') as f:
        for line in f:
            if not line.startswith(head):
                continue
            cur = None
            for m in TOK.finditer(line, len(head)):
                s, n, nul, p = m.groups()
                if p:
                    if p == '(':
                        cur = []
                    elif p == ')':
                        yield cur
                        cur = None
                elif cur is not None:
                    if s is not None:
                        cur.append(_un(s))
                    elif n is not None:
                        cur.append(float(n) if '.' in n else int(n))
                    else:
                        cur.append(None)
