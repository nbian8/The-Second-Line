// WGS84 label anchors identify areas. They do not identify the door of a former building.
const historicPlaces = [
  {name:'交付點', at:[22.518425,114.064321], kind:'task', zoom:12,
    note:'遊戲交付區在今天的福田口岸查驗區外。福田口岸於 2007 年開通。'},
  {name:'皇崗口岸', at:[22.5236,114.0696], kind:'port', zoom:13,
    note:'皇崗口岸片區。1989 年啓用貨檢，1991 年啓用旅檢。'},
  {name:'梅林檢查站', at:[22.5968,114.0468], kind:'port', zoom:12,
    note:'此處標示關口一帶。1994 年已有梅林檢查站編制批復，站區於 1995 年建成投用。'},
  {name:'皇崗村', at:[22.52920,114.05529], kind:'village', zoom:13,
    note:'舊皇崗村包括上圍、下圍和吉龍三個自然村。'},
  {name:'漁農村', at:[22.51906,114.06753], kind:'village', zoom:14,
    note:'深圳河畔的舊村。1990 年的市政府公報以漁農村和落馬洲大橋標示福田南部的位置。'},
  {name:'深圳河', at:[22.5131,114.0654], kind:'land', zoom:13,
    note:'深港之間的河流。近景河道線取自今天的地圖，河曲曾經整治。'},
  {name:'民樂村', at:[22.60074,114.04613], kind:'village', zoom:14,
    note:'梅林關以北的村落，圖上標示村落所在一帶。'},
  {name:'崗廈村', at:[22.54014,114.06531], kind:'village', zoom:13,
    note:'福田中心區建設前的村落。'},
  {name:'蓮花山', at:[22.55613,114.05432], kind:'land', zoom:13,
    note:'山體是辨認福田中部方位的地標，蓮花路沿山腳一帶展開。'},
  {name:'梅林水庫', at:[22.5770,114.0245], kind:'land', zoom:13,
    note:'1994 年由上、下馬瀉水庫擴建並更名。此處採用更名後的稱呼。'},
  {name:'下梅林', at:[22.5650,114.0332], kind:'village', zoom:14,
    note:'下梅林村一帶，水庫位於北側。'},
  {name:'水圍村', at:[22.52475,114.05796], kind:'village', zoom:14,
    note:'福田南部的舊村落，圖上標示村落所在一帶。'}
];
const historicStreets = new Set(['深南大道','新洲路','蓮花路','香梅路','福強路']);
