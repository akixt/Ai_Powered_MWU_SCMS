export type DegreeLevel = 'Undergraduate' | "Master's" | 'PhD';

export interface MwuCollegeEntry {
  id: number;
  name: string;
  undergraduate: string[];
  masters: string[];
  phd: string[];
}

export const MWU_COLLEGES_CATALOG: MwuCollegeEntry[] = [
  {
    id: 1,
    name: 'Agriculture and Natural Resources',
    undergraduate: [
      'Agricultural Economics',
      'Animal Science',
      'Biodiversity Conservation and Ecotourism',
      'Forestry',
      'Natural Resource Management',
      'Plant Science',
      'Rural Development and Agricultural Extension',
    ],
    masters: [
      'Animal Production',
      'Agronomy',
      'Plant Pathology',
      'Watershed Management',
      'Rural Development',
      'Ecosystem and Biodiversity Conservation',
      'Range Ecology and Biodiversity',
    ],
    phd: [],
  },
  {
    id: 2,
    name: 'Engineering',
    undergraduate: [
      'Architecture',
      'Civil Engineering',
      'Construction Technology and Management',
      'Electrical and Computer Engineering',
      'Engineering Drawing and Design',
      'Mechanical Engineering',
      'Survey Engineering',
      'Water Resources and Irrigation Engineering',
    ],
    masters: [
      'Mechanical Design',
      'Hydraulic Engineering',
      'Manufacturing System Engineering',
    ],
    phd: [],
  },
  {
    id: 3,
    name: 'Computing',
    undergraduate: [
      'Computer Science',
      'Information Science',
      'Information Systems',
      'Information Technology',
    ],
    masters: ['Computer Science', 'Data Science'],
    phd: [],
  },
  {
    id: 4,
    name: 'Natural and Computational Sciences',
    undergraduate: [
      'Biology',
      'Chemistry',
      'Environmental Science',
      'Mathematics',
      'Physics',
      'Sport Science',
      'Statistics',
    ],
    masters: [
      'Biology',
      'Botanical Science',
      'Applied Microbiology',
      'Chemistry (Organic, Analytical)',
      'Mathematics',
      'Optimization',
      'Physics',
      'Sport Science',
      'Football Coaching',
      'Athletics Coaching',
      'Environmental Science',
    ],
    phd: ['Applied Microbiology'],
  },
  {
    id: 5,
    name: 'Medicine and Health Sciences',
    undergraduate: [
      'Medicine',
      'Medical Laboratory Science',
      'Midwifery',
      'Nursing',
      'Pharmacy',
      'Public Health',
    ],
    masters: [
      'Public Health (Epidemiology, General, Nutrition)',
      'Maternity and Reproductive Health',
      'Medical Microbiology',
      'Health Service Management',
      'Adult Health Nursing',
      'Specialty: Gynecology and Obstetrics, Surgery',
    ],
    phd: ['Public Health'],
  },
  {
    id: 6,
    name: 'Social Sciences and Humanities',
    undergraduate: [
      'Afaan Oromo and Literature',
      'Amharic Language and Literature',
      'Civics and Ethical Education',
      'English Language and Literature',
      'Geography and Environmental Studies',
      'GIS and Land Resource Management',
      'History and Heritage Management',
      'Journalism and Communication',
      'Sociology',
    ],
    masters: [
      'Applied Linguistics in Teaching Amharic',
      'Geography and Environmental Studies',
      'Climate Change and Risk Management',
      'Urban Planning and Management',
      'Civics and Ethical Education',
      'Afaan Oromo and Literature',
      'Governance and Development Studies',
      'History and Heritage Studies',
      'Linguistics and Cultural Studies',
      'TEAFL',
      'GIS and Land Use Planning',
    ],
    phd: ['English Language Teaching', 'Geography and Environmental Studies'],
  },
  {
    id: 7,
    name: 'Business and Economics',
    undergraduate: [
      'Accounting and Finance',
      'Business Education',
      'Economics',
      'Hotel and Tourism Management',
      'Management',
      'Marketing Management',
    ],
    masters: [
      'Development Economics',
      'Business Administration',
      'Accounting and Finance',
      'Marketing Management',
      'MBA in Tourism and Hospitality',
    ],
    phd: ['Accounting and Finance'],
  },
  {
    id: 8,
    name: 'Education and Behavioural Studies',
    undergraduate: [
      'Early Childhood Care and Education',
      'Educational Planning and Management',
      'Lifelong Learning and Community Development',
      'Psychology',
    ],
    masters: [
      'Educational Planning and Management',
      "Curriculum and Teachers' Professional Development",
      'Developmental Psychology',
      'Educational Psychology',
      'Adult Education and Community Development',
    ],
    phd: ['Curriculum Design and Development'],
  },
  {
    id: 9,
    name: 'School of Law',
    undergraduate: ['Law'],
    masters: [],
    phd: [],
  },
];

export const MWU_COLLEGE_NAMES: string[] = MWU_COLLEGES_CATALOG.map((c) => c.name);

const LEGACY_COLLEGE_MAP: Record<string, string> = {
  'computing and informatics': 'Computing',
  'business and management': 'Business and Economics',
  'college of business & econ': 'Business and Economics',
  'engineering and technology': 'Engineering',
  'school of engineering & tech': 'Engineering',
  'natural and computational science': 'Natural and Computational Sciences',
  'college of natural science': 'Natural and Computational Sciences',
  'goba health science campus': 'Medicine and Health Sciences',
  'goba health campus': 'Medicine and Health Sciences',
};

export function normalizeCollegeName(raw?: string): string {
  const clean = (raw ?? '').trim();
  if (!clean) return 'Computing';
  const mapped = LEGACY_COLLEGE_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  const exact = MWU_COLLEGES_CATALOG.find(
    (c) => c.name.toLowerCase() === clean.toLowerCase()
  );
  return exact ? exact.name : clean;
}

export function getDepartmentsForCollege(
  collegeName?: string,
  level: DegreeLevel | 'ALL' = 'ALL'
): string[] {
  const normalized = collegeName && collegeName !== 'ALL' ? normalizeCollegeName(collegeName) : '';
  const colleges =
    !normalized || collegeName === 'ALL'
      ? MWU_COLLEGES_CATALOG
      : MWU_COLLEGES_CATALOG.filter((c) => c.name === normalized);

  const items: string[] = [];
  for (const col of colleges) {
    if (level === 'ALL' || level === 'Undergraduate') items.push(...col.undergraduate);
    if (level === 'ALL' || level === "Master's") items.push(...col.masters);
    if (level === 'ALL' || level === 'PhD') items.push(...col.phd);
  }
  return Array.from(new Set(items));
}

export const ALL_MWU_DEPARTMENTS: string[] = getDepartmentsForCollege('ALL', 'ALL');
