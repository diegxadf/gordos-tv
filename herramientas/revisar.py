"""Revisa todos los canales y escribe datos/lista.json, que es lo que lee la app.

Corre una vez al dia en GitHub (.github/workflows/revisar.yml). A mano:
    python herramientas/revisar.py --origen https://TU-USUARIO.github.io

Solo usa la biblioteca estandar de Python.
"""
import argparse
import collections
import copy
import datetime
import json
import os
import random
import re
import socket
import ssl
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

DATOS = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'datos')
RESERVAS = 'https://iptv-org.github.io/api/streams.json'
AGENTE = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'
PLUTO = re.compile(r'^https?://jmp2\.uk/plu-([0-9a-f]{24})')
ARCHIVO = re.compile(r'\.(mp4|webm|ogv|mp3|aac)(\?|$)', re.I)  # la app los abre sin hls.js
PRIMER_NUMERO = 100   # del 1 al 99 son los canales escritos a mano en canales.js
DIAS = 2              # dias seguidos fallando para ocultar un canal
MAX_ENLACES = 5

Respuesta = collections.namedtuple('Respuesta', 'codigo cors cuerpo url tipo')


class Dudoso(Exception):
    """El resultado no es de fiar: es mejor dejar la lista anterior."""


# ---------- internet ----------

class _Saltos(urllib.request.HTTPRedirectHandler):
    """El navegador exige permiso en cada salto, y desde https no pasa a http."""
    def __init__(self, origen):
        self.origen, self.limpio = origen, True

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        baja = req.full_url.startswith('https:') and newurl.startswith('http:')
        if baja or not _permite(headers, self.origen):
            self.limpio = False
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _permite(cabeceras, origen):
    return (cabeceras.get('Access-Control-Allow-Origin') or '').strip() in ('*', origen)


def _leer(r, limite, fin):
    partes, total = [], 0
    while total < limite and time.monotonic() < fin:
        b = r.read1(min(65536, limite - total))
        if not b:
            break
        partes.append(b)
        total += len(b)
    return b''.join(partes)


def navegador(origen, espera=8, por_servidor=8):
    """Devuelve pedir(u, limite), que se comporta como un navegador abierto en `origen`."""
    estricto = ssl.create_default_context()
    # Un navegador completa los certificados intermedios que faltan; Python no.
    # Solo en ese caso se repite sin comprobar: aqui no se envia ni se guarda nada privado.
    flojo = ssl._create_unverified_context()
    turnos = collections.defaultdict(lambda: threading.Semaphore(por_servidor))
    candado = threading.Lock()

    def intento(u, limite, contexto):
        saltos = _Saltos(origen)
        abrir = urllib.request.build_opener(saltos, urllib.request.HTTPSHandler(context=contexto))
        limpia = urllib.parse.quote(u, safe="%/:=&?~#+!$,;'@()*[]")
        pide = urllib.request.Request(limpia, headers={'User-Agent': AGENTE, 'Origin': origen, 'Referer': origen + '/'})
        with abrir.open(pide, timeout=espera) as r:
            cuerpo = _leer(r, limite, time.monotonic() + espera * 2)
            return Respuesta(r.status, saltos.limpio and _permite(r.headers, origen), cuerpo, r.geturl(), r.headers.get('Content-Type') or '')

    def pedir(u, limite=400000):
        with candado:
            turno = turnos[urllib.parse.urlsplit(u).netloc]
        with turno:
            try:
                try:
                    return intento(u, limite, estricto)
                except urllib.error.HTTPError:
                    raise
                except urllib.error.URLError as e:
                    if isinstance(e.reason, ssl.SSLCertVerificationError) and e.reason.verify_code in (20, 21):
                        return intento(u, limite, flojo)
                    raise
            except urllib.error.HTTPError as e:
                e.close()
                return Respuesta(e.code, False, b'', u, '')
            except Exception as e:  # cada servidor falla a su manera; para la app todas son "no abre"
                return Respuesta(type(getattr(e, 'reason', e)).__name__, False, b'', u, '')
    return pedir


# ---------- probar un canal ----------

def probar(u, pedir):
    """'ok' si llega hasta un trozo de video, 'rechazado' si el servidor niega el acceso, si no 'caido'."""
    if ARCHIVO.search(u):
        r = pedir(u, 2000)
        return _codigo(r) or ('ok' if r.cuerpo and 'html' not in r.tipo else 'caido')
    seguro = u.startswith('https:')
    for _ in range(3):
        r = pedir(u)
        if _codigo(r):
            return _codigo(r)
        texto = r.cuerpo.decode('utf-8', 'replace')
        if not r.cors or '#EXTM3U' not in texto[:300] or 'SAMPLE-AES' in texto:
            return 'caido'
        lineas = [x.strip() for x in texto.splitlines()]
        enlaces = [x for x in lineas if x and not x.startswith('#')]
        if not enlaces:
            return 'caido'
        maestra = '#EXT-X-STREAM-INF' in texto
        u = urllib.parse.urljoin(r.url or u, enlaces[0] if maestra else enlaces[-1])
        if seguro and not u.startswith('https:'):
            return 'caido'
        if not maestra:
            r = pedir(u, 2000)
            return _codigo(r) or ('ok' if r.cors and r.cuerpo else 'caido')
    return 'caido'


