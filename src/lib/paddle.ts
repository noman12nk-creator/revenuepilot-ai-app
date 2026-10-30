import {
  Environments,
  Paddle,
  getPaddleInstance,
  initializePaddle,
} from '@paddle/paddle-js';

export type SubscriptionPlanInterval = 'monthly' | 'annual';

export interface PaddleBillingConfig {
  clientToken: string;
  sellerId?: number;
  environment: Environments;
  monthlyPriceId: string;
  annualPriceId: string;
}

let cachedRuntimeConfig: PaddleBillingConfig | null = null;
let pendingInitPromise: Promise<Paddle | undefined> | null = null;

function sanitizePublicValue(raw: unknown): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val || val.startsWith('MY_') || val.startsWith('pdl_')) {
    return '';
  }
  return val;
}

function parseOptionalSellerId(raw: unknown): number | undefined {
  const num = Number(typeof raw === 'string' ? raw.trim() : raw);
  return Number.isInteger(num) && num > 0 ? num : undefined;
}

function getBuildTimeConfig(): PaddleBillingConfig {
  const env =
    (import.meta as unknown as { env?: Record<string, unknown> }).env || {};
  const clientToken = sanitizePublicValue(env.VITE_PADDLE_CLIENT_TOKEN);
  const sellerId = parseOptionalSellerId(env.VITE_PADDLE_SELLER_ID);
  const rawEnv = sanitizePublicValue(env.VITE_PADDLE_ENVIRONMENT).toLowerCase();
  const environment: Environments =
    rawEnv === 'sandbox' || clientToken.startsWith('test_')
      ? 'sandbox'
      : 'production';

  const monthlyPriceId = sanitizePublicValue(env.VITE_PADDLE_MONTHLY_PRICE_ID);
  const annualPriceId =
    sanitizePublicValue(env.VITE_PADDLE_ANNUAL_PRICE_ID) ||
    sanitizePublicValue(env.VITE_PADDLE_YEARLY_PRICE_ID);

  return {
    clientToken,
    ...(sellerId ? { sellerId } : {}),
    environment,
    monthlyPriceId,
    annualPriceId,
  };
}

export async function resolvePaddleBillingConfig(): Promise<PaddleBillingConfig> {
  const buildConfig = getBuildTimeConfig();
  if (
    (buildConfig.clientToken || buildConfig.sellerId) &&
    buildConfig.monthlyPriceId &&
    buildConfig.annualPriceId
  ) {
    return buildConfig;
  }

  if (cachedRuntimeConfig) {
    return cachedRuntimeConfig;
  }

  if (typeof window === 'undefined') {
    return buildConfig;
  }

  try {
    const response = await fetch('/api/billing/config', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      cachedRuntimeConfig = buildConfig;
      return buildConfig;
    }
    const data = (await response.json()) as Partial<PaddleBillingConfig>;
    const clientToken =
      buildConfig.clientToken || sanitizePublicValue(data.clientToken);
    const sellerId =
      buildConfig.sellerId || parseOptionalSellerId(data.sellerId);
    const rawEnv = String(data.environment || '').toLowerCase();
    const environment: Environments =
      rawEnv === 'sandbox' || clientToken.startsWith('test_')
        ? 'sandbox'
        : buildConfig.environment;

    cachedRuntimeConfig = {
      clientToken,
      ...(sellerId ? { sellerId } : {}),
      environment,
      monthlyPriceId:
        buildConfig.monthlyPriceId || sanitizePublicValue(data.monthlyPriceId),
      annualPriceId:
        buildConfig.annualPriceId || sanitizePublicValue(data.annualPriceId),
    };
    return cachedRuntimeConfig;
  } catch {
    cachedRuntimeConfig = buildConfig;
    return buildConfig;
  }
}

async function ensurePaddleInstance(
  config: PaddleBillingConfig
): Promise<Paddle | undefined> {
  if (typeof window === 'undefined') {
    return undefined;
  }

  // Always preserve any pre-initialized global Paddle Live instance untouched
  const existing = getPaddleInstance() || window.Paddle;
  if (existing && existing.Initialized) {
    return existing;
  }

  if (!config.clientToken && !config.sellerId) {
    return existing;
  }

  if (!pendingInitPromise) {
    const initOptions = config.clientToken
      ? {
          environment: config.environment,
          token: config.clientToken,
        }
      : {
          environment: config.environment,
          seller: config.sellerId!,
        };

    pendingInitPromise = initializePaddle(initOptions).catch(() => {
      pendingInitPromise = null;
      return undefined;
    });
  }

  return pendingInitPromise;
}

export async function preloadPaddleCheckout(): Promise<PaddleBillingConfig> {
  const config = await resolvePaddleBillingConfig();
  if (config.clientToken || config.sellerId) {
    await ensurePaddleInstance(config);
  }
  return config;
}

export async function openPaddlePlanCheckout(params: {
  plan: SubscriptionPlanInterval;
  customerEmail?: string | null;
  userId?: string | null;
}): Promise<{ opened: boolean; error?: string }> {
  const config = await resolvePaddleBillingConfig();
  const priceId =
    params.plan === 'annual' ? config.annualPriceId : config.monthlyPriceId;

  if (!priceId) {
    return {
      opened: false,
      error: 'Subscription price ID is not configured.',
    };
  }

  const paddle = await ensurePaddleInstance(config);
  if (!paddle || !paddle.Checkout) {
    return {
      opened: false,
      error:
        'Paddle checkout could not load. Please check that ad-blockers are disabled for cdn.paddle.com and try again.',
    };
  }

  const cleanEmail = params.customerEmail?.trim() || '';

  try {
    paddle.Checkout.open({
      items: [{ priceId, quantity: 1 }],
      ...(cleanEmail ? { customer: { email: cleanEmail } } : {}),
      customData: {
        plan: params.plan,
        ...(params.userId ? { firebaseUid: params.userId } : {}),
      },
    });
    return { opened: true };
  } catch (err) {
    return {
      opened: false,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Unable to open Paddle checkout right now. Please try again.',
    };
  }
}
