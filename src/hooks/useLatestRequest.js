import { useCallback, useEffect, useRef } from "react";

// Uma instância por consulta independente. Confira signal.aborted antes
// de aplicar a resposta, inclusive se o transporte já tiver terminado.
export default function useLatestRequest() {
  const current = useRef(null);
  useEffect(() => () => current.current?.abort(), []);
  return useCallback(() => {
    current.current?.abort();
    current.current = new AbortController();
    return current.current.signal;
  }, []);
}
