export function usePermissions() {
  return {
    canViewPath: (_path: string) => true,
    hasPermission: (_code: string) => true,
  };
}
