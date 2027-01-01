import { Headphones, Laptop, Monitor, Package, Smartphone, Tablet, Tv, Watch, type LucideIcon } from 'lucide-react';

/**
 * Device picker data. The shopkeeper taps a device, taps (or types) a brand,
 * and optionally types the model. Saved as the entry's `itemName` (device
 * label) and `brandModel` ("Brand Model"), so existing data and messages keep
 * working.
 */
export type DeviceKey = 'mobile' | 'laptop' | 'watch' | 'tablet' | 'audio' | 'tv' | 'computer' | 'other';

export interface DeviceDef {
  key: DeviceKey;
  label: string; // tile label
  itemName: string; // what is saved and used in messages
  icon: LucideIcon;
  brands: string[];
  modelHint: string;
  match: RegExp; // recognise older free-text items
}

export const DEVICES: DeviceDef[] = [
  {
    key: 'mobile',
    label: 'Mobile',
    itemName: 'Mobile phone',
    icon: Smartphone,
    brands: ['Samsung', 'Apple', 'Vivo', 'Oppo', 'Redmi', 'Realme', 'OnePlus', 'Motorola', 'Poco', 'iQOO', 'Nothing', 'Google'],
    modelHint: 'e.g. Galaxy A52',
    match: /\b(mobile|phone|smartphone|cell ?phone|iphone)\b/i,
  },
  {
    key: 'laptop',
    label: 'Laptop',
    itemName: 'Laptop',
    icon: Laptop,
    brands: ['HP', 'Dell', 'Lenovo', 'Asus', 'Acer', 'Apple', 'MSI', 'Samsung'],
    modelHint: 'e.g. IdeaPad 3',
    match: /\b(laptop|notebook|macbook|chromebook)\b/i,
  },
  {
    key: 'watch',
    label: 'Watch',
    itemName: 'Watch',
    icon: Watch,
    brands: ['Titan', 'Fastrack', 'Sonata', 'Casio', 'Timex', 'Fossil', 'Noise', 'boAt', 'Apple'],
    modelHint: 'e.g. Edge',
    match: /\b(watch|smartwatch|wrist ?watch|clock)\b/i,
  },
  {
    key: 'tablet',
    label: 'Tablet',
    itemName: 'Tablet',
    icon: Tablet,
    brands: ['Apple', 'Samsung', 'Lenovo', 'Xiaomi', 'Realme', 'OnePlus'],
    modelHint: 'e.g. iPad 9th gen',
    match: /\b(tablet|ipad|tab)\b/i,
  },
  {
    key: 'audio',
    label: 'Audio',
    itemName: 'Audio device',
    icon: Headphones,
    brands: ['boAt', 'JBL', 'Sony', 'Noise', 'Realme', 'OnePlus', 'Apple', 'Bose', 'Zebronics'],
    modelHint: 'e.g. Airdopes 141',
    match: /\b(speaker|earbuds?|ear ?phones?|head ?phones?|headset|audio|soundbar|airpods|neckband)\b/i,
  },
  {
    key: 'tv',
    label: 'TV',
    itemName: 'TV',
    icon: Tv,
    brands: ['Samsung', 'LG', 'Sony', 'Mi', 'TCL', 'OnePlus', 'Panasonic', 'Vu'],
    modelHint: 'e.g. 43" Crystal 4K',
    match: /\b(tv|television|led tv|smart tv)\b/i,
  },
  {
    key: 'computer',
    label: 'Computer',
    itemName: 'Computer',
    icon: Monitor,
    brands: ['HP', 'Dell', 'Lenovo', 'Acer', 'Asus', 'Apple'],
    modelHint: 'e.g. OptiPlex 3080',
    match: /\b(computer|desktop|pc|cpu|monitor|printer)\b/i,
  },
  {
    key: 'other',
    label: 'Other',
    itemName: '',
    icon: Package,
    brands: [],
    modelHint: 'Model (optional)',
    match: /$^/,
  },
];

export const deviceByKey = (key: DeviceKey): DeviceDef => DEVICES.find((d) => d.key === key)!;

/** Shops that mostly do watches see the Watch tile first. */
export function orderedDevices(shopType: string): DeviceDef[] {
  if (shopType !== 'Watches') return DEVICES;
  const watch = deviceByKey('watch');
  return [watch, ...DEVICES.filter((d) => d.key !== 'watch')];
}

export function detectDevice(itemName: string): DeviceKey | null {
  const text = itemName.trim();
  if (!text) return null;
  const exact = DEVICES.find((d) => d.itemName && d.itemName.toLowerCase() === text.toLowerCase());
  if (exact) return exact.key;
  return DEVICES.find((d) => d.key !== 'other' && d.match.test(text))?.key ?? 'other';
}

const ALL_BRANDS = [...new Set(DEVICES.flatMap((d) => d.brands))].sort((a, b) => b.length - a.length);

/** "Samsung Galaxy A52" → { brand: 'Samsung', model: 'Galaxy A52' }. */
export function splitBrandModel(brandModel: string | null | undefined, extraBrands: string[] = []): { brand: string; model: string } {
  const text = (brandModel ?? '').trim().replace(/\s+/g, ' ');
  if (!text) return { brand: '', model: '' };
  const lower = text.toLowerCase();
  for (const b of [...extraBrands, ...ALL_BRANDS]) {
    const bl = b.toLowerCase();
    if (lower === bl) return { brand: b, model: '' };
    if (lower.startsWith(bl + ' ')) return { brand: b, model: text.slice(b.length + 1) };
  }
  // Unknown brand: treat the first word as the brand.
  const [first, ...rest] = text.split(' ');
  return { brand: first, model: rest.join(' ') };
}

export function joinBrandModel(brand: string, model: string): string {
  const b = brand.trim().replace(/\s+/g, ' ');
  const m = model.trim().replace(/\s+/g, ' ');
  if (!b) return m;
  if (!m) return b;
  return m.toLowerCase().startsWith(b.toLowerCase() + ' ') ? m : `${b} ${m}`;
}

// Product lines people often type instead of the brand.
const MODEL_TO_BRAND: Record<string, string> = {
  iphone: 'Apple',
  ipad: 'Apple',
  macbook: 'Apple',
  airpods: 'Apple',
  imac: 'Apple',
  galaxy: 'Samsung',
  pixel: 'Google',
  thinkpad: 'Lenovo',
  ideapad: 'Lenovo',
  pavilion: 'HP',
  inspiron: 'Dell',
  vostro: 'Dell',
  airdopes: 'boAt',
  rockerz: 'boAt',
};

/** Brands this shop has used before for this device come first. */
export function brandSuggestions(device: DeviceKey, history: { itemName: string; brandModel: string | null }[]): string[] {
  const def = deviceByKey(device);
  const counts = new Map<string, number>();
  for (const h of history) {
    if (detectDevice(h.itemName) !== device || !h.brandModel) continue;
    const split = splitBrandModel(h.brandModel, def.brands);
    const brand = MODEL_TO_BRAND[split.brand.toLowerCase()] ?? split.brand;
    if (!brand || /^\d/.test(brand)) continue;
    const canonical = def.brands.find((b) => b.toLowerCase() === brand.toLowerCase()) ?? brand;
    counts.set(canonical, (counts.get(canonical) ?? 0) + 1);
  }
  const used = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([b]) => b);
  return [...new Set([...used, ...def.brands])].slice(0, 12);
}
