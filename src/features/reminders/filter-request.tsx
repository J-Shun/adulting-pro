"use client";

// Lets another part of the signed-in app ask the dashboard to show one
// status filter, such as the digest failure notice's "查看需處理項目". The
// request lives in memory only: filters never go in the URL (UI spec 4.1),
// and a reload starts again from the default filter.
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { StatusFilter } from "./filters";

export interface FilterRequest {
  /** Tells a new request apart from one already handled. */
  id: number;
  status: StatusFilter;
}

interface FilterRequestContext {
  request: FilterRequest | null;
  ask: (status: StatusFilter) => void;
  /** Called by the dashboard once it shows the request. */
  clear: (id: number) => void;
}

const Context = createContext<FilterRequestContext | null>(null);

export function FilterRequestProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<FilterRequest | null>(null);
  const lastId = useRef(0);

  const ask = useCallback((status: StatusFilter) => {
    lastId.current += 1;
    setRequest({ id: lastId.current, status });
  }, []);
  const clear = useCallback(
    (id: number) =>
      setRequest((current) => (current?.id === id ? null : current)),
    [],
  );
  const value = useMemo(() => ({ request, ask, clear }), [request, ask, clear]);

  return <Context value={value}>{children}</Context>;
}

function useFilterRequestContext(): FilterRequestContext {
  const context = useContext(Context);
  if (!context) {
    throw new Error("Wrap the signed-in pages in <FilterRequestProvider>");
  }
  return context;
}

/** Asks the dashboard to show `status`; navigate to /dashboard as well. */
export function useAskForFilter(): (status: StatusFilter) => void {
  return useFilterRequestContext().ask;
}

/** For the dashboard: the request to show, if any, and how to clear it. */
export function useFilterRequest(): Pick<
  FilterRequestContext,
  "request" | "clear"
> {
  const { request, clear } = useFilterRequestContext();
  return { request, clear };
}
