import dashboard from './dashboard';
import factory from './factory';
import department from './department';
import personnel from './personnel';
import styles from './styles';
import capacity from './capacity';
import pieceWorkReview from './pieceWorkReview';
import salary from './salary';
import groupCapacityEntry from './groupCapacityEntry';
import type { Guide } from './types';

export const guides: Record<string, Guide> = {
  '/dashboard': dashboard,
  '/factory': factory,
  '/department': department,
  '/personnel': personnel,
  '/styles': styles,
  '/capacity': capacity,
  '/piece-work-review': pieceWorkReview,
  '/salary': salary,
  '/h5/group-capacity-entry': groupCapacityEntry,
};
