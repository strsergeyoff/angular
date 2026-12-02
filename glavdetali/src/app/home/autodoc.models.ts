export const VEHICLE_CATEGORIES = ['Легковые', 'Грузовые', 'Мотоциклы'] as const;
export type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number];

export interface ApiBrand {
  id: number;
  name: string;
}

export interface ApiBrandsResponse {
  popularItems?: ApiBrand[];
  items?: ApiBrand[];
}

export interface ApiModelLeaf {
  id: number;
  name: string;
  type: string;
  seriesName?: string;
  yearFrom?: string;
  yearTo?: string;
}

export interface ApiModelItem {
  brandId: number;
  id?: number;
  name: string;
  type: string;
  models?: ApiModelLeaf[];
}

export interface ApiModelsResponse {
  popularItems?: ApiModelItem[];
  items?: ApiModelItem[];
  totalCount?: number;
}

export interface ModelLeaf {
  value: string;
  label: string;
  secondaryLabel?: string;
}

export interface ModelExpandable {
  id: string;
  label: string;
  children: readonly ModelLeaf[];
}

export type ModelListItem = string | ModelExpandable;

export interface ModelGroup {
  label: string;
  items: readonly ModelListItem[];
  sectionTitle?: string;
  nestInPreviousSection?: boolean;
}

export interface BrandCatalog {
  groups: ReadonlyArray<readonly string[]>;
  labels: readonly string[];
  items: readonly string[];
  byName: ReadonlyMap<string, ApiBrand>;
}

export function mapModelTypeToCategory(type: string | undefined): VehicleCategory {
  const t = (type ?? '').trim().toLowerCase();
  if (!t) {
    return 'Легковые';
  }
  if (/moto|motorcycle|bike|мото|скутер|квадро/i.test(t)) {
    return 'Мотоциклы';
  }
  if (/truck|груз|lcv|commercial|фург|самосвал|тягач|автобус|спец/i.test(t)) {
    return 'Грузовые';
  }
  return 'Легковые';
}

export function formatYearMonth(raw?: string): string | null {
  if (!raw || raw.length !== 6) {
    return null;
  }
  return `${raw.slice(4, 6)}.${raw.slice(0, 4)}`;
}

export function isExpandable(item: ModelListItem): item is ModelExpandable {
  return typeof item !== 'string';
}

export function buildBrandCatalog(data: ApiBrandsResponse): BrandCatalog {
  const popularBrands = (data.popularItems ?? []).filter((b) => b?.name);
  const allBrands = (data.items ?? []).filter((b) => b?.name);
  const popular = popularBrands.map((b) => b.name);
  const popularSet = new Set(popular);
  const rest = allBrands.map((b) => b.name).filter((name) => !popularSet.has(name));

  const byName = new Map<string, ApiBrand>();
  for (const b of [...popularBrands, ...allBrands]) {
    if (b?.name) {
      byName.set(b.name, b);
    }
  }

  if (!popular.length) {
    return { groups: [], labels: [], items: allBrands.map((b) => b.name), byName };
  }

  const labels = ['Популярные'];
  const grouped: string[][] = [popular];
  if (rest.length) {
    grouped.push(rest);
    labels.push('Все');
  }

  return { groups: grouped, labels, items: [], byName };
}

function toTreeItems(src: ApiModelItem[] | undefined): ModelListItem[] {
  const out: ModelListItem[] = [];
  for (const it of src ?? []) {
    if (!it?.name) {
      continue;
    }
    const children = (it.models ?? [])
      .filter((m) => m?.name)
      .map((m) => {
        const from = formatYearMonth(m.yearFrom);
        const to = formatYearMonth(m.yearTo);
        let secondaryLabel: string | undefined;
        if (from && to) {
          secondaryLabel = `${from} - ${to}`;
        } else if (from && !to) {
          secondaryLabel = `${from} - н. в.`;
        }
        return { value: m.name, label: m.name, secondaryLabel };
      });
    if (children.length > 0) {
      out.push({ id: `${it.brandId}:${it.name}`, label: it.name, children });
    } else {
      out.push(it.name);
    }
  }
  return out;
}

export function buildModelGroups(data: ApiModelsResponse): ModelGroup[] {
  const popularSet = new Set(
    (data.popularItems ?? []).map((x) => x?.name).filter(Boolean) as string[],
  );
  const allItemsRaw = (data.items ?? []).filter((x) => x?.name && !popularSet.has(x.name));
  const hasPopularSection = (data.popularItems ?? []).length > 0;
  const groups: ModelGroup[] = [];

  for (const cat of VEHICLE_CATEGORIES) {
    const popularSrc = (data.popularItems ?? []).filter(
      (x) => x?.name && mapModelTypeToCategory(x.type) === cat,
    );
    const allSrc = allItemsRaw.filter((x) => mapModelTypeToCategory(x.type) === cat);
    const popularItems = toTreeItems(popularSrc);
    const allItems = toTreeItems(allSrc);

    if (!popularItems.length && !allItems.length) {
      continue;
    }

    if (!hasPopularSection) {
      if (allItems.length) {
        groups.push({ sectionTitle: cat, label: '', items: allItems });
      }
      continue;
    }

    if (popularItems.length && allItems.length) {
      groups.push({ sectionTitle: cat, label: 'Популярные', items: popularItems });
      groups.push({ label: 'Все', items: allItems, nestInPreviousSection: true });
    } else if (popularItems.length) {
      groups.push({ sectionTitle: cat, label: 'Популярные', items: popularItems });
    } else if (allItems.length) {
      groups.push({ sectionTitle: cat, label: '', items: allItems });
    }
  }

  return groups;
}

function includesQuery(text: string, search: string): boolean {
  return text.toLowerCase().includes(search.trim().toLowerCase());
}

function itemMatches(item: ModelListItem, search: string): boolean {
  if (typeof item === 'string') {
    return includesQuery(item, search);
  }
  if (includesQuery(item.label, search)) {
    return true;
  }
  return item.children.some(
    (c) =>
      includesQuery(c.label, search) ||
      (c.secondaryLabel ? includesQuery(c.secondaryLabel, search) : false),
  );
}

function filterItem(item: ModelListItem, search: string): ModelListItem | null {
  if (typeof item === 'string') {
    return includesQuery(item, search) ? item : null;
  }
  if (includesQuery(item.label, search)) {
    return item;
  }
  const children = item.children.filter(
    (c) =>
      includesQuery(c.label, search) ||
      (c.secondaryLabel ? includesQuery(c.secondaryLabel, search) : false),
  );
  return children.length ? { ...item, children } : null;
}

export function filterModelGroups(groups: readonly ModelGroup[], search: string): ModelGroup[] {
  const q = search.trim();
  if (!q) {
    return [...groups];
  }
  return groups
    .map((g) => ({
      ...g,
      items: g.items.map((it) => filterItem(it, q)).filter((x): x is ModelListItem => x != null),
    }))
    .filter((g) => g.items.length > 0 && g.items.some((it) => itemMatches(it, q)));
}