def _codigo(r):
    if r.codigo in (200, 206):
        return None
    # 429 es "demasiadas preguntas": lo provoca esta revision, no quiere decir que el canal este caido
    return 'rechazado' if r.codigo in (401, 403, 429, 451) else 'caido'


def revisar_canal(c, pedir):
    """-> (resultado, enlaces en el orden en que la app debe probarlos)"""
    rechazados, caidos = [], []
    for i, u in enumerate(c['l']):
        r = probar(u, pedir)
        if r == 'ok':
            return 'ok', [u] + rechazados + c['l'][i + 1:]
        (rechazados if r == 'rechazado' else caidos).append(u)
    return ('rechazado' if rechazados else 'caido'), rechazados + caidos


# ---------- listas ----------

def leer_m3u(texto):
    filas, actual = [], None
    for linea in texto.lstrip('\ufeff').splitlines():
        linea = linea.strip()
        if linea.startswith('#EXTINF:'):
            datos = dict((k.lower(), v.strip()) for k, v in re.findall(r'([\w-]+)="([^"]*)"', linea))
            nombre = re.match(r'#EXTINF:[^,"]*(?:"[^"]*"[^,"]*)*,(.*)$', linea)
            actual = {'id': datos.get('tvg-id', ''), 'n': (nombre.group(1) if nombre else '').strip(),
                      'g': datos.get('group-title', ''), 'img': datos.get('tvg-logo', '')}
        elif linea and not linea.startswith('#'):
            if actual and re.match(r'https?://', linea, re.I):
                filas.append(dict(actual, u=linea))
            actual = None
    return filas


def _clave(fila):
    if fila['id']:
        return fila['id']
    n = unicodedata.normalize('NFD', fila['n']).encode('ascii', 'ignore').decode().lower()
    return 'n:' + re.sub(r'\s*[(\[][^)\]]*[)\]]', '', n).strip()


def juntar(filas, reservas):
    """Un canal por id. Los enlaces https van antes: son los unicos que abren en github.io."""
    canales, vistos = {}, set()
    for f in filas:
        if f['u'] in vistos:
            continue
        vistos.add(f['u'])
        k = _clave(f)
        c = canales.setdefault(k, dict(f, id=k, l=[]))
        c['l'].append(f['u'])
        m = PLUTO.match(f['u'])
        if m:
            c['pluto'] = m.group(1)
    for k, c in canales.items():
        todos = c['l'] + [re.sub('^http:', 'https:', u) for u in c['l'] if u.startswith('http:')] + reservas.get(k, [])
        todos = list(dict.fromkeys(todos))
        c['l'] = ([u for u in todos if u.startswith('https:')] + [u for u in todos if not u.startswith('https:')])[:MAX_ENLACES]
    return list(canales.values())


def bajar_listas(urls, pedir):
    filas = []
    for u in urls:
        r = pedir(u, 10 ** 8)
        nuevas = leer_m3u(r.cuerpo.decode('utf-8', 'replace')) if r.codigo == 200 else []
        if not nuevas:
            raise Dudoso('no se pudo bajar la lista %s (%s)' % (u, r.codigo))
        filas += nuevas
    return filas


def bajar_reservas(pedir):
    """Sin reservas la revision sigue: solo se pierden enlaces alternativos."""
    r = pedir(RESERVAS, 10 ** 8)
    salida = collections.defaultdict(list)
    try:
        for a in json.loads(r.cuerpo):
            if a.get('channel') and a.get('url') and not a.get('referrer') and not a.get('user_agent'):
                salida[a['channel'] + ('@' + a['feed'] if a.get('feed') else '')].append(a['url'])
    except ValueError:
        print('aviso: no se pudieron leer las reservas (%s)' % r.codigo)
    return salida


# ---------- dias, numeros y proteccion ----------

def leer_estado(archivo):
    """None si nunca se reviso. Un archivo danado detiene la tarea: seguir cambiaria todos los numeros."""
    if not os.path.exists(archivo):
        return None
    with open(archivo, encoding='utf-8') as f:
        e = json.load(f)
    if not isinstance(e, dict) or not isinstance(e.get('canales'), dict) or not isinstance(e.get('sig'), int):
        raise ValueError('estado.json esta danado')
    return e


