import { JOB_POSITIONS } from '../constants/jobPositions';

/** Map stored DB position → select + optional custom text (like bank Other). */
export function positionFromDb(stored) {
  const value = (stored || '').trim();
  if (!value) {
    return { position_select: '', position_other: '' };
  }
  if (JOB_POSITIONS.includes(value)) {
    return { position_select: value, position_other: '' };
  }
  return { position_select: 'Other', position_other: value };
}

/** Final position string sent to the API. */
export function resolvePosition(positionSelect, positionOther) {
  const select = (positionSelect || '').trim();
  if (!select) return '';
  if (select === 'Other') return (positionOther || '').trim();
  return select;
}
