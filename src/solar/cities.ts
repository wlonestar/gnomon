import { isValidTimeZone } from './astronomy';

export interface WorldCity {
  id: string;
  nameZh: string;
  nameEn: string;
  countryZh: string;
  lat: number;
  lon: number;
  timeZone?: string;
  aliases?: string;
}

type CityTuple = readonly [
  nameZh: string,
  nameEn: string,
  countryZh: string,
  lat: number,
  lon: number,
  timeZone: string,
  aliases?: string,
];

const RAW_CITIES: readonly CityTuple[] = [
  // 中国主要城市与特征纬度点
  ['北京', 'Beijing', '中国', 39.9, 116.41, 'Asia/Shanghai', 'bj peking'],
  ['上海', 'Shanghai', '中国', 31.23, 121.47, 'Asia/Shanghai', 'sh'],
  ['南京', 'Nanjing', '中国', 32.06, 118.8, 'Asia/Shanghai', 'nj'],
  ['广州', 'Guangzhou', '中国', 23.13, 113.26, 'Asia/Shanghai', 'gz canton'],
  ['深圳', 'Shenzhen', '中国', 22.54, 114.06, 'Asia/Shanghai', 'sz'],
  ['杭州', 'Hangzhou', '中国', 30.27, 120.15, 'Asia/Shanghai', 'hz'],
  ['苏州', 'Suzhou', '中国', 31.3, 120.58, 'Asia/Shanghai', 'sz'],
  ['成都', 'Chengdu', '中国', 30.57, 104.07, 'Asia/Shanghai', 'cd'],
  ['重庆', 'Chongqing', '中国', 29.56, 106.55, 'Asia/Shanghai', 'cq'],
  ['武汉', 'Wuhan', '中国', 30.59, 114.31, 'Asia/Shanghai', 'wh'],
  ['西安', 'Xian', '中国', 34.26, 108.94, 'Asia/Shanghai', 'xa xi-an'],
  ['天津', 'Tianjin', '中国', 39.13, 117.2, 'Asia/Shanghai', 'tj'],
  ['郑州', 'Zhengzhou', '中国', 34.75, 113.63, 'Asia/Shanghai', 'zz'],
  ['长沙', 'Changsha', '中国', 28.23, 112.94, 'Asia/Shanghai', 'cs'],
  ['合肥', 'Hefei', '中国', 31.82, 117.23, 'Asia/Shanghai', 'hf'],
  ['济南', 'Jinan', '中国', 36.65, 117.12, 'Asia/Shanghai', 'jn'],
  ['青岛', 'Qingdao', '中国', 36.07, 120.38, 'Asia/Shanghai', 'qd'],
  ['大连', 'Dalian', '中国', 38.91, 121.61, 'Asia/Shanghai', 'dl'],
  ['沈阳', 'Shenyang', '中国', 41.8, 123.43, 'Asia/Shanghai', 'sy'],
  ['长春', 'Changchun', '中国', 43.82, 125.32, 'Asia/Shanghai', 'cc'],
  ['哈尔滨', 'Harbin', '中国', 45.8, 126.53, 'Asia/Shanghai', 'heb haerbin'],
  ['漠河', 'Mohe', '中国', 52.97, 122.54, 'Asia/Shanghai', 'mh'],
  ['呼和浩特', 'Hohhot', '中国', 40.84, 111.75, 'Asia/Shanghai', 'hhht'],
  ['太原', 'Taiyuan', '中国', 37.87, 112.55, 'Asia/Shanghai', 'ty'],
  ['石家庄', 'Shijiazhuang', '中国', 38.04, 114.51, 'Asia/Shanghai', 'sjz'],
  ['兰州', 'Lanzhou', '中国', 36.06, 103.83, 'Asia/Shanghai', 'lz'],
  ['西宁', 'Xining', '中国', 36.62, 101.78, 'Asia/Shanghai', 'xn'],
  ['银川', 'Yinchuan', '中国', 38.49, 106.23, 'Asia/Shanghai', 'yc'],
  ['乌鲁木齐', 'Urumqi', '中国', 43.83, 87.62, 'Asia/Shanghai', 'wlmq'],
  ['喀什', 'Kashgar', '中国', 39.47, 75.99, 'Asia/Shanghai', 'ks'],
  ['拉萨', 'Lhasa', '中国', 29.65, 91.17, 'Asia/Shanghai', 'ls'],
  ['昆明', 'Kunming', '中国', 25.04, 102.71, 'Asia/Shanghai', 'km'],
  ['贵阳', 'Guiyang', '中国', 26.65, 106.63, 'Asia/Shanghai', 'gy'],
  ['南宁', 'Nanning', '中国', 22.82, 108.37, 'Asia/Shanghai', 'nn'],
  ['福州', 'Fuzhou', '中国', 26.07, 119.3, 'Asia/Shanghai', 'fz'],
  ['厦门', 'Xiamen', '中国', 24.48, 118.09, 'Asia/Shanghai', 'xm'],
  ['南昌', 'Nanchang', '中国', 28.68, 115.86, 'Asia/Shanghai', 'nc'],
  ['汕头', 'Shantou', '中国', 23.35, 116.68, 'Asia/Shanghai', 'st'],
  ['海口', 'Haikou', '中国', 20.04, 110.2, 'Asia/Shanghai', 'hk'],
  ['三亚', 'Sanya', '中国', 18.25, 109.51, 'Asia/Shanghai', 'sy'],
  ['香港', 'Hong Kong', '中国', 22.32, 114.17, 'Asia/Hong_Kong', 'hk xianggang'],
  ['澳门', 'Macau', '中国', 22.2, 113.54, 'Asia/Macau', 'am macao'],
  ['台北', 'Taipei', '中国', 25.03, 121.57, 'Asia/Taipei', 'tb'],
  ['高雄', 'Kaohsiung', '中国', 22.63, 120.3, 'Asia/Taipei', 'gx'],

  // 东亚 / 东南亚 / 南亚 / 中亚 / 西亚
  ['东京', 'Tokyo', '日本', 35.68, 139.65, 'Asia/Tokyo', 'dj'],
  ['大阪', 'Osaka', '日本', 34.69, 135.5, 'Asia/Tokyo', 'db'],
  ['京都', 'Kyoto', '日本', 35.01, 135.77, 'Asia/Tokyo', 'jd'],
  ['札幌', 'Sapporo', '日本', 43.06, 141.35, 'Asia/Tokyo', 'zh'],
  ['那霸', 'Naha', '日本', 26.21, 127.68, 'Asia/Tokyo', 'okinawa 冲绳'],
  ['首尔', 'Seoul', '韩国', 37.57, 126.98, 'Asia/Seoul', 'se'],
  ['釜山', 'Busan', '韩国', 35.18, 129.08, 'Asia/Seoul', 'fs'],
  ['乌兰巴托', 'Ulaanbaatar', '蒙古', 47.92, 106.92, 'Asia/Ulaanbaatar', 'wlbt'],
  ['新加坡', 'Singapore', '新加坡', 1.35, 103.82, 'Asia/Singapore', 'xjp sg'],
  ['吉隆坡', 'Kuala Lumpur', '马来西亚', 3.14, 101.69, 'Asia/Kuala_Lumpur', 'jlp kl'],
  ['曼谷', 'Bangkok', '泰国', 13.76, 100.5, 'Asia/Bangkok', 'mg bkk'],
  ['清迈', 'Chiang Mai', '泰国', 18.79, 98.99, 'Asia/Bangkok', 'qm'],
  ['河内', 'Hanoi', '越南', 21.03, 105.85, 'Asia/Ho_Chi_Minh', 'hn'],
  ['胡志明市', 'Ho Chi Minh City', '越南', 10.82, 106.63, 'Asia/Ho_Chi_Minh', 'hzms saigon'],
  ['雅加达', 'Jakarta', '印度尼西亚', -6.21, 106.85, 'Asia/Jakarta', 'yjd'],
  ['巴厘岛', 'Denpasar', '印度尼西亚', -8.67, 115.21, 'Asia/Makassar', 'bali bld'],
  ['马尼拉', 'Manila', '菲律宾', 14.6, 120.98, 'Asia/Manila', 'mnl'],
  ['金边', 'Phnom Penh', '柬埔寨', 11.56, 104.92, 'Asia/Phnom_Penh', 'jb'],
  ['仰光', 'Yangon', '缅甸', 16.87, 96.2, 'Asia/Yangon', 'yg'],
  ['新德里', 'New Delhi', '印度', 28.61, 77.21, 'Asia/Kolkata', 'xdl delhi'],
  ['孟买', 'Mumbai', '印度', 19.08, 72.88, 'Asia/Kolkata', 'mm'],
  ['班加罗尔', 'Bengaluru', '印度', 12.97, 77.59, 'Asia/Kolkata', 'bjle bangalore'],
  ['加尔各答', 'Kolkata', '印度', 22.57, 88.36, 'Asia/Kolkata', 'jegd'],
  ['加德满都', 'Kathmandu', '尼泊尔', 27.72, 85.32, 'Asia/Kathmandu', 'jdmd'],
  ['科伦坡', 'Colombo', '斯里兰卡', 6.93, 79.86, 'Asia/Colombo', 'klp'],
  ['伊斯兰堡', 'Islamabad', '巴基斯坦', 33.69, 73.04, 'Asia/Karachi', 'yslb'],
  ['阿拉木图', 'Almaty', '哈萨克斯坦', 43.24, 76.89, 'Asia/Almaty', 'almt'],
  ['塔什干', 'Tashkent', '乌兹别克斯坦', 41.3, 69.24, 'Asia/Tashkent', 'tsg'],
  ['迪拜', 'Dubai', '阿联酋', 25.2, 55.27, 'Asia/Dubai', 'db uae'],
  ['阿布扎比', 'Abu Dhabi', '阿联酋', 24.45, 54.38, 'Asia/Dubai', 'abzb'],
  ['多哈', 'Doha', '卡塔尔', 25.29, 51.53, 'Asia/Qatar', 'dh'],
  ['利雅得', 'Riyadh', '沙特阿拉伯', 24.71, 46.68, 'Asia/Riyadh', 'lyd'],
  ['德黑兰', 'Tehran', '伊朗', 35.69, 51.39, 'Asia/Tehran', 'dhl'],
  ['耶路撒冷', 'Jerusalem', '以色列', 31.77, 35.21, 'Asia/Jerusalem', 'ylsl'],
  ['特拉维夫', 'Tel Aviv', '以色列', 32.09, 34.78, 'Asia/Jerusalem', 'tlwf'],
  ['伊斯坦布尔', 'Istanbul', '土耳其', 41.01, 28.98, 'Europe/Istanbul', 'ystbe'],

  // 欧洲（覆盖地中海至高纬北极圈）
  ['伦敦', 'London', '英国', 51.51, -0.13, 'Europe/London', 'ld uk'],
  ['爱丁堡', 'Edinburgh', '英国', 55.95, -3.19, 'Europe/London', 'adb'],
  ['都柏林', 'Dublin', '爱尔兰', 53.35, -6.26, 'Europe/Dublin', 'dbl'],
  ['巴黎', 'Paris', '法国', 48.86, 2.35, 'Europe/Paris', 'bl'],
  ['马赛', 'Marseille', '法国', 43.3, 5.37, 'Europe/Paris', 'ms'],
  ['柏林', 'Berlin', '德国', 52.52, 13.41, 'Europe/Berlin', 'bl'],
  ['慕尼黑', 'Munich', '德国', 48.14, 11.58, 'Europe/Berlin', 'mnh'],
  ['法兰克福', 'Frankfurt', '德国', 50.11, 8.68, 'Europe/Berlin', 'flkf'],
  ['阿姆斯特丹', 'Amsterdam', '荷兰', 52.37, 4.9, 'Europe/Amsterdam', 'amstd'],
  ['布鲁塞尔', 'Brussels', '比利时', 50.85, 4.35, 'Europe/Brussels', 'blse'],
  ['苏黎世', 'Zurich', '瑞士', 47.37, 8.54, 'Europe/Zurich', 'sls'],
  ['日内瓦', 'Geneva', '瑞士', 46.2, 6.14, 'Europe/Zurich', 'rnw'],
  ['维也纳', 'Vienna', '奥地利', 48.21, 16.37, 'Europe/Vienna', 'wyn'],
  ['布拉格', 'Prague', '捷克', 50.08, 14.44, 'Europe/Prague', 'blg'],
  ['华沙', 'Warsaw', '波兰', 52.23, 21.01, 'Europe/Warsaw', 'hs'],
  ['布达佩斯', 'Budapest', '匈牙利', 47.5, 19.04, 'Europe/Budapest', 'bdps'],
  ['罗马', 'Rome', '意大利', 41.9, 12.5, 'Europe/Rome', 'lm'],
  ['米兰', 'Milan', '意大利', 45.46, 9.19, 'Europe/Rome', 'ml'],
  ['威尼斯', 'Venice', '意大利', 45.44, 12.32, 'Europe/Rome', 'wns'],
  ['马德里', 'Madrid', '西班牙', 40.42, -3.7, 'Europe/Madrid', 'mdl'],
  ['巴塞罗那', 'Barcelona', '西班牙', 41.39, 2.17, 'Europe/Madrid', 'bsln'],
  ['里斯本', 'Lisbon', '葡萄牙', 38.72, -9.14, 'Europe/Lisbon', 'lsb'],
  ['雅典', 'Athens', '希腊', 37.98, 23.73, 'Europe/Athens', 'yd'],
  ['哥本哈根', 'Copenhagen', '丹麦', 55.68, 12.57, 'Europe/Copenhagen', 'gbhg'],
  ['斯德哥尔摩', 'Stockholm', '瑞典', 59.33, 18.07, 'Europe/Stockholm', 'sdgem'],
  ['奥斯陆', 'Oslo', '挪威', 59.91, 10.75, 'Europe/Oslo', 'asl'],
  ['卑尔根', 'Bergen', '挪威', 60.39, 5.32, 'Europe/Oslo', 'beg'],
  ['特罗姆瑟', 'Tromso', '挪威', 69.65, 18.96, 'Europe/Oslo', 'tlms tromsoe'],
  ['朗伊尔城', 'Longyearbyen', '挪威 · 斯瓦尔巴', 78.22, 15.63, 'Arctic/Longyearbyen', 'lyec svalbard'],
  ['赫尔辛基', 'Helsinki', '芬兰', 60.17, 24.94, 'Europe/Helsinki', 'hexj'],
  ['罗瓦涅米', 'Rovaniemi', '芬兰', 66.5, 25.73, 'Europe/Helsinki', 'lwnm arctic'],
  ['雷克雅未克', 'Reykjavik', '冰岛', 64.15, -21.94, 'Atlantic/Reykjavik', 'lkywk iceland'],
  ['莫斯科', 'Moscow', '俄罗斯', 55.76, 37.62, 'Europe/Moscow', 'msk'],
  ['圣彼得堡', 'Saint Petersburg', '俄罗斯', 59.93, 30.34, 'Europe/Moscow', 'sbdb'],
  ['摩尔曼斯克', 'Murmansk', '俄罗斯', 68.97, 33.07, 'Europe/Moscow', 'memsk'],
  ['雅库茨克', 'Yakutsk', '俄罗斯', 62.04, 129.73, 'Asia/Yakutsk', 'ykck'],
  ['海参崴', 'Vladivostok', '俄罗斯', 43.12, 131.89, 'Asia/Vladivostok', 'hsw'],
  ['努克', 'Nuuk', '格陵兰', 64.18, -51.72, 'America/Nuuk', 'nk greenland'],

  // 北美洲
  ['纽约', 'New York', '美国', 40.71, -74.01, 'America/New_York', 'ny nyc'],
  ['波士顿', 'Boston', '美国', 42.36, -71.06, 'America/New_York', 'bsd'],
  ['华盛顿', 'Washington D.C.', '美国', 38.91, -77.04, 'America/New_York', 'hsd dc'],
  ['迈阿密', 'Miami', '美国', 25.76, -80.19, 'America/New_York', 'mam'],
  ['芝加哥', 'Chicago', '美国', 41.88, -87.63, 'America/Chicago', 'zjg'],
  ['休斯敦', 'Houston', '美国', 29.76, -95.37, 'America/Chicago', 'xsd'],
  ['丹佛', 'Denver', '美国', 39.74, -104.99, 'America/Denver', 'df'],
  ['菲尼克斯', 'Phoenix', '美国', 33.45, -112.07, 'America/Phoenix', 'fnks 凤凰城'],
  ['洛杉矶', 'Los Angeles', '美国', 34.05, -118.24, 'America/Los_Angeles', 'lsj la'],
  ['旧金山', 'San Francisco', '美国', 37.77, -122.42, 'America/Los_Angeles', 'jjs sf'],
  ['西雅图', 'Seattle', '美国', 47.61, -122.33, 'America/Los_Angeles', 'xyt'],
  ['檀香山', 'Honolulu', '美国 · 夏威夷', 21.31, -157.86, 'Pacific/Honolulu', 'txs hawaii'],
  ['安克雷奇', 'Anchorage', '美国 · 阿拉斯加', 61.22, -149.9, 'America/Anchorage', 'akl alaska'],
  ['乌特恰维克', 'Utqiagvik', '美国 · 阿拉斯加', 71.29, -156.79, 'America/Anchorage', 'barrow 巴罗'],
  ['多伦多', 'Toronto', '加拿大', 43.65, -79.38, 'America/Toronto', 'dld'],
  ['温哥华', 'Vancouver', '加拿大', 49.28, -123.12, 'America/Vancouver', 'wgh'],
  ['蒙特利尔', 'Montreal', '加拿大', 45.5, -73.57, 'America/Toronto', 'mtle'],
  ['渥太华', 'Ottawa', '加拿大', 45.42, -75.7, 'America/Toronto', 'wth'],
  ['黄刀镇', 'Yellowknife', '加拿大', 62.45, -114.37, 'America/Edmonton', 'hdz'],
  ['墨西哥城', 'Mexico City', '墨西哥', 19.43, -99.13, 'America/Mexico_City', 'mxgc'],
  ['哈瓦那', 'Havana', '古巴', 23.11, -82.37, 'America/Havana', 'hwn'],
  ['巴拿马城', 'Panama City', '巴拿马', 8.98, -79.52, 'America/Panama', 'bnmc'],

  // 南美洲（含赤道与高纬南半球）
  ['波哥大', 'Bogota', '哥伦比亚', 4.71, -74.07, 'America/Bogota', 'bgd'],
  ['基多', 'Quito', '厄瓜多尔', -0.18, -78.47, 'America/Guayaquil', 'jd equator'],
  ['利马', 'Lima', '秘鲁', -12.05, -77.04, 'America/Lima', 'lm'],
  ['拉巴斯', 'La Paz', '玻利维亚', -16.49, -68.12, 'America/La_Paz', 'lbs'],
  ['圣保罗', 'Sao Paulo', '巴西', -23.55, -46.63, 'America/Sao_Paulo', 'sbl'],
  ['里约热内卢', 'Rio de Janeiro', '巴西', -22.91, -43.17, 'America/Sao_Paulo', 'ly'],
  ['巴西利亚', 'Brasilia', '巴西', -15.79, -47.88, 'America/Sao_Paulo', 'bxly'],
  ['圣地亚哥', 'Santiago', '智利', -33.45, -70.67, 'America/Santiago', 'sdyg'],
  ['布宜诺斯艾利斯', 'Buenos Aires', '阿根廷', -34.6, -58.38, 'America/Argentina/Buenos_Aires', 'byns'],
  ['蓬塔阿雷纳斯', 'Punta Arenas', '智利', -53.16, -70.91, 'America/Punta_Arenas', 'ptalns'],
  ['乌斯怀亚', 'Ushuaia', '阿根廷', -54.8, -68.3, 'America/Argentina/Ushuaia', 'wshy'],

  // 非洲
  ['开罗', 'Cairo', '埃及', 30.04, 31.24, 'Africa/Cairo', 'kl'],
  ['阿斯旺', 'Aswan', '埃及', 24.09, 32.9, 'Africa/Cairo', 'asw'],
  ['卡萨布兰卡', 'Casablanca', '摩洛哥', 33.57, -7.59, 'Africa/Casablanca', 'ksblk'],
  ['拉各斯', 'Lagos', '尼日利亚', 6.52, 3.38, 'Africa/Lagos', 'lgs'],
  ['阿迪斯阿贝巴', 'Addis Ababa', '埃塞俄比亚', 9.03, 38.74, 'Africa/Addis_Ababa', 'adsabb'],
  ['内罗毕', 'Nairobi', '肯尼亚', -1.29, 36.82, 'Africa/Nairobi', 'nlb'],
  ['金沙萨', 'Kinshasa', '刚果（金）', -4.44, 15.27, 'Africa/Kinshasa', 'jss'],
  ['约翰内斯堡', 'Johannesburg', '南非', -26.2, 28.05, 'Africa/Johannesburg', 'yhnsb'],
  ['开普敦', 'Cape Town', '南非', -33.92, 18.42, 'Africa/Johannesburg', 'kpd'],

  // 大洋洲与南极
  ['悉尼', 'Sydney', '澳大利亚', -33.87, 151.21, 'Australia/Sydney', 'xn'],
  ['墨尔本', 'Melbourne', '澳大利亚', -37.81, 144.96, 'Australia/Melbourne', 'meb'],
  ['布里斯班', 'Brisbane', '澳大利亚', -27.47, 153.03, 'Australia/Brisbane', 'blsb'],
  ['珀斯', 'Perth', '澳大利亚', -31.95, 115.86, 'Australia/Perth', 'ps'],
  ['达尔文', 'Darwin', '澳大利亚', -12.46, 130.84, 'Australia/Darwin', 'dew'],
  ['霍巴特', 'Hobart', '澳大利亚', -42.88, 147.33, 'Australia/Hobart', 'hbt'],
  ['奥克兰', 'Auckland', '新西兰', -36.85, 174.76, 'Pacific/Auckland', 'akl'],
  ['惠灵顿', 'Wellington', '新西兰', -41.29, 174.78, 'Pacific/Auckland', 'hld'],
  ['皇后镇', 'Queenstown', '新西兰', -45.03, 168.66, 'Pacific/Auckland', 'hhz'],
  ['长城站', 'Great Wall Station', '南极 · 乔治王岛', -62.22, -58.96, 'Antarctica/Palmer', 'ccz antarctica'],
  ['中山站', 'Zhongshan Station', '南极', -69.37, 76.37, 'Antarctica/Davis', 'zsz antarctica'],
  ['麦克默多站', 'McMurdo Station', '南极', -77.85, 166.67, 'Antarctica/McMurdo', 'mkmd antarctica'],
];

