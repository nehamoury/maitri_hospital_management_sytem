/* oxlint-disable react/only-export-components -- hook + component co-located */
import type { ReactNode } from 'react'
import { useAuth } from './auth'

export function useCan() {
  const { user } = useAuth()
  const permissions = user?.permissions ?? []
  const isSuperAdmin = user?.role_name === 'SUPER_ADMIN'

  const can = (permission: string | string[]) => {
    if (isSuperAdmin) return true
    const required = Array.isArray(permission) ? permission : [permission]
    return required.every((p) => permissions.includes(p))
  }

  const canAny = (permissionList: string[]) => {
    if (isSuperAdmin) return true
    return permissionList.some((p) => permissions.includes(p))
  }

  return { can, canAny, permissions, isSuperAdmin }
}

export function Can({
  permission,
  mode = 'all',
  children,
  fallback = null,
}: {
  permission: string | string[]
  mode?: 'all' | 'any'
  children: ReactNode
  fallback?: ReactNode
}) {
  const { can, canAny } = useCan()
  const allowed = mode === 'any' && Array.isArray(permission) ? canAny(permission) : can(permission)
  return allowed ? <>{children}</> : <>{fallback}</>
}

export function RoleGate({
  roles,
  children,
}: {
  roles: string[]
  children: ReactNode
}) {
  const { user } = useAuth()
  const allowed = Boolean(user?.role_name && roles.includes(user.role_name))
  if (!allowed) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <div className="text-4xl font-bold text-teal-700">403</div>
        <p className="text-sm text-slate-500">This workspace is only available to doctors.</p>
      </div>
    )
  }
  return <>{children}</>
}

export function RoleExcludeGate({
  roles,
  children,
}: {
  roles: string[]
  children: ReactNode
}) {
  const { user } = useAuth()
  const blocked = Boolean(user?.role_name && roles.includes(user.role_name))
  if (blocked) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <div className="text-4xl font-bold text-teal-700">403</div>
        <p className="text-sm text-slate-500">Use the doctor workspace for your own records.</p>
      </div>
    )
  }
  return <>{children}</>
}

export function PermissionGate({
  permission,
  mode = 'all',
  children,
}: {
  permission: string | string[]
  mode?: 'all' | 'any'
  children: ReactNode
}) {
  const { can, canAny } = useCan()
  const allowed = mode === 'any' && Array.isArray(permission) ? canAny(permission) : can(permission)
  if (!allowed) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <div className="text-4xl font-bold text-teal-700">403</div>
        <p className="text-sm text-slate-500">
          You do not have permission to access this page.
        </p>
      </div>
    )
  }
  return <>{children}</>
}