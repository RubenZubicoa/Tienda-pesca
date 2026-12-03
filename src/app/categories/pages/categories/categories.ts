import { Component, computed, DestroyRef, inject, input, OnChanges, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, ReplaySubject, switchMap } from 'rxjs';
import { ProductList } from '../../../shared/components/product-list/product-list';
import { isProductFeatured, isProductInOffer, Product } from '../../../core/models/Product';
import { Category } from '../../../core/models/Category';
import { Brand } from '../../../core/models/Brand';
import { ProductService } from '../../../core/services/product';
import { BrandService } from '../../../core/services/brand';
import { CategoryService } from '../../../core/services/category';

type TriFilter = 'all' | 'yes' | 'no';

type Breadcrumb = {
  label: string;
  link?: string | any[];
};

type SiblingLink = {
  uuid: string;
  label: string;
  active: boolean;
  link: any[];
};

@Component({
  selector: 'app-categories',
  imports: [ProductList, RouterLink],
  templateUrl: './categories.html',
  styleUrl: './categories.scss',
})
export class Categories implements OnChanges {
  public category = input.required<Category>();
  public parentCategoryUuid = input<string>();

  private readonly allProducts = signal<Product[]>([]);
  protected readonly brands = signal<Brand[]>([]);
  protected readonly parentCategory = signal<Category | null>(null);

  protected readonly nameFilter = signal('');
  protected readonly offerFilter = signal<TriFilter>('all');
  protected readonly featuredFilter = signal<TriFilter>('all');
  protected readonly brandFilter = signal('');

  private readonly productService = inject(ProductService);
  private readonly brandService = inject(BrandService);
  private readonly categoryService = inject(CategoryService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly categoryId$ = new ReplaySubject<string>(1);
  private readonly parentCategoryId$ = new ReplaySubject<string | null>(1);

  protected readonly hasSubcategories = computed(
    () => (this.category().children?.length ?? 0) > 0,
  );

  protected readonly subcategoryParentUuid = computed(
    () => this.parentCategoryUuid() || this.category().uuid,
  );

  protected readonly parentLink = computed(() => {
    const parentUuid = this.parentCategoryUuid();
    return parentUuid ? ['/categories', parentUuid] : null;
  });

  protected readonly breadcrumbs = computed((): Breadcrumb[] => {
    const current = this.category();
    const parentUuid = this.parentCategoryUuid();
    const parent = this.parentCategory();
    const crumbs: Breadcrumb[] = [{ label: 'Inicio', link: '/' }];

    if (parentUuid) {
      crumbs.push({
        label: parent?.label ?? 'Categoría',
        link: ['/categories', parentUuid],
      });
      crumbs.push({ label: current.label });
      return crumbs;
    }

    crumbs.push({ label: current.label });
    return crumbs;
  });

  protected readonly siblingLinks = computed((): SiblingLink[] => {
    const parent = this.parentCategory();
    const parentUuid = this.parentCategoryUuid();
    const currentUuid = this.category().uuid;

    if (!parentUuid || !parent?.children?.length) {
      return [];
    }

    return parent.children.map((child) => ({
      uuid: child.uuid,
      label: child.label,
      active: child.uuid === currentUuid,
      link: ['/categories', parentUuid, 'subcategories', child.uuid],
    }));
  });

  protected readonly filteredProducts = computed(() => {
    const name = this.nameFilter().trim().toLowerCase();
    const offer = this.offerFilter();
    const featured = this.featuredFilter();
    const brandId = this.brandFilter();

    return this.allProducts().filter((product) => {
      if (name && !product.name.toLowerCase().includes(name)) {
        return false;
      }

      if (offer === 'yes' && !isProductInOffer(product)) {
        return false;
      }

      if (offer === 'no' && isProductInOffer(product)) {
        return false;
      }

      if (featured === 'yes' && !isProductFeatured(product)) {
        return false;
      }

      if (featured === 'no' && isProductFeatured(product)) {
        return false;
      }

      if (brandId && product.brandId !== brandId) {
        return false;
      }

      return true;
    });
  });

  protected readonly products = computed(() => this.filteredProducts());

  protected readonly productCount = computed(() => this.filteredProducts().length);

  protected readonly totalProductCount = computed(() => this.allProducts().length);

  constructor() {
    this.brandService
      .getBrands()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((brands) => this.brands.set(brands));

    this.categoryId$
      .pipe(
        switchMap((categoryId) => this.productService.getProductsByCategory(categoryId, 1, 1000)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((response) => this.allProducts.set(response.data));

    this.parentCategoryId$
      .pipe(
        switchMap((parentUuid) => {
          if (!parentUuid) {
            return of(null);
          }
          return this.categoryService.getCategory(parentUuid).pipe(catchError(() => of(null)));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((parent) => this.parentCategory.set(parent));
  }

  ngOnChanges(): void {
    this.resetFilters();
    this.allProducts.set([]);
    this.parentCategoryId$.next(this.parentCategoryUuid() || null);
    if (!this.hasSubcategories()) {
      this.categoryId$.next(this.category().uuid);
    }
  }

  protected onNameFilter(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.nameFilter.set(value);
  }

  protected onOfferFilter(event: Event): void {
    this.offerFilter.set((event.target as HTMLSelectElement).value as TriFilter);
  }

  protected onFeaturedFilter(event: Event): void {
    this.featuredFilter.set((event.target as HTMLSelectElement).value as TriFilter);
  }

  protected onBrandFilter(event: Event): void {
    this.brandFilter.set((event.target as HTMLSelectElement).value);
  }

  protected clearFilters(): void {
    this.resetFilters();
  }

  private resetFilters(): void {
    this.nameFilter.set('');
    this.offerFilter.set('all');
    this.featuredFilter.set('all');
    this.brandFilter.set('');
  }
}