export const WORLD_CITIES: readonly WorldCity[] = RAW_CITIES.map(
  ([nameZh, nameEn, countryZh, lat, lon, timeZone, aliases], idx) => ({
    id: `${nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}`,
    nameZh,
    nameEn,
    countryZh,
    lat,
    lon,
    timeZone,
    aliases,
  })
);

/** Curated default cities spanning Northern/Southern Hemispheres when the search box is focused empty. */
const FEATURED_CITY_NAMES = [
  '北京',
  '上海',
  '南京',
  '东京',
  '新加坡',
  '伦敦',
  '纽约',
  '雷克雅未克',
  '朗伊尔城',
  '悉尼',
  '乌斯怀亚',
] as const;

export const FEATURED_CITIES: readonly WorldCity[] = FEATURED_CITY_NAMES.map((name) =>
  WORLD_CITIES.find((c) => c.nameZh === name)
).filter((c): c is WorldCity => Boolean(c));

export function findCityByName(nameZh: string): WorldCity | undefined {
  return WORLD_CITIES.find((c) => c.nameZh === nameZh);
}

/**
 * Instant client-side search across Chinese name, English name, country, and pinyin/initials.
 */
export function searchLocalCities(query: string, limit = 10): WorldCity[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...FEATURED_CITIES];

  const scored: Array<{ city: WorldCity; score: number }> = [];
  for (const city of WORLD_CITIES) {
    const zh = city.nameZh.toLowerCase();
    const en = city.nameEn.toLowerCase();
    const country = city.countryZh.toLowerCase();
    const alias = (city.aliases ?? '').toLowerCase();

    let score = 0;
    if (zh === q || en === q) score = 100;
    else if (zh.startsWith(q) || en.startsWith(q)) score = 80;
    else if (alias.split(/\s+/).some((tok) => tok === q || tok.startsWith(q))) score = 70;
    else if (zh.includes(q) || en.includes(q)) score = 55;
    else if (country.includes(q)) score = 35;
    else if (alias.includes(q)) score = 25;

    if (score > 0) {
      scored.push({ city, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.city.nameEn.localeCompare(b.city.nameEn));
  return scored.slice(0, limit).map((item) => item.city);
}

interface OpenMeteoGeocodingResult {
  id: number;
  name: string;
  country?: string;
  admin1?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

/**
 * Optional online global geocoding fallback (Open-Meteo, CORS-enabled, no API key)
 * for smaller towns/cities not in the built-in dataset. Fails silently if offline.
 */
export async function searchRemoteCities(
  query: string,
  signal?: AbortSignal
): Promise<WorldCity[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=zh&format=json`;

  const res = await fetch(url, { signal });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: OpenMeteoGeocodingResult[] };
  if (!Array.isArray(data.results)) return [];

  return data.results.map((r) => ({
    id: `geo-${r.id}`,
    nameZh: r.name,
    nameEn: r.name,
    countryZh: r.country || r.admin1 || '',
    lat: Number(r.latitude.toFixed(2)),
    lon: Number(r.longitude.toFixed(2)),
    timeZone: isValidTimeZone(r.timezone) ? r.timezone : undefined,
  }));
}
