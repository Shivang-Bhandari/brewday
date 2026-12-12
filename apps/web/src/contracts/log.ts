import type { BagStorage, BaseRecord, Id, ISODate, ISODateTime, SwapReason } from './types';

/** Append-only. Never update or delete a log entry; correct mistakes with a new entry. */
interface LogBase extends BaseRecord { at: ISODateTime; }

export type LogEntry =
  | (LogBase & { type: 'bag_added'; bagId: Id; grams: number })
  | (LogBase & { type: 'brewed'; bagId: Id; date: ISODate; slot: number; grams: number })
  | (LogBase & { type: 'unbrewed'; brewedEntryId: Id })            // undo of a brewed tap
  | (LogBase & { type: 'swapped'; date: ISODate; slot: number; recommendedBagId: Id; chosenBagId: Id; reason?: SwapReason })
  | (LogBase & { type: 'rated'; bagId: Id; date: ISODate; thumbs: 'up' | 'down' })
  | (LogBase & { type: 'grams_corrected'; bagId: Id; gramsLeft: number })
  | (LogBase & { type: 'finished'; bagId: Id })
  | (LogBase & { type: 'storage_changed'; bagId: Id; from: BagStorage; to: BagStorage });

export type LogEntryType = LogEntry['type'];
