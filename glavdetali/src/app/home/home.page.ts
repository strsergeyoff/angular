import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { isPlatformBrowser } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TuiButton } from '@taiga-ui/core/components/button';
import { TuiDataList } from '@taiga-ui/core/components/data-list';
import { type TuiStringMatcher } from '@taiga-ui/cdk/types';
import { TuiDataListWrapper, TuiFilterByInputPipe } from '@taiga-ui/kit';
import { TuiComboBoxModule, TuiTextfieldControllerModule } from '@taiga-ui/legacy';
import { catchError, distinctUntilChanged, of, startWith, switchMap, tap } from 'rxjs';

import { AutodocService } from './autodoc.service';
import {
  buildBrandCatalog,
  buildModelGroups,
  filterModelGroups,
  isExpandable,
  type ApiBrand,
  type ModelExpandable,
  type ModelGroup,
  type ModelLeaf,
  type ModelListItem,
} from './autodoc.models';

const THEME_KEY = 'tui-theme';
const TRIMS = [
  'Base',
  'Comfort',
  'Elegance',
  'Prestige',
  'Luxury',
  'Sport',
  'Offroad',
  'Hybrid',
  '4WD',
  '2WD',
] as const;

@Component({
  selector: 'app-home',
  imports: [
    ReactiveFormsModule,
    TuiButton,
    TuiDataList,
    TuiDataListWrapper,
    TuiFilterByInputPipe,
    TuiComboBoxModule,
    TuiTextfieldControllerModule,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage {
  private readonly autodoc = inject(AutodocService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly platformId = inject(PLATFORM_ID);
  private brandByName: ReadonlyMap<string, ApiBrand> = new Map();

  protected readonly isDark = signal(false);
  protected readonly isExpandable = isExpandable;
  protected readonly stringifyString = (value: string | null): string => value ?? '';

  protected readonly brandsLoading = signal(false);
  protected readonly brandsError = signal<string | null>(null);
  protected readonly brandGroups = signal<ReadonlyArray<readonly string[]>>([]);
  protected readonly brandLabels = signal<readonly string[]>([]);
  protected readonly brandItems = signal<readonly string[] | null>(null);

  protected readonly modelsLoading = signal(false);
  protected readonly modelsError = signal<string | null>(null);
  protected readonly modelGroups = signal<readonly ModelGroup[]>([]);
  protected readonly modelSearch = signal<string | null>(null);
  protected readonly expandedIds = signal<ReadonlySet<string>>(new Set());

  protected readonly brandControl = new FormControl<string | null>({
    value: null,
    disabled: true,
  });
  protected readonly modelControl = new FormControl<string | null>({
    value: null,
    disabled: true,
  });
  protected readonly trimControl = new FormControl<string | null>(null);

  protected readonly trims = TRIMS;
  protected readonly matcher: TuiStringMatcher<string> = (item, search): boolean =>
    item.toLowerCase().includes(search.trim().toLowerCase());

  private readonly selectedBrand = toSignal(
    this.brandControl.valueChanges.pipe(startWith(this.brandControl.value)),
    { initialValue: this.brandControl.value },
  );
  private readonly selectedModel = toSignal(
    this.modelControl.valueChanges.pipe(startWith(this.modelControl.value)),
    { initialValue: this.modelControl.value },
  );

  protected readonly filteredModelGroups = computed(() => {
    const groups = this.modelGroups();
    const search = (this.modelSearch() ?? '').trim();
    const selected = this.selectedModel();
    if (!search || (selected && selected.toLowerCase() === search.toLowerCase())) {
      return groups;
    }
    return filterModelGroups(groups, search);
  });

  protected readonly brandPlaceholder = computed(() => {
    if (this.brandsLoading()) {
      return 'Загрузка...';
    }
    const error = this.brandsError();
    return error ? `Ошибка: ${error}` : '';
  });

  protected readonly modelPlaceholder = computed(() => {
    if (!this.selectedBrand()) {
      return 'Сначала выберите марку';
    }
    if (this.modelsLoading()) {
      return 'Загрузка...';
    }
    const error = this.modelsError();
    return error ? `Ошибка: ${error}` : '';
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const saved = localStorage.getItem(THEME_KEY);
      const prefersDark =
        saved == null &&
        typeof matchMedia === 'function' &&
        matchMedia('(prefers-color-scheme: dark)').matches;
      this.isDark.set(saved === 'dark' || (saved == null && prefersDark));
      this.applyTheme();
    }

    afterNextRender(() => this.loadBrands());

    this.brandControl.valueChanges
      .pipe(
        startWith(this.brandControl.value),
        distinctUntilChanged(),
        tap(() => {
          this.modelControl.reset(null, { emitEvent: false });
          this.modelSearch.set(null);
          this.expandedIds.set(new Set());
        }),
        switchMap((name) => this.loadModels$(name)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  protected toggleTheme(): void {
    this.isDark.update((v) => !v);
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(THEME_KEY, this.isDark() ? 'dark' : 'light');
    }
    this.applyTheme();
  }

  protected toggleExpanded(id: string, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.expandedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  protected isNodeExpanded(item: ModelExpandable): boolean {
    if (this.expandedIds().has(item.id)) {
      return true;
    }
    const q = (this.modelSearch() ?? '').trim().toLowerCase();
    if (!q) {
      return false;
    }
    return item.children.some(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        (c.secondaryLabel ? c.secondaryLabel.toLowerCase().includes(q) : false),
    );
  }

  protected trackGroup(index: number, group: ModelGroup): string {
    return `${index}:${group.sectionTitle ?? ''}:${group.label}`;
  }

  protected trackItem(_index: number, item: ModelListItem): string {
    return typeof item === 'string' ? item : item.id;
  }

  protected trackLeaf(_index: number, item: ModelLeaf): string {
    return item.value;
  }

  private loadBrands(): void {
    this.brandsLoading.set(true);
    this.brandsError.set(null);
    this.brandControl.disable({ emitEvent: false });

    this.autodoc
      .getBrands()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          const catalog = buildBrandCatalog(data);
          this.brandGroups.set(catalog.groups);
          this.brandLabels.set(catalog.labels);
          this.brandItems.set(catalog.items);
          this.brandByName = catalog.byName;
          this.brandsLoading.set(false);
          this.brandControl.enable({ emitEvent: false });
        },
        error: (e: unknown) => {
          this.brandsError.set(e instanceof Error ? e.message : 'Ошибка загрузки');
          this.brandGroups.set([]);
          this.brandLabels.set([]);
          this.brandItems.set([]);
          this.brandsLoading.set(false);
        },
      });
  }

  private loadModels$(brandName: string | null) {
    if (!brandName) {
      this.modelGroups.set([]);
      this.modelsError.set(null);
      this.modelsLoading.set(false);
      this.modelControl.disable({ emitEvent: false });
      return of(null);
    }

    const brand = this.brandByName.get(brandName);
    if (!brand?.id) {
      this.modelGroups.set([]);
      this.modelsError.set('Не найден BrandId для выбранной марки');
      this.modelsLoading.set(false);
      this.modelControl.disable({ emitEvent: false });
      return of(null);
    }

    this.modelsLoading.set(true);
    this.modelsError.set(null);
    this.modelControl.disable({ emitEvent: false });

    return this.autodoc.getModels(brand.id).pipe(
      tap((data) => {
        this.modelGroups.set(buildModelGroups(data));
        this.modelsLoading.set(false);
        this.modelControl.enable({ emitEvent: false });
      }),
      catchError((e: unknown) => {
        this.modelsError.set(e instanceof Error ? e.message : 'Ошибка загрузки моделей');
        this.modelGroups.set([]);
        this.modelsLoading.set(false);
        this.modelControl.disable({ emitEvent: false });
        return of(null);
      }),
    );
  }

  private applyTheme(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    document.documentElement.setAttribute('tuiTheme', this.isDark() ? 'dark' : 'light');
  }
}
