'use client';

import { useJobRefresh } from './use-job-refresh';

export function JobFilters({
  types,
  states,
  type,
  status,
  active,
}: {
  active: boolean;
  types: Record<string, string>;
  states: Record<string, string>;
  type?: string;
  status?: string;
}) {
  useJobRefresh(active);
  return (
    <form
      action="/jobs"
      className="production-filters"
      onChange={(event) => event.currentTarget.requestSubmit()}
    >
      <label className="production-field">
        Tipo
        <select name="type" defaultValue={type ?? ''}>
          <option value="">Todos</option>
          {Object.entries(types).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="production-field">
        Estado
        <select name="status" defaultValue={status ?? ''}>
          <option value="">Todos</option>
          {Object.entries(states).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <noscript>
        <button className="production-secondary">Filtrar</button>
      </noscript>
    </form>
  );
}
