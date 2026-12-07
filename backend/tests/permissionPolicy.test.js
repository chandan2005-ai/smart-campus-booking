const assert = require('node:assert/strict');
const { requiredPermissionAuthority } = require('../utils/permissionPolicy');

assert.equal(requiredPermissionAuthority('Student', 'AIB_DEPARTMENT'), 'HOD');
assert.equal(requiredPermissionAuthority('Student', 'SHARED_CAMPUS'), 'HOD');
assert.equal(requiredPermissionAuthority('Faculty', 'AIB_DEPARTMENT'), null);
assert.equal(requiredPermissionAuthority('Faculty', 'SHARED_CAMPUS'), 'Principal');
assert.equal(requiredPermissionAuthority('Faculty', null), 'Principal');
assert.equal(requiredPermissionAuthority('Admin', 'SHARED_CAMPUS'), null);

console.log('Permission-policy matrix: 6 assertions passed.');
