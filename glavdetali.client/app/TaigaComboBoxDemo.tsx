"use client"

import * as React from "react"
import {
  TaigaCombobox,
  type TaigaComboboxGroup,
  type TaigaComboboxListItem,
} from "@/app/TaigaCombobox"
import { ThemeToggle } from "@/app/ThemeToggle"

type ApiBrand = { id: number; name: string }

type ApiModelLeaf = {
  id: number
  name: string
  type: string
  seriesName?: string
  yearFrom?: string
  yearTo?: string
}

type ApiModelItem = {
  brandId: number
  id?: number
  name: string
  type: string
  models?: ApiModelLeaf[]
}

type ApiModelsResponse = {
  popularItems?: ApiModelItem[]
  items?: ApiModelItem[]
  totalCount?: number
}

const VEHICLE_CATEGORIES = ["Легковые", "Грузовые", "Мотоциклы"] as const
type VehicleCategory = (typeof VEHICLE_CATEGORIES)[number]

/** Maps API `type` to a fixed vehicle group (Autodoc catalog). */
function mapModelTypeToCategory(type: string | undefined): VehicleCategory {
  const t = (type ?? "").trim().toLowerCase()
  if (!t) return "Легковые"
  if (/moto|motorcycle|bike|мото|скутер|квадро/i.test(t)) return "Мотоциклы"
  if (/truck|груз|lcv|commercial|фург|самосвал|тягач|автобус|спец/i.test(t)) return "Грузовые"
  return "Легковые"
}

