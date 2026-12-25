/* TU LISTA DE CANALES (M3U)
   Cada canal son 2 lineas: datos y enlace. Pega los tuyos entre las dos comillas ` `.
   Tambien puedes poner el enlace de una lista .m3u completa. */
const CANALES = String.raw`
#EXTM3U

#EXTINF:-1,Lista mundial: solo canales en español
https://iptv-org.github.io/iptv/languages/spa.m3u

#EXTINF:-1,Lista mundial: solo canales en inglés
https://iptv-org.github.io/iptv/languages/eng.m3u

#EXTINF:-1 tvg-logo="" group-title="Noticias",France 24 Español
https://live.france24.com/hls/live/2037220/F24_ES_HI_HLS/master_5000.m3u8

#EXTINF:-1 tvg-logo="" group-title="Noticias",Al Jazeera English
https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8

#EXTINF:-1 tvg-logo="" group-title="Noticias",DW English
https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8

#EXTINF:-1 tvg-logo="" group-title="Noticias",NHK World Japan
https://masterpl.hls.nhkworld.jp/hls/w/live/smarttv.m3u8

#EXTINF:-1 tvg-logo="" group-title="Cultura",Arirang
https://amdlive-ch01-ctnd-com.akamaized.net/arirang_1ch/smil:arirang_1ch.smil/playlist.m3u8

#EXTINF:-1 tvg-logo="" group-title="Noticias",TRT World
https://tv-trtworld.medya.trt.com.tr/master.m3u8

#EXTINF:-1 tvg-logo="" group-title="Economía",Bloomberg
https://www.bloomberg.com/media-manifest/streams/us.m3u8
`;