def aplicar(canales, resultados, estado, hoy, forzar=False):
    vivos = sum(r[0] == 'ok' for r in resultados.values())
    if not forzar and (not vivos or (estado and vivos * 2 < estado.get('vivos', 0))):
        raise Dudoso('solo funcionan %d canales; antes eran %d' % (vivos, estado.get('vivos', 0) if estado else 0))
    e = copy.deepcopy(estado) if estado else {'v': 1, 'sig': PRIMER_NUMERO, 'canales': {}}
    e.update(fecha=hoy, vivos=vivos)
    visibles, pluto = [], {}
    for c in sorted(canales, key=lambda c: 'pluto' in c):  # los de Pluto reciben numero al final
        k = ('pluto:' + c['pluto']) if 'pluto' in c else c['id']
        m = e['canales'].get(k)
        if m is None:
            m = e['canales'][k] = {'num': e['sig']}
            e['sig'] += 1
        if 'pluto' in c:
            pluto[c['pluto']] = m['num']
            continue
        r, enlaces = resultados[c['id']]
        if r != 'caido':
            m.pop('f', None)
            m.pop('ult', None)
        elif m.get('ult') != hoy:
            m['f'], m['ult'] = m.get('f', 0) + 1, hoy
        if m.get('f', 0) < DIAS:
            x = {'num': m['num'], 'id': c['id'], 'n': c['n'], 'g': c['g'], 'img': c['img'], 'u': c['u']}
            if enlaces != [c['u']]:
                x['l'] = enlaces
            visibles.append(x)
    visibles.sort(key=lambda x: x['num'])
    return {'v': 1, 'fecha': hoy, 'canales': visibles, 'pluto': pluto}, e


# ---------- archivos ----------

def _linea(x):
    return json.dumps(x, ensure_ascii=False, separators=(',', ':'))


def guardar(archivo, texto):
    with open(archivo + '.nuevo', 'w', encoding='utf-8', newline='\n') as f:
        f.write(texto)
    os.replace(archivo + '.nuevo', archivo)


def texto_lista(d):
    """Un canal por linea, para que cada dia solo cambien las lineas necesarias."""
    return '{"v":1,"fecha":%s,"pluto":%s,"canales":[\n%s\n]}\n' % (_linea(d['fecha']), _linea(d['pluto']), ',\n'.join(map(_linea, d['canales'])))


def texto_estado(e):
    filas = ',\n'.join(_linea(k) + ':' + _linea(v) for k, v in e['canales'].items())
    return '{"v":1,"fecha":%s,"vivos":%d,"sig":%d,"canales":{\n%s\n}}\n' % (_linea(e['fecha']), e['vivos'], e['sig'], filas)


def leer_datos(nombre):
    with open(os.path.join(DATOS, nombre), encoding='utf-8') as f:
        return f.read()


def urls_de_listas():
    urls = re.findall(r'^https://iptv-org\.github\.io/\S+\.m3u\s*$', leer_datos('canales.js'), re.M)
    if not urls:
        raise Dudoso('canales.js no tiene ninguna lista de iptv-org')
    return [u.strip() for u in urls]


def quitados():
    return set(re.search(r'`([^`]*)`', leer_datos('quitados.js')).group(1).split())


def revisar_todos(canales, pedir, hilos):
    """Dos vueltas: la segunda repite con mas calma lo que fallo, por si fue un tropiezo."""
    resultados, faltan = {}, list(canales)
    for vuelta, n in enumerate((hilos, max(1, hilos // 3)), 1):
        random.shuffle(faltan)
        t = time.monotonic()
        with ThreadPoolExecutor(n) as ex:
            for c, r in zip(faltan, ex.map(lambda c: revisar_canal(c, pedir), faltan)):
                if vuelta == 1 or r[0] != 'caido':
                    resultados[c['id']] = r
        faltan = [c for c in faltan if resultados[c['id']][0] == 'caido']
        print('vuelta %d: %d s, siguen caidos %d' % (vuelta, time.monotonic() - t, len(faltan)), flush=True)
    return resultados


def main():
    a = argparse.ArgumentParser(description='Revisa los canales y escribe datos/lista.json')
    a.add_argument('--origen', default='https://example.github.io', help='direccion de la app, sin barra final')
    a.add_argument('--hilos', type=int, default=160)
    a.add_argument('--forzar', action='store_true', help='guardar aunque funcionen menos de la mitad que antes')
    o = a.parse_args()
    socket.setdefaulttimeout(20)
    try:
        estado = leer_estado(os.path.join(DATOS, 'estado.json'))
        pedir = navegador(o.origen)
        lento = navegador(o.origen, espera=40)
        fuera = quitados()
        filas = [f for f in bajar_listas(urls_de_listas(), lento) if f['id'] not in fuera]
        canales = juntar(filas, bajar_reservas(lento))
        normales = [c for c in canales if 'pluto' not in c]
        print('canales %d, de Pluto %d' % (len(normales), len(canales) - len(normales)), flush=True)
        resultados = revisar_todos(normales, pedir, o.hilos)
        hoy = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
        lista, estado = aplicar(canales, resultados, estado, hoy, o.forzar)
    except (Dudoso, ValueError) as e:
        print('NO se cambio la lista: %s' % e)
        return 1
    guardar(os.path.join(DATOS, 'lista.json'), texto_lista(lista))
    guardar(os.path.join(DATOS, 'estado.json'), texto_estado(estado))
    print(dict(collections.Counter(r[0] for r in resultados.values())), 'visibles', len(lista['canales']))
    return 0


if __name__ == '__main__':
    sys.exit(main())
