// ---------------------------------------------------------------------------
// permissions.js  -  who is allowed to do what in the admin dashboard.
//
// Every admin has a ROLE and a list of PERMISSIONS (tick-boxes).
//  - "owner" always has every permission and cannot be locked out.
//  - The other roles are just starting points; you can tick/untick any box.
// ---------------------------------------------------------------------------
const PERMISSIONS = {
  content: 'Website info, page content, testimonials, offers & chatbot',
  gallery: 'Photos & gallery categories',
  services: 'Services',
  enquiries: 'Customer enquiries & appointments',
  users: 'Admin users',
};

const ROLES = {
  owner: { label: 'Owner', permissions: Object.keys(PERMISSIONS) },
  admin: { label: 'Admin', permissions: ['content', 'gallery', 'services', 'enquiries'] },
  editor: { label: 'Editor', permissions: ['content', 'gallery', 'services'] },
  staff: { label: 'Staff (enquiries only)', permissions: ['enquiries'] },
};

function userCan(user, permission) {
  if (!user) return false;
  if (user.role === 'owner') return true;
  return String(user.permissions || '').split(',').includes(permission);
}

module.exports = { PERMISSIONS, ROLES, userCan };
