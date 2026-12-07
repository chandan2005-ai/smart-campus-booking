/**
 * Central source of truth for campus booking permission-letter requirements.
 * Resource classification, not a display name, drives the decision.
 */
function requiredPermissionAuthority(role, resourceType) {
  if (role === 'Student') return 'HOD';
  if (role === 'Faculty') return resourceType === 'AIB_DEPARTMENT' ? null : 'Principal';
  return null;
}

module.exports = { requiredPermissionAuthority };
