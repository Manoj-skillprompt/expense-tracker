import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

/**
 * A tiny "something changed" signal. Any write bumps `version`; screens list
 * it as an effect dependency to reload. (A sync engine could bump it too.)
 */
interface DataValue {
  version: number;
  notifyChanged: () => void;
}

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0);
  const notifyChanged = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ version, notifyChanged }), [version, notifyChanged]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useDataVersion(): DataValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useDataVersion must be used inside <DataProvider>');
  return ctx;
}
