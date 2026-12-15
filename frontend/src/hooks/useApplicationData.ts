import { useEffect, useState } from 'react';

type Result<T> = { data: T; error?: never } | { data?: never; error: unknown };

// Keep the last response for this application visible while the same ID refreshes.
export function useApplicationData<T>(
  id: number | null,
  refreshToken: number,
  load: (id: number) => Promise<T>
) {
  const [responses, setResponses] = useState<Record<number, Result<T>>>({});

  useEffect(() => {
    if (id === null) return;
    let active = true;
    const save = (result: Result<T>) => {
      if (active) setResponses((prev) => ({ ...prev, [id]: result }));
    };

    void load(id).then((data) => save({ data }), (error) => save({ error }));
    return () => { active = false; };
  }, [id, refreshToken, load]);

  return id === null ? undefined : responses[id];
}
