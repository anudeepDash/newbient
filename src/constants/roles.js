/**
 * Centralized admin role definitions
 * Single source of truth for role-based access control across the admin UI
 */

// All roles that grant access to the admin panel
export const ADMIN_ROLES = [
  'founder',
  'super_admin',
  'developer',
  'admin',
  'editor',
  'content_admin',
  'scanner',
  'gate_manager',
  'blog_writer',
  // Ghumi Ghumi India's own team: sees only the Ghumi Ghumi section (trips and their bookings).
  // Not Newbi staff: the database rules and the staff APIs don't know this role (src/lib/trips.js).
  'ghumi_admin',
];

/*
 * admins/{key}: each team member's record is stored under their email,
 * lowercased, so the Firestore rules can look up "is this person staff?"
 * (rules can read a document by id but can't search by email).
 */
export const adminKey = (email) => String(email || '').trim().toLowerCase();

/*
 * Testers: can open any campaign from its link (any status; the lists show
 * only open ones, as for everyone) and can apply without
 * meeting the criteria. Submitting still needs the shortlist, as for everyone
 * (shortlist yourself in the admin to test it); their submissions are saved
 * with test: true and marked "Test" in the admin.
 */
export const TESTER_ROLES = ['developer'];
export const isTesterRole = (role) => TESTER_ROLES.includes(String(role || '').toLowerCase());

// Roles with full admin access (all features)
export const FULL_ACCESS_ROLES = ['developer', 'super_admin', 'founder'];

// Roles that can access financial features
export const FINANCE_ROLES = ['developer', 'founder'];

/*
 * Who can give a campaign's POCs (the brand's people) access to review it:
 * shortlist and approve deliverables on that one campaign, nothing else.
 * See src/lib/campaignPoc.js. Checked by the server (api/_lib/campaignPocs.js).
 */
export const POC_MANAGER_ROLES = ['founder', 'super_admin', 'developer'];
export const canManagePocs = (role) => POC_MANAGER_ROLES.includes(String(role || '').toLowerCase());

/*
 * Client dashboards (src/lib/clientDashboard.js), checked by the server (api/_lib/clientDashboard.js).
 * The work roles post creatives, ad reports, files and messages; managers also create dashboards,
 * share things and give people access. Invoices and payouts on them stay with FINANCE_ROLES.
 */
export const CLIENT_WORK_ROLES = ['founder', 'super_admin', 'developer', 'admin', 'editor', 'content_admin'];
export const CLIENT_MANAGER_ROLES = ['founder', 'super_admin', 'developer'];

// Roles that can bypass maintenance mode
export const MAINTENANCE_BYPASS_ROLES = ['developer', 'super_admin', 'founder'];

// Roles with limited/scoped access
export const SCANNER_ROLES = ['scanner', 'gate_manager'];
export const CONTENT_ROLES = ['editor', 'content_admin', 'blog_writer'];

/**
 * Check if a role has admin access
 * @param {string} role
 * @returns {boolean}
 */
export const isAdminRole = (role) => ADMIN_ROLES.includes(role);

/**
 * Check if a role has full admin access
 * @param {string} role
 * @returns {boolean}
 */
export const isFullAccessRole = (role) => FULL_ACCESS_ROLES.includes(role);

/**
 * Check if a role can access financial features
 * @param {string} role
 * @returns {boolean}
 */
export const isFinanceRole = (role) => FINANCE_ROLES.includes(role);

/**
 * Check if a role can bypass maintenance
 * @param {string} role
 * @returns {boolean}
 */
export const canBypassMaintenance = (role) => MAINTENANCE_BYPASS_ROLES.includes(role);