export function TaigaComboBoxDemo() {
  const [brandGroups, setBrandGroups] = React.useState<
    { label: string; items: readonly string[] }[]
  >([])
  const [brandItems, setBrandItems] = React.useState<readonly string[]>([])
  const [brandByName, setBrandByName] = React.useState<Map<string, ApiBrand>>(new Map())
  const [brandsLoading, setBrandsLoading] = React.useState(false)
  const [brandsError, setBrandsError] = React.useState<string | null>(null)
  const [selectedBrand, setSelectedBrand] = React.useState<string | null>(null)

  const [modelGroups, setModelGroups] = React.useState<TaigaComboboxGroup[]>([])
  const [modelsLoading, setModelsLoading] = React.useState(false)
  const [modelsError, setModelsError] = React.useState<string | null>(null)
  const [selectedModel, setSelectedModel] = React.useState<string | null>(null)

  React.useEffect(() => {
    const ac = new AbortController()

    const load = async () => {
      try {
        setBrandsLoading(true)
        setBrandsError(null)

        const res = await fetch(
          "/api/autodoc/brands?max=25",
          { signal: ac.signal }
        )
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }

        const data: {
          popularItems?: ApiBrand[]
          items?: ApiBrand[]
        } = await res.json()

        const popularBrands = (data.popularItems ?? []).filter((b) => b?.name)
        const allBrands = (data.items ?? []).filter((b) => b?.name)

        const popular = popularBrands.map((b) => b.name)
        const popularSet = new Set(popular)
        const all = allBrands.map((b) => b.name).filter((name) => !popularSet.has(name))

        // If there is no "Popular" section, don't show grouping and don't show "Все".
        if (!popular.length) {
          setBrandGroups([])
          setBrandItems(allBrands.map((b) => b.name))
        } else {
          const groups: { label: string; items: readonly string[] }[] = []
          groups.push({ label: "Популярные", items: popular })
          if (all.length) groups.push({ label: "Все", items: all })
          setBrandGroups(groups)
          setBrandItems([])
        }

        const map = new Map<string, ApiBrand>()
        for (const b of [...popularBrands, ...allBrands]) {
          if (!b?.name) continue
          map.set(b.name, b)
        }
        setBrandByName(map)
      } catch (e: any) {
        if (e?.name === "AbortError") return
        setBrandsError(e?.message ? String(e.message) : "Ошибка загрузки")
        setBrandGroups([])
        setBrandItems([])
        setBrandByName(new Map())
      } finally {
        setBrandsLoading(false)
      }
    }

    void load()
    return () => ac.abort()
  }, [])

  React.useEffect(() => {
    const brandName = selectedBrand
    if (!brandName) {
      setModelGroups([])
      setModelsError(null)
      setModelsLoading(false)
      setSelectedModel(null)
      return
    }

    const brand = brandByName.get(brandName)
    if (!brand?.id) {
      setModelGroups([])
      setModelsError("Не найден BrandId для выбранной марки")
      setModelsLoading(false)
      setSelectedModel(null)
      return
    }

    const ac = new AbortController()

    const load = async () => {
      try {
        setModelsLoading(true)
        setModelsError(null)
        setSelectedModel(null)

        const res = await fetch(`/api/autodoc/models?brandId=${encodeURIComponent(String(brand.id))}&max=25`, {
          signal: ac.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)

        const data: ApiModelsResponse = await res.json()

        const toTreeItems = (src: ApiModelItem[] | undefined) => {
          const out: TaigaComboboxListItem[] = []
          for (const it of src ?? []) {
            if (!it?.name) continue
            const children = (it.models ?? [])
              .filter((m) => m?.name)
              .map((m) => {
                const formatYearMonth = (raw?: string): string | null => {
                  if (!raw || raw.length !== 6) return null
                  const year = raw.slice(0, 4)
                  const month = raw.slice(4, 6)
                  return `${month}.${year}`
                }

                const from = formatYearMonth(m.yearFrom)
                const to = formatYearMonth(m.yearTo)

                let secondaryLabel: string | undefined
                if (from && to) {
                  secondaryLabel = `${from} - ${to}`
                } else if (from && !to) {
                  secondaryLabel = `${from} - н. в.`
                }

                return {
                  value: m.name,
                  label: m.name,
                  secondaryLabel,
                }
              })
            if (children.length > 0) {
              out.push({ id: `${it.brandId}:${it.name}`, label: it.name, children })
            } else {
              out.push(it.name)
            }
          }
          return out
        }

        const popularSet = new Set<string>(
          (data.popularItems ?? []).map((x) => x?.name).filter(Boolean) as string[]
        )
        const allItemsRaw = (data.items ?? []).filter((x) => x?.name && !popularSet.has(x.name))

        const buildGroupsForCategories = (hasPopularSection: boolean): TaigaComboboxGroup[] => {
          const groups: TaigaComboboxGroup[] = []

          for (const cat of VEHICLE_CATEGORIES) {
            const popularSrc = (data.popularItems ?? []).filter(
              (x) => x?.name && mapModelTypeToCategory(x.type) === cat
            )
            const allSrc = allItemsRaw.filter((x) => mapModelTypeToCategory(x.type) === cat)

            const popularItems = toTreeItems(popularSrc)
            const allItems = toTreeItems(allSrc)

            if (!popularItems.length && !allItems.length) continue

            if (!hasPopularSection) {
              if (allItems.length) {
                groups.push({ sectionTitle: cat, label: "", items: allItems })
              }
              continue
            }

            if (popularItems.length && allItems.length) {
              groups.push({
                sectionTitle: cat,
                label: "Популярные",
                items: popularItems,
              })
              groups.push({
                label: "Все",
                items: allItems,
                nestInPreviousSection: true,
              })
            } else if (popularItems.length) {
              groups.push({
                sectionTitle: cat,
                label: "Популярные",
                items: popularItems,
              })
            } else if (allItems.length) {
              groups.push({ sectionTitle: cat, label: "", items: allItems })
            }
          }

          return groups
        }

        const hasPopularSection = (data.popularItems ?? []).length > 0
        setModelGroups(buildGroupsForCategories(hasPopularSection))
      } catch (e: any) {
        if (e?.name === "AbortError") return
        setModelsError(e?.message ? String(e.message) : "Ошибка загрузки моделей")
        setModelGroups([])
      } finally {
        setModelsLoading(false)
      }
    }

    void load()
    return () => ac.abort()
  }, [brandByName, selectedBrand])

  const trims = React.useMemo(
    () => [
      "Base",
      "Comfort",
      "Elegance",
      "Prestige",
      "Luxury",
      "Sport",
      "Offroad",
      "Hybrid",
      "4WD",
      "2WD",
    ],
    []
  )

  return (
    <main className="flex h-[1500px] items-center justify-center p-6 bg-[var(--tui-background-base)] text-[var(--tui-text-primary)]">
      <section className="w-full max-w-[980px] rounded-2xl border-black/10 p-5 dark:border-white/10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-[24px] leading-[1.1] font-extrabold tracking-[-0.02em] md:text-[28px]">
            Подбор по автомобилю
          </h1>
          <ThemeToggle />
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <TaigaCombobox
            label="Марка"
            clearable={true}
            groups={brandGroups}
            items={brandItems}
            value={selectedBrand}
            onValueChange={(v) => setSelectedBrand(v)}
            placeholder={
              brandsLoading ? "Загрузка..." : brandsError ? `Ошибка: ${brandsError}` : undefined
            }
            disabled={brandsLoading || !!brandsError}
            matcher={(name, search) => name.toLowerCase().includes(search.trim().toLowerCase())}
          />
          <TaigaCombobox
            label="Модель"
            clearable={true}
            groups={modelGroups}
            value={selectedModel}
            onValueChange={(v) => setSelectedModel(v)}
            placeholder={
              !selectedBrand
                ? "Сначала выберите марку"
                : modelsLoading
                  ? "Загрузка..."
                  : modelsError
                    ? `Ошибка: ${modelsError}`
                    : undefined
            }
            disabled={!selectedBrand || modelsLoading || !!modelsError}
            matcher={(name, search) => name.toLowerCase().includes(search.trim().toLowerCase())}
          />
          <TaigaCombobox
            label="Модификация"
            clearable={true}
            items={trims}
            matcher={(name, search) => name.toLowerCase().includes(search.trim().toLowerCase())}
          />
        </div>
      </section>
    </main>
  )
}

