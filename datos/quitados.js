/* CANALES QUITADOS: su idioma principal no es español ni inglés, aunque la lista los incluya (tvg-id, separados por espacios) */
const QUITADOS = `
100AutoMotoTV.bg@SD 111TV.it@SD 24HorasCatalunya.es@SD 316Channel.sa@SD 3HD.th@SD 4KidsTV.dz@SD A1.ru@SD ABPNews.in@SD AL24News.dz@SD
ANIMALKINGDOM.de@SD APunt.es@SD AcheloosTV.gr@SD AfaqTV.iq@SD AfghanistanInternational.uk@SD Afrique54TV.cm@SD AjmanTV.ae@SD AkaalChannel.uk@SD
AlbUKTV.uk@SD AlloCine.cm@SD AlmagdTVMiddleEast.us@SD AlmagdTVNorthAmerica.us@SD AngelTV.in@IndoChina AngelTV.in@Indonesia
AnimationVideoPhotoWebTV.fr@HD AnimaxAsia.sg@India Antena3Constanta.ro@SD AntenaPlayEvents.ro@SD ApnaChannel.pk@SD ArubaTVPlus.aw@SD AsiaTV.lk@HD
AtomicTV.ro@SD BTBInfo.pl@SD BTLTV.nl@SD Belarus24.by@HD Belarus24.by@SD BeritaRTM.my@SD BharatExpress.in@SD BoxHits.vn@SD CBeebiesAsia.uk@Vietnam
CCTV4America.cn@SD CCTV4Asia.cn@SD CCTV4Europe.cn@SD CGTNGlobalBiz.cn@SD CLTV36.ph@SD CRTV.cm@SD Canal4Catalunya.es@SD Canal4Mallorca.es@SD
CartoonNetworkAsia.sg@Thailand CartoonNetworkAsia.sg@Vietnam Channel8.iq@SD ChannelS.bd@SD ChannelS.uk@SD ChannelU.sg@SD Chefiro.ro@HD
ChinaTravel.cn@SD ChinaenVivo.cn@SD CinemaOneGlobal.ph@SD CinemaWorld.my@Vietnam CinemaxAsia.sg@Taiwan CinemaxAsia.sg@Vietnam City41.pk@SD
CoolFM989.aw@SD DDAssam.in@SD DDMizoram.in@SD DDSports.in@HD DDUrdu.in@SD DHA.tr@SD DLTV1.th@SD DLTV10.th@SD DLTV11.th@SD DLTV12.th@SD DLTV13.th@SD
DLTV14.th@SD DLTV15.th@SD DLTV2.th@SD DLTV3.th@SD DLTV4.th@SD DLTV5.th@SD DLTV6.th@SD DLTV7.th@SD DLTV8.th@SD DLTV9.th@SD DMAX.it@HD DMAX.it@SD
DaVinciAsia.de@Vietnam DijlahTV.iq@SD DiscoveringChina.cn@SD DisneyChannel.bg@SD DisneyChannel.fr@SD DisneyChannel.jp@SD DrPalTV.sa@SD
DunyaNewsUK.uk@SD EBS.us@HD EETTV.ca@SD ERiTV1.er@SD ETBEvents1.es@SD EnergiaTV.bq@SD FBTV.tr@SD FX.tr@HD FlowersTVUSA.us@SD ForYouTV.cm@SD GTV.gh@SD
GaliciaTVAmerica.es@SD Giallo.it@SD GodStandsTV.pk@Main GraceNetwork.pk@SD HGTV.it@SD HMTV.ng@SD HSTV.in@SD HalaLondon.uk@SD HeartRadioAruba.aw@SD
HongKongInternationalBusinessChannel.hk@SD HypeRadioTV.cw@SD HypeVisualRadio.nl@SD INCRadio.ph@SD InvestigationDiscovery.hu@SD IqraaAfricaEurope.sa@SD
IqraaQuran.sa@SD IranPress.ir@SD Iris.it@HD Iris.it@SD IuniorTV.it@SD JTBSClassic.in@Main JimJam.hu@SD JooMusic.pk@SD KBSV231.us@SD KBSWorld.kr@SD
KIIOLD101.us@HD KIIOLD104.us@SD KanalDDrama.tr@SD KantipurTV.np@HD KaraokeChannel.il@SD KidsZone.pk@SD KozoomTV.fr@SD La2Catalunya.es@SD
LeMondeen24h.cd@SD Live99FM.bq@SD LotusTV.mo@SD MBC2.ae@SD MBC3USA.us@SD MBCAmerica.us@SD MBCMax.sa@SD MEntertainmentChannel.mm@SD MMATVcom.ru@SD
MTA1World.uk@SD MTA2Europe.uk@SD MTA6Asia.uk@SD MTA7Asia.uk@SD MTV.jp@SD MaanTV.ps@SD MasterChefsAcademyTV.uk@HD MinikaGo.tr@SD Minimax.ro@SD
Moji.id@SD MontrealGreekTV.ca@SD MoviesAction.sa@SD MoviesThriller.sa@SD Munnaaru.mv@SD MusicBox.vn@SD MuzzOne.kz@SD MyZenTV.fr@SD NHKWorldJapan.jp@HD
NHKWorldJapan.jp@SD NTDTV.us@East NTDTV.us@West NTDTVCanada.us@East NTDTVCanada.us@West NVKSakha.ru@SD NationalGeographic.bg@SD
NationalGeographic.ro@SD News18AssamNorthEast.in@SD NickComedyCentralPlus1.de@SD NickJr.it@SD NickJrArabia.ae@SD Nickelodeon.de@SD Nickelodeon.nl@HD
Nickelodeon.nl@SD NickelodeonArabia.ae@SD NickelodeonAsia.sg@Indonesia NicktoonsArabia.ae@SD NoorTV.uk@SD NosPais.cw@SD Nove.it@SD OTV.lb@SD
OgunStateTV.ng@SD Okey.my@SD Okhotairybalka.ru@SD OmideIranTV.us@SD One31.th@SD OnePiece.us@LatAm PROTV.ro@HD PROTVInternational.ro@SD PSMNews.mv@SD
PamirTV.ca@SD PersianaLatino.fr@SD PolsatJimJam.pl@SD Power1017FM.aw@SD PrudentMedia.in@SD Public4KTV.np@HD Pulse95Radio.ae@SD RASDTV.eh@SD
RTBGo.bn@SD RTBSukmaindera.bn@SD RTGTV.ru@SD RTHKTV32.hk@SD RTHKTV33.hk@SD RTNBTV.bi@SD RTNChicago.us@SD RaajjeTV.mv@SD RadaTV.ua@SD RadioFxNet.ro@HD
RadioStaddenHaag.nl@SD RadioTelePuissance.us@SD Rararadio.nl@SD RomanticFM.ro@SD S4C.uk@SD SRFinfo.ch@SD SSBCTV.ss@SD SansadTV1.in@HD SansadTV2.in@HD
SansadTV2.in@SD SaudiThaqafiyaTV.sa@SD SciFi.rs@SD SharjahSports.ae@SD SilkWay.kz@SD SmartRadio.ro@SD SmashTV.mt@SD SorozatPlus.hu@SD Sport.kg@SD
StarChannel.bg@SD StarSportsKhel.in@SD StarVijay.in@UK StoryChannelTV.ma@SD TCMCinema.fr@SD TEFEivissaiFormentera.es@SD TELE5.de@SD TFX.fr@SD
TG4.ie@SD TLC.hu@SD TNN16.th@SD TRTBelgesel.tr@SD TV1.my@SD TV2.dz@SD TV2.my@SD TV5MondeLatinAmerica.fr@SD TV5MondePacific.fr@SD TVAlmassora.es@SD
TVCARiB.sx@SD TVCARiBCinema.sx@SD TVCARiBGospel.sx@SD TVCARiBKidsTeens.sx@SD TVM.mt@SD TVMaldives.mv@SD TVPaiEterno.br@SD
TVTodayJanakpur.np@SD TVfromtheDanishParliament.dk@SD TeleBoston.us@SD TeleHaiti.ht@SD TelePam.us@SD Telearuba.aw@SD Telepace2.it@SD Telepace4.it@SD
TheFilipinoChannel.ph@APACEMEA Thrill.hk@SD TraceUrban.fr@HD TraceUrban.fr@SD TravelPlusAdventure.ru@HD TravelPlusAdventure.ru@SD Turkmenistan.tm@SD
TwojaTV.pl@SD VAMTV.cw@SD VIPTV.aw@SD VTV1.vn@HD VaticanMedia.va@SD Viasat2.hu@SD Viasat3.hu@SD Viasat6.hu@SD ViasatKino.ua@SD ViasatKinoAction.ua@SD
ViasatKinoComedy.ua@SD VideolandSports.tw@SD ZainabiaChannel.in@SD aurLifeHD.pk@SD zenith.fr@HD
`;
