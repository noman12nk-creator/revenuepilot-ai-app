export type PublicRoute =
  | 'about'
  | 'pricing'
  | 'terms'
  | 'privacy'
  | 'refund'
  | 'login'
  | 'signup'
  | 'contact-support';

const PUBLIC_ROUTES: readonly PublicRoute[] = [
  'about',
  'pricing',
  'terms',
  'privacy',
  'refund',
  'login',
  'signup',
  'contact-support',
];

function matchRouteToken(value: string): PublicRoute | null {
  const cleaned = value.trim().toLowerCase();
  if (cleaned === 'about-us') return 'about';
  if (cleaned === 'signin') return 'login';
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
  if (normalizedPath === '/about-us' || normalizedPath.endsWith('/about-us')) {
    return 'about';
  }
  if (normalizedPath === '/signin' || normalizedPath.endsWith('/signin')) {
    return 'login';
  }
  for (const route of PUBLIC_ROUTES) {
    if (
      normalizedPath === `/${route}` ||
      normalizedPath.endsWith(`/${route}`)
    ) {
      return route;
    }
  }

  const normalizedHash = hash.replace(/\/+$/, '').toLowerCase();
  if (normalizedHash === '#/about-us' || normalizedHash === '#about-us') {
    return 'about';
  }
  if (normalizedHash === '#/signin' || normalizedHash === '#signin') {
    return 'login';
  }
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

  return null;
}

export function isPublicRoutePath(
  pathname: string,
  hash = '',
  search = ''
): boolean {
  const normalizedPath = pathname.replace(/\/+$/, '');
  if (normalizedPath === '' || normalizedPath === '/') {
    return true;
  }
  return resolvePublicRoute(pathname, hash, search) !== null;
}

export function getPublicPageTitle(route: PublicRoute | null): string {
  switch (route) {
    case 'about':
      return 'RevenuePilot AI — Turn More Leads Into Sales Opportunities';
    case 'pricing':
      return 'Pricing — RevenuePilot AI';
    case 'terms':
      return 'Terms of Service — RevenuePilot AI';
    case 'privacy':
      return 'Privacy Policy — RevenuePilot AI';
    case 'refund':
      return 'Refund Policy — RevenuePilot AI';
    case 'login':
      return 'Sign In — RevenuePilot AI';
    case 'signup':
      return 'Create Account — RevenuePilot AI';
    case 'contact-support':
      return 'Contact Support — RevenuePilot AI';
    default:
      return 'RevenuePilot AI — Lead & Follow-Up Workspace';
  }
}
