import { useEffect, useState } from "react";

declare global {
  interface Window {
    Paddle?: {
      Initialize: (options: { token: string }) => void;
      Checkout: {
        open: (options: {
          items: { priceId: string; quantity: number }[];
        }) => void;
      };
    };
    __paddleInitialized?: boolean;
  }
}

const MONTHLY_PRICE_ID = "pri_01m64gy8p5shvdwyxwspajzz56";
const ANNUAL_PRICE_ID = "pri_01m64h1tn1m4sny0rsp3vtt0ad";

export default function PricingView() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN;

    if (!token) {
      setError("Paddle token is missing. Please configure it in Faable.");
      return;
    }

    const initialize = () => {
      if (!window.Paddle) {
        setError("Paddle could not load. Please refresh and try again.");
        return;
      }

      if (!window.__paddleInitialized) {
        window.Paddle.Initialize({ token });
        window.__paddleInitialized = true;
      }

      setReady(true);
    };

    if (window.Paddle) {
      initialize();
      return;
    }

    let script = document.querySelector<HTMLScriptElement>(
      'script[src="https://cdn.paddle.com/paddle/v2/paddle.js"]'
    );

    const handleLoad = () => initialize();
    const handleError = () =>
      setError("Could not load Paddle checkout. Please try again.");

    if (!script) {
      script = document.createElement("script");
      script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
      script.async = true;
      document.head.appendChild(script);
    }

    script.addEventListener("load", handleLoad);
    script.addEventListener("error", handleError);

    return () => {
      script?.removeEventListener("load", handleLoad);
      script?.removeEventListener("error", handleError);
    };
  }, []);

  function checkout(priceId: string) {
    if (!window.Paddle || !ready) {
      setError("Checkout is loading. Please try again in a moment.");
      return;
    }

    setError("");

    window.Paddle.Checkout.open({
      items: [{ priceId, quantity: 1 }],
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <div className="mb-10 text-center">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-blue-600">
          RevenuePilot AI
        </p>

        <h1 className="text-4xl font-bold tracking-tight">
          Choose Your Plan
        </h1>

        <p className="mt-4 text-gray-500">
          Get the tools to manage leads and discover revenue opportunities.
        </p>
      </div>

      {error && (
        <div className="mx-auto mb-6 max-w-xl rounded-lg bg-red-50 p-4 text-center text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mx-auto grid max-w-3xl gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 p-8 shadow-sm">
          <h2 className="text-2xl font-bold">Monthly</h2>

          <p className="mt-4 text-4xl font-bold">
            $19
            <span className="text-base font-normal text-gray-500">
              /month
            </span>
          </p>

          <ul className="my-8 space-y-3 text-sm text-gray-600">
            <li>✓ AI business advisor</li>
            <li>✓ Lead management</li>
            <li>✓ AI follow-up messages</li>
            <li>✓ Revenue opportunities</li>
          </ul>

          <button
            onClick={() => checkout(MONTHLY_PRICE_ID)}
            disabled={!ready}
            className="w-full rounded-lg bg-gray-900 px-5 py-3 font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ready ? "Subscribe Monthly" : "Loading Checkout..."}
          </button>
        </div>

        <div className="rounded-2xl border-2 border-blue-600 p-8 shadow-md">
          <div className="mb-2 text-sm font-semibold text-blue-600">
            SAVE WITH ANNUAL
          </div>

          <h2 className="text-2xl font-bold">Annual</h2>

          <p className="mt-4 text-4xl font-bold">
            $190
            <span className="text-base font-normal text-gray-500">
              /year
            </span>
          </p>

          <p className="mt-2 text-sm text-gray-500">
            Save $38 compared with monthly billing.
          </p>

          <ul className="my-8 space-y-3 text-sm text-gray-600">
            <li>✓ AI business advisor</li>
            <li>✓ Lead management</li>
            <li>✓ AI follow-up messages</li>
            <li>✓ Revenue opportunities</li>
          </ul>

          <button
            onClick={() => checkout(ANNUAL_PRICE_ID)}
            disabled={!ready}
            className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ready ? "Subscribe Annually" : "Loading Checkout..."}
          </button>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-gray-500">
        Secure checkout powered by Paddle.
      </p>
    </div>
  );
}
