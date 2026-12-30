export const siteSocialLinks = [
  {
    id: 'facebook',
    label: 'ZVC Goldgetters op Facebook',
    href: 'https://www.facebook.com/Goldgetters/',
  },
  {
    id: 'x-twitter',
    label: 'ZVC Goldgetters op X',
    href: 'https://x.com/ZVCGoldgetters',
  },
  {
    id: 'github',
    label: 'ZVC Goldgetters op GitHub',
    href: 'https://github.com/zvcgoldgetters/goldgetters',
  },
] as const;

export type SiteSocialLinkId = (typeof siteSocialLinks)[number]['id'];
