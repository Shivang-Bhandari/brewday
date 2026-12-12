/* The bag's history from the log, newest first, in plain words (wave 2 brief section 4.3). */
import { ListGroup, ListRow } from '@brewday/ui/components/list-row';

import type { Id, LogEntry } from '../../../contracts';
import { formatAt, formatDate, historyText } from './words';

export interface BagHistoryProps {
  bagId: Id;
  entries: readonly LogEntry[];
  nameOf: (id: Id) => string;
}

export function BagHistory({ bagId, entries, nameOf }: BagHistoryProps) {
  const rows = [...entries]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || (a.id < b.id ? 1 : -1))
    .flatMap((e) => {
      const text = historyText(e, bagId, nameOf);
      if (!text) return [];
      const when =
        e.type === 'brewed' || e.type === 'swapped' ? formatDate(e.date) : formatAt(e.at);
      return [{ id: e.id, text, when }];
    });
  if (rows.length === 0) {
    return (
      <p className="text-subhead text-text-muted">Nothing has happened with this coffee yet.</p>
    );
  }
  return (
    <ListGroup label="History">
      {rows.map((r) => (
        <ListRow key={r.id} title={r.text} subtitle={r.when} />
      ))}
    </ListGroup>
  );
}
