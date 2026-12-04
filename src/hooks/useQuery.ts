import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { useEffect, useRef, useState, type DependencyList } from 'react';

import { useDataVersion } from '@/context/DataContext';

/**
 * Runs `load(db)` on mount, whenever `deps` change and after any data write.
 * Keeps showing the previous result while reloading (no flicker), and ignores
 * results that arrive after a newer request.
 */
export function useQuery<T>(load: (db: SQLiteDatabase) => Promise<T>, deps: DependencyList): { data: T | undefined } {
  const db = useSQLiteContext();
  const { version } = useDataVersion();
  const [data, setData] = useState<T | undefined>(undefined);
  const loadRef = useRef(load);

  // Declared first so it runs before the loader effect in the same commit.
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    let alive = true;
    loadRef.current(db).then(
      (v) => {
        if (alive) setData(v);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, version, ...deps]);

  return { data };
}
