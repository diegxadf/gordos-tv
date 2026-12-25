import json
import os
import tempfile
import unittest

import revisar
from revisar import Respuesta, aplicar, juntar, leer_m3u, probar, revisar_canal

MAESTRA = b'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nbaja.m3u8\n'
MEDIA = b'#EXTM3U\n#EXTINF:6,\nuno.ts\n#EXTINF:6,\ndos.ts\n'


def red(paginas):
    """Internet de mentira: enlace -> codigo, cuerpo o Respuesta"""
    def pedir(u, limite=0):
        v = paginas.get(u, 404)
        if isinstance(v, Respuesta):
            return v
        if isinstance(v, bytes):
            return Respuesta(200, True, v, u, '')
        return Respuesta(v, False, b'', u, '')
    return pedir


def canal(i, **mas):
    c = {'id': i, 'n': i, 'g': 'News', 'img': '', 'u': 'https://x/' + i, 'l': ['https://x/' + i]}
    c.update(mas)
    return c


def dia(canales, resultados, estado, hoy, **mas):
    return aplicar(canales, {c['id']: (r, c['l']) for c, r in zip(canales, resultados)}, estado, hoy, **mas)


class Clasificar(unittest.TestCase):
    def test_llega_hasta_el_video(self):
        p = red({'https://a/m.m3u8': MAESTRA, 'https://a/baja.m3u8': MEDIA, 'https://a/dos.ts': b'G' * 50})
        self.assertEqual(probar('https://a/m.m3u8', p), 'ok')

    def test_lista_sin_video_esta_caida(self):
        self.assertEqual(probar('https://a/m.m3u8', red({'https://a/m.m3u8': MEDIA})), 'caido')
        self.assertEqual(probar('https://a/m.m3u8', red({'https://a/m.m3u8': b'#EXTM3U\n'})), 'caido')

    def test_rechazos(self):
        for codigo in (401, 403, 451):
            self.assertEqual(probar('https://a/m', red({'https://a/m': codigo})), 'rechazado')

    def test_caidos(self):
        for codigo in (404, 500, 'timeout', 'dns'):
            self.assertEqual(probar('https://a/m', red({'https://a/m': codigo})), 'caido')
        self.assertEqual(probar('https://a/m', red({'https://a/m': b'<html>'})), 'caido')

    def test_sin_permiso_para_el_navegador(self):
        p = red({'https://a/m': MEDIA, 'https://a/dos.ts': Respuesta(200, False, b'G', '', '')})
        self.assertEqual(probar('https://a/m', p), 'caido')

    def test_cifrado(self):
        self.assertEqual(probar('https://a/m', red({'https://a/m': b'#EXTM3U\n#EXT-X-KEY:METHOD=SAMPLE-AES\na.ts\n', 'https://a/a.ts': b'G'})), 'caido')

    def test_https_con_video_http_no_abre(self):
        p = red({'https://a/m': b'#EXTM3U\n#EXTINF:1,\nhttp://b/a.ts\n', 'http://b/a.ts': b'G'})
        self.assertEqual(probar('https://a/m', p), 'caido')

    def test_archivo_mp4(self):
        self.assertEqual(probar('https://a/v.mp4', red({'https://a/v.mp4': Respuesta(200, False, b'xxxx', '', 'video/mp4')})), 'ok')

    def test_reserva(self):
        c = canal('A', l=['https://malo', 'https://bueno', 'https://otro'])
        p = red({'https://bueno': MEDIA, 'https://dos.ts': b'G', 'https://bueno/dos.ts': b'G'})
        p2 = lambda u, limite=0: Respuesta(200, True, b'G', u, '') if u.endswith('.ts') else p(u)
        self.assertEqual(revisar_canal(c, p2), ('ok', ['https://bueno', 'https://otro']))

    def test_rechazado_gana_a_caido(self):
        c = canal('A', l=['https://malo', 'https://pais'])
        self.assertEqual(revisar_canal(c, red({'https://pais': 403})), ('rechazado', ['https://pais', 'https://malo']))


class Listas(unittest.TestCase):
    def test_leer_y_juntar(self):
        filas = leer_m3u('#EXTM3U\n#EXTINF:-1 tvg-id="A.es@SD" tvg-logo="https://l/a.png" group-title="News;Kids",Canal A, el bueno (720p)\n'
                         '#EXTVLCOPT:http-referrer=x\nhttp://s/a.m3u8\n#EXTINF:-1 tvg-id="P.us@SD",Pluto X\nhttps://jmp2.uk/plu-0123456789abcdef01234567.m3u8\n')
        self.assertEqual(filas[0]['n'], 'Canal A, el bueno (720p)')
        a, p = juntar(filas, {'A.es@SD': ['https://r/a.m3u8']})
        self.assertEqual((a['id'], a['g'], a['img'], a['u']), ('A.es@SD', 'News;Kids', 'https://l/a.png', 'http://s/a.m3u8'))
        self.assertEqual(a['l'], ['https://s/a.m3u8', 'https://r/a.m3u8', 'http://s/a.m3u8'])  # los https van antes
        self.assertEqual(p['pluto'], '0123456789abcdef01234567')

    def test_mismo_id_dos_veces_es_un_canal_con_reserva(self):
        filas = [{'id': 'A', 'n': 'A', 'g': '', 'img': '', 'u': u} for u in ('https://1', 'https://2')]
        r = juntar(filas, {})
        self.assertEqual(len(r), 1)
        self.assertEqual(r[0]['l'], ['https://1', 'https://2'])


