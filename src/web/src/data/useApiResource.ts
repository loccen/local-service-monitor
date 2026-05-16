import { startTransition, useEffect, useEffectEvent, useReducer, useState } from "react";

export interface ApiResourceState<T> {
  status: "loading" | "ready" | "error";
  data: T | null;
  error: string | null;
  isRefreshing: boolean;
  refresh: () => void;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "请求失败，请稍后重试。";
}

export function useApiResource<T>(
  deps: readonly unknown[],
  loader: (signal: AbortSignal) => Promise<T>,
  options: {
    pollMs?: number;
  } = {}
): ApiResourceState<T> {
  const [manualRefreshKey, bumpManualRefreshKey] = useReducer((value: number) => value + 1, 0);
  const [pollKey, bumpPollKey] = useReducer((value: number) => value + 1, 0);
  const [state, setState] = useState<Omit<ApiResourceState<T>, "refresh">>({
    status: "loading",
    data: null,
    error: null,
    isRefreshing: false
  });

  const runLoad = useEffectEvent(async (signal: AbortSignal) => {
    setState((current) => ({
      status: current.data ? "ready" : "loading",
      data: current.data,
      error: current.data ? current.error : null,
      isRefreshing: Boolean(current.data)
    }));

    try {
      const data = await loader(signal);

      if (signal.aborted) {
        return;
      }

      setState({
        status: "ready",
        data,
        error: null,
        isRefreshing: false
      });
    } catch (error) {
      if (signal.aborted) {
        return;
      }

      setState((current) => ({
        status: current.data ? "ready" : "error",
        data: current.data,
        error: toErrorMessage(error),
        isRefreshing: false
      }));
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    void runLoad(controller.signal);
    return () => {
      controller.abort();
    };
  }, [manualRefreshKey, pollKey, runLoad, ...deps]);

  useEffect(() => {
    if (!options.pollMs) {
      return;
    }

    const timer = window.setInterval(() => {
      startTransition(() => {
        bumpPollKey();
      });
    }, options.pollMs);

    return () => {
      window.clearInterval(timer);
    };
  }, [options.pollMs]);

  return {
    ...state,
    refresh() {
      startTransition(() => {
        bumpManualRefreshKey();
      });
    }
  };
}
