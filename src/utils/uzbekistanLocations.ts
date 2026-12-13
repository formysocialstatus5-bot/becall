import { UZBEKISTAN_REGIONS } from './calculations';

export const UZBEKISTAN_DISTRICTS_BY_REGION: Record<string, readonly string[]> = {
  'Toshkent shahri': [
    'Bektemir',
    'Chilonzor',
    'Mirobod',
    'Mirzo Ulug‘bek',
    'Olmazor',
    'Sergeli',
    'Shayxontohur',
    'Uchtepa',
    'Yakkasaroy',
    'Yangihayot',
    'Yashnobod',
    'Yunusobod',
  ],
  'Toshkent viloyati': [
    'Angren',
    'Bekobod',
    'Bo‘ka',
    'Bo‘stonliq',
    'Chinoz',
    'Chirchiq',
    'Nurafshon',
    'O‘rta Chirchiq',
    'Ohangaron',
    'Olmaliq',
    'Oqqo‘rg‘on',
    'Parkent',
    'Piskent',
    'Qibray',
    'Quyi Chirchiq',
    'Toshkent tumani',
    'Yangiyo‘l',
    'Yuqori Chirchiq',
    'Zangiota',
  ],
  Qashqadaryo: [
    'Chiroqchi',
    'Dehqonobod',
    'G‘uzor',
    'Kasbi',
    'Kitob',
    'Ko‘kdala',
    'Koson',
    'Mirishkor',
    'Muborak',
    'Nishon',
    'Qamashi',
    'Qarshi',
    'Shahrisabz',
    'Yakkabog‘',
  ],
  Samarqand: [
    'Bulung‘ur',
    'Ishtixon',
    'Jomboy',
    'Kattaqo‘rg‘on',
    'Narpay',
    'Nurobod',
    'Oqdaryo',
    'Pastdarg‘om',
    'Paxtachi',
    'Payariq',
    'Qo‘shrabot',
    'Samarqand shahri',
    'Samarqand tumani',
    'Toyloq',
    'Urgut',
  ],
  'Farg‘ona': [
    'Bag‘dod',
    'Beshariq',
    'Buvayda',
    'Dang‘ara',
    'Farg‘ona shahri',
    'Farg‘ona tumani',
    'Furqat',
    'Marg‘ilon',
    'O‘zbekiston',
    'Oltiariq',
    'Qo‘qon',
    'Qo‘shtepa',
    'Quva',
    'Quvasoy',
    'Rishton',
    'So‘x',
    'Toshloq',
    'Uchko‘prik',
    'Yozyovon',
  ],
  Andijon: [
    'Andijon shahri',
    'Andijon tumani',
    'Asaka',
    'Baliqchi',
    'Bo‘ston',
    'Buloqboshi',
    'Izboskan',
    'Jalaquduq',
    'Marhamat',
    'Oltinko‘l',
    'Paxtaobod',
    'Qo‘rg‘ontepa',
    'Shahrixon',
    'Ulug‘nor',
    'Xo‘jaobod',
    'Xonobod',
  ],
  Namangan: [
    'Chortoq',
    'Chust',
    'Davlatobod',
    'Kosonsoy',
    'Mingbuloq',
    'Namangan shahri',
    'Namangan tumani',
    'Norin',
    'Pop',
    'To‘raqo‘rg‘on',
    'Uchqo‘rg‘on',
    'Uychi',
    'Yangi Namangan',
    'Yangiqo‘rg‘on',
  ],
  Buxoro: [
    'Buxoro shahri',
    'Buxoro tumani',
    'G‘ijduvon',
    'Jondor',
    'Kogon',
    'Olot',
    'Peshku',
    'Qorako‘l',
    'Qorovulbozor',
    'Romitan',
    'Shofirkon',
    'Vobkent',
  ],
  Xorazm: [
    'Bog‘ot',
    'Gurlan',
    'Hazorasp',
    'Qo‘shko‘pir',
    'Shovot',
    'Tuproqqal‘a',
    'Urganch',
    'Xiva',
    'Xonqa',
    'Yangiariq',
    'Yangibozor',
  ],
  Surxondaryo: [
    'Angor',
    'Bandixon',
    'Boysun',
    'Denov',
    'Jarqo‘rg‘on',
    'Muzrabot',
    'Oltinsoy',
    'Qiziriq',
    'Qumqo‘rg‘on',
    'Sariosiyo',
    'Sherobod',
    'Sho‘rchi',
    'Termiz',
    'Uzun',
  ],
  Jizzax: [
    'Arnasoy',
    'Baxmal',
    'Do‘stlik',
    'Forish',
    'G‘allaorol',
    'Jizzax shahri',
    'Mirzacho‘l',
    'Paxtakor',
    'Sharof Rashidov',
    'Yangiobod',
    'Zafarobod',
    'Zarbdor',
    'Zomin',
  ],
  Sirdaryo: [
    'Boyovut',
    'Guliston',
    'Mirzaobod',
    'Oqoltin',
    'Sardoba',
    'Sayxunobod',
    'Shirin',
    'Sirdaryo tumani',
    'Xovos',
    'Yangiyer',
  ],
  Navoiy: [
    'G‘ozg‘on',
    'Karmana',
    'Konimex',
    'Navbahor',
    'Navoiy shahri',
    'Nurota',
    'Qiziltepa',
    'Tomdi',
    'Uchquduq',
    'Xatirchi',
    'Zarafshon',
  ],
  'Qoraqalpog‘iston': [
    'Amudaryo',
    'Beruniy',
    'Bo‘zatov',
    'Chimboy',
    'Ellikqal‘a',
    'Kegeyli',
    'Mo‘ynoq',
    'Nukus',
    'Qanliko‘l',
    'Qo‘ng‘irot',
    'Qorao‘zak',
    'Shumanay',
    'Taxiatosh',
    'Taxtako‘pir',
    'To‘rtko‘l',
    'Xo‘jayli',
  ],
};

function normalizeRegionKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/['’`ʻʼ‘]/g, '‘')
    .replace(/\s+/g, ' ');
}

const REGION_LOOKUP = new Map<string, readonly string[]>(
  Object.entries(UZBEKISTAN_DISTRICTS_BY_REGION).map(([region, districts]) => [
    normalizeRegionKey(region),
    districts,
  ]),
);

export function getAllRegionsList(): readonly string[] {
  return UZBEKISTAN_REGIONS;
}

export function getDistrictsForRegion(region: string): string[] {
  const key = normalizeRegionKey(region);
  if (!key) return [];
  const exact = REGION_LOOKUP.get(key);
  if (exact) return [...exact];

  // Fallback for partial/short region names (e.g. "Toshkent" -> Toshkent shahri)
  if (key === 'toshkent') {
    return [...(UZBEKISTAN_DISTRICTS_BY_REGION['Toshkent shahri'] ?? [])];
  }
  return [];
}

export function isDistrictInRegion(region: string, district: string): boolean {
  const target = normalizeRegionKey(district);
  if (!target) return false;
  return getDistrictsForRegion(region).some((d) => normalizeRegionKey(d) === target);
}