class Dias(unittest.TestCase):
    def test_se_oculta_al_segundo_dia_y_vuelve(self):
        a, b = canal('A'), canal('B')
        lista, e = dia([a, b], ['ok', 'caido'], None, '2026-01-01')
        self.assertEqual([(c['id'], c['num']) for c in lista['canales']], [('A', 100), ('B', 101)])
        lista, e = dia([a, b], ['ok', 'caido'], e, '2026-01-01')
        self.assertEqual(len(lista['canales']), 2, 'repetir el mismo dia no suma')
        lista, e = dia([a, b], ['ok', 'caido'], e, '2026-01-02')
        self.assertEqual([c['id'] for c in lista['canales']], ['A'])
        lista, e = dia([a, b], ['ok', 'ok'], e, '2026-01-03')
        self.assertEqual([(c['id'], c['num']) for c in lista['canales']], [('A', 100), ('B', 101)])
        lista, e = dia([a, b], ['ok', 'caido'], e, '2026-01-04')
        self.assertEqual(len(lista['canales']), 2, 'la cuenta empezo de nuevo')

    def test_rechazado_siempre_visible(self):
        e = None
        for d in '123':
            lista, e = dia([canal('A'), canal('B')], ['rechazado', 'ok'], e, '2026-01-0' + d)
        self.assertEqual(len(lista['canales']), 2)

    def test_numeros_no_se_reutilizan(self):
        _, e = dia([canal('A'), canal('B')], ['ok', 'ok'], None, '2026-01-01')
        _, e = dia([canal('A')], ['ok'], e, '2026-01-02')
        lista, e = dia([canal('C'), canal('B'), canal('A')], ['ok'] * 3, e, '2026-01-03')
        self.assertEqual([(c['id'], c['num']) for c in lista['canales']], [('A', 100), ('B', 101), ('C', 102)])

    def test_pluto_recibe_numero_despues_y_va_aparte(self):
        p = canal('P', pluto='f' * 24)
        lista, _ = aplicar([p, canal('A')], {'A': ('ok', ['https://x/A'])}, None, '2026-01-01')
        self.assertEqual([c['num'] for c in lista['canales']], [100])
        self.assertEqual(lista['pluto'], {'f' * 24: 101})

    def test_proteccion_de_la_mitad(self):
        cs = [canal(x) for x in 'ABCD']
        _, e = dia(cs, ['ok'] * 4, None, '2026-01-01')
        dia(cs, ['ok', 'ok', 'caido', 'caido'], e, '2026-01-02')
        antes = json.dumps(e)
        with self.assertRaises(revisar.Dudoso):
            dia(cs, ['ok', 'caido', 'caido', 'caido'], e, '2026-01-02')
        self.assertEqual(json.dumps(e), antes, 'no toca el estado anterior')
        dia(cs, ['ok', 'caido', 'caido', 'caido'], e, '2026-01-02', forzar=True)

    def test_ningun_canal_vivo_es_dudoso(self):
        with self.assertRaises(revisar.Dudoso):
            dia([canal('A')], ['caido'], None, '2026-01-01')

    def test_estado_danado_no_renumera(self):
        with tempfile.TemporaryDirectory() as d:
            f = os.path.join(d, 'estado.json')
            self.assertIsNone(revisar.leer_estado(f))
            for malo in ('{"a', '{}', '[]'):
                with open(f, 'w') as h:
                    h.write(malo)
                with self.assertRaises(ValueError):
                    revisar.leer_estado(f)

    def test_una_lista_que_no_baja_detiene_todo(self):
        ok = b'#EXTM3U\n#EXTINF:-1 tvg-id="A",A\nhttps://a\n'
        with self.assertRaises(revisar.Dudoso):
            revisar.bajar_listas(['https://1', 'https://2'], red({'https://1': ok, 'https://2': 503}))
        with self.assertRaises(revisar.Dudoso):
            revisar.bajar_listas(['https://1', 'https://2'], red({'https://1': ok, 'https://2': b'#EXTM3U\n'}))


if __name__ == '__main__':
    unittest.main()
