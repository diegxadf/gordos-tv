"""Escribe datos/pluto.js: los canales de Pluto TV que existen en el pais desde el que se ejecuta.

Hay que correrlo en la PC de casa (actualizar-pluto.bat), no en GitHub: Pluto muestra otro catalogo en cada pais.
"""
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor

from revisar import DATOS, Dudoso, bajar_listas, guardar, juntar, navegador, quitados, urls_de_listas


def existe(ident, pedir):
    """True, False, o None si no se pudo saber. Un canal de otro pais responde 404."""
    r = pedir('https://pluto.tv/live-tv/' + ident, 1)
    return True if r.codigo == 200 else False if r.codigo == 404 else None


def anteriores(archivo):
    if not os.path.exists(archivo):
        return []
    with open(archivo, encoding='utf-8') as f:
        return re.findall(r'"id":"([0-9a-f]{24})"', f.read())


def main():
    archivo = os.path.join(DATOS, 'pluto.js')
    pedir = navegador('https://pluto.tv', espera=20, por_servidor=12)
    try:
        fuera = quitados()
        canales = [c for c in juntar([f for f in bajar_listas(urls_de_listas(), pedir) if f['id'] not in fuera], {}) if 'pluto' in c]
        print('Revisando %d canales de Pluto TV. Tarda unos minutos...' % len(canales), flush=True)
        antes = anteriores(archivo)
        with ThreadPoolExecutor(12) as ex:
            hay = list(ex.map(lambda c: existe(c['pluto'], pedir), canales))
        # si no se pudo saber, se deja como estaba
        quedan = [c for c, h in zip(canales, hay) if h or (h is None and c['pluto'] in antes)]
        if not quedan or len(quedan) * 2 < len(antes):
            raise Dudoso('solo aparecen %d canales; antes eran %d' % (len(quedan), len(antes)))
    except Dudoso as e:
        print('NO se cambio la lista: %s' % e)
        return 1
    filas = [json.dumps({'id': c['pluto'], 'n': c['n'], 'g': c['g'], 'img': c['img']}, ensure_ascii=False, separators=(',', ':')) for c in quedan]
    guardar(archivo, '/* CANALES DE PLUTO TV de tu pais. No lo edites: se crea con actualizar-pluto.bat */\nconst PLUTO = [\n' + ',\n'.join(filas) + '\n];\n')
    print('Listo: %d canales de Pluto TV (sin respuesta: %d)' % (len(quedan), hay.count(None)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
