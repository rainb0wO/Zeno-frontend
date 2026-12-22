import dashboard from './dashboard';
import factory from './factory';
import department from './department';
import personnel from './personnel';
import styles from './styles';
import capacity from './capacity';
import pieceWorkReview from './pieceWorkReview';
import salary from './salary';
import groupCapacityEntry from './groupCapacityEntry';
import factoryDetail from './factoryDetail';
import personnelDetail from './personnelDetail';
import styleDetail from './styleDetail';
import capacityDetail from './capacityDetail';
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
  '/factory/:id': factoryDetail,
  '/personnel/:id': personnelDetail,
  '/styles/:id': styleDetail,
  '/capacity/:id': capacityDetail,
};

export function guidePathForLocation(pathname: string): string | undefined {
  if (guides[pathname]) return pathname;
  const detailRoute = pathname.match(/^\/(factory|personnel|styles|capacity)\/[^/]+$/);
  return detailRoute ? `/${detailRoute[1]}/:id` : undefined;
}
