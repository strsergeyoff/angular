'use strict';

module.exports = {
  '/api/autodoc/brands': {
    target: 'https://web.autodoc.ru',
    secure: true,
    changeOrigin: true,
    onProxyReq(proxyReq, req) {
      const url = new URL(req.url, 'http://localhost');
      const max = url.searchParams.get('max') ?? '25';
      proxyReq.path = `/api/catalog-service/cars/brands?MaxResultCount=${encodeURIComponent(max)}`;
    },
  },
  '/api/autodoc/models': {
    target: 'https://web.autodoc.ru',
    secure: true,
    changeOrigin: true,
    onProxyReq(proxyReq, req) {
      const url = new URL(req.url, 'http://localhost');
      const brandId = url.searchParams.get('brandId') ?? '';
      const max = url.searchParams.get('max') ?? '25';
      proxyReq.path = `/api/catalog-service/cars/models?BrandId=${encodeURIComponent(
        brandId,
      )}&MaxResultCount=${encodeURIComponent(max)}`;
    },
  },
};
