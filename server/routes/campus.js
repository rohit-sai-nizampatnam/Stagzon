// Hostel, transport (with transport card) and placements.
import { allow } from '../lib/auth.js';
import { bad, notFound, forbidden } from '../lib/router.js';
import { uid } from '../lib/db.js';
import { placementEligibility, resultsFor } from '../lib/academics.js';
import { audit, today, getStudent, require, sectionLabel, visibleStudents } from './_helpers.js';

const HOSTEL = ['admin', 'principal', 'warden'];
const TRANSPORT = ['admin', 'principal'];
const TPO = ['admin', 'principal', 'tpo'];

export default function campus(r) {
  // ---------- Hostel ----------
  r.get('/api/hostel', (ctx) => {
    const { d } = ctx;
    if (['student', 'parent'].includes(ctx.user.role)) {
      const st = d.students.find((s) => s.id === ctx.user.studentId);
      const room = d.rooms.find((x) => x.id === st.hostelRoomId);
      return { mine: room && { ...room, block: d.hostelBlocks.find((b) => b.id === room.blockId)?.name, roommates: room.occupants.filter((o) => o !== st.id).map((o) => d.students.find((s) => s.id === o)?.name) } };
    }
    if (!HOSTEL.includes(ctx.user.role) && !['hod', 'accounts'].includes(ctx.user.role)) throw forbidden();
    return { blocks: d.hostelBlocks.map((b) => ({ ...b, rooms: d.rooms.filter((x) => x.blockId === b.id).map((x) => ({ ...x, occupantDetails: x.occupants.map((o) => { const s = d.students.find((y) => y.id === o); return { id: o, name: s?.name, rollNo: s?.rollNo }; }) })) })) };
  });
  r.post('/api/hostel/allocate', allow(HOSTEL), (ctx) => {
    const { d } = ctx;
    require(ctx.body, ['studentId', 'roomId']);
    const st = getStudent(ctx, ctx.body.studentId);
    const room = d.rooms.find((x) => x.id === ctx.body.roomId);
    if (!room) throw notFound('Room not found');
    const blk = d.hostelBlocks.find((b) => b.id === room.blockId);
    if (st.hostelRoomId) throw bad(`${st.name} already has room ${d.rooms.find((x) => x.id === st.hostelRoomId)?.number}. Vacate first.`);
    if (blk.gender !== st.gender) throw bad(`${blk.name} is for ${blk.gender === 'M' ? 'boys' : 'girls'} only`);
    if (room.occupants.length >= room.capacity) throw bad(`Room ${room.number} is full (${room.capacity}/${room.capacity})`);
    if (st.transport) throw bad('Student is registered for transport. Cancel transport before hostel allotment.');
    room.occupants.push(st.id);
    st.hostelRoomId = room.id;
    d.invoices.push({ id: uid('inv'), studentId: st.id, title: `Hostel Fee ${d.tenant.academicYear}`, items: [{ name: 'Room Rent', amount: room.feePerYear - 45000 }, { name: 'Mess Charges', amount: 45000 }], amount: room.feePerYear, paid: 0, dueDate: today(), createdAt: today() });
    audit(ctx, `Allotted ${blk.name} ${room.number} to ${st.rollNo}`);
    return room;
  });
  r.post('/api/hostel/vacate', allow(HOSTEL), (ctx) => {
    const st = getStudent(ctx, ctx.body.studentId);
    const room = ctx.d.rooms.find((x) => x.id === st.hostelRoomId);
    if (!room) throw bad('Student has no hostel room');
    room.occupants = room.occupants.filter((o) => o !== st.id);
    st.hostelRoomId = null;
    audit(ctx, `Vacated room ${room.number} (${st.rollNo})`);
    return { ok: true };
  });

  // ---------- Transport ----------
  r.get('/api/transport', (ctx) => {
    const { d } = ctx;
    const mapRoute = (rt) => ({ ...rt, riders: d.students.filter((s) => s.transport?.routeId === rt.id).length });
    if (['student', 'parent'].includes(ctx.user.role)) {
      const st = d.students.find((s) => s.id === ctx.user.studentId);
      const rt = st.transport && d.routes.find((x) => x.id === st.transport.routeId);
      return { routes: d.routes.map(mapRoute), mine: rt && { ...st.transport, route: rt.name, code: rt.code, busNo: rt.busNo, driver: rt.driver, driverPhone: rt.driverPhone, stop: rt.stops.find((s) => s.id === st.transport.stopId), student: { name: st.name, rollNo: st.rollNo, section: sectionLabel(d, st.sectionId) }, institution: d.tenant.name } };
    }
    return { routes: d.routes.map((rt) => ({ ...mapRoute(rt), riderList: d.students.filter((s) => s.transport?.routeId === rt.id).map((s) => ({ id: s.id, rollNo: s.rollNo, name: s.name, stop: rt.stops.find((x) => x.id === s.transport.stopId)?.name, cardNo: s.transport.cardNo })) })) };
  });
  r.post('/api/transport/assign', allow(TRANSPORT), (ctx) => {
    const { d } = ctx;
    require(ctx.body, ['studentId', 'routeId', 'stopId']);
    const st = getStudent(ctx, ctx.body.studentId);
    const rt = d.routes.find((x) => x.id === ctx.body.routeId);
    if (!rt) throw notFound('Route not found');
    if (!rt.stops.some((s) => s.id === ctx.body.stopId)) throw bad('Stop is not on this route');
    if (st.hostelRoomId) throw bad('Hostel residents cannot register for day-scholar transport');
    const riders = d.students.filter((s) => s.transport?.routeId === rt.id && s.id !== st.id).length;
    if (riders >= rt.capacity) {
      const alt = d.routes.filter((x) => x.id !== rt.id && d.students.filter((s) => s.transport?.routeId === x.id).length < x.capacity).map((x) => x.code);
      throw bad(`Bus ${rt.code} is full (${rt.capacity} seats).${alt.length ? ` Seats available on ${alt.join(', ')}.` : ''}`);
    }
    const cardNo = st.transport?.cardNo || `TC-${ctx.tenant}-${6000 + d.students.filter((s) => s.transport).length}`;
    const changed = !!st.transport;
    st.transport = { routeId: rt.id, stopId: ctx.body.stopId, cardNo, validTill: '2027-05-31', status: 'active' };
    if (!changed) d.invoices.push({ id: uid('inv'), studentId: st.id, title: `Transport Fee ${d.tenant.academicYear}`, items: [{ name: `Bus Fee (${rt.code})`, amount: rt.fee }], amount: rt.fee, paid: 0, dueDate: today(), createdAt: today() });
    audit(ctx, `${changed ? 'Changed' : 'Assigned'} transport ${rt.code} for ${st.rollNo}`);
    return st.transport;
  });
  r.post('/api/transport/cancel', allow(TRANSPORT), (ctx) => {
    const st = getStudent(ctx, ctx.body.studentId);
    if (!st.transport) throw bad('No transport registration');
    st.transport = null;
    audit(ctx, `Cancelled transport for ${st.rollNo}`);
    return { ok: true };
  });

  // ---------- Placements ----------
  r.get('/api/placements', (ctx) => {
    const { d, user } = ctx;
    if (['student', 'parent'].includes(user.role)) {
      const st = d.students.find((s) => s.id === user.studentId);
      return d.placementDrives.map((p) => ({ ...p, eligibility: placementEligibility(d, p, st), application: d.applications.find((a) => a.driveId === p.id && a.studentId === st.id) }));
    }
    const visible = new Set(visibleStudents(ctx).map((s) => s.id));
    return d.placementDrives.map((p) => ({ ...p, applications: d.applications.filter((a) => a.driveId === p.id && visible.has(a.studentId)).map((a) => { const s = d.students.find((x) => x.id === a.studentId); return { ...a, rollNo: s.rollNo, name: s.name, cgpa: resultsFor(d, s.id).cgpa }; }), eligibleCount: d.students.filter((s) => visible.has(s.id) && placementEligibility(d, p, s).eligible).length }));
  });
  r.post('/api/placements', allow(TPO), (ctx) => {
    require(ctx.body, ['company', 'role', 'ctcLpa', 'date', 'minCgpa']);
    if (ctx.body.date < today()) throw bad('Drive date cannot be in the past');
    const p = { id: uid('drv'), company: ctx.body.company, role: ctx.body.role, ctcLpa: Number(ctx.body.ctcLpa), date: ctx.body.date, minCgpa: Number(ctx.body.minCgpa), maxBacklogs: Number(ctx.body.maxBacklogs || 0), years: ctx.body.years?.length ? ctx.body.years.map(Number) : [3, 4], programmeIds: ctx.body.programmeIds?.length ? ctx.body.programmeIds : ctx.d.programmes.map((x) => x.id), status: 'open', description: ctx.body.description || '' };
    ctx.d.placementDrives.unshift(p);
    audit(ctx, `Created drive ${p.company}`);
    return p;
  });
  r.post('/api/placements/:id/apply', allow('student'), (ctx) => {
    const { d, user } = ctx;
    const drive = d.placementDrives.find((p) => p.id === ctx.params.id);
    if (!drive) throw notFound('Drive not found');
    const st = d.students.find((s) => s.id === user.studentId);
    if (d.applications.some((a) => a.driveId === drive.id && a.studentId === st.id)) throw bad('You have already applied');
    const el = placementEligibility(d, drive, st);
    if (!el.eligible) throw bad(`Not eligible: ${el.reasons.join('; ')}`);
    const a = { id: uid('app'), driveId: drive.id, studentId: st.id, status: 'applied', appliedAt: today() };
    d.applications.push(a);
    audit(ctx, `Applied to ${drive.company}`);
    return a;
  });
  r.put('/api/placements/applications/:id', allow(TPO), (ctx) => {
    const a = ctx.d.applications.find((x) => x.id === ctx.params.id);
    if (!a) throw notFound();
    if (!['applied', 'shortlisted', 'selected', 'rejected'].includes(ctx.body.status)) throw bad('Invalid status');
    a.status = ctx.body.status;
    audit(ctx, `Application → ${a.status}`);
    return a;
  });
}
