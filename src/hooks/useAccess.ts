import { canDeleteEmployee, canWriteCore, canWriteDepartment, canWriteEmployee, isFactoryAdmin, isPlatformAdmin } from '../domain/roles';
import { useUserStore } from '../stores/userStore';

export function useAccess() {
  const role = useUserStore((state) => state.role);
  return {
    role,
    isFactoryAdmin: isFactoryAdmin(role),
    isPlatformAdmin: isPlatformAdmin(role),
    canWriteCore: canWriteCore(role),
    canWriteDepartment: canWriteDepartment(role),
    canWriteEmployee: canWriteEmployee(role),
    canDeleteEmployee: canDeleteEmployee(role),
  };
}
