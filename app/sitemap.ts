import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://www.natalmatrix.com',
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    { url: 'https://www.natalmatrix.com/games', changeFrequency: 'monthly', priority: 0.5 },
    { url: 'https://www.natalmatrix.com/games/cosmic-callout', changeFrequency: 'monthly', priority: 0.6 },
  ];
}
