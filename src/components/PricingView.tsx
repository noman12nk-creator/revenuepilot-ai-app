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
    let cancelled = false;
    let timeoutId: number | undefined;
    let script: HTMLScriptElement | null = null;

    const showError = (message: string) => {
      if (!cancelled) {
        setError(message);
        setReady(false);
      }
    };

    try {
      const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN?.trim();

      // Diagnostic: logs only whether the token exists, never the token itself.
      console.log("Paddle token available:", Boolean(token));

      if (!token) {
        showError(
          "Paddle client token is missing. Check VITE_PADDLE_CLIENT_TOKEN in Faable environment variables, then redeploy."
        );
        return;
      }

      const initialize = () => {
        if (cancelled) return;

        if (!window.Paddle) {
          showError("Paddle failed to load. Refresh the page and try again.");
          return;
        }

        try {
          if (!window.__paddleInitialized) {
            window.Paddle.Initialize({ token });
            window.__paddleInitialized = true;
          }

          setError("");
          setReady(true);
        } catch (err) {
          console.error("Paddle initialization failed:", err);
          showError(
            "Paddle initialization failed. Check that your client-side token is correct."
          );
        }
      };

      if (window.Paddle) {
        initialize();
        return;
      }

      script = document.querySelector<HTMLScriptElement>(
        'script[src="https://cdn.paddle.com/paddle/v2/paddle.js"]'
      );

      if (!script) {
        script = document.createElement("script");
        script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
        script.async = true;
        document.head.appendChild(script);
      }

      const currentScript = script;

      const handleLoad = () => initialize();
      const handleError = () =>
        showError("Paddle could not load. Check your internet connection.");

      currentScript.addEventListener("load", handleLoad);
      currentScript.addEventListener("error", handleError);

      timeoutId = window.setTimeout(() => {
        if (!window.Paddle) {
          showError("Paddle is taking too long to load. Please refresh.");
        }
      }, 12000);

      return () => {
        cancelled = true;
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
        currentScript.removeEventListener("load", handleLoad);
        currentScript.removeEventListener("error", handleError);
      };
    } catch (err) {
      console.error("Pricing page initialization error:", err);
      showError("Something went wrong while loading pricing. Please refresh.");
    }

    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  function checkout(priceId: string) {
    try {
      if (!window.Paddle || !ready) {
        setError("Checkout is not ready yet. Please wait and try again.");
        return;
      }

      setError("");

      window.Paddle.Checkout.open({
        items: [{ priceId, quantity: 1 }],
      });
    } catch (err) {
      console.error("Paddle checkout error:", err);
      setError(
        "Checkout could not open. Verify your Paddle token, price IDs, and account/domain approval."
      );
    }
  }

  return (
    <main className="mx-auto min-h-[70vh] max-w-5xl px-6 py-12 text-slate-900">
      <header className="mb-10 text-center">
        <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-blue-600">
          RevenuePilot AI
        </p>

        <h1 className="text-4xl font-bold tracking-tight">
          Choose Your Plan
        </h1>

        <p className="mt-4 text-gray-500">
          Manage leads and discover revenue opportunities for your business.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mx-auto mb-6 max-w-xl rounded-lg border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <section className="mx-auto grid max-w-3xl gap-6 md:grid-cols-2">
        <article className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
          <h2 className="text-2xl font-bold">Monthly</h2>

          <p className="mt-4 text-4xl font-bold">
            $19
            <span className="text-base font-normal text-gray-500">/month</span>
          </p>

          <ul className="my-8 space-y-3 text-sm text-gray-600">
            <li>✓ AI business advisor</li>
            <li>✓ Lead management</li>
            <li>✓ AI follow-up messages</li>
            <li>✓ Revenue opportunities</li>
          </ul>

          <button
            type="button"
            onClick={() => checkout(MONTHLY_PRICE_ID)}
            disabled={!ready}
            className="w-full rounded-lg bg-gray-900 px-5 py-3 font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ready ? "Subscribe Monthly" : "Loading Checkout..."}
          </button>
        </article>

        <article className="rounded-2xl border-2 border-blue-600 bg-white p-8 shadow-md">
          <p className="mb-2 text-sm font-semibold text-blue-600">
            SAVE WITH ANNUAL
          </p>

          <h2 className="text-2xl font-bold">Annual</h2>

          <p className="mt-4 text-4xl font-bold">
            $190
            <span className="text-base font-normal text-gray-500">/year</span>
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
            type="button"
            onClick={() => checkout(ANNUAL_PRICE_ID)}
            disabled={!ready}
            className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ready ? "Subscribe Annually" : "Loading Checkout..."}
          </button>
        </article>
      </section>

      <p className="mt-8 text-center text-xs text-gray-500">
        Secure checkout powered by Paddle.
      </p>
    </main>
  );
}
