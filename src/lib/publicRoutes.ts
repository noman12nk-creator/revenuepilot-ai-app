export type PublicRoute =
  | 'home'
  | 'pricing'
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'contact-support'
  | 'about-us';

const PUBLIC_ROUTES: readonly PublicRoute[] = [
  'home',
  'pricing',
  'terms',
  'privacy',
  'refund',
  'contact-support',
  'about-us',
];

function matchRouteToken(value: string): PublicRoute | null {
  const cleaned = value.trim().toLowerCase();

  for (const route of PUBLIC_ROUTES) {
    if (cleaned === route) {
      return route;
    }
  }

  return null;
}

export function resolvePublicRoute(
  pathname: string,
  hash = '',
  search = ''
): PublicRoute | null {
  const normalizedPath = pathname.replace(/\/+$/, '').toLowerCase();

  for (const route of PUBLIC_ROUTES) {
    if (
      normalizedPath === `/${route}` ||
      normalizedPath.endsWith(`/${route}`)
    ) {
      return route;
    }
  }

  const normalizedHash = hash.replace(/\/+$/, '').toLowerCase();

  for (const route of PUBLIC_ROUTES) {
    if (
      normalizedHash === `#/${route}` ||
      normalizedHash.startsWith(`#/${route}?`) ||
      normalizedHash === `#${route}`
    ) {
      return route;
    }
  }

  if (search) {
    const params = new URLSearchParams(search);

    const matched = matchRouteToken(
      params.get('page') || params.get('view') || ''
    );

    if (matched) {
      return matched;
    }
  }
  if (normalizedPath === '') {
    return 'home';
  }

  return null;
}

export function isPublicRoutePath(
  pathname: string,
  hash = '',
  search = ''
): boolean {
  return resolvePublicRoute(pathname, hash, search) !== null;
}

export function getPublicPageTitle(route: PublicRoute | null): string {
  switch (route) {
    case 'pricing':
      return 'Pricing — RevenuePilot AI';

    case 'terms':
      return 'Terms of Service — RevenuePilot AI';

    case 'privacy':
      return 'Privacy Policy — RevenuePilot AI';

    case 'refund':
      return 'Refund Policy — RevenuePilot AI';

    case 'contact-support':
      return 'Contact Support — RevenuePilot AI';

    case 'about-us':
      return 'About Us — RevenuePilot AI';

    default:
      return 'RevenuePilot AI';
  }
}
