import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import { prisma } from '../../../database/prisma.js';
import {
  authRateLimiter,
  generalRateLimiter,
  sensitiveRateLimiter,
} from '../../../middlewares/rate-limiter.js';
import {
  createTestAdminAndLogin,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';
import { resetTestDatabase } from '../../../__tests__/helpers/db-test-helper.js';

describe('Family Management API (/api/v1/family)', () => {
  beforeEach(async () => {
    await resetTestDatabase();
    generalRateLimiter.reset();
    authRateLimiter.reset();
    sensitiveRateLimiter.reset();
  });

  it('cria família, impede criar segunda família e permite renomear apenas por responsável', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app, { username: 'joao_admin' });
    const memberUser = await registerAndLoginUser(app, { username: 'maria_user' });

    // Sem família inicialmente
    const initial = await request(app).get('/api/v1/family').set('Cookie', memberUser.cookie);
    expect(initial.status).toBe(200);
    expect(initial.body.data).toEqual({
      family: null,
      myRole: null,
      members: [],
      pendingInvitesSent: [],
      pendingInvitesReceived: [],
    });

    // Usuário comum (users.role = 'member') pode criar família e vira 'responsible'
    const created = await request(app)
      .post('/api/v1/family')
      .set('Cookie', memberUser.cookie)
      .send({ name: 'Família Silva' });
    expect(created.status).toBe(201);
    expect(created.body.data.family.name).toBe('Família Silva');
    expect(created.body.data.myRole).toBe('responsible');
    expect(created.body.data.members).toHaveLength(1);
    expect(created.body.data.members[0].user_id).toBe(memberUser.user.id);

    // Tentar criar segunda família retorna 409 ALREADY_IN_FAMILY
    const second = await request(app)
      .post('/api/v1/family')
      .set('Cookie', memberUser.cookie)
      .send({ name: 'Outra Família' });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('ALREADY_IN_FAMILY');

    // Admin do sistema fora da família recebe 403 FAMILY_REQUIRED
    const adminRename = await request(app)
      .patch('/api/v1/family')
      .set('Cookie', admin.cookie)
      .send({ name: 'Invasão' });
    expect(adminRename.status).toBe(403);
    expect(adminRename.body.error.code).toBe('FAMILY_REQUIRED');

    // Responsável consegue renomear
    const renamed = await request(app)
      .patch('/api/v1/family')
      .set('Cookie', memberUser.cookie)
      .send({ name: 'Família Silva-Souza' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.family.name).toBe('Família Silva-Souza');
  });

  it('gerencia ciclo completo de convites (username/email, duplicidade, aceitar, recusar, cancelar e expirado)', async () => {
    const app = createApp();
    const respA = await createTestAdminAndLogin(app, {
      username: 'resp_a',
      email: 'respa@aureon.test',
    });
    const respB = await registerAndLoginUser(app, {
      username: 'resp_b',
      email: 'respb@aureon.test',
    });
    const guest1 = await registerAndLoginUser(app, {
      username: 'guest_one',
      email: 'guest1@aureon.test',
    });
    const guest2 = await registerAndLoginUser(app, {
      username: 'guest_two',
      email: 'guest2@aureon.test',
    });

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', respA.cookie)
      .send({ name: 'Família A' });
    await request(app)
      .post('/api/v1/family')
      .set('Cookie', respB.cookie)
      .send({ name: 'Família B' });

    // Convidar por username (case-insensitive)
    const inv1 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'GUEST_ONE', role: 'member' });
    expect(inv1.status).toBe(201);
    expect(inv1.body.data.invite.invited_user.username).toBe('guest_one');
    expect(inv1.body.data.invite.invited_by.username).toBe('resp_a');

    // Duplicidade bloqueada
    const dup = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'guest1@aureon.test', role: 'responsible' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('INVITE_ALREADY_PENDING');

    // Família B também convida guest1 por e-mail
    const invB1 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respB.cookie)
      .send({ identifier: 'guest1@aureon.test', role: 'responsible' });
    expect(invB1.status).toBe(201);

    // guest1 enxerga 2 convites recebidos
    const received = await request(app)
      .get('/api/v1/family/invites/received')
      .set('Cookie', guest1.cookie);
    expect(received.status).toBe(200);
    expect(received.body.data.invites).toHaveLength(2);

    // guest1 aceita o convite da Família A -> convite da Família B é cancelado automaticamente
    const accepted = await request(app)
      .post(`/api/v1/family/invites/${inv1.body.data.invite.id}/accept`)
      .set('Cookie', guest1.cookie);
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.family.name).toBe('Família A');
    expect(accepted.body.data.myRole).toBe('member');
    expect(accepted.body.data.pendingInvitesSent).toEqual([]);
    expect(accepted.body.data.pendingInvitesReceived).toEqual([]);

    const inviteBStatus = await prisma.familyInvite.findUnique({
      where: { id: invB1.body.data.invite.id },
    });
    expect(inviteBStatus?.status).toBe('cancelled');

    // Membro não-responsável não pode enviar convites
    const memberInviteTry = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', guest1.cookie)
      .send({ identifier: 'guest_two', role: 'member' });
    expect(memberInviteTry.status).toBe(403);
    expect(memberInviteTry.body.error.code).toBe('FAMILY_RESPONSIBLE_REQUIRED');

    // Convidar guest2 e recusar
    const inv2 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'guest_two', role: 'member' });
    expect(inv2.status).toBe(201);

    const declined = await request(app)
      .post(`/api/v1/family/invites/${inv2.body.data.invite.id}/decline`)
      .set('Cookie', guest2.cookie);
    expect(declined.status).toBe(200);

    // Convidar guest2 novamente e cancelar pelo responsável
    const inv3 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'guest_two', role: 'member' });
    expect(inv3.status).toBe(201);

    const cancelled = await request(app)
      .delete(`/api/v1/family/invites/${inv3.body.data.invite.id}`)
      .set('Cookie', respA.cookie);
    expect(cancelled.status).toBe(200);

    // Convite expirado não pode ser aceito e permite reenvio posterior
    const inv4 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'guest_two', role: 'member' });
    expect(inv4.status).toBe(201);

    await prisma.familyInvite.update({
      where: { id: inv4.body.data.invite.id },
      data: { expires_at: new Date(Date.now() - 60_000) },
    });

    const acceptExpired = await request(app)
      .post(`/api/v1/family/invites/${inv4.body.data.invite.id}/accept`)
      .set('Cookie', guest2.cookie);
    expect(acceptExpired.status).toBe(400);
    expect(acceptExpired.body.error.code).toBe('INVITE_EXPIRED');

    // Novo convite após expiração funciona sem colisão de índice único
    const inv5 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'guest_two', role: 'responsible' });
    expect(inv5.status).toBe(201);
  });

  it('cria novas contas vinculadas à família respeitando registration_mode e seed padrão', async () => {
    const app = createApp();
    const sysAdmin = await createTestAdminAndLogin(app, { username: 'sys_admin' });
    const regularResp = await registerAndLoginUser(app, { username: 'regular_resp' });

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', regularResp.cookie)
      .send({ name: 'Família Comum' });
    await request(app)
      .post('/api/v1/family')
      .set('Cookie', sysAdmin.cookie)
      .send({ name: 'Família Admin' });

    // registration_mode = open: responsável comum cria membro e responsável
    const createdChild = await request(app)
      .post('/api/v1/family/members/create-account')
      .set('Cookie', regularResp.cookie)
      .send({
        name: 'Filho Um',
        username: 'filho_um',
        email: 'filho1@aureon.test',
        password: 'Password123',
        familyRole: 'member',
      });
    expect(createdChild.status).toBe(201);
    expect(createdChild.body.data.member.role).toBe('member');

    const childUser = await prisma.user.findUnique({ where: { username: 'filho_um' } });
    expect(childUser?.role).toBe('member');

    const childCats = await prisma.financialCategory.count({ where: { user_id: childUser!.id } });
    expect(childCats).toBe(11);

    // Nova conta consegue fazer login normalmente
    const childLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'filho_um', password: 'Password123' });
    expect(childLogin.status).toBe(200);

    // Cria outro responsável via create-account (continua users.role = 'member')
    const createdSpouse = await request(app)
      .post('/api/v1/family/members/create-account')
      .set('Cookie', regularResp.cookie)
      .send({
        name: 'Cônjuge',
        username: 'conjuge_resp',
        password: 'Password123',
        familyRole: 'responsible',
      });
    expect(createdSpouse.status).toBe(201);
    expect(createdSpouse.body.data.member.role).toBe('responsible');
    const spouseDb = await prisma.user.findUnique({ where: { username: 'conjuge_resp' } });
    expect(spouseDb?.role).toBe('member');

    // Altera registration_mode para admin_only
    await request(app)
      .put('/api/v1/settings/system')
      .set('Cookie', sysAdmin.cookie)
      .send({ registrationMode: 'admin_only' });

    // Responsável comum não pode mais criar conta
    const blockedCreate = await request(app)
      .post('/api/v1/family/members/create-account')
      .set('Cookie', regularResp.cookie)
      .send({
        name: 'Bloqueado',
        username: 'blocked_kid',
        password: 'Password123',
        familyRole: 'member',
      });
    expect(blockedCreate.status).toBe(403);
    expect(blockedCreate.body.error.code).toBe('REGISTRATION_DISABLED');

    // Responsável que também é admin continua podendo criar conta vinculada
    const adminCreate = await request(app)
      .post('/api/v1/family/members/create-account')
      .set('Cookie', sysAdmin.cookie)
      .send({
        name: 'Conta Via Admin',
        username: 'via_admin_kid',
        password: 'Password123',
        familyRole: 'member',
      });
    expect(adminCreate.status).toBe(201);
    const viaAdminDb = await prisma.user.findUnique({ where: { username: 'via_admin_kid' } });
    expect(viaAdminDb?.role).toBe('member');
  });

  it('protege o último responsável, preserva dados pessoais na desvinculação e trata exclusão via admin', async () => {
    const app = createApp();
    const sysAdmin = await createTestAdminAndLogin(app, {
      username: 'root_admin',
      password: 'RootPassword1',
    });
    const resp1 = await registerAndLoginUser(app, {
      username: 'resp_one',
      password: 'Password123',
    });
    const member1 = await registerAndLoginUser(app, {
      username: 'member_one',
      password: 'Password123',
    });
    const member2 = await registerAndLoginUser(app, {
      username: 'member_two',
      password: 'Password123',
    });

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', resp1.cookie)
      .send({ name: 'Família Segura' });

    // Convida member1 e member2
    const invM1 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', resp1.cookie)
      .send({ identifier: 'member_one', role: 'member' });
    await request(app)
      .post(`/api/v1/family/invites/${invM1.body.data.invite.id}/accept`)
      .set('Cookie', member1.cookie);

    const invM2 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', resp1.cookie)
      .send({ identifier: 'member_two', role: 'member' });
    await request(app)
      .post(`/api/v1/family/invites/${invM2.body.data.invite.id}/accept`)
      .set('Cookie', member2.cookie);

    // member2 lança uma receita pessoal antes de ser removido
    const m2Cats = await request(app)
      .get('/api/v1/finance/categories')
      .set('Cookie', member2.cookie);
    const incomeCat = (m2Cats.body.data as Array<{ id: string; category_type: string }>).find(
      (c) => c.category_type === 'income',
    )!;
    const incRes = await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', member2.cookie)
      .send({
        category_id: incomeCat.id,
        description: 'Salário Pessoal',
        amount_cents: 500000,
        received_date: '2026-04-05',
      });
    expect(incRes.status).toBe(201);

    // Último responsável não pode se rebaixar, se remover nem sair
    const demoteLast = await request(app)
      .patch(`/api/v1/family/members/${resp1.user.id}`)
      .set('Cookie', resp1.cookie)
      .send({ role: 'member' });
    expect(demoteLast.status).toBe(400);
    expect(demoteLast.body.error.code).toBe('LAST_RESPONSIBLE_REQUIRED');

    const removeSelf = await request(app)
      .delete(`/api/v1/family/members/${resp1.user.id}`)
      .set('Cookie', resp1.cookie);
    expect(removeSelf.status).toBe(400);
    expect(removeSelf.body.error.code).toBe('CANNOT_REMOVE_SELF');

    const leaveLast = await request(app).post('/api/v1/family/leave').set('Cookie', resp1.cookie);
    expect(leaveLast.status).toBe(400);
    expect(leaveLast.body.error.code).toBe('LAST_RESPONSIBLE_REQUIRED');

    // Remover member2 preserva os dados financeiros dele
    const removedM2 = await request(app)
      .delete(`/api/v1/family/members/${member2.user.id}`)
      .set('Cookie', resp1.cookie);
    expect(removedM2.status).toBe(200);

    const m2IncomesAfter = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', member2.cookie);
    expect(m2IncomesAfter.status).toBe(200);
    expect(m2IncomesAfter.body.data).toHaveLength(1);
    expect(m2IncomesAfter.body.data[0].amount_cents).toBe(500000);

    // Promover member1 -> rebaixar member1 funciona
    const promoteM1 = await request(app)
      .patch(`/api/v1/family/members/${member1.user.id}`)
      .set('Cookie', resp1.cookie)
      .send({ role: 'responsible' });
    expect(promoteM1.status).toBe(200);
    expect(promoteM1.body.data.member.role).toBe('responsible');

    const demoteM1 = await request(app)
      .patch(`/api/v1/family/members/${member1.user.id}`)
      .set('Cookie', resp1.cookie)
      .send({ role: 'member' });
    expect(demoteM1.status).toBe(200);
    expect(demoteM1.body.data.member.role).toBe('member');

    // Admin exclui a conta do último responsável (resp1) -> member1 é promovido automaticamente
    const deleteResp1 = await request(app)
      .delete(`/api/v1/users/${resp1.user.id}`)
      .set('Cookie', sysAdmin.cookie)
      .send({ currentPassword: 'RootPassword1' });
    expect(deleteResp1.status).toBe(200);

    const m1FamilyState = await request(app).get('/api/v1/family').set('Cookie', member1.cookie);
    expect(m1FamilyState.status).toBe(200);
    expect(m1FamilyState.body.data.myRole).toBe('responsible');
    expect(m1FamilyState.body.data.members).toHaveLength(1);

    // Excluir família com senha errada falha; com senha correta dissolve a família
    const delWrongPw = await request(app)
      .delete('/api/v1/family')
      .set('Cookie', member1.cookie)
      .send({ currentPassword: 'WrongPassword' });
    expect(delWrongPw.status).toBe(401);

    const delOk = await request(app)
      .delete('/api/v1/family')
      .set('Cookie', member1.cookie)
      .send({ currentPassword: 'Password123' });
    expect(delOk.status).toBe(200);

    const afterDelete = await request(app).get('/api/v1/family').set('Cookie', member1.cookie);
    expect(afterDelete.body.data.family).toBeNull();
  });

  it('dissolve a família automaticamente quando o último integrante sai ou é excluído pelo admin', async () => {
    const app = createApp();
    const sysAdmin = await createTestAdminAndLogin(app, {
      username: 'admin_cleanup',
      password: 'RootPassword1',
    });
    const solo1 = await registerAndLoginUser(app, { username: 'solo_one' });
    const solo2 = await registerAndLoginUser(app, { username: 'solo_two' });

    await request(app).post('/api/v1/family').set('Cookie', solo1.cookie).send({ name: 'Solo 1' });
    const leaveSolo = await request(app).post('/api/v1/family/leave').set('Cookie', solo1.cookie);
    expect(leaveSolo.status).toBe(200);
    expect(leaveSolo.body.data).toEqual({ left: true, familyDissolved: true });
    expect(await prisma.family.count()).toBe(0);

    await request(app).post('/api/v1/family').set('Cookie', solo2.cookie).send({ name: 'Solo 2' });
    expect(await prisma.family.count()).toBe(1);

    const adminDeleteSolo2 = await request(app)
      .delete(`/api/v1/users/${solo2.user.id}`)
      .set('Cookie', sysAdmin.cookie)
      .send({ currentPassword: 'RootPassword1' });
    expect(adminDeleteSolo2.status).toBe(200);
    expect(await prisma.family.count()).toBe(0);
  });
});
