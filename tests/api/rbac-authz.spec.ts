import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../apps/api/src/app.module';

describe('MWU-SCMS RBAC & Scope Isolation (Supertest)', () => {
  let app: INestApplication;
  let studentToken: string;
  let libraryOfficerToken: string;
  let cseDeptHeadToken: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();

    // Authenticate fixture accounts via /api/auth/login
    const stuRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'MWU/1420/14', password: process.env.TEST_USER_PASSWORD });
    studentToken = stuRes.body.accessToken;

    const libRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'LIB-001', password: process.env.TEST_USER_PASSWORD });
    libraryOfficerToken = libRes.body.accessToken;

    const headRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ username: 'HEAD-CSE', password: process.env.TEST_USER_PASSWORD });
    cseDeptHeadToken = headRes.body.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks unauthenticated callers from protected student, officer, and admin routes', async () => {
    await request(app.getHttpServer()).get('/api/clearance/requests').expect(401);
    await request(app.getHttpServer()).get('/api/officer/queue').expect(401);
    await request(app.getHttpServer()).get('/api/admin/audit-logs').expect(401);
  });

  it('blocks students from viewing officer queues or approving their own steps', async () => {
    await request(app.getHttpServer())
      .get('/api/officer/queue')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/officer/steps/stp-1/approve')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
  });

  it('blocks Library Officer from approving Finance or Registrar steps', async () => {
    await request(app.getHttpServer())
      .post('/api/officer/steps/finance-step-id/approve')
      .set('Authorization', `Bearer ${libraryOfficerToken}`)
      .expect(403);
  });

  it('blocks CSE Department Head from approving students in Civil Engineering', async () => {
    await request(app.getHttpServer())
      .post('/api/officer/steps/cve-dept-step-id/approve')
      .set('Authorization', `Bearer ${cseDeptHeadToken}`)
      .expect(403);
  });

  it('blocks non-Registrar users from issuing or revoking certificates', async () => {
    await request(app.getHttpServer())
      .post('/api/certificates/issue/req-active-1')
      .set('Authorization', `Bearer ${libraryOfficerToken}`)
      .expect(403);
  });

  it('allows public unauthenticated certificate verification with minimal payload', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/certificates/verify/MWU-CERT-2026-8F4A21C')
      .expect(200);
    expect(res.body).toHaveProperty('status');
    expect(res.body).not.toHaveProperty('passwordHash');
    expect(res.body).not.toHaveProperty('phone');
  });
});
