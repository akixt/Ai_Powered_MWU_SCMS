/**
 * Madda Walabu University Student Clearance Management System (MWU-SCMS)
 * Development & Reference Seed Data Script
 *
 * Seeds:
 *  - RBAC roles & granular permissions
 *  - Academic years (2025/2026 active)
 *  - MWU Bale Robe faculties & departments
 *  - 10 canonical clearance offices with trilingual labels (EN / OM / AM)
 *  - 5 clearance types & configurable parallel/sequential workflow templates
 *  - Sample Super Admin, Registrar, Department Head, Library Officer, and Student
 *  - Public announcements & system settings
 */

import { PrismaClient, LocaleCode, OfficeScope, ProgramType, UserStatus } from '@prisma/client';

const prisma = new PrismaClient();

// Note: In production, password hashes are generated via Argon2id.
// Placeholder development hash below corresponds to a local dev seed only;
// replace with `argon2.hash(process.env.SEED_DEFAULT_PASSWORD)` in backend runtime.
const DEV_ARGON2_PLACEHOLDER = '$argon2id$v=19$m=65536,t=3,p=1$bXd1X3NlZWRfc2FsdF8yMDI2$DEV_HASH_REPLACE_IN_BACKEND';

async function main() {
  console.log('Seeding MWU-SCMS database...');

  // 1. Roles
  const roleSeeds = [
    { code: 'STUDENT', name: 'Student', description: 'Submit and track clearance requests, download certificate', isSystem: true },
    { code: 'CLEARANCE_OFFICER', name: 'Clearance Officer', description: 'Review office-specific clearance queues', isSystem: true },
    { code: 'DEPARTMENT_HEAD', name: 'Department Head', description: 'Approve clearance within assigned department', isSystem: true },
    { code: 'COLLEGE_DEAN', name: 'College Dean', description: 'Approve clearance within assigned faculty/college', isSystem: true },
    { code: 'REGISTRAR', name: 'Registrar', description: 'Final clearance approver and certificate issuer', isSystem: true },
    { code: 'SUPER_ADMIN', name: 'Super Administrator', description: 'Full system configuration, user management, and audit access', isSystem: true },
  ];

  const roles: Record<string, string> = {};
  for (const r of roleSeeds) {
    const record = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roles[r.code] = record.id;
  }

  // 2. Permissions
  const permissionSeeds = [
    { code: 'clearance:create', resource: 'clearance', action: 'create' },
    { code: 'clearance:read_own', resource: 'clearance', action: 'read_own' },
    { code: 'clearance:read_queue', resource: 'clearance', action: 'read_queue' },
    { code: 'clearance:review', resource: 'clearance', action: 'review' },
    { code: 'clearance:bulk_approve', resource: 'clearance', action: 'bulk_approve' },
    { code: 'certificate:issue', resource: 'certificate', action: 'issue' },
    { code: 'certificate:revoke', resource: 'certificate', action: 'revoke' },
    { code: 'workflow:manage', resource: 'workflow', action: 'manage' },
    { code: 'users:manage', resource: 'users', action: 'manage' },
    { code: 'reports:export', resource: 'reports', action: 'export' },
    { code: 'audit:read', resource: 'audit', action: 'read' },
    { code: 'settings:manage', resource: 'settings', action: 'manage' },
  ];

  const perms: Record<string, string> = {};
  for (const p of permissionSeeds) {
    const record = await prisma.permission.upsert({
      where: { code: p.code },
      update: {},
      create: p,
    });
    perms[p.code] = record.id;
  }

  const rolePermMap: Record<string, string[]> = {
    STUDENT: ['clearance:create', 'clearance:read_own'],
    CLEARANCE_OFFICER: ['clearance:read_queue', 'clearance:review', 'clearance:bulk_approve'],
    DEPARTMENT_HEAD: ['clearance:read_queue', 'clearance:review'],
    COLLEGE_DEAN: ['clearance:read_queue', 'clearance:review'],
    REGISTRAR: ['clearance:read_queue', 'clearance:review', 'certificate:issue', 'certificate:revoke', 'reports:export'],
    SUPER_ADMIN: Object.keys(perms),
  };

  for (const [roleCode, permCodes] of Object.entries(rolePermMap)) {
    for (const permCode of permCodes) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roles[roleCode], permissionId: perms[permCode] } },
        update: {},
        create: { roleId: roles[roleCode], permissionId: perms[permCode] },
      });
    }
  }

  // 3. Academic Years
  await prisma.academicYear.upsert({
    where: { code: '2025/2026' },
    update: { isCurrent: true },
    create: {
      code: '2025/2026',
      name: '2025/2026 Academic Year (2018 E.C.)',
      startsAt: new Date('2025-09-15'),
      endsAt: new Date('2026-07-30'),
      isCurrent: true,
    },
  });

  // 4. Faculties & Departments (Bale Robe Main Campus & Goba Health Campus)
  const facultiesData = [
    {
      code: 'SET',
      nameEn: 'School of Engineering & Technology',
      nameOm: 'Mana Barumsaa Injinarii fi Teeknoolojii',
      nameAm: 'የምህንድስና እና ቴክኖሎጂ ትምህርት ቤት',
      campus: 'Bale Robe Main Campus',
      departments: [
        { code: 'CSE', nameEn: 'Computer Science', nameOm: 'Saayinsii Kompiitaraa', nameAm: 'ኮምፒውተር ሳይንስ' },
        { code: 'CVE', nameEn: 'Civil Engineering', nameOm: 'Injinarii Siivilii', nameAm: 'ሲቪል ምህንድስና' },
        { code: 'ECE', nameEn: 'Electrical & Computer Engineering', nameOm: 'Injinarii Elektirikaa fi Kompiitaraa', nameAm: 'ኤሌክትሪካል እና ኮምፒውተር ምህንድስና' },
      ],
    },
    {
      code: 'CNCS',
      nameEn: 'College of Natural & Computational Sciences',
      nameOm: 'Kolleejjii Saayinsii Uumamaa fi Kompiitishinaalaa',
      nameAm: 'የተፈጥሮ እና ስሌታዊ ሳይንስ ኮሌጅ',
      campus: 'Bale Robe Main Campus',
      departments: [
        { code: 'MATH', nameEn: 'Mathematics', nameOm: 'Herrega', nameAm: 'ሒሳብ' },
        { code: 'PHYS', nameEn: 'Physics', nameOm: 'Fiiziksii', nameAm: 'ፊዚክስ' },
      ],
    },
    {
      code: 'CBE',
      nameEn: 'College of Business & Economics',
      nameOm: 'Kolleejjii Daldalaa fi Diinagdee',
      nameAm: 'የንግድ እና ኢኮኖሚክስ ኮሌጅ',
      campus: 'Bale Robe Main Campus',
      departments: [
        { code: 'ACCT', nameEn: 'Accounting & Finance', nameOm: 'Herregaa fi Faayinaansii', nameAm: 'አካውንቲንግ እና ፋይናንስ' },
        { code: 'MGMT', nameEn: 'Management', nameOm: 'Bulchiinsa', nameAm: 'ማኔጅመንት' },
      ],
    },
    {
      code: 'CANR',
      nameEn: 'College of Agriculture & Natural Resources',
      nameOm: 'Kolleejjii Qonnaa fi Qabeenya Uumamaa',
      nameAm: 'የግብርና እና የተፈጥሮ ሀብት ኮሌጅ',
      campus: 'Bale Robe Main Campus',
      departments: [
        { code: 'PLSC', nameEn: 'Plant Sciences', nameOm: 'Saayinsii Biqilootaa', nameAm: 'የእፅዋት ሳይንስ' },
      ],
    },
    {
      code: 'CMHS',
      nameEn: 'College of Medicine & Health Sciences',
      nameOm: 'Kolleejjii Yaalaa fi Saayinsii Fayyaa',
      nameAm: 'የሕክምና እና ጤና ሳይንስ ኮሌጅ',
      campus: 'Goba Referral Hospital Campus',
      departments: [
        { code: 'PH', nameEn: 'Public Health', nameOm: 'Fayyaa Hawaasaa', nameAm: 'የህብረተሰብ ጤና' },
      ],
    },
  ];

  const departmentIds: Record<string, string> = {};
  const facultyIds: Record<string, string> = {};

  for (const fac of facultiesData) {
    const existingFac = await prisma.faculty.findFirst({ where: { code: fac.code, deletedAt: null } });
    const faculty = existingFac
      ? existingFac
      : await prisma.faculty.create({
          data: {
            code: fac.code,
            nameEn: fac.nameEn,
            nameOm: fac.nameOm,
            nameAm: fac.nameAm,
            campus: fac.campus,
          },
        });
    facultyIds[fac.code] = faculty.id;

    for (const dept of fac.departments) {
      const existingDept = await prisma.department.findFirst({ where: { code: dept.code, deletedAt: null } });
      const department = existingDept
        ? existingDept
        : await prisma.department.create({
            data: {
              facultyId: faculty.id,
              code: dept.code,
              nameEn: dept.nameEn,
              nameOm: dept.nameOm,
              nameAm: dept.nameAm,
            },
          });
      departmentIds[dept.code] = department.id;
    }
  }

  // 5. Ten Canonical Clearance Offices
  const officesSeed = [
    {
      code: 'LIBRARY',
      nameEn: 'Main & Branch Library',
      nameOm: 'Mana Kitaabaa Guddaa',
      nameAm: 'ዋናው ቤተ-መጻሕፍት',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'Central Library Building, Ground Floor',
      defaultSlaHours: 24,
    },
    {
      code: 'DORMITORY',
      nameEn: 'Dormitory & Student Services',
      nameOm: 'Tajaajila Dormii fi Barattootaa',
      nameAm: 'የመኖሪያ ቤት እና የተማሪዎች አገልግሎት',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'Student Services Complex, Block B',
      defaultSlaHours: 24,
    },
    {
      code: 'CAFETERIA',
      nameEn: 'Student Cafeteria Services',
      nameOm: 'Tajaajila Kaafeeteeriyaa Barattootaa',
      nameAm: 'የተማሪዎች ካፌቴሪያ አገልግሎት',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'Main Dining Hall Office',
      defaultSlaHours: 24,
    },
    {
      code: 'SPORTS_STORE',
      nameEn: 'Sports & Property Store',
      nameOm: 'Istoorkii Ispoortii fi Qabeenyaa',
      nameAm: 'የስፖርት እና ንብረት ክፍል',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'Gymnasium Store Room 04',
      defaultSlaHours: 36,
    },
    {
      code: 'ICT',
      nameEn: 'ICT Directorate',
      nameOm: 'Daayirektoreetii ICT',
      nameAm: 'የአይሲቲ ዳይሬክቶሬት',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'ICT Center, Room 102',
      defaultSlaHours: 24,
    },
    {
      code: 'DISCIPLINE',
      nameEn: 'Student Discipline & Affairs',
      nameOm: 'Naamusaa fi Dhimma Barattootaa',
      nameAm: 'የተማሪዎች ዲሲፕሊን እና ጉዳዮች',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'Dean of Students Office, Room 12',
      defaultSlaHours: 48,
    },
    {
      code: 'DEPT_HEAD',
      nameEn: 'Department Head',
      nameOm: 'Hogganaa Muummee',
      nameAm: 'የትምህርት ክፍል ኃላፊ',
      scope: OfficeScope.DEPARTMENT_SCOPED,
      buildingLocation: 'Respective Academic Department',
      defaultSlaHours: 48,
    },
    {
      code: 'COLLEGE_DEAN',
      nameEn: 'College / School Dean',
      nameOm: 'Diinii Kolleejjii / Mana Barumsaa',
      nameAm: 'የኮሌጅ / ትምህርት ቤት ዲን',
      scope: OfficeScope.COLLEGE_SCOPED,
      buildingLocation: 'Respective College Dean Office',
      defaultSlaHours: 48,
    },
    {
      code: 'FINANCE',
      nameEn: 'Finance & Cost-Sharing Office',
      nameOm: 'Waajjira Faayinaansii fi Qooddii Baasii',
      nameAm: 'የፋይናንስ እና የወጪ መጋራት ጽ/ቤት',
      scope: OfficeScope.CAMPUS_WIDE,
      buildingLocation: 'Administration Building, 1st Floor',
      defaultSlaHours: 48,
    },
    {
      code: 'REGISTRAR',
      nameEn: 'Office of the Registrar',
      nameOm: 'Waajjira Reejistiraaraa',
      nameAm: 'የሬጅስትራር ጽ/ቤት',
      scope: OfficeScope.CAMPUS_WIDE,
      isFinalApprover: true,
      buildingLocation: 'Administration Building, Ground Floor',
      defaultSlaHours: 48,
    },
  ];

  const offices: Record<string, string> = {};
  for (const off of officesSeed) {
    const existing = await prisma.office.findFirst({ where: { code: off.code, deletedAt: null } });
    const office = existing
      ? existing
      : await prisma.office.create({ data: off });
    offices[off.code] = office.id;
  }

  // 6. Clearance Types & Configurable Workflow Templates
  const clearanceTypesSeed = [
    {
      code: 'GRADUATION',
      nameEn: 'Graduation Clearance',
      nameOm: 'Qulqullina Eebbaa',
      nameAm: 'የምረቃ ክሊራንስ',
      descriptionEn: 'Final clearance required prior to graduation ceremony and degree issuance.',
    },
    {
      code: 'WITHDRAWAL',
      nameEn: 'Official Withdrawal',
      nameOm: 'Barumsa Dhaabuu Seera-qabeessa',
      nameAm: 'ሕጋዊ መልቀቂያ',
      descriptionEn: 'Clearance for voluntary withdrawal from academic studies.',
    },
    {
      code: 'DISMISSAL',
      nameEn: 'Academic / Disciplinary Dismissal',
      nameOm: 'Gaggeessaa Barumsaa',
      nameAm: 'የትምህርት ስንብት ክሊራንስ',
      descriptionEn: 'Mandatory property and financial settlement following dismissal.',
    },
    {
      code: 'TRANSFER',
      nameEn: 'University Transfer',
      nameOm: 'Jijjiirraa Yuunivarsiitii',
      nameAm: 'የዩኒቨርሲቲ ዝውውር',
      descriptionEn: 'Clearance required before transferring academic records to another institution.',
    },
    {
      code: 'TEMPORARY_LEAVE',
      nameEn: 'Temporary Leave / Readmission Hold',
      nameOm: 'Boqonnaa Yeroo',
      nameAm: 'ጊዜያዊ እረፍት',
      descriptionEn: 'Short-term clearance for approved semester break or medical leave.',
    },
  ];

  for (const ct of clearanceTypesSeed) {
    const existingCt = await prisma.clearanceType.findFirst({ where: { code: ct.code, deletedAt: null } });
    const clearanceType = existingCt
      ? existingCt
      : await prisma.clearanceType.create({ data: ct });

    const existingTemplate = await prisma.workflowTemplate.findFirst({
      where: { clearanceTypeId: clearanceType.id, isActive: true, deletedAt: null },
    });

    if (!existingTemplate) {
      const template = await prisma.workflowTemplate.create({
        data: {
          clearanceTypeId: clearanceType.id,
          version: 1,
          name: `${ct.nameEn} Standard Workflow v1`,
          description: `Configurable parallel-to-sequential DAG for ${ct.code}`,
          isActive: true,
          publishedAt: new Date(),
        },
      });

      // Stage 1: Parallel auxiliary & campus-wide checks
      const stage1Steps = [
        { officeCode: 'LIBRARY', requiresDocument: false, allowBulkApprove: true, slaHours: 24, conditionExpr: null },
        { officeCode: 'DORMITORY', requiresDocument: false, allowBulkApprove: true, slaHours: 24, conditionExpr: { field: 'isDormResident', equals: true } },
        { officeCode: 'CAFETERIA', requiresDocument: false, allowBulkApprove: true, slaHours: 24, conditionExpr: { field: 'isCafeUser', equals: true } },
        { officeCode: 'SPORTS_STORE', requiresDocument: false, allowBulkApprove: true, slaHours: 36, conditionExpr: null },
        { officeCode: 'ICT', requiresDocument: false, allowBulkApprove: true, slaHours: 24, conditionExpr: null },
        { officeCode: 'DISCIPLINE', requiresDocument: false, allowBulkApprove: false, slaHours: 48, conditionExpr: null },
      ];

      for (const s of stage1Steps) {
        await prisma.workflowStep.create({
          data: {
            workflowTemplateId: template.id,
            officeId: offices[s.officeCode],
            stageOrder: 1,
            isMandatory: true,
            requiresDocument: s.requiresDocument,
            allowBulkApprove: s.allowBulkApprove,
            slaHours: s.slaHours,
            conditionExpr: s.conditionExpr ?? undefined,
          },
        });
      }

      // Stage 2: Department Head (sequential after Stage 1)
      await prisma.workflowStep.create({
        data: {
          workflowTemplateId: template.id,
          officeId: offices['DEPT_HEAD'],
          stageOrder: 2,
          isMandatory: true,
          requiresDocument: ct.code === 'TRANSFER' || ct.code === 'TEMPORARY_LEAVE',
          allowBulkApprove: false,
          slaHours: 48,
        },
      });

      // Stage 3: College Dean (omitted for TEMPORARY_LEAVE to demonstrate configurable workflows)
      if (ct.code !== 'TEMPORARY_LEAVE') {
        await prisma.workflowStep.create({
          data: {
            workflowTemplateId: template.id,
            officeId: offices['COLLEGE_DEAN'],
            stageOrder: 3,
            isMandatory: true,
            requiresDocument: false,
            allowBulkApprove: false,
            slaHours: 48,
          },
        });
      }

      // Stage 4: Finance & Cost-Sharing
      await prisma.workflowStep.create({
        data: {
          workflowTemplateId: template.id,
          officeId: offices['FINANCE'],
          stageOrder: ct.code === 'TEMPORARY_LEAVE' ? 3 : 4,
          isMandatory: true,
          requiresDocument: ct.code === 'GRADUATION', // e.g., cost-sharing agreement form
          allowBulkApprove: false,
          slaHours: 48,
        },
      });

      // Stage 5: Registrar Final Approval & Certificate Issuance
      await prisma.workflowStep.create({
        data: {
          workflowTemplateId: template.id,
          officeId: offices['REGISTRAR'],
          stageOrder: ct.code === 'TEMPORARY_LEAVE' ? 4 : 5,
          isMandatory: true,
          requiresDocument: false,
          allowBulkApprove: false,
          slaHours: 48,
        },
      });
    }
  }

  // 7. Sample Users (Admin, Registrar, Dept Head, Library Officer, Student)
  const adminUser = await prisma.user.create({
    data: {
      username: 'ADMIN-001',
      email: 'scms-admin@mwu.edu.et',
      fullName: 'Amanuel Bekele (System Admin)',
      passwordHash: DEV_ARGON2_PLACEHOLDER,
      preferredLocale: LocaleCode.EN,
      status: UserStatus.ACTIVE,
      userRoles: { create: [{ roleId: roles['SUPER_ADMIN'] }] },
    },
  }).catch(async () => prisma.user.findFirstOrThrow({ where: { username: 'ADMIN-001' } }));

  const registrarUser = await prisma.user.create({
    data: {
      username: 'REG-001',
      email: 'registrar@mwu.edu.et',
      fullName: 'Dr. Chaltu Tadesse (University Registrar)',
      passwordHash: DEV_ARGON2_PLACEHOLDER,
      preferredLocale: LocaleCode.OM,
      status: UserStatus.ACTIVE,
      userRoles: { create: [{ roleId: roles['REGISTRAR'] }] },
    },
  }).catch(async () => prisma.user.findFirstOrThrow({ where: { username: 'REG-001' } }));

  await prisma.officerAssignment.create({
    data: {
      userId: registrarUser.id,
      officeId: offices['REGISTRAR'],
      isPrimary: true,
    },
  }).catch(() => undefined);

  const cseHeadUser = await prisma.user.create({
    data: {
      username: 'HEAD-CSE',
      email: 'cse.head@mwu.edu.et',
      fullName: 'Abebe Girma (Head, Computer Science)',
      passwordHash: DEV_ARGON2_PLACEHOLDER,
      preferredLocale: LocaleCode.AM,
      status: UserStatus.ACTIVE,
      userRoles: { create: [{ roleId: roles['DEPARTMENT_HEAD'] }] },
    },
  }).catch(async () => prisma.user.findFirstOrThrow({ where: { username: 'HEAD-CSE' } }));

  await prisma.officerAssignment.create({
    data: {
      userId: cseHeadUser.id,
      officeId: offices['DEPT_HEAD'],
      facultyId: facultyIds['SET'],
      departmentId: departmentIds['CSE'],
      isPrimary: true,
    },
  }).catch(() => undefined);

  const sampleStudentUser = await prisma.user.create({
    data: {
      username: 'MWU/1420/14',
      email: 'gemechu.k@student.mwu.edu.et',
      phone: '+251911223344',
      fullName: 'Gemechu Kebede',
      passwordHash: DEV_ARGON2_PLACEHOLDER,
      mustChangePassword: true,
      preferredLocale: LocaleCode.EN,
      status: UserStatus.ACTIVE,
      userRoles: { create: [{ roleId: roles['STUDENT'] }] },
    },
  }).catch(async () => prisma.user.findFirstOrThrow({ where: { username: 'MWU/1420/14' } }));

  await prisma.student.upsert({
    where: { userId: sampleStudentUser.id },
    update: {},
    create: {
      userId: sampleStudentUser.id,
      studentIdNo: 'MWU/1420/14',
      facultyId: facultyIds['SET'],
      departmentId: departmentIds['CSE'],
      admissionYear: 2022,
      studyYear: 4,
      programType: ProgramType.REGULAR,
      isDormResident: true,
      isCafeUser: true,
    },
  });

  // 8. System Settings & Initial Announcement
  const defaultSettings = [
    {
      key: 'sla.escalation_check_interval_minutes',
      value: 30,
      description: 'BullMQ recurring check interval for overdue clearance steps',
      isPublic: false,
    },
    {
      key: 'upload.max_file_size_bytes',
      value: 5242880,
      description: 'Maximum attachment upload size (5 MB)',
      isPublic: true,
    },
    {
      key: 'university.identity',
      value: {
        nameEn: 'Madda Walabu University',
        nameOm: 'Yuunivarsiitii Madda Walaabuu',
        nameAm: 'መዳ ወላቡ ዩኒቨርሲቲ',
        city: 'Bale Robe, Oromia, Ethiopia',
      },
      description: 'Official university branding strings',
      isPublic: true,
    },
  ];

  for (const s of defaultSettings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value, description: s.description, isPublic: s.isPublic },
      create: s,
    });
  }

  const existingAnnouncement = await prisma.announcement.findFirst({ where: { deletedAt: null } });
  if (!existingAnnouncement) {
    await prisma.announcement.create({
      data: {
        titleEn: '2025/2026 Graduating Class Digital Clearance Portal Open',
        titleOm: 'Galmeen Qulqullina Barattoota Eebbaa Bara 2025/2026 Banameera',
        titleAm: 'የ2018 ዓ.ም ተመራቂ ተማሪዎች የዲጂታል ክሊራንስ አገልግሎት ተከፍቷል',
        bodyEn: 'All prospective graduating students at Bale Robe and Goba campuses should submit their clearance requests online using their Student ID.',
        bodyOm: 'Barattoonni eebbaaf qophaa’an hundi kampasii Roobee fi Goobaa irratti karaa toora interneetii gaaffii qulqullinaa dhiyeessuu ni danda’u.',
        bodyAm: 'ሁሉም የሮቤ እና የጎባ ካምፓስ ተመራቂ ተማሪዎች በመታወቂያ ቁጥራቸው በመግባት የክሊራንስ ጥያቄ ማቅረብ ይችላሉ።',
        isPublished: true,
        publishedAt: new Date(),
        authorId: adminUser.id,
      },
    });
  }

  console.log('MWU-SCMS seed completed.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
