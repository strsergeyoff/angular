import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { type Observable } from 'rxjs';

import { type ApiBrandsResponse, type ApiModelsResponse } from './autodoc.models';

@Injectable({ providedIn: 'root' })
export class AutodocService {
  private readonly http = inject(HttpClient);

  getBrands(max = 25): Observable<ApiBrandsResponse> {
    const params = new HttpParams().set('max', String(max));
    return this.http.get<ApiBrandsResponse>('/api/autodoc/brands', { params });
  }

  getModels(brandId: number, max = 25): Observable<ApiModelsResponse> {
    const params = new HttpParams().set('brandId', String(brandId)).set('max', String(max));
    return this.http.get<ApiModelsResponse>('/api/autodoc/models', { params });
  }
}
