/**
 * End-to-end API test for the seller -> admin -> buyer flow.
 * Uses an in-memory Postgres (PGlite) and test-only accounts/data.
 * No production database, no real user records are touched.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const Module = require('node:module');
const jwt = require('jsonwebtoken');

const TEST_JWT_SECRET = 'qa-only-secret-at-least-32-characters-long';
const TEST_PASSWORD = 'Seller@123';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://qa:qa@localhost/qa';
process.env.DATABASE_SSL = 'false';
process.env.JWT_SECRET = TEST_JWT_SECRET;
process.env.RAZORPAY_KEY_ID = 'rzp_test_qa';
process.env.RAZORPAY_KEY_SECRET = 'qa-only-razorpay-secret';
process.env.PAYMENTS_ENABLED = 'false';
process.env.EMAIL_TRANSPORT = 'mock';
process.env.PUBLIC_API_BASE_URL = 'http://127.0.0.1';
process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'systio-qa-uploads-'));

const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const { pg_trgm } = require('@electric-sql/pglite/contrib/pg_trgm');

let db;
let server;
let base;

function toPgResult(result) {
  return {
    rows: result.rows ?? [],
    rowCount: result.rowCount ?? result.affectedRows ?? (result.rows ?? []).length,
  };
}

async function setup() {
  db = await PGlite.create({ extensions: { pgcrypto, pg_trgm } });
  const schema = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  await db.exec(schema);

  const fakePg = {
    Pool: class FakePool {
      async query(text, params) {
        return toPgResult(await db.query(text, params));
      }
      async connect() {
        return {
          async query(text, params) {
            return toPgResult(await db.query(text, params));
          },
          release() {},
        };
      }
    },
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'pg') return fakePg;
    return originalLoad.call(this, request, parent, isMain);
  };

  const app = require('../dist/app.js').default;
  emailOutbox = require('../dist/utils/email.js');
  Module._load = originalLoad;
  server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  base = `http://127.0.0.1:${server.address().port}`;
}

async function teardown() {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (db) await db.close();
}

async function api(pathname, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  return { status: response.status, body: payload };
}

let emailOutbox;

function latestOtp(email) {
  const messages = emailOutbox.getMockOutbox().filter((m) => m.to === email);
  const last = messages[messages.length - 1];
  assert.ok(last, `expected an email to ${email}`);
  const match = last.text.match(/\b(\d{6})\b/);
  assert.ok(match, 'expected a 6-digit OTP in the email');
  return match[1];
}

async function seedAdmin(email = 'qa-admin@systio.test') {
  const { rows } = await db.query(
    `INSERT INTO profiles (email, name, role, password_hash, onboarding_completed, phone_verified, email_verified, free_listing_used)
     VALUES ($1, $2, 'admin', crypt($3, gen_salt('bf')), true, true, true, true)
     RETURNING id`,
    [email, 'QA Admin', 'Admin@123']
  );
  return rows[0].id;
}

async function loginAdmin(email = 'qa-admin@systio.test') {
  const login = await api('/auth/admin-login', {
    method: 'POST',
    body: { email, password: 'Admin@123' },
    token: null,
  });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  return login.body.token;
}

async function signInSeller(email) {
  const signup = await api('/auth/signup', {
    method: 'POST',
    body: { email, password: TEST_PASSWORD },
    token: null,
  });
  assert.equal(signup.status, 201, JSON.stringify(signup.body));
  const otp = latestOtp(email);
  const verify = await api('/auth/verify-email', {
    method: 'POST',
    body: { email, otp },
    token: null,
  });
  assert.equal(verify.status, 200, JSON.stringify(verify.body));
  let token = verify.body.token;
  const saved = await api('/auth/save-profile', {
    method: 'POST',
    token,
    body: { name: 'QA Seller', role: 'owner' },
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  token = saved.body.token; // role claim re-signed by the backend
  return { token, id: saved.body.profile.id, email };
}

const LISTING = {
  title: 'QA Test corner plot near Ring Road',
  description: 'A fully populated test listing used only by the automated QA suite.',
  listing_type: 'sale',
  property_type: 'on_road',
  price: 4500000,
  area_value: 2400,
  area_unit: 'dismil',
  address: '12 QA Street',
  locality: 'Baner',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411045',
  latitude: 18.5204,
  longitude: 73.8567,
  boundary: [
    { latitude: 18.521, longitude: 73.857 },
    { latitude: 18.521, longitude: 73.858 },
    { latitude: 18.520, longitude: 73.858 },
    { latitude: 18.520, longitude: 73.857 },
  ],
  images: [
    'https://qa.test/photo-1.jpg',
    'https://qa.test/photo-2.jpg',
    'https://qa.test/photo-3.jpg',
    'https://qa.test/photo-4.jpg',
  ],
  youtube_url: 'https://youtube.com/watch?v=qa-only',
  nearby_landmarks: [{ name: 'QA School', distance: '1 km' }],
  boundary_details: [
    { label: 'Front', value: '40' },
    { label: 'Back', value: '45' },
    { label: 'Length', value: '60' },
  ],
  front_feet: '40',
};

test('seller -> admin -> buyer flow (test data only)', async (t) => {
  await setup();
  t.after(teardown);

  let seller;
  let adminToken;
  let propertyId;

  await t.test('admin and seller test accounts can sign in', async () => {
    await seedAdmin();
    const login = await api('/auth/admin-login', {
      method: 'POST',
      body: { email: 'qa-admin@systio.test', password: 'Admin@123' },
      token: null,
    });
    assert.equal(login.status, 200, JSON.stringify(login.body));
    assert.equal(login.body.profile.role, 'admin');
    adminToken = login.body.token;
    seller = await signInSeller('qa-seller@systio.test');
    assert.ok(seller.token && seller.id);
  });

  await t.test('seller can submit a complete listing and it becomes Pending, not public', async () => {
    const created = await api('/listings', { method: 'POST', token: seller.token, body: LISTING });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    propertyId = created.body.id;
    assert.equal(created.body.status, 'draft');

    const submit = await api(`/listings/${propertyId}/submit`, { method: 'POST', token: seller.token });
    assert.equal(submit.status, 200, JSON.stringify(submit.body));
    assert.equal(submit.body.mode, 'no_payment');

    const mine = await api('/listings/my', { token: seller.token });
    const own = mine.body.find((p) => p.id === propertyId);
    assert.equal(own.status, 'pending');
    assert.equal(own.front_feet, '40');
    assert.equal(own.property_type, 'on_road');
    assert.equal(own.images.length, 4);
    assert.equal(own.boundary.length, 4);

    const publicList = await api('/listings');
    assert.equal(publicList.body.some((p) => p.id === propertyId), false);
    const publicDetail = await api(`/listings/${propertyId}`);
    assert.equal(publicDetail.status, 403);
  });

  await t.test('admin sees complete and correct listing details', async () => {
    const data = await api('/admin/data', { token: adminToken });
    assert.equal(data.status, 200, JSON.stringify(data.body));
    const row = data.body.properties.find((p) => p.id === propertyId);
    assert.ok(row, 'pending listing present in admin data');
    assert.equal(row.title, LISTING.title);
    assert.equal(row.description, LISTING.description);
    assert.equal(row.price, LISTING.price);
    assert.equal(row.area_unit, 'dismil');
    assert.equal(row.front_feet, '40');
    assert.equal(row.boundary_details.length, 3);
    assert.equal(row.boundary_details[1].label, 'Back');
    assert.equal(row.boundary_details[2].value, '60');
    assert.equal(row.property_type, 'on_road');
    assert.equal(row.images.length, 4);
    assert.equal(row.boundary.length, 4);
    assert.equal(row.nearby_landmarks[0].name, 'QA School');
  });

  await t.test('admin can approve; approved listing becomes publicly visible', async () => {
    const approve = await api(`/admin/properties/${propertyId}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'approved' },
    });
    assert.equal(approve.status, 200, JSON.stringify(approve.body));
    const publicList = await api('/listings');
    assert.equal(publicList.body.some((p) => p.id === propertyId), true);
    const detail = await api(`/listings/${propertyId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.front_feet, '40');
  });

  await t.test('seller edit of an approved listing requires re-approval', async () => {
    const update = await api(`/listings/${propertyId}`, {
      method: 'PUT',
      token: seller.token,
      body: { ...LISTING, title: 'QA Test plot edited by seller', front_feet: '42' },
    });
    assert.equal(update.status, 200, JSON.stringify(update.body));
    // PUT preserves status; it is still live until resubmit.
    const stillPublic = await api('/listings');
    assert.equal(stillPublic.body.some((p) => p.id === propertyId), true);

    const resubmit = await api(`/listings/${propertyId}/resubmit`, {
      method: 'POST',
      token: seller.token,
    });
    assert.equal(resubmit.status, 200, JSON.stringify(resubmit.body));
    const after = await api(`/listings/${propertyId}`);
    assert.equal(after.status, 403, 'edited listing is no longer public');
    const mine = await api('/listings/my', { token: seller.token });
    assert.equal(mine.body.find((p) => p.id === propertyId).status, 'pending');
    assert.equal(mine.body.find((p) => p.id === propertyId).front_feet, '42');
  });

  await t.test('decline requires a reason; decline and delete hide the listing', async () => {
    const bad = await api(`/admin/properties/${propertyId}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'declined', note: 'no' },
    });
    assert.equal(bad.status, 400);

    const declined = await api(`/admin/properties/${propertyId}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'declined', note: 'Please fix the boundary.' },
    });
    assert.equal(declined.status, 200, JSON.stringify(declined.body));
    const publicList = await api('/listings');
    assert.equal(publicList.body.some((p) => p.id === propertyId), false);
    const adminData = await api('/admin/data', { token: adminToken });
    assert.equal(
      adminData.body.properties.find((p) => p.id === propertyId).admin_note,
      'Please fix the boundary.'
    );

    const deleted = await api(`/admin/properties/${propertyId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(deleted.status, 200, JSON.stringify(deleted.body));
    const adminAfter = await api('/admin/data', { token: adminToken });
    assert.equal(adminAfter.body.properties.some((p) => p.id === propertyId), false);
    const publicAfter = await api('/listings');
    assert.equal(publicAfter.body.some((p) => p.id === propertyId), false);
  });

  await t.test('failure cases: missing fields, failed upload, unauthorized, expired session, double approve', async () => {
    const invalid = await api('/listings', {
      method: 'POST',
      token: seller.token,
      body: { title: 'x' },
    });
    assert.equal(invalid.status, 400);

    const badUpload = await api('/uploads/image', {
      method: 'POST',
      token: seller.token,
      body: { data: 'not-base64!!', mimeType: 'image/jpeg' },
    });
    assert.equal(badUpload.status, 400);

    const noToken = await api('/admin/data');
    assert.equal(noToken.status, 401);
    const normalUser = await api('/admin/data', { token: seller.token });
    assert.equal(normalUser.status, 403);
    const userApprove = await api(`/listings/${propertyId}/status`, {
      method: 'POST',
      token: seller.token,
      body: { status: 'approved' },
    });
    assert.equal(userApprove.status, 404); // route not mounted for normal users

    const expired = jwt.sign({ sub: seller.id, role: 'admin', email: null }, TEST_JWT_SECRET, {
      expiresIn: '-1s',
    });
    const expiredRes = await api('/admin/data', { token: expired });
    assert.equal(expiredRes.status, 401);

    // Double-click approve on a fresh test listing: second call must not corrupt state.
    const fresh = await api('/listings', { method: 'POST', token: seller.token, body: LISTING });
    const id2 = fresh.body.id;
    await api(`/listings/${id2}/submit`, { method: 'POST', token: seller.token });
    const first = await api(`/admin/properties/${id2}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'approved' },
    });
    const second = await api(`/admin/properties/${id2}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'approved' },
    });
    assert.ok(first.status === 200);
    assert.ok([200, 409].includes(second.status), JSON.stringify(second.body));
    const adminData = await api('/admin/data', { token: adminToken });
    assert.equal(adminData.body.properties.find((p) => p.id === id2).status, 'approved');
  });

  await t.test('role management is admin-only, guarded, and revokes access immediately', async () => {
    const secondAdminId = await seedAdmin('qa-admin-2@systio.test');
    const secondAdminToken = await loginAdmin('qa-admin-2@systio.test');

    const unauthorized = await api(`/admin/users/${seller.id}/role`, {
      method: 'PUT',
      token: seller.token,
      body: { role: 'admin' },
    });
    assert.equal(unauthorized.status, 403);

    const selfChange = await api(`/admin/users/${secondAdminId}/role`, {
      method: 'PUT',
      token: secondAdminToken,
      body: { role: 'owner' },
    });
    assert.equal(selfChange.status, 400);
    assert.match(selfChange.body.error, /own role/);

    const promote = await api(`/admin/users/${seller.id}/role`, {
      method: 'PUT',
      token: adminToken,
      body: { role: 'admin' },
    });
    assert.equal(promote.status, 200, JSON.stringify(promote.body));

    // A token minted while the account was admin must stop working after demotion.
    const staleAdminToken = jwt.sign(
      { sub: seller.id, role: 'admin', email: null },
      TEST_JWT_SECRET,
      { expiresIn: '30d' }
    );
    const whileAdmin = await api('/admin/data', { token: staleAdminToken });
    assert.equal(whileAdmin.status, 200, 'DB role is admin, token accepted');

    const demote = await api(`/admin/users/${seller.id}/role`, {
      method: 'PUT',
      token: adminToken,
      body: { role: 'owner' },
    });
    assert.equal(demote.status, 200, JSON.stringify(demote.body));
    const afterDemotion = await api('/admin/data', { token: staleAdminToken });
    assert.equal(afterDemotion.status, 403, 'demoted user loses admin access immediately');
  });

  await t.test('city registry: Dhanbad seeded; new cities only after approval, de-duplicated', async () => {
    const before = await api('/cities', { token: null });
    assert.equal(before.status, 200, JSON.stringify(before.body));
    assert.equal(before.body.some((entry) => entry.city === 'Dhanbad'), true, 'Dhanbad is seeded');
    assert.equal(before.body[0].city, 'Dhanbad', 'Dhanbad sorts first alphabetically');

    const newCityListing = {
      ...LISTING,
      title: 'QA listing in a brand new city',
      city: 'Rourkela',
      state: 'Odisha',
      pincode: '769001',
      latitude: 22.23,
      longitude: 84.87,
    };
    const created = await api('/listings', {
      method: 'POST',
      token: seller.token,
      body: newCityListing,
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.id;
    await api(`/listings/${id}/submit`, { method: 'POST', token: seller.token });

    const pendingCities = await api('/cities', { token: null });
    assert.equal(
      pendingCities.body.some((entry) => entry.city.toLowerCase() === 'rourkela'),
      false,
      'pending listing must not add a city'
    );

    const approved = await api(`/admin/properties/${id}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'approved' },
    });
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    const afterApproval = await api('/cities', { token: null });
    const rourkela = afterApproval.body.filter(
      (entry) => entry.city.toLowerCase() === 'rourkela'
    );
    assert.equal(rourkela.length, 1, 'approved listing adds the city exactly once');
    assert.equal(rourkela[0].latitude, 22.23);

    // Casing and extra spaces must not create a duplicate.
    const variant = await api('/listings', {
      method: 'POST',
      token: seller.token,
      body: { ...newCityListing, title: 'QA variant city spelling', city: '  rourkela  ' },
    });
    const variantId = variant.body.id;
    await api(`/listings/${variantId}/submit`, { method: 'POST', token: seller.token });
    await api(`/admin/properties/${variantId}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'approved' },
    });
    const afterVariant = await api('/cities', { token: null });
    assert.equal(
      afterVariant.body.filter((entry) => entry.city.toLowerCase() === 'rourkela').length,
      1,
      'case/space variants are de-duplicated'
    );

    // A declined listing must not add a city.
    const declinedCity = await api('/listings', {
      method: 'POST',
      token: seller.token,
      body: { ...newCityListing, title: 'QA declined city', city: 'Jamshedpur' },
    });
    const declinedId = declinedCity.body.id;
    await api(`/listings/${declinedId}/submit`, { method: 'POST', token: seller.token });
    await api(`/admin/properties/${declinedId}/status`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'declined', note: 'Test decline reason' },
    });
    const finalCities = await api('/cities', { token: null });
    assert.equal(
      finalCities.body.some((entry) => entry.city.toLowerCase() === 'jamshedpur'),
      false,
      'declined listing must not add a city'
    );
  });

  await t.test('user moderation: block revokes access, unblock restores, remove deletes account', async () => {
    const block = await api(`/admin/users/${seller.id}/block`, {
      method: 'POST',
      token: adminToken,
      body: { blocked: true, reason: 'QA test block' },
    });
    assert.equal(block.status, 200, JSON.stringify(block.body));

    const blockedAccess = await api('/listings/my', { token: seller.token });
    assert.equal(blockedAccess.status, 403, 'blocked user cannot use the API');
    const blockedLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: seller.email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(blockedLogin.status, 403, 'blocked user cannot sign in');

    const adminId = jwt.decode(adminToken).sub;
    const selfBlock = await api(`/admin/users/${adminId}/block`, {
      method: 'POST',
      token: adminToken,
      body: { blocked: true },
    });
    assert.equal(selfBlock.status, 400);
    assert.match(selfBlock.body.error, /own account/);

    const unblock = await api(`/admin/users/${seller.id}/block`, {
      method: 'POST',
      token: adminToken,
      body: { blocked: false },
    });
    assert.equal(unblock.status, 200, JSON.stringify(unblock.body));
    const restored = await api('/listings/my', { token: seller.token });
    assert.equal(restored.status, 200, 'unblocked user regains access');

    const unauthorizedBlock = await api(`/admin/users/${seller.id}/block`, {
      method: 'POST',
      token: seller.token,
      body: { blocked: true },
    });
    assert.equal(unauthorizedBlock.status, 403, 'normal user cannot block');
    const unauthorizedRemove = await api(`/admin/users/${seller.id}`, {
      method: 'DELETE',
      token: seller.token,
    });
    assert.equal(unauthorizedRemove.status, 403, 'normal user cannot remove');

    // Remove a throwaway user with a listing.
    const victim = await signInSeller('qa-victim@systio.test');
    const victimListing = await api('/listings', {
      method: 'POST',
      token: victim.token,
      body: { ...LISTING, title: 'QA user to be removed' },
    });
    const victimId = victimListing.body.id;
    const removed = await api(`/admin/users/${victim.id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(removed.status, 200, JSON.stringify(removed.body));
    const adminAfter = await api('/admin/data', { token: adminToken });
    assert.equal(adminAfter.body.profiles.some((p) => p.id === victim.id), false);
    assert.equal(adminAfter.body.properties.some((p) => p.id === victimId), false);
    const publicAfter = await api('/listings');
    assert.equal(publicAfter.body.some((p) => p.id === victimId), false);
  });

  await t.test('email signup, OTP verification, login and password reset', async () => {
    const email = 'qa-email-auth@systio.test';

    const badEmail = await api('/auth/signup', {
      method: 'POST',
      body: { email: 'not-an-email', password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(badEmail.status, 400);

    const shortPass = await api('/auth/signup', {
      method: 'POST',
      body: { email, password: 'short' },
      token: null,
    });
    assert.equal(shortPass.status, 400);

    const signup = await api('/auth/signup', {
      method: 'POST',
      body: { email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(signup.status, 201, JSON.stringify(signup.body));
    assert.equal(signup.body.requiresVerification, true);

    // Unverified duplicate signup triggers a throttled resend (429) rather than a dead-end 409.
    const duplicate = await api('/auth/signup', {
      method: 'POST',
      body: { email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(duplicate.status, 429);

    const unverifiedLogin = await api('/auth/login', {
      method: 'POST',
      body: { email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(unverifiedLogin.status, 403);

    const otp = latestOtp(email);
    const wrongOtp = await api('/auth/verify-email', {
      method: 'POST',
      body: { email, otp: otp === '000000' ? '111111' : '000000' },
      token: null,
    });
    assert.equal(wrongOtp.status, 400);

    const verified = await api('/auth/verify-email', {
      method: 'POST',
      body: { email, otp },
      token: null,
    });
    assert.equal(verified.status, 200, JSON.stringify(verified.body));
    assert.equal(verified.body.profile.email_verified, true);
    assert.ok(verified.body.token);

    const replay = await api('/auth/verify-email', {
      method: 'POST',
      body: { email, otp },
      token: null,
    });
    assert.equal(replay.status, 400, 'used OTP cannot be replayed');

    const badLogin = await api('/auth/login', {
      method: 'POST',
      body: { email, password: 'WrongPassword1' },
      token: null,
    });
    assert.equal(badLogin.status, 401);

    const alreadyExists = await api('/auth/signup', {
      method: 'POST',
      body: { email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(alreadyExists.status, 409, 'verified account cannot sign up again');

    const login = await api('/auth/login', {
      method: 'POST',
      body: { email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(login.status, 200, JSON.stringify(login.body));

    const unknownForgot = await api('/auth/forgot-password', {
      method: 'POST',
      body: { email: 'nobody@systio.test' },
      token: null,
    });
    assert.equal(unknownForgot.status, 200, 'generic response avoids account enumeration');

    const forgot = await api('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      token: null,
    });
    assert.equal(forgot.status, 200);
    const resetOtp = latestOtp(email);

    const badReset = await api('/auth/reset-password', {
      method: 'POST',
      body: { email, otp: resetOtp === '000000' ? '111111' : '000000', newPassword: 'NewPassword@123' },
      token: null,
    });
    assert.equal(badReset.status, 400);

    const reset = await api('/auth/reset-password', {
      method: 'POST',
      body: { email, otp: resetOtp, newPassword: 'NewPassword@123' },
      token: null,
    });
    assert.equal(reset.status, 200, JSON.stringify(reset.body));

    const oldPass = await api('/auth/login', {
      method: 'POST',
      body: { email, password: TEST_PASSWORD },
      token: null,
    });
    assert.equal(oldPass.status, 401);
    const newPass = await api('/auth/login', {
      method: 'POST',
      body: { email, password: 'NewPassword@123' },
      token: null,
    });
    assert.equal(newPass.status, 200);
  });
});
